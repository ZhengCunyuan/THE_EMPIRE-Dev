#include "skills/sk_summons.h"
#include "skills/sk_passive_stats.h"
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

static int count_owner_units(const GameState *s, int fleetId, UnitType type)
{
    int count = 0;
    for (int i = 0; i < MAX_DEPLOYED_UNITS; i++) {
        if (s->units[i].alive &&
            s->units[i].ownerFleetId == fleetId &&
            s->units[i].type == type) {
            count++;
        }
    }
    return count;
}

static void clamp_to_map(Vec2 *p, float r)
{
    if (p->x < r) p->x = r;
    if (p->x > MAP_W - r) p->x = MAP_W - r;
    if (p->y < r) p->y = r;
    if (p->y > MAP_H - r) p->y = MAP_H - r;
}

/* =========================================================================
 * 技能 4：军团 —— 释放小型 AI 护卫舰，自动攻击最近敌人并具备自主躲避能力，
 *                 在被摧毁前永远不会消失。
 * ========================================================================= */
int sk04_cast_legion(GameState *s, int fleetId)
{
    if (!s || fleetId < 0 || fleetId >= s->fleetCount) return 0;
    Fleet *caster = &s->fleets[fleetId];
    if (!caster->alive) return 0;

    int existing = count_owner_units(s, fleetId, UNIT_LEGION_DRONE);
    int spawned = 0;

    for (int k = 0; k < SK04_SPAWN_COUNT; k++) {
        if (existing + spawned >= SK04_MAX_DRONES_PER_FLEET) break;
        int idx = alloc_unit_slot(s);
        if (idx < 0) break;

        float angle = (float)k * (2.0f * 3.14159265f / (float)SK04_SPAWN_COUNT) + caster->heading;
        Vec2 spawnPos = {
            caster->pos.x + cosf(angle) * 44.0f,
            caster->pos.y + sinf(angle) * 44.0f
        };
        clamp_to_map(&spawnPos, 10.0f);

        DeployedUnit *u = &s->units[idx];
        u->id = idx;
        u->alive = 1;
        u->type = UNIT_LEGION_DRONE;
        u->ownerFleetId = fleetId;
        u->pos = spawnPos;
        u->vel = (Vec2){ 0.0f, 0.0f };
        u->anchorPos = caster->pos;
        u->attachedPlanetId = -1;
        u->hp = SK04_DRONE_HP;
        u->maxHp = SK04_DRONE_HP;
        u->radius = 9.0f;
        u->attackDps = SK04_DRONE_DPS;
        u->attackRange = SK04_DRONE_RANGE;
        u->visionRadius = 0.0f;
        u->moveSpeed = SK04_DRONE_SPEED;
        u->laserAngle = angle;
        u->isFiring = 0;
        u->laserEndPos = spawnPos;
        u->stealthed = 0;
        u->revealTimer = 0.0f;
        u->orbitAngle = angle;
        u->lifetime = -1.0f; /* 在被摧毁前不消失 */
        spawned++;
    }

    if (spawned == 0) return 0;
    core_push_event(s, EVT_SKILL_CAST, fleetId, -1, SKILL_LEGION, caster->pos);
    return 1;
}

