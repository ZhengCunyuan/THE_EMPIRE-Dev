#include "skills/sk_recon.h"
#include "alliance.h"
#include "core.h"
#include <math.h>
#include <stddef.h>

static int alloc_unit_slot(GameState *s)
{
    for (int i = 0; i < MAX_DEPLOYED_UNITS; i++) {
        if (!s->units[i].alive) return i;
    }
    return -1;
}

/* =========================================================================
 * 技能 9：探照灯 —— 点亮地图指定区域，拥有血量可被摧毁
 * ========================================================================= */
int sk09_cast_searchlight(GameState *s, int fleetId, Vec2 targetPos)
{
    if (!s || fleetId < 0 || fleetId >= s->fleetCount) return 0;
    Fleet *f = &s->fleets[fleetId];
    if (!f->alive) return 0;

    int idx = alloc_unit_slot(s);
    if (idx < 0) return 0;

    /* 钳制在最大部署射程内 */
    float dx = targetPos.x - f->pos.x;
    float dy = targetPos.y - f->pos.y;
    float dist = sqrtf(dx * dx + dy * dy);
    Vec2 deployPos = targetPos;
    if (dist > SK09_CAST_RANGE && dist > 1e-4f) {
        deployPos.x = f->pos.x + (dx / dist) * SK09_CAST_RANGE;
        deployPos.y = f->pos.y + (dy / dist) * SK09_CAST_RANGE;
    }
    if (deployPos.x < 30.0f) deployPos.x = 30.0f;
    if (deployPos.x > MAP_W - 30.0f) deployPos.x = MAP_W - 30.0f;
    if (deployPos.y < 30.0f) deployPos.y = 30.0f;
    if (deployPos.y > MAP_H - 30.0f) deployPos.y = MAP_H - 30.0f;

    DeployedUnit *u = &s->units[idx];
    u->id = idx;
    u->alive = 1;
    u->type = UNIT_SEARCHLIGHT;
    u->ownerFleetId = fleetId;
    u->pos = deployPos;
    u->vel = (Vec2){ 0.0f, 0.0f };
    u->anchorPos = deployPos;
    u->attachedPlanetId = -1;
    u->hp = SK09_HP;
    u->maxHp = SK09_HP;
    u->radius = 12.0f;
    u->attackDps = 0.0f;
    u->attackRange = 0.0f;
    u->visionRadius = SK09_VISION_RADIUS;
    u->moveSpeed = 0.0f;
    u->laserAngle = 0.0f;
    u->isFiring = 0;
    u->laserEndPos = deployPos;
    u->stealthed = 0;
    u->revealTimer = 0.0f;
    u->orbitAngle = 0.0f;
    u->lifetime = -1.0f; /* 探照灯被摧毁前一直存续 */

    core_push_event(s, EVT_SKILL_CAST, fleetId, -1, SKILL_SEARCHLIGHT, deployPos);
    return 1;
}

/* =========================================================================
 * 技能 12：雷达 —— 释放后一定时间内模糊标出半径内所有敌对信号
 * 设计重点：绝不分辨真实敌军、幻影(技能11)还是星球炮台(技能13)，也不暴露属性！
 * ========================================================================= */
int sk12_cast_radar(GameState *s, int fleetId)
{
    if (!s || fleetId < 0 || fleetId >= s->fleetCount) return 0;
    Fleet *f = &s->fleets[fleetId];
    if (!f->alive) return 0;

    f->radarTimer = SK12_DURATION;
    core_push_event(s, EVT_SKILL_CAST, fleetId, -1, SKILL_RADAR, f->pos);
    return 1;
}

void sk12_update_radar_blips(GameState *s)
{
    if (!s) return;
    float rSq = SK12_RADIUS * SK12_RADIUS;

    for (int fIdx = 0; fIdx < s->fleetCount; fIdx++) {
        s->radarBlipCount[fIdx] = 0;
        const Fleet *viewer = &s->fleets[fIdx];
        if (!viewer->alive || viewer->radarTimer <= 0.0f) continue;

        /* 1. 扫描半径内所有敌对真实舰队 */
        for (int e = 0; e < s->fleetCount; e++) {
            if (e == fIdx || !s->fleets[e].alive) continue;
            if (alliance_is_allied(s, fIdx, e)) continue;
            if (core_dist_sq(viewer->pos, s->fleets[e].pos) <= rSq) {
                int c = s->radarBlipCount[fIdx];
                if (c < MAX_RADAR_BLIPS) {
                    s->radarBlips[fIdx][c].pos = s->fleets[e].pos;
                    s->radarBlips[fIdx][c].active = 1;
                    s->radarBlipCount[fIdx]++;
                }
            }
        }

        /* 2. 扫描半径内所有敌对部署单位（幻影/隐形炮台/军团/探照灯一视同仁输出为模糊点） */
        for (int u = 0; u < MAX_DEPLOYED_UNITS; u++) {
            const DeployedUnit *du = &s->units[u];
            if (!du->alive) continue;
            if (du->ownerFleetId == fIdx || alliance_is_allied(s, fIdx, du->ownerFleetId)) continue;
            if (core_dist_sq(viewer->pos, du->pos) <= rSq) {
                int c = s->radarBlipCount[fIdx];
                if (c < MAX_RADAR_BLIPS) {
                    s->radarBlips[fIdx][c].pos = du->pos;
                    s->radarBlips[fIdx][c].active = 1;
                    s->radarBlipCount[fIdx]++;
                }
            }
        }
    }
}

int sk_unit_grants_vision_to_point(const GameState *s, int viewerFleetId, Vec2 pt)
{
    if (!s || viewerFleetId < 0 || viewerFleetId >= s->fleetCount) return 0;
    if (!s->fleets[viewerFleetId].alive) return 0;

    for (int u = 0; u < MAX_DEPLOYED_UNITS; u++) {
        const DeployedUnit *du = &s->units[u];
        if (!du->alive) continue;
        if (du->ownerFleetId != viewerFleetId) continue;
        if (du->type != UNIT_SEARCHLIGHT && du->type != UNIT_PHANTOM) continue;
        if (du->visionRadius <= 0.0f) continue;

        if (core_dist_sq(du->pos, pt) <= du->visionRadius * du->visionRadius) {
            return 1;
        }
    }
    return 0;
}
