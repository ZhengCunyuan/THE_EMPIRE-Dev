#include "core.h"
#include "combat.h"
#include "vision.h"
#include "skill.h"
#include "alliance.h"
#include "skills/skill_registry.h"
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#ifndef M_PI
#define M_PI 3.14159265358979323846
#endif

static uint32_t g_rngState = 2463534242u;

static void rng_seed(unsigned int seed)
{
    g_rngState = (seed == 0u) ? 0x9E3779B9u : (uint32_t)seed;
}

static float rng_float01(void)
{
    uint32_t x = g_rngState;
    x ^= x << 13;
    x ^= x >> 17;
    x ^= x << 5;
    g_rngState = x;
    return (float)(x & 0x00FFFFFFu) / (float)0x01000000u;
}

static float rng_range(float lo, float hi)
{
    return lo + rng_float01() * (hi - lo);
}

float core_rand_range(float lo, float hi)
{
    return rng_range(lo, hi);
}

float core_dist_sq(Vec2 a, Vec2 b)
{
    float dx = a.x - b.x;
    float dy = a.y - b.y;
    return dx * dx + dy * dy;
}

float core_dist(Vec2 a, Vec2 b)
{
    return sqrtf(core_dist_sq(a, b));
}

float core_shortest_angle_diff(float fromRad, float toRad)
{
    float diff = fmodf(toRad - fromRad, 2.0f * (float)M_PI);
    if (diff > (float)M_PI)  diff -= 2.0f * (float)M_PI;
    if (diff < -(float)M_PI) diff += 2.0f * (float)M_PI;
    return diff;
}

void core_push_event(GameState *s, EventType type, int actorId, int targetId, SkillType skill, Vec2 pos)
{
    if (!s || s->eventCount >= MAX_EVENTS) return;
    Event *e = &s->events[s->eventCount++];
    e->type = type;
    e->actorId = actorId;
    e->targetId = targetId;
    e->skill = skill;
    e->pos = pos;
}

int core_are_hostile(const GameState *s, int attackerFleetId, int targetFleetId)
{
    if (!s) return 0;
    if (attackerFleetId < 0 || attackerFleetId >= s->fleetCount) return 0;
    if (targetFleetId < 0 || targetFleetId >= s->fleetCount) return 0;
    if (attackerFleetId == targetFleetId) return 0;

    const Fleet *atk = &s->fleets[attackerFleetId];
    const Fleet *tgt = &s->fleets[targetFleetId];
    if (!atk->alive || !tgt->alive) return 0;

    /* 技能 18 入侵控制：强制攻击队友覆盖常规同盟免伤 */
    if (atk->friendlyFireOverride) {
        return 1;
    }
    return !alliance_is_allied(s, attackerFleetId, targetFleetId);
}

float core_apply_fleet_damage(GameState *s, int attackerFleetId, int targetFleetId, float rawDamage, int isStealthAttack)
{
    if (!s || rawDamage <= 0.0f) return 0.0f;
    if (targetFleetId < 0 || targetFleetId >= s->fleetCount) return 0.0f;
    Fleet *tgt = &s->fleets[targetFleetId];
    if (!tgt->alive) return 0.0f;

    /* 1. 防御力减伤计算 */
    float effDef = tgt->baseDefense + skill_get_extra_defense(s, targetFleetId);
    if (effDef < 0.0f) effDef = 0.0f;
    float dmg = rawDamage * (100.0f / (100.0f + effDef));

    /* 2. 技能 2：个人持续护盾减伤 */
    if (tgt->personalShieldTimer > 0.0f) {
        dmg *= (1.0f - SK02_DAMAGE_REDUCTION);
    }

    /* 3. 技能 8：大范围穹顶护盾保护与护盾值吸收 */
    int domeIdx = -1;
    if (sk08_is_protected_by_dome(s, targetFleetId, &domeIdx) && domeIdx >= 0) {
        float absorbed = dmg * SK08_DAMAGE_REDUCTION;
        if (s->effects[domeIdx].shieldHp >= absorbed) {
            s->effects[domeIdx].shieldHp -= absorbed;
            dmg -= absorbed;
        } else {
            dmg -= s->effects[domeIdx].shieldHp;
            s->effects[domeIdx].shieldHp = 0.0f;
            s->effects[domeIdx].alive = 0;
        }
    }

    if (dmg < 0.0f) dmg = 0.0f;
    tgt->hp -= dmg;

    if (attackerFleetId >= 0 && attackerFleetId < s->fleetCount) {
        Fleet *atk = &s->fleets[attackerFleetId];
        atk->damageDealt += dmg;
        if (!isStealthAttack && atk->alive) {
            /* 常规攻击会暴露开火者位置，而技能 14 强力激光传 isStealthAttack=1 不暴露 */
            if (atk->combatRevealTimer < 1.5f) {
                atk->combatRevealTimer = 1.5f;
            }
        }
    }

    if (tgt->hp <= 0.0f) {
        tgt->hp = 0.0f;
        tgt->alive = 0;
        tgt->laserFiring = 0;
        tgt->isChannelingInvasion = 0;
        tgt->invadedTimer = 0.0f;
        tgt->friendlyFireOverride = 0;
        core_push_event(s, EVT_DEATH, attackerFleetId, targetFleetId, SKILL_NONE, tgt->pos);
    }
    return dmg;
}

