/**
 * @file skill.c
 * @brief 成员 3：资源分布、技能背包、拾取、施法、击杀继承与被动属性加成
 *
 * 本文件基于成员 3 更新版提交 (skill (1).c) 并入，保留其设计：
 *   - 资源分配：前 18 个资源依次对应技能 1..18，后 10 个取自高频池 pool[10]
 *   - 布点：围绕星球轨道 (星球半径 + 28~62) 随机取点，最多重试 24 次避免重叠
 *   - 主动技能升级：重复获得同一主动技能时等级 +1，每级冷却缩短 5%（下限 0.5s），
 *     满级后再获得则直接刷新冷却
 *   - 被动叠加上限 CAP = 99 层；被干扰 (技能 7) 的舰队无法拾取资源
 *   - 击杀继承：主动技能全部继承，被动层数继承 50%（向上取整）
 *   - 被动加成采用"百分比 + 封顶"模型（见第 5 部分）
 *
 * 与公共契约 (skill.h / game_types.h) 的对齐说明：
 *   - ActiveSkillSlot 没有 level 字段，等级由 maxCooldown 相对基础冷却的缩短量体现
 *   - 舰队属性不直接改写，而是通过 skill_get_xxx() 查询函数提供给成员 1/2 与核心
 *   - core_push_event 为结构化事件 (类型/施动者/目标/技能/坐标)，文字战报由前端生成
 */

#include <math.h>
#include "skill.h"
#include "core.h"
#include "alliance.h"
#include "skills/skill_registry.h"

/* ======================= 0. 成员 3 的平衡常量 ======================= */
#define GAP          (RESOURCE_RADIUS * 2.5f)        /* 两个资源之间的最小间距 */
#define CAP          99                              /* 被动层数上限 */
#define EDGE         40.0f                           /* 资源距地图边缘的最小距离 */
#define INHERIT      50                              /* 被动层数继承百分比 */
#define MAX_LEVEL    5                               /* 主动技能最高等级 */
#define LEVEL_CD_CUT 0.05f                           /* 每升一级冷却缩短 5% */
#define MIN_CD       0.5f                            /* 冷却下限 (秒) */
#define PICKUP_R     (FLEET_RADIUS + RESOURCE_RADIUS) /* 拾取判定距离 */

/* 被动百分比加成：每层比例 / 最大倍率 */
#define ATK_PER  0.08f
#define ATK_CAP  3.0f
#define HP_PER   0.10f
#define HP_CAP   4.0f
#define SPD_PER  0.06f
#define SPD_CAP  2.0f
#define RNG_PER  0.05f
#define RNG_CAP  3.0f
#define VIS_PER  0.10f
#define VIS_CAP  3.0f
#define DEF_PER  0.04f   /* 每层额外减伤 4% */
#define DEF_CAP  0.60f   /* 额外减伤最多 60% */

/* ======================= 1. 内部工具函数 ======================= */

static float clampf(float v, float lo, float hi) { return v < lo ? lo : (v > hi ? hi : v); }

/* 叠加 n 层、每层 p、最高 c 倍 */
static float mult(int n, float p, float c) { float m = 1.0f + p * (float)n; return m > c ? c : m; }

static int valid_fleet(const GameState *s, int fi) {
    return s && fi >= 0 && fi < s->fleetCount && fi < MAX_FLEETS;
}

/* 在技能槽中查找已拥有的主动技能 t，找不到返回 -1 */
static int find_slot(const Fleet *f, SkillType t) {
    for (int i = 0; i < MAX_ACTIVE_SLOTS; i++)
        if (f->activeSlots[i].owned && f->activeSlots[i].type == t) return i;
    return -1;
}

