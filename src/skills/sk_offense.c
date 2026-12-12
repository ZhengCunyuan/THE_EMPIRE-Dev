#include "skills/sk_offense.h"
#include "skills/sk_passive_stats.h"
#include "core.h"
#include "vision.h"
#include <math.h>
#include <stddef.h>

static int alloc_effect_slot(GameState *s)
{
    for (int i = 0; i < MAX_AREA_EFFECTS; i++) {
        if (!s->effects[i].alive) return i;
    }
    return -1;
}

/* 点到线段的最短距离平方，用于强力激光碰撞判定 */
static float dist_sq_point_to_segment(Vec2 p, Vec2 a, Vec2 b)
{
    float abx = b.x - a.x;
    float aby = b.y - a.y;
    float lenSq = abx * abx + aby * aby;
    if (lenSq < 1e-6f) {
        return core_dist_sq(p, a);
    }
    float t = ((p.x - a.x) * abx + (p.y - a.y) * aby) / lenSq;
    if (t < 0.0f) t = 0.0f;
    if (t > 1.0f) t = 1.0f;
    Vec2 proj = { a.x + t * abx, a.y + t * aby };
    return core_dist_sq(p, proj);
}

/* =========================================================================
 * 技能 1：范围攻击 —— 向四周发射环形能量波，对范围内全部敌方舰队及单位造成伤害
 * ========================================================================= */
int sk01_cast_ring_burst(GameState *s, int fleetId)
{
    if (!s || fleetId < 0 || fleetId >= s->fleetCount) return 0;
    Fleet *caster = &s->fleets[fleetId];
    if (!caster->alive) return 0;

    float atkMult = sk_calc_attack_mult(s, fleetId);
    float rawDmg = SK01_BASE_DAMAGE * atkMult;
    float radiusSq = SK01_RADIUS * SK01_RADIUS;

    /* 1. 伤害范围内所有敌对舰队 */
    for (int i = 0; i < s->fleetCount; i++) {
        if (!core_are_hostile(s, fleetId, i)) continue;
        if (core_dist_sq(caster->pos, s->fleets[i].pos) <= radiusSq + FLEET_RADIUS * FLEET_RADIUS) {
            core_apply_fleet_damage(s, fleetId, i, rawDmg, 0);
        }
    }

    /* 2. 伤害范围内所有敌对召唤单位（军团、幻影、探照灯、炮台） */
    for (int u = 0; u < MAX_DEPLOYED_UNITS; u++) {
        DeployedUnit *du = &s->units[u];
        if (!du->alive) continue;
        if (!core_are_hostile(s, fleetId, du->ownerFleetId)) continue;
        float hitR = SK01_RADIUS + du->radius;
        if (core_dist_sq(caster->pos, du->pos) <= hitR * hitR) {
            core_apply_unit_damage(s, fleetId, u, rawDmg);
        }
    }

    /* 3. 生成环形脉冲视觉特效 */
    int fxIdx = alloc_effect_slot(s);
    if (fxIdx >= 0) {
        AreaEffect *fx = &s->effects[fxIdx];
        fx->id = fxIdx;
        fx->alive = 1;
        fx->type = FX_RING_BURST;
        fx->ownerFleetId = fleetId;
        fx->pos = caster->pos;
        fx->endPos = caster->pos;
        fx->radius = 12.0f;
        fx->maxRadius = SK01_RADIUS;
        fx->timer = 0.45f;
        fx->maxDuration = 0.45f;
        fx->shieldHp = 0.0f;
        fx->shieldMaxHp = 0.0f;
    }

    core_push_event(s, EVT_SKILL_CAST, fleetId, -1, SKILL_RING_BURST, caster->pos);
    return 1;
}

/* =========================================================================
 * 技能 14：强力激光 —— 超远射程、高伤害瞬发穿透光矛，且绝不暴露自身位置
 * ========================================================================= */
int sk14_cast_heavy_laser(GameState *s, int fleetId, Vec2 aimPos)
{
    if (!s || fleetId < 0 || fleetId >= s->fleetCount) return 0;
    Fleet *caster = &s->fleets[fleetId];
    if (!caster->alive) return 0;

    float maxRange = (caster->baseLaserRange + sk_calc_extra_range(caster)) * SK14_RANGE_MULT;
    /* 仅辅助玩家。以真实视野判定，调试全图和雷达模糊点不参与锁定。 */
    if (caster->isPlayer && !caster->friendlyFireOverride) {
        float best = maxRange * maxRange;
        for (int i = 0; i < s->fleetCount; i++) {
            if (!core_are_hostile(s, fleetId, i) || !vision_is_visible(s, fleetId, i)) continue;
            float d2 = core_dist_sq(caster->pos, s->fleets[i].pos);
            if (d2 <= best) {
                best = d2;
                aimPos = s->fleets[i].pos;
            }
        }
    }

    float dx = aimPos.x - caster->pos.x;
    float dy = aimPos.y - caster->pos.y;
    float len = sqrtf(dx * dx + dy * dy);
    if (len < 1e-4f) {
        dx = cosf(caster->laserAngle);
        dy = sinf(caster->laserAngle);
    } else {
        dx /= len;
        dy /= len;
    }

    Vec2 endPos = {
        caster->pos.x + dx * maxRange,
        caster->pos.y + dy * maxRange
    };

    float rawDmg = SK14_BASE_DAMAGE * sk_calc_attack_mult(s, fleetId);

    /* 沿直线穿透判定所有敌方舰队（isStealthAttack = 1：绝不设置 combatRevealTimer！） */
    for (int i = 0; i < s->fleetCount; i++) {
        if (!core_are_hostile(s, fleetId, i)) continue;
        float hitW = SK14_BEAM_HALF_WIDTH + FLEET_RADIUS;
        if (dist_sq_point_to_segment(s->fleets[i].pos, caster->pos, endPos) <= hitW * hitW) {
            core_apply_fleet_damage(s, fleetId, i, rawDmg, 1 /* 隐匿攻击，不暴露位置 */);
        }
    }

    /* 沿直线命中敌方部署单位 */
    for (int u = 0; u < MAX_DEPLOYED_UNITS; u++) {
        DeployedUnit *du = &s->units[u];
        if (!du->alive) continue;
        if (!core_are_hostile(s, fleetId, du->ownerFleetId)) continue;
        float hitW = SK14_BEAM_HALF_WIDTH + du->radius;
        if (dist_sq_point_to_segment(du->pos, caster->pos, endPos) <= hitW * hitW) {
            core_apply_unit_damage(s, fleetId, u, rawDmg);
        }
    }

    /* 生成隐匿高能激光特效 */
    int fxIdx = alloc_effect_slot(s);
    if (fxIdx >= 0) {
        AreaEffect *fx = &s->effects[fxIdx];
        fx->id = fxIdx;
        fx->alive = 1;
        fx->type = FX_HEAVY_LASER;
        fx->ownerFleetId = fleetId;
        fx->pos = caster->pos;
        fx->endPos = endPos;
        fx->radius = SK14_BEAM_HALF_WIDTH;
        fx->maxRadius = SK14_BEAM_HALF_WIDTH;
        fx->timer = 0.55f;
        fx->maxDuration = 0.55f;
        fx->shieldHp = 0.0f;
        fx->shieldMaxHp = 0.0f;
    }

    core_push_event(s, EVT_SKILL_CAST, fleetId, -1, SKILL_HEAVY_LASER, endPos);
    return 1;
}