void sk04_tick_legion_drone(GameState *s, int unitIdx, float dt)
{
    DeployedUnit *u = &s->units[unitIdx];
    if (!u->alive || u->type != UNIT_LEGION_DRONE) return;

    const Fleet *owner = (u->ownerFleetId >= 0 && u->ownerFleetId < s->fleetCount)
                         ? &s->fleets[u->ownerFleetId] : NULL;
    float atkMult = owner ? sk_calc_attack_mult(s, u->ownerFleetId) : 1.0f;

    /* 1. 寻找最近的敌对舰队或敌对单位 */
    int bestFleet = -1;
    float bestFleetDistSq = 1e18f;
    for (int i = 0; i < s->fleetCount; i++) {
        if (!core_are_hostile(s, u->ownerFleetId, i)) continue;
        float d2 = core_dist_sq(u->pos, s->fleets[i].pos);
        if (d2 < bestFleetDistSq) {
            bestFleetDistSq = d2;
            bestFleet = i;
        }
    }

    int bestUnit = -1;
    float bestUnitDistSq = bestFleetDistSq;
    for (int j = 0; j < MAX_DEPLOYED_UNITS; j++) {
        if (j == unitIdx || !s->units[j].alive) continue;
        if (!core_are_hostile(s, u->ownerFleetId, s->units[j].ownerFleetId)) continue;
        float d2 = core_dist_sq(u->pos, s->units[j].pos);
        if (d2 < bestUnitDistSq) {
            bestUnitDistSq = d2;
            bestUnit = j;
        }
    }

    Vec2 desiredVel = { 0.0f, 0.0f };
    u->isFiring = 0;

    /* 2. 追击或环绕最近敌人并开火 */
    if (bestUnit >= 0) {
        DeployedUnit *t = &s->units[bestUnit];
        float d = sqrtf(bestUnitDistSq);
        float dx = (d > 1e-4f) ? (t->pos.x - u->pos.x) / d : 1.0f;
        float dy = (d > 1e-4f) ? (t->pos.y - u->pos.y) / d : 0.0f;
        u->laserAngle = atan2f(dy, dx);

        if (d > u->attackRange * 0.78f) {
            desiredVel.x += dx * u->moveSpeed;
            desiredVel.y += dy * u->moveSpeed;
        } else {
            desiredVel.x += -dy * u->moveSpeed * 0.85f;
            desiredVel.y += dx * u->moveSpeed * 0.85f;
        }

        if (d <= u->attackRange) {
            u->isFiring = 1;
            u->laserEndPos = t->pos;
            core_apply_unit_damage(s, u->ownerFleetId, bestUnit, u->attackDps * atkMult * dt);
        }
    } else if (bestFleet >= 0) {
        const Fleet *t = &s->fleets[bestFleet];
        float d = sqrtf(bestFleetDistSq);
        float dx = (d > 1e-4f) ? (t->pos.x - u->pos.x) / d : 1.0f;
        float dy = (d > 1e-4f) ? (t->pos.y - u->pos.y) / d : 0.0f;
        u->laserAngle = atan2f(dy, dx);

        if (d > u->attackRange * 0.75f) {
            desiredVel.x += dx * u->moveSpeed;
            desiredVel.y += dy * u->moveSpeed;
        } else {
            /* 环绕拉扯，避免站桩 */
            float dir = (unitIdx % 2 == 0) ? 1.0f : -1.0f;
            desiredVel.x += (-dy * dir) * u->moveSpeed * 0.9f;
            desiredVel.y += (dx * dir) * u->moveSpeed * 0.9f;
        }

        if (d <= u->attackRange) {
            u->isFiring = 1;
            u->laserEndPos = t->pos;
            core_apply_fleet_damage(s, u->ownerFleetId, bestFleet, u->attackDps * atkMult * dt, 0);
        }
    } else if (owner && owner->alive) {
        /* 无敌军时绕母舰编队巡航 */
        u->orbitAngle += 1.5f * dt;
        Vec2 orbitTarget = {
            owner->pos.x + cosf(u->orbitAngle) * 58.0f,
            owner->pos.y + sinf(u->orbitAngle) * 58.0f
        };
        float dx = orbitTarget.x - u->pos.x;
        float dy = orbitTarget.y - u->pos.y;
        float d = sqrtf(dx * dx + dy * dy);
        if (d > 6.0f) {
            desiredVel.x = (dx / d) * u->moveSpeed;
            desiredVel.y = (dy / d) * u->moveSpeed;
            u->laserAngle = atan2f(dy, dx);
        }
    }

    /* 3. 自主躲避逻辑：侦测敌方正在瞄准自身的激光束与过近敌舰，叠加横向规避推力 */
    Vec2 evade = { 0.0f, 0.0f };
    for (int i = 0; i < s->fleetCount; i++) {
        if (!core_are_hostile(s, u->ownerFleetId, i)) continue;
        const Fleet *enemy = &s->fleets[i];
        float ex = u->pos.x - enemy->pos.x;
        float ey = u->pos.y - enemy->pos.y;
        float ed = sqrtf(ex * ex + ey * ey);

        if (ed > 1e-4f && ed < 300.0f) {
            /* 敌方激光束指向该小飞船附近时横向闪烁规避 */
            if (enemy->laserFiring) {
                float lx = cosf(enemy->laserAngle);
                float ly = sinf(enemy->laserAngle);
                float proj = ex * lx + ey * ly;
                if (proj > 0.0f && proj < enemy->baseLaserRange + 60.0f) {
                    float cross = ex * ly - ey * lx; /* 符号决定往左侧还是右侧横移 */
                    if (fabsf(cross) < 42.0f) {
                        float sign = (cross >= 0.0f) ? 1.0f : -1.0f;
                        evade.x += (-ly * sign) * u->moveSpeed * 1.45f;
                        evade.y += (lx * sign) * u->moveSpeed * 1.45f;
                    }
                }
            }
            /* 距离敌舰太近时自动拉开安全距 */
            if (ed < 85.0f) {
                evade.x += (ex / ed) * u->moveSpeed * 1.15f;
                evade.y += (ey / ed) * u->moveSpeed * 1.15f;
            }
        }
    }

    desiredVel.x += evade.x;
    desiredVel.y += evade.y;

    float vLen = sqrtf(desiredVel.x * desiredVel.x + desiredVel.y * desiredVel.y);
    if (vLen > u->moveSpeed) {
        desiredVel.x = (desiredVel.x / vLen) * u->moveSpeed;
        desiredVel.y = (desiredVel.y / vLen) * u->moveSpeed;
    }

    u->vel = desiredVel;
    u->pos.x += u->vel.x * dt;
    u->pos.y += u->vel.y * dt;
    clamp_to_map(&u->pos, u->radius);
}