float core_apply_unit_damage(GameState *s, int attackerFleetId, int unitIdx, float rawDamage)
{
    if (!s || rawDamage <= 0.0f) return 0.0f;
    if (unitIdx < 0 || unitIdx >= MAX_DEPLOYED_UNITS) return 0.0f;
    DeployedUnit *u = &s->units[unitIdx];
    if (!u->alive) return 0.0f;

    u->hp -= rawDamage;
    if (attackerFleetId >= 0 && attackerFleetId < s->fleetCount) {
        s->fleets[attackerFleetId].damageDealt += rawDamage;
    }

    if (u->hp <= 0.0f) {
        u->hp = 0.0f;
        u->alive = 0;
        u->isFiring = 0;
        if (u->type == UNIT_PLANET_TURRET &&
            u->attachedPlanetId >= 0 &&
            u->attachedPlanetId < s->planetCount) {
            s->planets[u->attachedPlanetId].turretUnitId = -1;
        }
    }
    return rawDamage;
}

static void init_star_systems_and_planets(GameState *s)
{
    static const char *kSysNames[MAX_STAR_SYSTEMS] = {
        "天穹王座星域", "苍蓝相位带", "绯红奇点渊",
        "黑曜石边缘", "琥珀星云走廊", "零号遗迹带"
    };
    static const int kSysColors[MAX_STAR_SYSTEMS] = {
        0x38BDF8, 0x22D3EE, 0xF97316,
        0x818CF8, 0xFBBF24, 0xFB7185
    };
    s->starSystemCount = MAX_STAR_SYSTEMS;
    for (int i = 0; i < MAX_STAR_SYSTEMS; i++) {
        StarSystem *sys = &s->systems[i];
        sys->id = i;
        snprintf(sys->name, sizeof(sys->name), "%s", kSysNames[i]);
        sys->center = (Vec2){(i % 3 + .5f) * MAP_W / 3, (i / 3 + .5f) * MAP_H / 2};
        sys->territoryRadius = 660.0f;
        sys->colorHex = kSysColors[i];
    }

    static const char *kPlanetNames[MAX_PLANETS] = {
        "太微主星", "瑶光前哨", "天枢枢纽", "相位中继站", "苍穹残骸",
        "绯红矿星", "熔炉星门", "暗影哨所", "黑曜古星", "冰封矩阵",
        "琥珀港", "黄金废墟", "零号灯塔", "终末王座"
    };
    static const int kPlanetSys[MAX_PLANETS] = {
        0, 0, 1, 1, 1, 2, 2, 3, 3, 4, 4, 4, 5, 5
    };

    /* 每个星系内均分角度，随机旋转整个星系。最小间距为 320√3，
       足够两颗最大行星、资源环和通航带，避免重试失败后重叠。 */
    int counts[MAX_STAR_SYSTEMS] = {0}, index[MAX_STAR_SYSTEMS] = {0};
    float phase[MAX_STAR_SYSTEMS];
    s->planetCount = MAX_PLANETS;
    for (int p = 0; p < MAX_PLANETS; p++) counts[kPlanetSys[p]]++;
    for (int i = 0; i < MAX_STAR_SYSTEMS; i++) phase[i] = rng_range(0, 2*(float)M_PI);
    for (int p = 0; p < MAX_PLANETS; p++) {
        Planet *pl = &s->planets[p];
        int sys = kPlanetSys[p];
        pl->id = p;
        pl->systemId = sys;
        snprintf(pl->name, sizeof(pl->name), "%s", kPlanetNames[p]);
        pl->radius = index[sys] == 0 ? rng_range(146, 180) : rng_range(88, 132);
        pl->turretUnitId = -1;
        float angle = phase[sys] + 2*(float)M_PI * index[sys]++ / counts[sys];
        float dist = rng_range(320, 430);
        Vec2 center = s->systems[sys].center;
        pl->pos = (Vec2){center.x + cosf(angle)*dist, center.y + sinf(angle)*dist};
    }
}