/* 装入主动技能：1=新习得 2=升级 0=已满级(刷新冷却) -1=槽满/无效 */
static int add_slot(Fleet *f, SkillType t) {
    const SkillMeta *m = skill_get_meta(t);
    int i;
    if (!f || !m || m->isPassive) return -1;

    if ((i = find_slot(f, t)) >= 0) {
        ActiveSkillSlot *sl = &f->activeSlots[i];
        float base  = m->cooldown;
        float floor = base * (1.0f - LEVEL_CD_CUT * (MAX_LEVEL - 1));
        if (floor < MIN_CD) floor = MIN_CD;
        if (t == SKILL_BLINK || sl->maxCooldown <= floor + 1e-4f) {
            sl->cooldown = 0.0f;              /* 满级：直接刷新冷却与充能 */
            sl->charges  = sl->maxCharges;
            return 0;
        }
        sl->maxCooldown -= base * LEVEL_CD_CUT;   /* 升一级：冷却缩短 5% */
        if (sl->maxCooldown < floor) sl->maxCooldown = floor;
        return 2;
    }

    for (i = 0; i < MAX_ACTIVE_SLOTS; i++) {
        if (!f->activeSlots[i].owned) {
            ActiveSkillSlot *sl = &f->activeSlots[i];
            sl->type          = t;
            sl->owned         = 1;
            sl->cooldown      = 0.0f;
            sl->maxCooldown   = m->cooldown > MIN_CD ? m->cooldown : MIN_CD;
            sl->maxCharges    = m->maxCharges > 0 ? m->maxCharges : 1;
            sl->charges       = sl->maxCharges;
            sl->rechargeTimer = 0.0f;
            return 1;
        }
    }
    return -1;
}

/* ======================= 2. 资源初始化与动态高频刷新 ======================= */

/* 检查坐标 c 是否与所有当前存活资源保持 GAP 以上间距 */
static int pos_free_alive(const GameState *s, int skipIdx, Vec2 c) {
    float d = GAP * GAP;
    for (int i = 0; i < MAX_RESOURCES; i++) {
        if (i == skipIdx || !s->resources[i].alive) continue;
        if (core_dist_sq(s->resources[i].pos, c) < d) return 0;
    }
    return 1;
}

static void spawn_resource_on_planet(GameState *s, int slotIdx, int planetIdx, SkillType grant) {
    Resource *res = &s->resources[slotIdx];
    const Planet *pl = &s->planets[planetIdx % s->planetCount];
    Vec2 ch = { clampf(pl->pos.x + pl->radius + 36.0f, EDGE, MAP_W - EDGE), pl->pos.y };

    res->id       = slotIdx;
    res->alive    = 1;
    res->planetId = planetIdx % s->planetCount;
    res->grant    = grant;

    for (int k = 0; k < 24; k++) {
        float a = core_rand_range(0.0f, 6.2831853f);
        float R = pl->radius + core_rand_range(28.0f, 66.0f);
        Vec2 c = { clampf(pl->pos.x + cosf(a) * R, EDGE, MAP_W - EDGE),
                   clampf(pl->pos.y + sinf(a) * R, EDGE, MAP_H - EDGE) };
        ch = c;
        if (pos_free_alive(s, slotIdx, c)) break;
    }
    res->pos = ch;
}

void skill_init_resources(GameState *s) {
    static const SkillType pool[16] = {
        SKILL_HEAL, SKILL_PERM_ENERGY, SKILL_BLINK, SKILL_RING_BURST,
        SKILL_HEAL, SKILL_PERM_SPEED, SKILL_PERM_ATK, SKILL_PERM_HP,
        SKILL_PERM_ENERGY, SKILL_PERSONAL_SHIELD, SKILL_HEAVY_LASER, SKILL_HEAL,
        SKILL_PERM_RANGE, SKILL_PERM_VISION, SKILL_PERM_DEFENSE, SKILL_PERM_ENERGY
    };
    if (!s || s->planetCount <= 0) return;

    for (int r = 0; r < MAX_RESOURCES; r++) {
        s->resources[r].alive = 0;
    }
    for (int r = 0; r < MAX_RESOURCES; r++) {
        SkillType g = r < 20 ? (SkillType)(r + 1) : pool[(r - 20) % 16];
        spawn_resource_on_planet(s, r, r % s->planetCount, g);
    }
}

/* ======================= 3. 获得技能 / 拾取与高频刷新 ======================= */

