#include "combat.h"
#include "core.h"
#include "skill.h"
#include <math.h>
#include <stddef.h>
#include <stdio.h>
#include <string.h>

/* ==================== 1. 模块私有配置 ==================== */

static float g_laserAngularSpeed = LASER_ANGULAR_SPEED;
static float g_laserHalfWidth    = LASER_HALF_WIDTH;
static float g_dpsScale          = 1.0f;

/* ==================== 2. 向量基础运算 ==================== */

static float vec_length(float dx, float dy)
{
    return sqrtf(dx * dx + dy * dy);
}

static int normalize_dir(float dx, float dy, float *outNx, float *outNy)
{
    if (outNx == NULL || outNy == NULL) {
        return 0;
    }

    float len = vec_length(dx, dy);
    if (len < 1e-4f) {
        *outNx = 0.0f;
        *outNy = 0.0f;
        return 0;
    }

    *outNx = dx / len;
    *outNy = dy / len;
    return 1;
}

/* ==================== 3. 边界钳制与星球碰撞 ==================== */

static void clamp_map_bounds(Fleet *f)
{
    if (f == NULL) return;

    if (f->pos.x < FLEET_RADIUS) {
        f->pos.x = FLEET_RADIUS;
    } else if (f->pos.x > MAP_W - FLEET_RADIUS) {
        f->pos.x = MAP_W - FLEET_RADIUS;
    }

    if (f->pos.y < FLEET_RADIUS) {
        f->pos.y = FLEET_RADIUS;
    } else if (f->pos.y > MAP_H - FLEET_RADIUS) {
        f->pos.y = MAP_H - FLEET_RADIUS;
    }
}

static void resolve_planet_collision(const GameState *s, Fleet *f)
{
    if (s == NULL || f == NULL) return;

    for (int p = 0; p < s->planetCount; p++) {
        const Planet *pl = &s->planets[p];
        float dx = f->pos.x - pl->pos.x;
        float dy = f->pos.y - pl->pos.y;
        float dist = vec_length(dx, dy);
        float minDist = pl->radius + FLEET_RADIUS;

        if (dist < minDist) {
            float nx = 0.0f;
            float ny = 0.0f;
            if (!normalize_dir(dx, dy, &nx, &ny)) {
                nx = 1.0f;
                ny = 0.0f;
            }
            f->pos.x = pl->pos.x + nx * minDist;
            f->pos.y = pl->pos.y + ny * minDist;
        }
    }
}

/* ==================== 4. 舰队移动与朝向更新 ==================== */

static void move_single_fleet(GameState *s, Fleet *f, const Command *cmd, float dt)
{
    if (s == NULL || f == NULL || cmd == NULL || !f->alive) return;

    float speed = f->baseMoveSpeed * skill_get_move_speed_mult(s, f->id);
    float nx = 0.0f;
    float ny = 0.0f;

    if (normalize_dir(cmd->moveDir.x, cmd->moveDir.y, &nx, &ny)) {
        f->vel.x = nx * speed;
        f->vel.y = ny * speed;
        f->pos.x += f->vel.x * dt;
        f->pos.y += f->vel.y * dt;
        f->heading = atan2f(ny, nx);
    } else {
        f->vel.x = 0.0f;
        f->vel.y = 0.0f;
    }

    resolve_planet_collision(s, f);
    clamp_map_bounds(f);
}

/* ==================== 5. 激光角速度旋转与射线求交 ==================== */

static void rotate_laser_toward_aim(Fleet *f, Vec2 aimWorldPos, float dt)
{
    if (f == NULL || !f->alive) return;

    float dx = aimWorldPos.x - f->pos.x;
    float dy = aimWorldPos.y - f->pos.y;
    if (vec_length(dx, dy) > 1e-4f) {
        f->targetLaserAngle = atan2f(dy, dx);
    }

    float diff = core_shortest_angle_diff(f->laserAngle, f->targetLaserAngle);
    float maxStep = g_laserAngularSpeed * dt;

    if (fabsf(diff) <= maxStep) {
        f->laserAngle = f->targetLaserAngle;
    } else if (diff > 0.0f) {
        f->laserAngle += maxStep;
    } else {
        f->laserAngle -= maxStep;
    }
}

