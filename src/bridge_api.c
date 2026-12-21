#include "bridge_api.h"
#include "core.h"
#include "bot.h"
#include "combat.h"
#include "vision.h"
#include "skill.h"
#include "alliance.h"
#include "skills/skill_registry.h"
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#ifdef AI_SANDBOX_PREVIEW
/* 若成员 3 尚未完成 skill_init_resources，沙盒预览模式自动补全测试资源 */
static void ensure_preview_resources(GameState *s)
{
    if (!s || s->planetCount <= 0) return;
    int anyAlive = 0;
    for (int r = 0; r < MAX_RESOURCES; r++) {
        if (s->resources[r].alive) { anyAlive = 1; break; }
    }
    if (anyAlive) return;

    for (int r = 0; r < MAX_RESOURCES; r++) {
        Resource *res = &s->resources[r];
        res->id = r;
        res->alive = 1;
        res->grant = (SkillType)((r % 18) + 1);
        int pid = r % s->planetCount;
        res->planetId = pid;
        const Planet *pl = &s->planets[pid];
        float ang = core_rand_range(0.0f, 6.2831853f);
        float offset = pl->radius + core_rand_range(26.0f, 58.0f);
        res->pos.x = pl->pos.x + cosf(ang) * offset;
        res->pos.y = pl->pos.y + sinf(ang) * offset;
        if (res->pos.x < 40.0f) res->pos.x = 40.0f;
        if (res->pos.x > MAP_W - 40.0f) res->pos.x = MAP_W - 40.0f;
        if (res->pos.y < 40.0f) res->pos.y = 40.0f;
        if (res->pos.y > MAP_H - 40.0f) res->pos.y = MAP_H - 40.0f;
    }
}

/* 仅当通过 build.bat demo 编译“沙盒预览模式”时启用，
 * 用于在四位组员尚未写完各自 .c 模块前预先体验画面、键鼠旋转激光与 18 项技能。
 * 正式默认编译 (build.bat) 完全不会编入此块代码，100% 运行组员自己的 .c 文件！ */