void skill_grant(GameState *s, int fleetId, SkillType t) {
    if (!valid_fleet(s, fleetId) || t <= SKILL_NONE || t >= SKILL_COUNT) return;
    Fleet *f = &s->fleets[fleetId];
    if (!f->alive || !skill_get_meta(t)) return;

    if (t == SKILL_HEAL) {
        f->grants[t]++;
        float heal = f->maxHp * HEAL_RESOURCE_RATIO;
        if (heal < HEAL_RESOURCE_MIN_HP) heal = HEAL_RESOURCE_MIN_HP;
        f->hp += heal;
        if (f->hp > f->maxHp) f->hp = f->maxHp;
        return;
    }

    if (sk_is_passive_skill(t)) {
        int *p = &f->passiveStacks[t];
        if (*p >= CAP) return;
        (*p)++;
        f->grants[t]++;
        if (t == SKILL_PERM_HP) {   /* 血量：按基础血量百分比扩容，同步补血 */
            float add = BASE_MAX_HP * (mult(*p, HP_PER, HP_CAP) - mult(*p - 1, HP_PER, HP_CAP));
            f->maxHp += add;
            f->hp    += add;
            if (f->hp > f->maxHp) f->hp = f->maxHp;
        } else if (t == SKILL_PERM_ENERGY) {
            /* 19号资源：激光充能上限永久扩容 + 即时补充能量 */
            f->laserMaxEnergy += LASER_ENERGY_PER_STACK;
            if (f->laserMaxEnergy > LASER_MAX_ENERGY_CAP) {
                f->laserMaxEnergy = LASER_MAX_ENERGY_CAP;
            }
            f->laserEnergy += LASER_ENERGY_PER_STACK;
            if (f->laserEnergy > f->laserMaxEnergy) {
                f->laserEnergy = f->laserMaxEnergy;
            }
            if (f->laserOverheated && f->laserEnergy >= f->laserMaxEnergy * LASER_OVERHEAT_RECOVER_PCT) {
                f->laserOverheated = 0;
            }
        }
        return;
    }
    if (add_slot(f, t) >= 0) f->grants[t]++;
}

void skill_update_resources(GameState *s) {
    static const SkillType respawnPool[16] = {
        SKILL_HEAL, SKILL_PERM_ENERGY, SKILL_HEAL, SKILL_PERM_SPEED,
        SKILL_PERM_ATK, SKILL_PERM_ENERGY, SKILL_BLINK, SKILL_RING_BURST,
        SKILL_HEAL, SKILL_PERSONAL_SHIELD, SKILL_PERM_HP, SKILL_PERM_ENERGY,
        SKILL_HEAVY_LASER, SKILL_PERM_RANGE, SKILL_PERM_DEFENSE, SKILL_RADAR
    };
    if (!s) return;

    for (int i = 0; i < s->fleetCount && i < MAX_FLEETS; i++) {
        Fleet *f = &s->fleets[i];
        if (!f->alive || sk07_is_fleet_jammed(s, i)) continue;   /* 被干扰无法拾取 */

        for (int r = 0; r < MAX_RESOURCES; r++) {
            Resource *res = &s->resources[r];
            if (!res->alive || core_dist_sq(f->pos, res->pos) > PICKUP_R * PICKUP_R) continue;

            sk13_notify_resource_attempt(s, i, res->pos);   /* 可能触发隐形炮台 */
            if (!f->alive) break;

            SkillType g = res->grant;
            res->alive = 0;
            skill_grant(s, i, g);
            alliance_share_skill(s, i, g);                  /* 战队共享 */
            core_push_event(s, EVT_PICKUP, i, res->id, g, res->pos);
            break;   /* 每帧每舰队最多拾取一个 */
        }
    }

    /* 对局中高频动态刷新：每隔 4.5s（场上不足 18 枚时加速至 2.5s）在随机星球轨道补刷最多 2 枚资源 */
    if (s->planetCount > 0 && s->resourceRespawnTimer <= 0.0f) {
        int aliveCount = 0;
        for (int r = 0; r < MAX_RESOURCES; r++) {
            if (s->resources[r].alive) aliveCount++;
        }
        int spawned = 0;
        for (int r = 0; r < MAX_RESOURCES && spawned < 2; r++) {
            if (!s->resources[r].alive) {
                int pIdx = (int)(core_rand_range(0.0f, (float)s->planetCount));
                if (pIdx >= s->planetCount) pIdx = s->planetCount - 1;
                int gIdx = (int)(core_rand_range(0.0f, 16.0f));
                if (gIdx >= 16) gIdx = 15;
                spawn_resource_on_planet(s, r, pIdx, respawnPool[gIdx]);
                aliveCount++;
                spawned++;
            }
        }
        s->resourceRespawnTimer = (aliveCount < 18) ? RESOURCE_FAST_RESPAWN_IVL : RESOURCE_RESPAWN_INTERVAL;
    }
}

/* ======================= 4. 施法 / 击杀继承 ======================= */

