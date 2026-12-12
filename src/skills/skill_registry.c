#include "skills/skill_registry.h"
#include "core.h"
#include <stddef.h>

static const SkillMeta g_skillMetas[SKILL_COUNT] = {
    { SKILL_NONE,            "无技能",       "NONE",            0, 0.0f,          0, 0.0f,             0.0f,         0.0f,          "空槽位" },
    { SKILL_RING_BURST,      "脉冲震荡",   "RING_BURST",      0, SK01_COOLDOWN, 1, 0.0f,             SK01_RADIUS,  0.45f,         "冲击周围 220 范围内的敌舰与部署单位" },
    { SKILL_PERSONAL_SHIELD, "舰体护盾", "PERSONAL_SHIELD", 0, SK02_COOLDOWN, 1, 0.0f,             0.0f,         SK02_DURATION, "5 秒内减伤 75%，抵御入侵" },
    { SKILL_BLINK,           "短距跃迁", "BLINK",           0, SK03_CAST_COOLDOWN, SK03_MAX_CHARGES, SK03_MAX_BLINK_DIST, 0.0f, 0.0f, "向鼠标方向瞬移，最多储存 3 次" },
    { SKILL_LEGION,          "护航编队", "LEGION",          0, SK04_COOLDOWN, 1, 0.0f,             SK04_DRONE_RANGE, -1.0f,     "召出 3 艘自动作战的护卫舰" },
    { SKILL_PERM_SPEED,      "离子推进", "PERM_SPEED",      1, 0.0f,          0, 0.0f,             0.0f,         -1.0f,         "永久提升航速，可叠加" },
    { SKILL_PERM_ATK,        "功率增幅", "PERM_ATK",        1, 0.0f,          0, 0.0f,             0.0f,         -1.0f,         "永久提高激光与攻击技能的伤害" },
    { SKILL_JAMMING,         "电子干扰", "JAMMING",         0, SK07_COOLDOWN, 1, 0.0f,             SK07_RADIUS,  SK07_DURATION, "使附近敌舰的速度与攻击力降低 35%，持续 6 秒" },
    { SKILL_DOME_SHIELD,     "区域护盾", "DOME_SHIELD",     0, SK08_COOLDOWN, 1, 0.0f,             SK08_RADIUS,  SK08_DURATION, "展开持续 7 秒的防护区，为区内友军减伤" },
    { SKILL_SEARCHLIGHT,     "侦察信标", "SEARCHLIGHT",     0, SK09_COOLDOWN, 1, SK09_CAST_RANGE,  SK09_VISION_RADIUS, -1.0f, "在目标区域部署可被摧毁的侦察信标" },
    { SKILL_PERM_VISION,     "远距观测", "PERM_VISION",     1, 0.0f,          0, 0.0f,             0.0f,         -1.0f,         "永久扩大探测范围，可叠加" },
    { SKILL_PHANTOM,         "诱饵舰", "PHANTOM",         0, SK11_COOLDOWN, 1, SK11_CAST_RANGE,  SK11_VISION_RADIUS, SK11_LIFETIME, "在目标处投放诱饵，自动侦察并骚扰敌舰" },
    { SKILL_RADAR,           "广域扫描", "RADAR",           0, SK12_COOLDOWN, 1, 0.0f,             SK12_RADIUS,  SK12_DURATION, "扫描周围 700 范围内的信号，持续 8 秒，无法辨别真伪" },
    { SKILL_PLANET_TURRET,   "轨道伏击", "PLANET_TURRET",   0, SK13_COOLDOWN, 1, SK13_DEPLOY_RANGE, 145.0f,      -1.0f,         "在附近行星部署隐蔽炮台，伏击采集资源的敌舰" },
    { SKILL_HEAVY_LASER,     "远程激光", "HEAVY_LASER",     0, SK14_COOLDOWN, 1, 520.0f,           SK14_BEAM_HALF_WIDTH, 0.55f, "自动瞄准最近可见敌舰并穿透，无目标时沿鼠标方向发射" },
    { SKILL_PERM_RANGE,      "聚焦透镜", "PERM_RANGE",      1, 0.0f,          0, 0.0f,             0.0f,         -1.0f,         "永久延长激光射程，可叠加" },
    { SKILL_PERM_DEFENSE,    "复合装甲", "PERM_DEFENSE",    1, 0.0f,          0, 0.0f,             0.0f,         -1.0f,         "永久降低受到的伤害，可叠加" },
    { SKILL_PERM_HP,         "舰体加固", "PERM_HP",         1, 0.0f,          0, 0.0f,             0.0f,         -1.0f,         "永久提升舰体上限，同时恢复相应耐久" },
    { SKILL_INVASION,        "指令劫持", "INVASION",        0, SK18_COOLDOWN, 1, SK18_CAST_RANGE,  0.0f,         SK18_HIJACK_DURATION, "引导 1.5 秒，迫使无盾敌舰攻击同伴，落单则瘫痪" },
    { SKILL_PERM_ENERGY,     "储能电容", "PERM_ENERGY",     1, 0.0f,          0, 0.0f,             0.0f,         -1.0f,         "充能上限增加 25，最高 300，同时补充能量" },
    { SKILL_HEAL,            "应急抢修", "HEAL",            1, 0.0f,          0, 0.0f,             0.0f,         0.0f,          "立即恢复舰体上限的 35%，不超过满值" }
};