static float ray_hit_circle(Vec2 origin, float angleRad, float maxRange, Vec2 center, float targetRadius)
{
    float lx = cosf(angleRad);
    float ly = sinf(angleRad);
    float ex = center.x - origin.x;
    float ey = center.y - origin.y;

    float proj = ex * lx + ey * ly;
    if (proj < 0.0f || proj > maxRange) {
        return -1.0f;
    }

    float distSq = ex * ex + ey * ey;
    float perpSq = distSq - proj * proj;
    float hitR = targetRadius + g_laserHalfWidth;

    if (perpSq <= hitR * hitR) {
        return proj;
    }
    return -1.0f;
}

/* ==================== 6. 持续激光打击与帧更新入口 ==================== */

static void fire_laser_tick(GameState *s, Fleet *f, int wantFire, float dt)
{
    if (s == NULL || f == NULL || !f->alive) return;

    if (f->laserMaxEnergy <= 0.0f) {
        f->laserMaxEnergy = BASE_LASER_MAX_ENERGY;
    }

    float maxRange = f->baseLaserRange + skill_get_extra_range(s, f->id);
    f->laserCurrentLength = maxRange;
    f->laserHitFleetId = -1;
    f->laserHitUnitId = -1;

    /* 激光充能判定：一旦充能耗尽进入过载锁定，回充至阈值后才能重新发射 */
    int canFire = (!f->laserOverheated && f->laserEnergy > 0.0f);
    if (wantFire && canFire) {
        f->laserFiring = 1;
        f->laserEnergy -= LASER_ENERGY_DRAIN_PER_SEC * dt;
        if (f->laserEnergy <= 0.0f) {
            f->laserEnergy = 0.0f;
            f->laserOverheated = 1;
        }
    } else {
        f->laserFiring = 0;
        f->laserEnergy += LASER_ENERGY_REGEN_PER_SEC * dt;
        if (f->laserEnergy >= f->laserMaxEnergy) {
            f->laserEnergy = f->laserMaxEnergy;
        }
        if (f->laserOverheated &&
            f->laserEnergy >= f->laserMaxEnergy * LASER_OVERHEAT_RECOVER_PCT) {
            f->laserOverheated = 0;
        }
        return;
    }

    float bestDist = maxRange;

    for (int e = 0; e < s->fleetCount; e++) {
        if (!core_are_hostile(s, f->id, e)) continue;

        float hit = ray_hit_circle(f->pos, f->laserAngle, bestDist, s->fleets[e].pos, FLEET_RADIUS);
        if (hit >= 0.0f && hit < bestDist) {
            bestDist = hit;
            f->laserHitFleetId = e;
            f->laserHitUnitId = -1;
        }
    }

    for (int u = 0; u < MAX_DEPLOYED_UNITS; u++) {
        const DeployedUnit *du = &s->units[u];
        if (!du->alive) continue;
        if (!core_are_hostile(s, f->id, du->ownerFleetId)) continue;
        if (du->stealthed && du->revealTimer <= 0.0f) continue;

        float hit = ray_hit_circle(f->pos, f->laserAngle, bestDist, du->pos, du->radius);
        if (hit >= 0.0f && hit < bestDist) {
            bestDist = hit;
            f->laserHitFleetId = -1;
            f->laserHitUnitId = u;
        }
    }

    f->laserCurrentLength = bestDist;
    float rawDmg = f->baseLaserDps * skill_get_attack_mult(s, f->id) * g_dpsScale * dt;

    if (f->laserHitFleetId >= 0) {
        core_apply_fleet_damage(s, f->id, f->laserHitFleetId, rawDmg, 0);
    } else if (f->laserHitUnitId >= 0) {
        core_apply_unit_damage(s, f->id, f->laserHitUnitId, rawDmg);
    }
}