/* =========================================================================
 * 技能 11：幻影 —— 在指定位置生成自身幻影：自主移动、低伤害攻击、提供视野、可被摧毁
 * ========================================================================= */
int sk11_cast_phantom(GameState *s, int fleetId, Vec2 targetPos)
{
    if (!s || fleetId < 0 || fleetId >= s->fleetCount) return 0;
    Fleet *caster = &s->fleets[fleetId];
    if (!caster->alive) return 0;

    int idx = alloc_unit_slot(s);
    if (idx < 0) return 0;

    float dx = targetPos.x - caster->pos.x;
    float dy = targetPos.y - caster->pos.y;
    float dist = sqrtf(dx * dx + dy * dy);
    Vec2 deployPos = targetPos;
    if (dist > SK11_CAST_RANGE && dist > 1e-4f) {
        deployPos.x = caster->pos.x + (dx / dist) * SK11_CAST_RANGE;
        deployPos.y = caster->pos.y + (dy / dist) * SK11_CAST_RANGE;
    }
    clamp_to_map(&deployPos, FLEET_RADIUS);

    DeployedUnit *u = &s->units[idx];
    u->id = idx;
    u->alive = 1;
    u->type = UNIT_PHANTOM;
    u->ownerFleetId = fleetId;
    u->pos = deployPos;
    u->vel = (Vec2){ 0.0f, 0.0f };
    u->anchorPos = deployPos;
    u->attachedPlanetId = -1;
    u->hp = SK11_HP;
    u->maxHp = SK11_HP;
    u->radius = FLEET_RADIUS; /* 与真实舰队外形大小一致以混淆对手 */
    u->attackDps = caster->baseLaserDps * SK11_DPS_RATIO;
    u->attackRange = SK11_RANGE;
    u->visionRadius = SK11_VISION_RADIUS;
    u->moveSpeed = SK11_SPEED;
    u->laserAngle = caster->laserAngle;
    u->isFiring = 0;
    u->laserEndPos = deployPos;
    u->stealthed = 0;
    u->revealTimer = 0.0f;
    u->orbitAngle = 0.0f;
    u->lifetime = SK11_LIFETIME;

    core_push_event(s, EVT_SKILL_CAST, fleetId, -1, SKILL_PHANTOM, deployPos);
    return 1;
}