void state_init(GameState *s, unsigned int seed)
{
    if (!s) return;
    memset(s, 0, sizeof(GameState));
    rng_seed(seed);

    s->phase = PHASE_BATTLE;
    s->winnerFleetId = -1;

    init_star_systems_and_planets(s);

    /* 初始化 6 支舰队（0 号为玩家操纵，1..5 号为敌对/可结盟帝国舰队） */
    static const char *kFleetNames[MAX_FLEETS] = {
        "天穹先遣旗舰 [玩家]", "苍蓝裁决者", "绯红掠夺者",
        "暗影观测者", "琥珀远征军", "黑曜执行官"
    };

    s->fleetCount = MAX_FLEETS;
    for (int i = 0; i < s->fleetCount; i++) {
        Fleet *f = &s->fleets[i];
        f->id = i;
        snprintf(f->name, sizeof(f->name), "%s", kFleetNames[i]);
        f->alive = 1;
        f->isPlayer = (i == 0) ? 1 : 0;
        f->allianceId = -1;

        f->maxHp = BASE_MAX_HP;
        f->hp = BASE_MAX_HP;
        f->baseDefense = BASE_DEFENSE;
        f->baseMoveSpeed = BASE_MOVE_SPEED;
        f->baseVision = BASE_VISION_RADIUS;
        f->baseLaserRange = BASE_LASER_RANGE;
        f->baseLaserDps = BASE_LASER_DPS;
        f->laserMaxEnergy = BASE_LASER_MAX_ENERGY;
        f->laserEnergy = BASE_LASER_MAX_ENERGY;
        f->laserOverheated = 0;

        f->laserAngle = rng_range(-(float)M_PI, (float)M_PI);
        f->targetLaserAngle = f->laserAngle;
        f->heading = f->laserAngle;
        f->laserHitFleetId = -1;
        f->laserHitUnitId = -1;
        f->invasionTargetId = -1;
        f->invaderFleetId = -1;
        f->botTarget = -1;

        /* 保证开局舰队随机分散且远离星球核心与彼此 */
        Vec2 spawn = { MAP_W * 0.5f, MAP_H * 0.5f };
        for (int tries = 0; tries < 100; tries++) {
            Vec2 cand = {
                rng_range(MAP_MARGIN + 60.0f, MAP_W - MAP_MARGIN - 60.0f),
                rng_range(MAP_MARGIN + 60.0f, MAP_H - MAP_MARGIN - 60.0f)
            };
            /* 玩家从随机主星侧方驶入，保留随机星域和出生安全距离。 */
            if (i == 0 && tries < 50) {
                const int primary[] = {0, 2, 5, 7, 9, 12};
                const Planet *pl = &s->planets[primary[(int)rng_range(0, 6) % 6]];
                float side = cand.x < MAP_W*.5f ? -1.f : 1.f;
                cand = (Vec2){pl->pos.x + side*(pl->radius + 102), pl->pos.y + 58};
                if (cand.x < MAP_MARGIN+60 || cand.x > MAP_W-MAP_MARGIN-60) continue;
            }
            int ok = 1;
            for (int k = 0; k < i; k++) {
                if (core_dist_sq(cand, s->fleets[k].pos) < MIN_FLEET_SPAWN_DIST * MIN_FLEET_SPAWN_DIST) {
                    ok = 0;
                    break;
                }
            }
            if (ok) {
                for (int p = 0; p < s->planetCount; p++) {
                    float minPD = s->planets[p].radius + FLEET_RADIUS + 60.0f;
                    if (core_dist_sq(cand, s->planets[p].pos) < minPD * minPD) {
                        ok = 0;
                        break;
                    }
                }
            }
            if (ok) {
                spawn = cand;
                break;
            }
        }
        f->pos = spawn;
    }

    /* 资源的编排与分布由成员 3 的 skill_init_resources 负责生成 */
    s->resourceRespawnTimer = RESOURCE_RESPAWN_INTERVAL;
    skill_init_resources(s);

    vision_update(s);
}