const SkillMeta *skill_get_meta(SkillType t)
{
    if (t < SKILL_NONE || t >= SKILL_COUNT) {
        return &g_skillMetas[SKILL_NONE];
    }
    return &g_skillMetas[t];
}

int skill_catalog_grant(Fleet *f, SkillType t)
{
    if (!f || t <= SKILL_NONE || t >= SKILL_COUNT) return 0;

    if (sk_is_passive_skill(t)) {
        sk_passive_apply_stack(f, t, 1);
        return 1;
    }

    /* 主动技能：先检查去重 */
    for (int i = 0; i < MAX_ACTIVE_SLOTS; i++) {
        if (f->activeSlots[i].owned && f->activeSlots[i].type == t) {
            return 0; /* 已持有该主动技能，不重复占槽 */
        }
    }

    const SkillMeta *meta = skill_get_meta(t);
    for (int i = 0; i < MAX_ACTIVE_SLOTS; i++) {
        if (!f->activeSlots[i].owned) {
            ActiveSkillSlot *slot = &f->activeSlots[i];
            slot->type = t;
            slot->owned = 1;
            slot->cooldown = 0.0f;
            slot->maxCooldown = meta->cooldown;
            slot->maxCharges = (meta->maxCharges > 0) ? meta->maxCharges : 1;
            slot->charges = slot->maxCharges;
            slot->rechargeTimer = 0.0f;
            return 1;
        }
    }
    return 0; /* 主动技能槽位已满 */
}

int skill_execute_cast(GameState *s, int fleetId, SkillType type, Vec2 targetPos, int targetFleetId)
{
    if (!s || fleetId < 0 || fleetId >= s->fleetCount) return 0;
    switch (type) {
        case SKILL_RING_BURST:      return sk01_cast_ring_burst(s, fleetId);
        case SKILL_PERSONAL_SHIELD: return sk02_cast_personal_shield(s, fleetId);
        case SKILL_BLINK:           return sk03_cast_blink(s, fleetId, targetPos);
        case SKILL_LEGION:          return sk04_cast_legion(s, fleetId);
        case SKILL_JAMMING:         return sk07_cast_jamming(s, fleetId);
        case SKILL_DOME_SHIELD:     return sk08_cast_dome_shield(s, fleetId);
        case SKILL_SEARCHLIGHT:     return sk09_cast_searchlight(s, fleetId, targetPos);
        case SKILL_PHANTOM:         return sk11_cast_phantom(s, fleetId, targetPos);
        case SKILL_RADAR:           return sk12_cast_radar(s, fleetId);
        case SKILL_PLANET_TURRET:   return sk13_cast_planet_turret(s, fleetId, targetPos);
        case SKILL_HEAVY_LASER:     return sk14_cast_heavy_laser(s, fleetId, targetPos);
        case SKILL_INVASION:        return sk18_cast_invasion(s, fleetId, targetFleetId, targetPos);
        default:                    return 0;
    }
}