static void sandbox_preview_step(GameState *s, Command *cmds, int cmdCount, float dt)
{
    if (!s || s->phase == PHASE_END) return;
    if (dt <= 0.0f) dt = 1.0f / 60.0f;
    if (dt > 0.1f) dt = 0.1f;

    s->frame++;
    s->elapsedTime += dt;
    if (s->eventCount > MAX_EVENTS - 24) {
        int keep = 32;
        memmove(&s->events[0], &s->events[s->eventCount - keep], (size_t)keep * sizeof(Event));
        s->eventCount = keep;
    }
    int eventBaseline = s->eventCount;

    sk18_apply_command_hijack(s, cmds, cmdCount);

    /* 预览用简易移动 + 固定角速度旋转激光 + 射线命中 */
    for (int cIdx = 0; cIdx < cmdCount; cIdx++) {
        const Command *c = &cmds[cIdx];
        if (c->fleetId < 0 || c->fleetId >= s->fleetCount) continue;
        Fleet *f = &s->fleets[c->fleetId];
        if (!f->alive) continue;

        float mLen = sqrtf(c->moveDir.x * c->moveDir.x + c->moveDir.y * c->moveDir.y);
        float speed = f->baseMoveSpeed * sk_calc_move_speed_mult(s, f->id);
        if (mLen > 1e-4f) {
            float nx = c->moveDir.x / mLen;
            float ny = c->moveDir.y / mLen;
            f->vel.x = nx * speed;
            f->vel.y = ny * speed;
            f->pos.x += f->vel.x * dt;
            f->pos.y += f->vel.y * dt;
            f->heading = atan2f(ny, nx);
        } else {
            f->vel.x = 0.0f;
            f->vel.y = 0.0f;
        }
        if (f->pos.x < FLEET_RADIUS) f->pos.x = FLEET_RADIUS;
        if (f->pos.x > MAP_W - FLEET_RADIUS) f->pos.x = MAP_W - FLEET_RADIUS;
        if (f->pos.y < FLEET_RADIUS) f->pos.y = FLEET_RADIUS;
        if (f->pos.y > MAP_H - FLEET_RADIUS) f->pos.y = MAP_H - FLEET_RADIUS;

        for (int p = 0; p < s->planetCount; p++) {
            float pdx = f->pos.x - s->planets[p].pos.x;
            float pdy = f->pos.y - s->planets[p].pos.y;
            float pd = sqrtf(pdx * pdx + pdy * pdy);
            float minD = s->planets[p].radius + FLEET_RADIUS;
            if (pd < minD && pd > 1e-4f) {
                f->pos.x = s->planets[p].pos.x + (pdx / pd) * minD;
                f->pos.y = s->planets[p].pos.y + (pdy / pd) * minD;
            }
        }

        /* 固定角速度旋转激光 */
        f->targetLaserAngle = atan2f(c->aimWorldPos.y - f->pos.y, c->aimWorldPos.x - f->pos.x);
        float diff = core_shortest_angle_diff(f->laserAngle, f->targetLaserAngle);
        float maxStep = LASER_ANGULAR_SPEED * dt;
        if (fabsf(diff) <= maxStep) f->laserAngle = f->targetLaserAngle;
        else f->laserAngle += (diff > 0.0f ? maxStep : -maxStep);

        float maxRange = f->baseLaserRange + sk_calc_extra_range(f);
        f->laserFiring = c->firingLaser ? 1 : 0;
        f->laserCurrentLength = maxRange;
        f->laserHitFleetId = -1;
        f->laserHitUnitId = -1;

        if (f->laserFiring) {
            float lx = cosf(f->laserAngle);
            float ly = sinf(f->laserAngle);
            float bestT = maxRange;
            for (int e = 0; e < s->fleetCount; e++) {
                if (!core_are_hostile(s, f->id, e)) continue;
                float ex = s->fleets[e].pos.x - f->pos.x;
                float ey = s->fleets[e].pos.y - f->pos.y;
                float proj = ex * lx + ey * ly;
                if (proj < 0.0f || proj > bestT) continue;
                float perpSq = (ex * ex + ey * ey) - proj * proj;
                float hitR = FLEET_RADIUS + LASER_HALF_WIDTH;
                if (perpSq <= hitR * hitR) {
                    bestT = proj;
                    f->laserHitFleetId = e;
                    f->laserHitUnitId = -1;
                }
            }
            for (int u = 0; u < MAX_DEPLOYED_UNITS; u++) {
                const DeployedUnit *du = &s->units[u];
                if (!du->alive || !core_are_hostile(s, f->id, du->ownerFleetId)) continue;
                float ex = du->pos.x - f->pos.x;
                float ey = du->pos.y - f->pos.y;
                float proj = ex * lx + ey * ly;
                if (proj < 0.0f || proj > bestT) continue;
                float perpSq = (ex * ex + ey * ey) - proj * proj;
                float hitR = du->radius + LASER_HALF_WIDTH;
                if (perpSq <= hitR * hitR) {
                    bestT = proj;
                    f->laserHitFleetId = -1;
                    f->laserHitUnitId = u;
                }
            }
            f->laserCurrentLength = bestT;
            float dmg = f->baseLaserDps * sk_calc_attack_mult(s, f->id) * dt;
            if (f->laserHitFleetId >= 0) {
                core_apply_fleet_damage(s, f->id, f->laserHitFleetId, dmg, 0);
            } else if (f->laserHitUnitId >= 0) {
                core_apply_unit_damage(s, f->id, f->laserHitUnitId, dmg);
            }
        }

        if (c->castSlot >= 0) {
            skill_catalog_cast(s, c->fleetId, c->castSlot, c->skillTargetPos, c->skillTargetFleetId);
        }
    }

    skill_catalog_tick(s, dt);

    /* 预览用迷雾刷新（含资源分布迷雾过滤） */
    for (int i = 0; i < s->fleetCount; i++) {
        for (int j = 0; j < s->fleetCount; j++) s->visible[i][j] = 0;
        for (int u = 0; u < MAX_DEPLOYED_UNITS; u++) s->unitVisible[i][u] = 0;
        for (int r = 0; r < MAX_RESOURCES; r++) s->resourceVisible[i][r] = 0;
        if (!s->fleets[i].alive) continue;
        float vr = s->fleets[i].baseVision + sk_calc_extra_vision(&s->fleets[i]);
        for (int j = 0; j < s->fleetCount; j++) {
            if (!s->fleets[j].alive) continue;
            if (i == j || s->fleets[j].combatRevealTimer > 0.0f ||
                core_dist_sq(s->fleets[i].pos, s->fleets[j].pos) <= vr * vr ||
                sk_unit_grants_vision_to_point(s, i, s->fleets[j].pos)) {
                s->visible[i][j] = 1;
            }
        }
        for (int u = 0; u < MAX_DEPLOYED_UNITS; u++) {
            const DeployedUnit *du = &s->units[u];
            if (!du->alive) continue;
            if (du->ownerFleetId == i) { s->unitVisible[i][u] = 1; continue; }
            if (du->stealthed && du->revealTimer <= 0.0f) continue;
            if (core_dist_sq(s->fleets[i].pos, du->pos) <= vr * vr ||
                sk_unit_grants_vision_to_point(s, i, du->pos)) {
                s->unitVisible[i][u] = 1;
            }
        }
        for (int r = 0; r < MAX_RESOURCES; r++) {
            const Resource *res = &s->resources[r];
            if (!res->alive) continue;
            if (core_dist_sq(s->fleets[i].pos, res->pos) <= vr * vr ||
                sk_unit_grants_vision_to_point(s, i, res->pos)) {
                s->resourceVisible[i][r] = 1;
            }
        }
    }
    sk12_update_radar_blips(s);

    /* 预览用资源拾取 */
    for (int r = 0; r < MAX_RESOURCES; r++) {
        if (!s->resources[r].alive) continue;
        for (int i = 0; i < s->fleetCount; i++) {
            if (!s->fleets[i].alive) continue;
            sk13_notify_resource_attempt(s, i, s->resources[r].pos);
            float pickR = FLEET_RADIUS + RESOURCE_RADIUS;
            if (core_dist_sq(s->fleets[i].pos, s->resources[r].pos) <= pickR * pickR) {
                skill_grant(s, i, s->resources[r].grant);
                core_push_event(s, EVT_PICKUP, i, r, s->resources[r].grant, s->resources[r].pos);
                s->resources[r].alive = 0;
                break;
            }
        }
    }

    for (int e = eventBaseline; e < s->eventCount; e++) {
        if (s->events[e].type == EVT_DEATH && s->events[e].actorId >= 0) {
            s->fleets[s->events[e].actorId].kills++;
        }
    }

    int aliveCount = 0, lastAlive = -1;
    for (int i = 0; i < s->fleetCount; i++) {
        if (s->fleets[i].alive) { aliveCount++; lastAlive = i; }
    }
    if (aliveCount <= 1) {
        s->phase = PHASE_END;
        s->winnerFleetId = (aliveCount == 1) ? lastAlive : -1;
    }
}
#endif