void sk11_tick_phantom(GameState *s, int unitIdx, float dt)
{
    DeployedUnit *u = &s->units[unitIdx];
    if (!u->alive || u->type != UNIT_PHANTOM) return;

    /* 1. 幻影在锚点附近做自主巡逻移动 */
    u->orbitAngle += 0.95f * dt;
    Vec2 patrolTarget = {
        u->anchorPos.x + cosf(u->orbitAngle) * (SK11_ROAM_RADIUS * 0.55f),
        u->anchorPos.y + sinf(u->orbitAngle * 1.3f) * (SK11_ROAM_RADIUS * 0.55f)
    };
    clamp_to_map(&patrolTarget, u->radius);

    float px = patrolTarget.x - u->pos.x;
    float py = patrolTarget.y - u->pos.y;
    float pd = sqrtf(px * px + py * py);
    if (pd > 4.0f) {
        u->vel.x = (px / pd) * u->moveSpeed;
        u->vel.y = (py / pd) * u->moveSpeed;
        u->pos.x += u->vel.x * dt;
        u->pos.y += u->vel.y * dt;
        clamp_to_map(&u->pos, u->radius);
    }

    /* 2. 自动攻击靠近的敌对舰队（伤害较低） */
    u->isFiring = 0;
    int bestEnemy = -1;
    float bestDistSq = u->attackRange * u->attackRange;
    for (int i = 0; i < s->fleetCount; i++) {
        if (!core_are_hostile(s, u->ownerFleetId, i)) continue;
        float d2 = core_dist_sq(u->pos, s->fleets[i].pos);
        if (d2 <= bestDistSq) {
            bestDistSq = d2;
            bestEnemy = i;
        }
    }

    if (bestEnemy >= 0) {
        const Fleet *enemy = &s->fleets[bestEnemy];
        u->laserAngle = atan2f(enemy->pos.y - u->pos.y, enemy->pos.x - u->pos.x);
        u->isFiring = 1;
        u->laserEndPos = enemy->pos;
        core_apply_fleet_damage(s, u->ownerFleetId, bestEnemy, u->attackDps * dt, 0);
    } else {
        u->laserAngle = atan2f(u->vel.y, u->vel.x);
    }
}

/* =========================================================================
 * 技能 13：星球隐形炮台 —— 部署于指定星球上，对常规视野保持隐藏，
 *                         当敌军靠近星球并试图拾取资源时触发强力伏击！
 * ========================================================================= */
int sk13_cast_planet_turret(GameState *s, int fleetId, Vec2 targetPos)
{
    if (!s || fleetId < 0 || fleetId >= s->fleetCount) return 0;
    Fleet *caster = &s->fleets[fleetId];
    if (!caster->alive) return 0;

    /* 查找最靠近 targetPos 且在部署距离内的星球 */
    int bestPlanet = -1;
    float bestDistSq = 1e18f;
    for (int p = 0; p < s->planetCount; p++) {
        float d2ToTarget = core_dist_sq(targetPos, s->planets[p].pos);
        float d2FromCaster = core_dist_sq(caster->pos, s->planets[p].pos);
        float maxDeployDist = SK13_DEPLOY_RANGE + s->planets[p].radius;
        if (d2FromCaster <= maxDeployDist * maxDeployDist && d2ToTarget < bestDistSq) {
            bestDistSq = d2ToTarget;
            bestPlanet = p;
        }
    }
    if (bestPlanet < 0) return 0;

    Planet *pl = &s->planets[bestPlanet];
    int idx = -1;
    if (pl->turretUnitId >= 0 && pl->turretUnitId < MAX_DEPLOYED_UNITS &&
        s->units[pl->turretUnitId].alive) {
        if (s->units[pl->turretUnitId].ownerFleetId == fleetId) {
            /* 己方已有炮台则刷新修复 */
            idx = pl->turretUnitId;
        } else {
            /* 已被敌方炮台占据的星球不可直接覆盖（需先摧毁） */
            return 0;
        }
    } else {
        idx = alloc_unit_slot(s);
    }
    if (idx < 0) return 0;

    DeployedUnit *u = &s->units[idx];
    u->id = idx;
    u->alive = 1;
    u->type = UNIT_PLANET_TURRET;
    u->ownerFleetId = fleetId;
    u->pos = pl->pos;
    u->vel = (Vec2){ 0.0f, 0.0f };
    u->anchorPos = pl->pos;
    u->attachedPlanetId = bestPlanet;
    u->hp = SK13_HP;
    u->maxHp = SK13_HP;
    u->radius = 15.0f;
    u->attackDps = SK13_AMBUSH_DPS;
    u->attackRange = pl->radius + 145.0f;
    u->visionRadius = 0.0f;
    u->moveSpeed = 0.0f;
    u->laserAngle = 0.0f;
    u->isFiring = 0;
    u->laserEndPos = pl->pos;
    u->stealthed = 1;     /* 对一般视野保持隐藏 */
    u->revealTimer = 0.0f;
    u->orbitAngle = 0.0f;
    u->lifetime = -1.0f;

    pl->turretUnitId = idx;
    core_push_event(s, EVT_SKILL_CAST, fleetId, bestPlanet, SKILL_PLANET_TURRET, pl->pos);
    return 1;
}