void combat_update(GameState *s, const Command *cmds, int cmdCount, float dt)
{
    if (s == NULL || cmds == NULL || dt <= 0.0f) return;

    for (int i = 0; i < cmdCount; i++) {
        const Command *c = &cmds[i];
        if (c->fleetId < 0 || c->fleetId >= s->fleetCount) continue;

        Fleet *f = &s->fleets[c->fleetId];
        if (!f->alive) continue;

        move_single_fleet(s, f, c, dt);
        rotate_laser_toward_aim(f, c->aimWorldPos, dt);
        fire_laser_tick(s, f, c->firingLaser, dt);
    }
}

/* ==================== 7. 配置读取与战报文件存取 ==================== */

void combat_reset_config(void)
{
    g_laserAngularSpeed = LASER_ANGULAR_SPEED;
    g_laserHalfWidth    = LASER_HALF_WIDTH;
    g_dpsScale          = 1.0f;
}

int combat_load_config(const char *filepath)
{
    if (filepath == NULL) return 0;

    FILE *fp = fopen(filepath, "r");
    if (fp == NULL) {
        return 0;
    }

    char key[64];
    float val = 0.0f;

    while (fscanf(fp, "%63s %f", key, &val) == 2) {
        if (val <= 0.0f) continue;

        if (strcmp(key, "laser_angular_speed") == 0) {
            g_laserAngularSpeed = val;
        } else if (strcmp(key, "laser_half_width") == 0) {
            g_laserHalfWidth = val;
        } else if (strcmp(key, "dps_scale") == 0) {
            g_dpsScale = val;
        }
    }

    int hasErr = ferror(fp);
    fclose(fp);
    return hasErr ? 0 : 1;
}

int combat_export_report(const GameState *s, const char *filepath)
{
    if (s == NULL || filepath == NULL) return 0;

    FILE *fp = fopen(filepath, "w");
    if (fp == NULL) {
        return 0;
    }

    fprintf(fp, "=== 《帝国余烬：暗林法则》战斗模块实时战报 ===\n");
    fprintf(fp, "帧号: %u | 对局时间: %.2fs | 阶段: %s\n",
            s->frame, s->elapsedTime, phase_name(s->phase));
    fprintf(fp, "当前配置 -> 激光角速度: %.2f rad/s | 光束半宽: %.1f | 伤害倍率: %.2fx\n",
            g_laserAngularSpeed, g_laserHalfWidth, g_dpsScale);
    fprintf(fp, "------------------------------------------------------------\n");

    for (int i = 0; i < s->fleetCount; i++) {
        const Fleet *f = &s->fleets[i];
        fprintf(fp,
                "舰队#%d %-20s | 存活:%d | HP:%5.1f/%5.1f | 坐标:(%6.1f,%6.1f) | "
                "激光角:%6.3f rad | 开火:%d | 光束长:%5.1f | 命中舰:%2d | 击杀:%d | 累计伤害:%.1f\n",
                f->id, f->name, f->alive, f->hp, f->maxHp, f->pos.x, f->pos.y,
                f->laserAngle, f->laserFiring, f->laserCurrentLength,
                f->laserHitFleetId, f->kills, f->damageDealt);
    }

    int hasErr = ferror(fp);
    fclose(fp);
    return hasErr ? 0 : 1;
}

int combat_inspect_report(const char *filepath, long *outFileBytes, int *outLineCount)
{
    if (filepath == NULL) return 0;

    FILE *fp = fopen(filepath, "r");
    if (fp == NULL) {
        return 0;
    }

    if (fseek(fp, 0L, SEEK_END) != 0) {
        fclose(fp);
        return 0;
    }
    long bytes = ftell(fp);
    if (bytes < 0L) {
        fclose(fp);
        return 0;
    }

    rewind(fp);

    int lines = 0;
    char lineBuf[256];
    while (fgets(lineBuf, (int)sizeof(lineBuf), fp) != NULL) {
        lines++;
    }

    int hasErr = ferror(fp);
    fclose(fp);
    if (hasErr) return 0;

    if (outFileBytes != NULL) *outFileBytes = bytes;
    if (outLineCount != NULL) *outLineCount = lines;
    return 1;
}