GameState *empire_create(unsigned int seed)
{
    GameState *s = (GameState *)malloc(sizeof(GameState));
    if (!s) return NULL;
    combat_reset_config();
    combat_load_config("empire_config.txt");
    state_init(s, seed);
#ifdef AI_SANDBOX_PREVIEW
    ensure_preview_resources(s);
#endif
    return s;
}

void empire_destroy(GameState *s)
{
    free(s);
}

void empire_reset(GameState *s, unsigned int seed)
{
    if (!s) return;
    combat_reset_config();
    combat_load_config("empire_config.txt");
    state_init(s, seed);
#ifdef AI_SANDBOX_PREVIEW
    ensure_preview_resources(s);
#endif
}

/* Every lesson starts from the same local coordinates. Keep normal combat,
 * fog, pickups, skill costs and alliance resolution, but park the AI ships. */
void empire_train(GameState *s, int lesson)
{
    if (!s || lesson < 1 || lesson > 27) return;
    state_init(s, 40);
    s->lesson = lesson;
    s->fleetCount = 3;
    s->starSystemCount = 1;
    s->systems[0].center = (Vec2){2400,1800};
    snprintf(s->systems[0].name, sizeof(s->systems[0].name), "舰队训练区");
    s->planetCount = 1;
    s->planets[0].pos = (Vec2){2200,1720};
    s->planets[0].radius = 79;
    snprintf(s->planets[0].name, sizeof(s->planets[0].name), "训练星");
    memset(s->resources, 0, sizeof s->resources);
    s->resourceRespawnTimer = 1e8f;
    Fleet *pilot = &s->fleets[0], *target = &s->fleets[1], *reserve = &s->fleets[2];
    pilot->pos = (Vec2){2400,1800};
    pilot->laserAngle = pilot->heading = 0;
    target->pos = (Vec2){2570,1800};
    reserve->pos = (Vec2){2790,1800};
    snprintf(target->name, sizeof(target->name), "靶舰");
    snprintf(reserve->name, sizeof(reserve->name), "预备舰");
    if (lesson == 23) target->pos.x = 2760;
    if (lesson == 26) skill_grant(s, 1, SKILL_PERSONAL_SHIELD);
    if (lesson == 27) {
        reserve->pos = (Vec2){2280,1885};
        target->hp = reserve->hp = 36;
        skill_grant(s, 1, SKILL_RING_BURST);
        alliance_join(s, 0, 2);
    }
    if (lesson <= 20) {
        SkillType t = (SkillType)lesson;
        if (skill_get_meta(t)->isPassive) {
            if (t == SKILL_HEAL) pilot->hp = 220;
            s->resources[0] = (Resource){.id=0, .alive=1, .planetId=0,
                                         .pos={2500,1800}, .grant=t};
        } else {
            skill_grant(s, 0, t);
        }
    }
    vision_update(s);
    s->eventCount = 0;
}