void skill_handle_commands(GameState *s, const Command *cmds, int cmdCount) {
    if (!s || !cmds) return;
    for (int c = 0; c < cmdCount; c++) {
        int fi = cmds[c].fleetId, si = cmds[c].castSlot;
        if (!valid_fleet(s, fi) || si < 0 || si >= MAX_ACTIVE_SLOTS) continue;
        Fleet *f = &s->fleets[fi];
        ActiveSkillSlot *sl = &f->activeSlots[si];
        if (!f->alive || !sl->owned || sl->type == SKILL_NONE) continue;
        if (sl->cooldown > 0.0f || sl->charges <= 0) continue;

        if (!skill_execute_cast(s, fi, sl->type, cmds[c].skillTargetPos, cmds[c].skillTargetFleetId))
            continue;

        if (sl->type == SKILL_BLINK) {          /* 闪烁：消耗充能，由底座自动回充 */
            sl->charges--;
            sl->cooldown = SK03_CAST_COOLDOWN;
            if (sl->charges < sl->maxCharges && sl->rechargeTimer <= 0.0f)
                sl->rechargeTimer = SK03_RECHARGE_TIME;
        } else {                                /* 其他技能：进入(已按等级缩短的)冷却 */
            sl->cooldown = sl->maxCooldown;
        }
    }
}

void skill_inherit(GameState *s, int killerFleetId, int victimFleetId) {
    if (!valid_fleet(s, killerFleetId) || !valid_fleet(s, victimFleetId)) return;
    if (killerFleetId == victimFleetId) return;
    const Fleet *v = &s->fleets[victimFleetId];
    if (!s->fleets[killerFleetId].alive) return;   /* 受害者此时已阵亡，只要求击杀者存活 */

    for (int i = 0; i < MAX_ACTIVE_SLOTS; i++)
        if (v->activeSlots[i].owned && v->activeSlots[i].type != SKILL_NONE)
            skill_grant(s, killerFleetId, v->activeSlots[i].type);

    for (int t = 1; t < SKILL_COUNT; t++) {
        int n = v->passiveStacks[t];
        if (n <= 0 || !sk_is_passive_skill((SkillType)t)) continue;
        int g = (n * INHERIT + 99) / 100;            /* 继承 50%，向上取整 */
        for (int k = 0; k < g; k++) skill_grant(s, killerFleetId, (SkillType)t);
    }
}

/* ======================= 5. 属性查询 (供成员 1/2 与核心调用) ======================= */

float skill_get_move_speed_mult(const GameState *s, int fleetId) {
    if (!valid_fleet(s, fleetId)) return 1.0f;
    float m = mult(s->fleets[fleetId].passiveStacks[SKILL_PERM_SPEED], SPD_PER, SPD_CAP);
    if (sk07_is_fleet_jammed(s, fleetId)) m *= SK07_ENEMY_SPEED_MULT;
    return m;
}

float skill_get_attack_mult(const GameState *s, int fleetId) {
    if (!valid_fleet(s, fleetId)) return 1.0f;
    float m = mult(s->fleets[fleetId].passiveStacks[SKILL_PERM_ATK], ATK_PER, ATK_CAP);
    if (sk07_is_fleet_jammed(s, fleetId)) m *= SK07_ENEMY_ATK_MULT;
    return m;
}

float skill_get_extra_vision(const GameState *s, int fleetId) {
    if (!valid_fleet(s, fleetId)) return 0.0f;
    const Fleet *f = &s->fleets[fleetId];
    return f->baseVision * (mult(f->passiveStacks[SKILL_PERM_VISION], VIS_PER, VIS_CAP) - 1.0f);
}

float skill_get_extra_range(const GameState *s, int fleetId) {
    if (!valid_fleet(s, fleetId)) return 0.0f;
    const Fleet *f = &s->fleets[fleetId];
    return f->baseLaserRange * (mult(f->passiveStacks[SKILL_PERM_RANGE], RNG_PER, RNG_CAP) - 1.0f);
}

/* 核心减伤公式为 dmg * 100/(100+防御)。为了在基础防御之上再获得额外减伤 r，
 * 需要的额外防御值 = (100 + 基础防御) * r / (1 - r) */
float skill_get_extra_defense(const GameState *s, int fleetId) {
    if (!valid_fleet(s, fleetId)) return 0.0f;
    const Fleet *f = &s->fleets[fleetId];
    float r = DEF_PER * (float)f->passiveStacks[SKILL_PERM_DEFENSE];
    if (r > DEF_CAP) r = DEF_CAP;
    return (100.0f + f->baseDefense) * r / (1.0f - r);
}