void sk13_notify_resource_attempt(GameState *s, int fleetId, Vec2 resPos)
{
    if (!s || fleetId < 0 || fleetId >= s->fleetCount) return;
    Fleet *f = &s->fleets[fleetId];
    if (!f->alive) return;

    float triggerD = FLEET_RADIUS + RESOURCE_RADIUS + 48.0f;
    if (core_dist_sq(f->pos, resPos) <= triggerD * triggerD) {
        f->tryingToCollectTimer = 0.65f;
    }
}

void sk13_tick_planet_turret(GameState *s, int unitIdx, float dt)
{
    DeployedUnit *u = &s->units[unitIdx];
    if (!u->alive || u->type != UNIT_PLANET_TURRET) return;

    if (u->revealTimer > 0.0f) {
        u->revealTimer -= dt;
        if (u->revealTimer < 0.0f) u->revealTimer = 0.0f;
    }

    int pid = u->attachedPlanetId;
    if (pid < 0 || pid >= s->planetCount) return;
    const Planet *pl = &s->planets[pid];

    u->isFiring = 0;
    int ambushTarget = -1;
    float bestDistSq = u->attackRange * u->attackRange;

    for (int i = 0; i < s->fleetCount; i++) {
        if (!core_are_hostile(s, u->ownerFleetId, i)) continue;
        const Fleet *enemy = &s->fleets[i];
        float d2 = core_dist_sq(pl->pos, enemy->pos);
        if (d2 > bestDistSq) continue;

        /* 触发条件：敌军靠近该星球且（正在试图拾取资源 或 已贴近该星球附近存活资源） */
        int attemptingResource = (enemy->tryingToCollectTimer > 0.0f);
        if (!attemptingResource) {
            for (int r = 0; r < MAX_RESOURCES; r++) {
                if (!s->resources[r].alive) continue;
                if (s->resources[r].planetId != pid) continue;
                float pickupProximity = FLEET_RADIUS + RESOURCE_RADIUS + 48.0f;
                if (core_dist_sq(enemy->pos, s->resources[r].pos) <= pickupProximity * pickupProximity) {
                    attemptingResource = 1;
                    break;
                }
            }
        }

        if (attemptingResource) {
            bestDistSq = d2;
            ambushTarget = i;
        }
    }

    if (ambushTarget >= 0) {
        const Fleet *target = &s->fleets[ambushTarget];
        int wasHidden = (u->revealTimer <= 0.0f);
        u->revealTimer = SK13_REVEAL_DURATION; /* 伏击开火后短暂显形，可被玩家反击摧毁 */
        u->laserAngle = atan2f(target->pos.y - u->pos.y, target->pos.x - u->pos.x);
        u->isFiring = 1;
        u->laserEndPos = target->pos;

        if (wasHidden) {
            core_push_event(s, EVT_TURRET_AMBUSH, u->ownerFleetId, ambushTarget, SKILL_PLANET_TURRET, pl->pos);
        }
        core_apply_fleet_damage(s, u->ownerFleetId, ambushTarget, u->attackDps * dt, 0);
    }
}