void empire_step(
    GameState *s,
    float moveX, float moveY,
    float aimX, float aimY,
    int firingLaser,
    int castSlot,
    float skillX, float skillY,
    int skillTargetId,
    int allyTargetId,
    float dt)
{
    if (!s) return;

    Command cmds[MAX_FLEETS];
    if (!s->lesson) {
        bot_generate_commands(s, cmds, MAX_FLEETS, dt);
    } else {
        for (int i = 0; i < s->fleetCount; i++) {
            cmds[i] = (Command){.fleetId=i, .aimWorldPos=s->fleets[i].pos,
                .castSlot=-1, .requestAllyFleetId=-1, .skillTargetFleetId=-1};
        }
        if (s->lesson != 26) allyTargetId = -1;
    }

    /* 0 号玩家舰队由前端键鼠控制覆盖 */
    cmds[0].fleetId = 0;
    cmds[0].moveDir = (Vec2){ moveX, moveY };
    cmds[0].aimWorldPos = (Vec2){ aimX, aimY };
    cmds[0].firingLaser = firingLaser ? 1 : 0;
    cmds[0].castSlot = castSlot;
    cmds[0].skillTargetPos = (Vec2){ skillX, skillY };
    cmds[0].skillTargetFleetId = skillTargetId;
    cmds[0].requestAllyFleetId = allyTargetId;

    GamePhase prevPhase = s->phase;
#ifdef AI_SANDBOX_PREVIEW
    sandbox_preview_step(s, cmds, s->fleetCount, dt);
#else
    state_update(s, cmds, s->fleetCount, dt);
#endif
    if (prevPhase != PHASE_END && s->phase == PHASE_END && !s->lesson) {
        combat_export_report(s, "empire_battle_report.txt");
    }
}

void empire_debug_grant_skill(GameState *s, int fleetId, int skillType)
{
    if (!s || fleetId < 0 || fleetId >= s->fleetCount) return;
    if (skillType <= SKILL_NONE || skillType >= SKILL_COUNT) return;
    skill_grant(s, fleetId, (SkillType)skillType);
    core_push_event(s, EVT_PICKUP, fleetId, -1, (SkillType)skillType, s->fleets[fleetId].pos);
}

void empire_debug_set_alliance(GameState *s, int fleetA, int fleetB)
{
    if (!s) return;
    alliance_join(s, fleetA, fleetB);
}

