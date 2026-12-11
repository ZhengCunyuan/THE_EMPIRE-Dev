#include "skills/sk_defense_mobility.h"
#include "alliance.h"
#include "core.h"
#include <math.h>
#include <stddef.h>

static int alloc_effect_slot(GameState *s)
{
    for (int i = 0; i < MAX_AREA_EFFECTS; i++) {
        if (!s->effects[i].alive) return i;
    }
    return -1;
}

static void break_incoming_invasions(GameState *s, int protectedFleetId)
{
    for (int i = 0; i < s->fleetCount; i++) {
        if (s->fleets[i].alive &&
            s->fleets[i].isChannelingInvasion &&
            s->fleets[i].invasionTargetId == protectedFleetId) {
            s->fleets[i].isChannelingInvasion = 0;
            s->fleets[i].invasionTargetId = -1;
            s->fleets[i].invasionChannelTimer = 0.0f;
        }
    }
}

/* =========================================================================
 * 技能 2：持续护盾 —— 开启后短时间内获得高额伤害减免，并抵御技能18入侵
 * ========================================================================= */
int sk02_cast_personal_shield(GameState *s, int fleetId)
{
    if (!s || fleetId < 0 || fleetId >= s->fleetCount) return 0;
    Fleet *f = &s->fleets[fleetId];
    if (!f->alive) return 0;

    f->personalShieldTimer = SK02_DURATION;
    f->invadedTimer = 0.0f;
    f->friendlyFireOverride = 0;
    break_incoming_invasions(s, fleetId);

    core_push_event(s, EVT_SKILL_CAST, fleetId, -1, SKILL_PERSONAL_SHIELD, f->pos);
    return 1;
}

/* =========================================================================
 * 技能 3：快速移动（闪烁）—— 可连续充能释放，用于躲避攻击或快速切入/撤离
 * ========================================================================= */
int sk03_cast_blink(GameState *s, int fleetId, Vec2 targetPos)
{
    if (!s || fleetId < 0 || fleetId >= s->fleetCount) return 0;
    Fleet *f = &s->fleets[fleetId];
    if (!f->alive) return 0;

    Vec2 oldPos = f->pos;
    float dx = targetPos.x - oldPos.x;
    float dy = targetPos.y - oldPos.y;
    float dist = sqrtf(dx * dx + dy * dy);

    Vec2 newPos;
    if (dist < 1e-4f) {
        newPos.x = oldPos.x + cosf(f->heading) * SK03_MAX_BLINK_DIST;
        newPos.y = oldPos.y + sinf(f->heading) * SK03_MAX_BLINK_DIST;
    } else if (dist > SK03_MAX_BLINK_DIST) {
        newPos.x = oldPos.x + (dx / dist) * SK03_MAX_BLINK_DIST;
        newPos.y = oldPos.y + (dy / dist) * SK03_MAX_BLINK_DIST;
    } else {
        newPos = targetPos;
    }

    /* 地图边界钳制 */
    if (newPos.x < FLEET_RADIUS) newPos.x = FLEET_RADIUS;
    if (newPos.x > MAP_W - FLEET_RADIUS) newPos.x = MAP_W - FLEET_RADIUS;
    if (newPos.y < FLEET_RADIUS) newPos.y = FLEET_RADIUS;
    if (newPos.y > MAP_H - FLEET_RADIUS) newPos.y = MAP_H - FLEET_RADIUS;

    /* 避免闪烁卡进星球实体内部 */
    for (int p = 0; p < s->planetCount; p++) {
        const Planet *pl = &s->planets[p];
        float pdx = newPos.x - pl->pos.x;
        float pdy = newPos.y - pl->pos.y;
        float pd = sqrtf(pdx * pdx + pdy * pdy);
        float minD = pl->radius + FLEET_RADIUS + 4.0f;
        if (pd < minD) {
            if (pd < 1e-4f) { pdx = 1.0f; pdy = 0.0f; pd = 1.0f; }
            newPos.x = pl->pos.x + (pdx / pd) * minD;
            newPos.y = pl->pos.y + (pdy / pd) * minD;
        }
    }

    f->pos = newPos;
    f->vel.x = 0.0f;
    f->vel.y = 0.0f;

    /* 闪烁残影特效 */
    int fxIdx = alloc_effect_slot(s);
    if (fxIdx >= 0) {
        AreaEffect *fx = &s->effects[fxIdx];
        fx->id = fxIdx;
        fx->alive = 1;
        fx->type = FX_BLINK_TRAIL;
        fx->ownerFleetId = fleetId;
        fx->pos = oldPos;
        fx->endPos = newPos;
        fx->radius = FLEET_RADIUS;
        fx->maxRadius = FLEET_RADIUS;
        fx->timer = 0.40f;
        fx->maxDuration = 0.40f;
        fx->shieldHp = 0.0f;
        fx->shieldMaxHp = 0.0f;
    }

    core_push_event(s, EVT_SKILL_CAST, fleetId, -1, SKILL_BLINK, newPos);
    return 1;
}

/* =========================================================================
 * 技能 8：大范围护盾 —— 生成持续一段时间的区域保护力场，庇护己方与同盟舰队
 * ========================================================================= */
int sk08_cast_dome_shield(GameState *s, int fleetId)
{
    if (!s || fleetId < 0 || fleetId >= s->fleetCount) return 0;
    Fleet *f = &s->fleets[fleetId];
    if (!f->alive) return 0;

    int fxIdx = alloc_effect_slot(s);
    if (fxIdx < 0) return 0;

    AreaEffect *fx = &s->effects[fxIdx];
    fx->id = fxIdx;
    fx->alive = 1;
    fx->type = FX_DOME_SHIELD;
    fx->ownerFleetId = fleetId;
    fx->pos = f->pos;
    fx->endPos = f->pos;
    fx->radius = SK08_RADIUS;
    fx->maxRadius = SK08_RADIUS;
    fx->timer = SK08_DURATION;
    fx->maxDuration = SK08_DURATION;
    fx->shieldHp = SK08_SHIELD_HP;
    fx->shieldMaxHp = SK08_SHIELD_HP;

    break_incoming_invasions(s, fleetId);
    core_push_event(s, EVT_SKILL_CAST, fleetId, -1, SKILL_DOME_SHIELD, f->pos);
    return 1;
}

int sk08_is_protected_by_dome(const GameState *s, int fleetId, int *outEffectIdx)
{
    if (!s || fleetId < 0 || fleetId >= s->fleetCount) return 0;
    const Fleet *f = &s->fleets[fleetId];
    if (!f->alive) return 0;

    for (int i = 0; i < MAX_AREA_EFFECTS; i++) {
        const AreaEffect *fx = &s->effects[i];
        if (!fx->alive || fx->type != FX_DOME_SHIELD || fx->shieldHp <= 0.0f) continue;

        int isOwnerOrAlly = (fx->ownerFleetId == fleetId) ||
                            alliance_is_allied(s, fx->ownerFleetId, fleetId);
        if (!isOwnerOrAlly) continue;

        if (core_dist_sq(f->pos, fx->pos) <= fx->radius * fx->radius) {
            if (outEffectIdx) *outEffectIdx = i;
            return 1;
        }
    }
    return 0;
}

int sk_fleet_has_shield(const GameState *s, int fleetId)
{
    if (!s || fleetId < 0 || fleetId >= s->fleetCount) return 0;
    const Fleet *f = &s->fleets[fleetId];
    if (!f->alive) return 0;
    if (f->personalShieldTimer > 0.0f) return 1;
    if (sk08_is_protected_by_dome(s, fleetId, NULL)) return 1;
    return 0;
}