int skill_catalog_cast(GameState *s, int fleetId, int slotIdx, Vec2 targetPos, int targetFleetId)
{
    if (!s || fleetId < 0 || fleetId >= s->fleetCount) return 0;
    if (slotIdx < 0 || slotIdx >= MAX_ACTIVE_SLOTS) return 0;

    Fleet *f = &s->fleets[fleetId];
    if (!f->alive || f->invadedTimer > 0.0f) return 0;

    ActiveSkillSlot *slot = &f->activeSlots[slotIdx];
    if (!slot->owned || slot->type == SKILL_NONE) return 0;
    if (slot->cooldown > 0.0f || slot->charges <= 0) return 0;

    int ok = skill_execute_cast(s, fleetId, slot->type, targetPos, targetFleetId);
    if (!ok) return 0;

    if (slot->type == SKILL_BLINK) {
        slot->charges -= 1;
        slot->cooldown = SK03_CAST_COOLDOWN;
        if (slot->charges < slot->maxCharges && slot->rechargeTimer <= 0.0f) {
            slot->rechargeTimer = SK03_RECHARGE_TIME;
        }
    } else {
        slot->cooldown = slot->maxCooldown;
    }
    return 1;
}

void skill_catalog_tick(GameState *s, float dt)
{
    if (!s || dt <= 0.0f) return;

    /* 1. 更新所有舰队的冷却、充能与 Buff 计时 */
    for (int i = 0; i < s->fleetCount; i++) {
        Fleet *f = &s->fleets[i];
        if (!f->alive) continue;

        if (f->personalShieldTimer > 0.0f) {
            f->personalShieldTimer -= dt;
            if (f->personalShieldTimer < 0.0f) f->personalShieldTimer = 0.0f;
        }
        if (f->jammingTimer > 0.0f) {
            f->jammingTimer -= dt;
            if (f->jammingTimer < 0.0f) f->jammingTimer = 0.0f;
        }
        if (f->radarTimer > 0.0f) {
            f->radarTimer -= dt;
            if (f->radarTimer < 0.0f) f->radarTimer = 0.0f;
        }
        if (f->combatRevealTimer > 0.0f) {
            f->combatRevealTimer -= dt;
            if (f->combatRevealTimer < 0.0f) f->combatRevealTimer = 0.0f;
        }
        if (f->tryingToCollectTimer > 0.0f) {
            f->tryingToCollectTimer -= dt;
            if (f->tryingToCollectTimer < 0.0f) f->tryingToCollectTimer = 0.0f;
        }

        for (int sl = 0; sl < MAX_ACTIVE_SLOTS; sl++) {
            ActiveSkillSlot *slot = &f->activeSlots[sl];
            if (!slot->owned) continue;

            if (slot->cooldown > 0.0f) {
                slot->cooldown -= dt;
                if (slot->cooldown < 0.0f) slot->cooldown = 0.0f;
            }

            if (slot->type == SKILL_BLINK && slot->charges < slot->maxCharges) {
                slot->rechargeTimer -= dt;
                if (slot->rechargeTimer <= 0.0f) {
                    slot->charges += 1;
                    slot->rechargeTimer = (slot->charges < slot->maxCharges) ? SK03_RECHARGE_TIME : 0.0f;
                }
            }
        }
    }

    /* 2. 更新所有部署单位 AI（军团飞船、幻影、星球隐形炮台） */
    for (int u = 0; u < MAX_DEPLOYED_UNITS; u++) {
        DeployedUnit *du = &s->units[u];
        if (!du->alive) continue;

        if (du->lifetime > 0.0f) {
            du->lifetime -= dt;
            if (du->lifetime <= 0.0f) {
                du->alive = 0;
                continue;
            }
        }

        switch (du->type) {
            case UNIT_LEGION_DRONE:  sk04_tick_legion_drone(s, u, dt); break;
            case UNIT_PHANTOM:       sk11_tick_phantom(s, u, dt); break;
            case UNIT_PLANET_TURRET: sk13_tick_planet_turret(s, u, dt); break;
            default: break;
        }
    }

    /* 3. 更新技能 18 入侵引导与控制计时 */
    sk18_tick_invasions(s, dt);

    /* 4. 更新战场区域特效生命周期（环形波、大范围护盾、隐匿光矛、闪烁轨迹） */
    for (int fx = 0; fx < MAX_AREA_EFFECTS; fx++) {
        AreaEffect *e = &s->effects[fx];
        if (!e->alive) continue;

        e->timer -= dt;
        if (e->type == FX_RING_BURST && e->maxDuration > 0.0f) {
            float progress = 1.0f - (e->timer / e->maxDuration);
            if (progress < 0.0f) progress = 0.0f;
            if (progress > 1.0f) progress = 1.0f;
            e->radius = 12.0f + (e->maxRadius - 12.0f) * progress;
        }
        if (e->timer <= 0.0f || (e->type == FX_DOME_SHIELD && e->shieldHp <= 0.0f)) {
            e->alive = 0;
        }
    }
}