int empire_is_demo_mode(void)
{
#ifdef AI_SANDBOX_PREVIEW
    return 1;
#else
    return 0;
#endif
}

#define APPEND_JSON(...) do { \
    int w = snprintf(outBuf + pos, (size_t)(maxLen - pos), __VA_ARGS__); \
    if (w < 0 || pos + w >= maxLen) { return pos; } \
    pos += w; \
} while (0)

int empire_export_json(const GameState *s, int viewerFleetId, int godView, char *outBuf, int maxLen)
{
    if (!s || !outBuf || maxLen <= 64) return 0;
    if (viewerFleetId < 0 || viewerFleetId >= s->fleetCount) viewerFleetId = 0;

    if (!s->fleets[viewerFleetId].alive) godView = 1;
    int pos = 0;
    APPEND_JSON("{\"frame\":%u,\"time\":%.4f,\"phase\":%d,\"phaseName\":\"%s\",\"winner\":%d,\"demoMode\":%d,",
                s->frame, s->elapsedTime, (int)s->phase, phase_name(s->phase), s->winnerFleetId, empire_is_demo_mode());

    APPEND_JSON("\"lesson\":%d,", s->lesson);
    APPEND_JSON("\"mapW\":%.1f,\"mapH\":%.1f,", MAP_W, MAP_H);

    /* 只传本舰的获得记录。初始快照也包含联调菜单需要的全表。 */
    APPEND_JSON("\"skills\":[");
    int emitted = 0;
    for (int t = 1; t < SKILL_COUNT; t++) {
        unsigned n = s->fleets[viewerFleetId].grants[t];
        if (s->frame && !n) continue;
        const SkillMeta *m = skill_get_meta((SkillType)t);
        APPEND_JSON("%s{\"id\":%d,\"name\":\"%s\",\"desc\":\"%s\",\"count\":%u}",
                    emitted ? "," : "", t, m->nameZh, m->description, n);
        emitted++;
    }
    APPEND_JSON("],");

    /* 1. 星系 */
    APPEND_JSON("\"systems\":[");
    for (int i = 0; i < s->starSystemCount; i++) {
        const StarSystem *sys = &s->systems[i];
        APPEND_JSON("%s{\"id\":%d,\"name\":\"%s\",\"x\":%.1f,\"y\":%.1f,\"r\":%.1f,\"color\":%d}",
                    (i > 0 ? "," : ""), sys->id, sys->name, sys->center.x, sys->center.y, sys->territoryRadius, sys->colorHex);
    }

    /* 2. 星球 */
    APPEND_JSON("],\"planets\":[");
    for (int i = 0; i < s->planetCount; i++) {
        const Planet *pl = &s->planets[i];
        APPEND_JSON("%s{\"id\":%d,\"sys\":%d,\"name\":\"%s\",\"x\":%.1f,\"y\":%.1f,\"r\":%.1f}",
                    (i > 0 ? "," : ""), pl->id, pl->systemId, pl->name, pl->pos.x, pl->pos.y, pl->radius);
    }

    /* 3. 资源（受战争迷雾遮蔽：仅输出当前可见视野内的存活资源，迷雾外不可见） */
    APPEND_JSON("],\"resources\":[");
    int first = 1;
    for (int i = 0; i < MAX_RESOURCES; i++) {
        const Resource *res = &s->resources[i];
        if (!res->alive) continue;
        int rVis = godView || s->resourceVisible[viewerFleetId][i] || vision_is_point_visible(s, viewerFleetId, res->pos);
        if (!rVis) continue;
        const SkillMeta *meta = skill_get_meta(res->grant);
        APPEND_JSON("%s{\"id\":%d,\"x\":%.1f,\"y\":%.1f,\"skill\":%d,\"name\":\"%s\",\"passive\":%d}",
                    (first ? "" : ","), res->id, res->pos.x, res->pos.y, (int)res->grant, meta->nameZh, meta->isPassive);
        first = 0;
    }

    /* 4. 舰队（按战争迷雾过滤） */
    APPEND_JSON("],\"fleets\":[");
    first = 1;
    for (int i = 0; i < s->fleetCount; i++) {
        const Fleet *f = &s->fleets[i];
        int isSelf = (i == viewerFleetId);
        int isAlly = alliance_is_allied(s, viewerFleetId, i);
        int vis = godView || isSelf || isAlly || vision_is_visible(s, viewerFleetId, i);
        if (!vis && !f->alive) continue;
        if (!vis) continue;

        float effVision = f->baseVision + skill_get_extra_vision(s, i);
        float effRange  = f->baseLaserRange + skill_get_extra_range(s, i);
        float effDef    = f->baseDefense + skill_get_extra_defense(s, i);
        float effSpd    = f->baseMoveSpeed * skill_get_move_speed_mult(s, i);
        float effAtk    = skill_get_attack_mult(s, i);
#ifdef AI_SANDBOX_PREVIEW
        effVision = f->baseVision + sk_calc_extra_vision(f);
        effRange  = f->baseLaserRange + sk_calc_extra_range(f);
        effDef    = f->baseDefense + sk_calc_extra_defense(f);
        effSpd    = f->baseMoveSpeed * sk_calc_move_speed_mult(s, i);
        effAtk    = sk_calc_attack_mult(s, i);
#endif

        APPEND_JSON("%s{\"id\":%d,\"name\":\"%s\",\"alive\":%d,\"isPlayer\":%d,\"ally\":%d,"
                    "\"hp\":%.1f,\"maxHp\":%.1f,\"energy\":%.1f,\"maxEnergy\":%.1f,\"overheated\":%d,"
                    "\"x\":%.1f,\"y\":%.1f,\"heading\":%.3f,"
                    "\"laserAngle\":%.3f,\"targetAngle\":%.3f,\"firing\":%d,\"laserLen\":%.1f,"
                    "\"vision\":%.1f,\"range\":%.1f,\"def\":%.1f,\"spd\":%.1f,\"atkMult\":%.2f,"
                    "\"shield\":%.2f,\"jamming\":%.2f,\"radar\":%.2f,\"invaded\":%.2f,"
                    "\"chanInv\":%d,\"chanT\":%.2f,\"kills\":%d",
                    (first ? "" : ","), f->id, f->name, f->alive, f->isPlayer, f->allianceId,
                    f->hp, f->maxHp, f->laserEnergy, f->laserMaxEnergy, f->laserOverheated,
                    f->pos.x, f->pos.y, f->heading,
                    f->laserAngle, f->targetLaserAngle, f->laserFiring, f->laserCurrentLength,
                    effVision, effRange, effDef, effSpd, effAtk,
                    f->personalShieldTimer, f->jammingTimer, f->radarTimer, f->invadedTimer,
                    f->isChannelingInvasion, f->invasionChannelTimer, f->kills);

        if (isSelf || godView) {
            APPEND_JSON(",\"slots\":[");
            for (int sl = 0; sl < MAX_ACTIVE_SLOTS; sl++) {
                const ActiveSkillSlot *slot = &f->activeSlots[sl];
                const SkillMeta *meta = skill_get_meta(slot->type);
                APPEND_JSON("%s{\"owned\":%d,\"type\":%d,\"name\":\"%s\",\"cd\":%.2f,\"maxCd\":%.2f,\"chg\":%d,\"maxChg\":%d}",
                            (sl > 0 ? "," : ""), slot->owned, (int)slot->type, meta->nameZh,
                            slot->cooldown, slot->maxCooldown, slot->charges, slot->maxCharges);
            }
            APPEND_JSON("],\"passives\":[%d,%d,%d,%d,%d,%d,%d]",
                        f->passiveStacks[SKILL_PERM_SPEED],
                        f->passiveStacks[SKILL_PERM_ATK],
                        f->passiveStacks[SKILL_PERM_VISION],
                        f->passiveStacks[SKILL_PERM_RANGE],
                        f->passiveStacks[SKILL_PERM_DEFENSE],
                        f->passiveStacks[SKILL_PERM_HP],
                        f->passiveStacks[SKILL_PERM_ENERGY]);
        }
        APPEND_JSON("}");
        first = 0;
    }

    /* 5. 部署单位（军团小飞船 / 探照灯 / 幻影 / 星球隐形炮台） */
    APPEND_JSON("],\"units\":[");
    first = 1;
    for (int u = 0; u < MAX_DEPLOYED_UNITS; u++) {
        const DeployedUnit *du = &s->units[u];
        if (!du->alive) continue;
        int isOwn = (du->ownerFleetId == viewerFleetId) || alliance_is_allied(s, viewerFleetId, du->ownerFleetId);
        int vis = godView || isOwn;
        if (!vis) {
            if (du->stealthed && du->revealTimer <= 0.0f) {
                vis = 0; /* 未开火的隐形炮台对一般视野严格隐藏 */
            } else {
                vis = s->unitVisible[viewerFleetId][u] || vision_is_point_visible(s, viewerFleetId, du->pos);
            }
        }
        if (!vis) continue;

        APPEND_JSON("%s{\"id\":%d,\"type\":%d,\"owner\":%d,\"x\":%.1f,\"y\":%.1f,"
                    "\"hp\":%.1f,\"maxHp\":%.1f,\"vr\":%.1f,\"angle\":%.3f,"
                    "\"firing\":%d,\"ex\":%.1f,\"ey\":%.1f,\"stealthed\":%d}",
                    (first ? "" : ","), du->id, (int)du->type, du->ownerFleetId,
                    du->pos.x, du->pos.y, du->hp, du->maxHp, du->visionRadius,
                    du->laserAngle, du->isFiring, du->laserEndPos.x, du->laserEndPos.y,
                    (du->stealthed && du->revealTimer <= 0.0f) ? 1 : 0);
        first = 0;
    }

    /* 6. 战场特效 */
    APPEND_JSON("],\"effects\":[");
    first = 1;
    for (int fx = 0; fx < MAX_AREA_EFFECTS; fx++) {
        const AreaEffect *e = &s->effects[fx];
        if (!e->alive) continue;
        /* 技能 14 强力激光永不泄露开火者坐标，但光束视觉效果对可见区域展示 */
        int vis = godView || (e->ownerFleetId == viewerFleetId) ||
                  (e->type == FX_HEAVY_LASER) ||
                  vision_is_point_visible(s, viewerFleetId, e->pos);
        if (!vis) continue;

        APPEND_JSON("%s{\"type\":%d,\"owner\":%d,\"x\":%.1f,\"y\":%.1f,\"ex\":%.1f,\"ey\":%.1f,"
                    "\"r\":%.1f,\"t\":%.2f,\"dur\":%.2f,\"shp\":%.1f}",
                    (first ? "" : ","), (int)e->type, e->ownerFleetId,
                    e->pos.x, e->pos.y, e->endPos.x, e->endPos.y,
                    e->radius, e->timer, e->maxDuration, e->shieldHp);
        first = 0;
    }

    /* 7. 技能 12 模糊雷达点（仅输出坐标，刻意不含任何身份/类型/血量） */
    APPEND_JSON("],\"radarBlips\":[");
    int bCount = s->radarBlipCount[viewerFleetId];
    for (int b = 0; b < bCount; b++) {
        APPEND_JSON("%s{\"x\":%.1f,\"y\":%.1f}",
                    (b > 0 ? "," : ""), s->radarBlips[viewerFleetId][b].pos.x, s->radarBlips[viewerFleetId][b].pos.y);
    }

    /* 8. 最近事件日志（最多返回最后 10 条） */
    APPEND_JSON("],\"events\":[");
    int startEv = (s->eventCount > 10) ? (s->eventCount - 10) : 0;
    first = 1;
    for (int ev = startEv; ev < s->eventCount; ev++) {
        const Event *e = &s->events[ev];
        const SkillMeta *meta = skill_get_meta(e->skill);
        APPEND_JSON("%s{\"type\":%d,\"actor\":%d,\"target\":%d,\"skill\":%d,\"skillName\":\"%s\"}",
                    (first ? "" : ","), (int)e->type, e->actorId, e->targetId, (int)e->skill, meta->nameZh);
        first = 0;
    }

    APPEND_JSON("]}");
    return pos;
}