void state_update(GameState *s, Command *cmds, int cmdCount, float dt)
{
    if (!s || s->phase == PHASE_END) return;
    if (dt <= 0.0f) dt = 1.0f / 60.0f;
    if (dt > 0.1f) dt = 0.1f;

    s->frame++;
    s->elapsedTime += dt;

    /* 保持事件日志作为环形/滚动缓冲，防止单局事件超 128 后不再产出 */
    if (s->eventCount > MAX_EVENTS - 24) {
        int keep = 32;
        memmove(&s->events[0], &s->events[s->eventCount - keep], (size_t)keep * sizeof(Event));
        s->eventCount = keep;
    }
    int eventBaseline = s->eventCount;

    /* 1. 处理技能 18（入侵）对指令的劫持覆写（无盾敌人攻击队友或停摆） */
    if (cmds && cmdCount > 0) {
        sk18_apply_command_hijack(s, cmds, cmdCount);
    }

    /* 2. 处理外部指令发起的结盟请求（仅在未结束且未处于熔断后阶段允许，或由联盟模块统一校验） */
    if (cmds && cmdCount > 0 && s->phase == PHASE_BATTLE) {
        for (int i = 0; i < cmdCount; i++) {
            if (cmds[i].requestAllyFleetId >= 0) {
                alliance_join(s, cmds[i].fleetId, cmds[i].requestAllyFleetId);
            }
        }
    }

    /* 3. 成员 1：战斗、移动与固定角速度旋转激光 */
    combat_update(s, cmds, cmdCount, dt);

    /* 4. 成员 3：处理主动技能释放指令 */
    skill_handle_commands(s, cmds, cmdCount);

    /* 5. AI 技能底座：推进 18 项技能冷却/持续时间/AI军团/幻影/隐形炮台/入侵引导/特效 */
    skill_catalog_tick(s, dt);

    /* 6. 成员 2：刷新战争迷雾矩阵 & 技能 12 模糊雷达回波 */
    vision_update(s);
    sk12_update_radar_blips(s);

    /* 7. 成员 3：资源拾取判定与高频动态刷新（内部将触发成员 4 的同盟共享） */
    s->resourceRespawnTimer -= dt;
    skill_update_resources(s);

    /* 8. 成员 4：检查是否只剩单一战队存活并执行自动解散 */
    alliance_check_dissolve(s);

    /* 9. 结算本帧新产生的核心事件：击杀继承与阶段切换 */
    for (int e = eventBaseline; e < s->eventCount; e++) {
        const Event *ev = &s->events[e];
        if (ev->type == EVT_DEATH) {
            if (ev->actorId >= 0 && ev->actorId < s->fleetCount && ev->actorId != ev->targetId) {
                s->fleets[ev->actorId].kills++;
                skill_inherit(s, ev->actorId, ev->targetId);
            }
        } else if (ev->type == EVT_ALLY_DISBAND) {
            if (s->phase == PHASE_BATTLE) {
                s->phase = PHASE_SHOWDOWN;
            }
        }
    }

    /* 10. 胜负判定：统计存活舰队数 */
    int aliveCount = 0;
    int lastAliveId = -1;
    for (int i = 0; i < s->fleetCount; i++) {
        if (s->fleets[i].alive) {
            aliveCount++;
            lastAliveId = i;
        }
    }

    if (aliveCount <= 1) {
        s->phase = PHASE_END;
        s->winnerFleetId = (aliveCount == 1) ? lastAliveId : -1;
    }
}

int state_winner(const GameState *s)
{
    if (!s || s->phase != PHASE_END) return -1;
    return s->winnerFleetId;
}

const char *phase_name(GamePhase phase)
{
    switch (phase) {
        case PHASE_BATTLE:   return "PHASE I: 暗林猎杀";
        case PHASE_SHOWDOWN: return "PHASE II: 零号协议熔断决战";
        case PHASE_END:      return "PHASE III: 星渊终局";
        default:             return "UNKNOWN";
    }
}
