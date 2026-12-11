#include "skills/skill_registry.h"
#include "core.h"
#include <stddef.h>

static const SkillMeta g_skillMetas[SKILL_COUNT] = {
    { SKILL_NONE,            "无技能",       "NONE",            0, 0.0f,          0, 0.0f,             0.0f,         0.0f,          "空槽位" },
    { SKILL_RING_BURST,      "星环震荡波",   "RING_BURST",      0, SK01_COOLDOWN, 1, 0.0f,             SK01_RADIUS,  0.45f,         "向四周发射环形高能脉冲，对半径内所有敌人造成伤害" },
    { SKILL_PERSONAL_SHIELD, "量子偏导护盾", "PERSONAL_SHIELD", 0, SK02_COOLDOWN, 1, 0.0f,             0.0f,         SK02_DURATION, "主动开启后持续减伤75%，并免疫入侵控制" },
    { SKILL_BLINK,           "相位闪烁跃迁", "BLINK",           0, SK03_CAST_COOLDOWN, SK03_MAX_CHARGES, SK03_MAX_BLINK_DIST, 0.0f, 0.0f, "充能型短距瞬移（最多3层充能），可连续闪烁躲避激光" },
    { SKILL_LEGION,          "自律护卫军团", "LEGION",          0, SK04_COOLDOWN, 1, 0.0f,             SK04_DRONE_RANGE, -1.0f,     "释放3艘AI驱动小型战舰自动索敌与躲避，摧毁前不消失" },
    { SKILL_PERM_SPEED,      "离子推进增幅", "PERM_SPEED",      1, 0.0f,          0, 0.0f,             0.0f,         -1.0f,         "拾取后永久小幅提升舰队移速（可叠加）" },
    { SKILL_PERM_ATK,        "聚能棱镜核心", "PERM_ATK",        1, 0.0f,          0, 0.0f,             0.0f,         -1.0f,         "拾取后永久小幅提升激光与技能攻击力（可叠加）" },
    { SKILL_JAMMING,         "亚空间干扰场", "JAMMING",         0, SK07_COOLDOWN, 1, 0.0f,             SK07_RADIUS,  SK07_DURATION, "降低周围一定范围内敌军的移速与攻击力" },
    { SKILL_DOME_SHIELD,     "穹顶全域护盾", "DOME_SHIELD",     0, SK08_COOLDOWN, 1, 0.0f,             SK08_RADIUS,  SK08_DURATION, "生成大范围护盾力场，保护圈内友军免受重创与入侵" },
    { SKILL_SEARCHLIGHT,     "深空探照信标", "SEARCHLIGHT",     0, SK09_COOLDOWN, 1, SK09_CAST_RANGE,  SK09_VISION_RADIUS, -1.0f, "点亮地图指定区域，拥有独立血量可被敌军摧毁" },
    { SKILL_PERM_VISION,     "超距相位雷达", "PERM_VISION",     1, 0.0f,          0, 0.0f,             0.0f,         -1.0f,         "拾取后永久扩大战争迷雾探测视野（可叠加）" },
    { SKILL_PHANTOM,         "全息诱饵幻影", "PHANTOM",         0, SK11_COOLDOWN, 1, SK11_CAST_RANGE,  SK11_VISION_RADIUS, SK11_LIFETIME, "在指定区域生成自主移动、低伤攻击且提供视野的幻影" },
    { SKILL_RADAR,           "广域模糊雷达", "RADAR",           0, SK12_COOLDOWN, 1, 0.0f,             SK12_RADIUS,  SK12_DURATION, "标出大半径内全部敌方信号，但无法分辨真身/幻影/炮台" },
    { SKILL_PLANET_TURRET,   "星球隐形炮台", "PLANET_TURRET",   0, SK13_COOLDOWN, 1, SK13_DEPLOY_RANGE, 145.0f,      -1.0f,         "埋伏于指定星球对常规视野隐形，敌军靠近拾取资源时重击" },
    { SKILL_HEAVY_LASER,     "幽灵坍缩光矛", "HEAVY_LASER",     0, SK14_COOLDOWN, 1, 520.0f,           SK14_BEAM_HALF_WIDTH, 0.55f, "超远射程高伤激光，且此次攻击绝不会暴露自身位置" },
    { SKILL_PERM_RANGE,      "激光聚焦透镜", "PERM_RANGE",      1, 0.0f,          0, 0.0f,             0.0f,         -1.0f,         "拾取后永久小幅提升激光射程（可叠加）" },
    { SKILL_PERM_DEFENSE,    "复合偏导装甲", "PERM_DEFENSE",    1, 0.0f,          0, 0.0f,             0.0f,         -1.0f,         "拾取后永久小幅提升护甲防御（可叠加）" },
    { SKILL_PERM_HP,         "纳米船体扩容", "PERM_HP",         1, 0.0f,          0, 0.0f,             0.0f,         -1.0f,         "拾取后永久提高最大血量与当前血量（可叠加）" },
    { SKILL_INVASION,        "神经劫持入侵", "INVASION",        0, SK18_COOLDOWN, 1, SK18_CAST_RANGE,  0.0f,         SK18_HIJACK_DURATION, "引导后迫使无护盾敌军攻击队友；若无队友则瘫痪行动" },
    { SKILL_PERM_ENERGY,     "激光电容扩容", "PERM_ENERGY",     1, 0.0f,          0, 0.0f,             0.0f,         -1.0f,         "拾取后永久提升激光充能上限并即时补充能量（可叠加）" },
    { SKILL_HEAL,            "纳米修复凝胶", "HEAL",            1, 0.0f,          0, 0.0f,             0.0f,         0.0f,          "拾取后立即恢复 35% 最大船体血量" }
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
