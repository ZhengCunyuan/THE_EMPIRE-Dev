#include "bot.h"
#include "core.h"
#include "vision.h"
#include "alliance.h"
#include <math.h>
#include <stddef.h>

void bot_generate_commands(GameState *s, Command *outCmds, int maxCmds, float dt)
{
    if (!s || !outCmds || maxCmds <= 0) return;

    int count = (s->fleetCount < maxCmds) ? s->fleetCount : maxCmds;
    for (int i = 0; i < count; i++) {
        Command *cmd = &outCmds[i];
        cmd->fleetId = i;
        cmd->moveDir = (Vec2){ 0.0f, 0.0f };
        cmd->aimWorldPos = (Vec2){ s->fleets[i].pos.x + 100.0f, s->fleets[i].pos.y };
        cmd->firingLaser = 0;
        cmd->castSlot = -1;
        cmd->skillTargetPos = s->fleets[i].pos;
        cmd->skillTargetFleetId = -1;
        cmd->requestAllyFleetId = -1;

        Fleet *self = &s->fleets[i];
        if (!self->alive || self->isPlayer) continue;

        /* 1. 寻找视野内的敌对舰队与友军 */
        int bestEnemy = -1;
        float bestEnemyD2 = 1e18f;
        for (int e = 0; e < s->fleetCount; e++) {
            if (!core_are_hostile(s, i, e)) continue;
            if (!vision_is_visible(s, i, e)) continue;
            float d2 = core_dist_sq(self->pos, s->fleets[e].pos);
            if (d2 < bestEnemyD2) {
                bestEnemyD2 = d2;
                bestEnemy = e;
            }
        }

        /* 目标切换后先观察，再间隔采样。计时随模拟推进，暂停时不会累积。 */
        self->botCastDelay = fmaxf(0, self->botCastDelay - dt);
        if (self->botTarget != bestEnemy) {
            self->botTarget = bestEnemy;
            self->botThink = .65f + .09f * (i % 3);
            self->botLocked = 0;
        }

        /* 2. 单人模式下单方面请求结盟（上限 MAX_ALLIANCE_MEMBERS = 3 人） */
        if (s->phase == PHASE_BATTLE && self->hp < self->maxHp * 0.52f && bestEnemy >= 0) {
            int myCount = (self->allianceId >= 0) ? s->alliances[self->allianceId].count : 1;
            int enemyTeam = s->fleets[bestEnemy].allianceId;
            int enemyCount = (enemyTeam >= 0) ? s->alliances[enemyTeam].count : 1;
            if (myCount + enemyCount <= MAX_ALLIANCE_MEMBERS && (s->frame % 240 == (uint32_t)(i * 15))) {
                cmd->requestAllyFleetId = bestEnemy;
            }
        }

        /* 3. 仅寻找当前真实视野内已探明的资源遗迹（不可透视迷雾外资源） */
        int bestRes = -1;
        float bestResD2 = 480.0f * 480.0f;
        for (int r = 0; r < MAX_RESOURCES; r++) {
            if (!s->resources[r].alive) continue;
            if (!s->resourceVisible[i][r] && !vision_is_point_visible(s, i, s->resources[r].pos)) continue;
            float d2 = core_dist_sq(self->pos, s->resources[r].pos);
            if (d2 < bestResD2) {
                bestResD2 = d2;
                bestRes = r;
            }
        }

        if (bestEnemy >= 0) {
            const Fleet *target = &s->fleets[bestEnemy];
            float d = sqrtf(bestEnemyD2);
            float dx = (d > 1e-4f) ? (target->pos.x - self->pos.x) / d : 1.0f;
            float dy = (d > 1e-4f) ? (target->pos.y - self->pos.y) / d : 0.0f;

            self->botThink -= dt;
            if (self->botThink <= 0) {
                self->botLocked = 1;
                self->botAim = target->pos;
                self->botThink = .33f + .06f * (i % 3);
            }
            if (!self->botLocked) continue;
            cmd->aimWorldPos = self->botAim;
            /* 短点射之间留出脱离窗口，各舰节奏错开。 */
            cmd->firingLaser = d <= self->baseLaserRange + 28.0f &&
                fmodf(s->elapsedTime + i*.81f, 3.8f) < 2.45f;

            /* 保持最佳激光交战距离并侧向走位 */
            if (d > self->baseLaserRange * 0.85f) {
                cmd->moveDir = (Vec2){ dx, dy };
            } else if (d < 105.0f) {
                cmd->moveDir = (Vec2){ -dx, -dy };
            } else {
                float dir = ((i + (int)(s->frame / 180)) % 2 == 0) ? 1.0f : -1.0f;
                cmd->moveDir = (Vec2){ -dy * dir, dx * dir };
            }

            if (self->botCastDelay > 0) continue;
            for (int sl = 0; sl < MAX_ACTIVE_SLOTS; sl++) {
                const ActiveSkillSlot *slot = &self->activeSlots[sl];
                if (!slot->owned || slot->cooldown > 0.0f || slot->charges <= 0) continue;

                if (slot->type == SKILL_PERSONAL_SHIELD && self->hp < self->maxHp * 0.7f) {
                    cmd->castSlot = sl; break;
                }
                if (slot->type == SKILL_RING_BURST && d < 200.0f) {
                    cmd->castSlot = sl; break;
                }
                if (slot->type == SKILL_HEAVY_LASER || slot->type == SKILL_INVASION ||
                    slot->type == SKILL_PHANTOM || slot->type == SKILL_JAMMING) {
                    cmd->castSlot = sl;
                    cmd->skillTargetPos = self->botAim;
                    cmd->skillTargetFleetId = bestEnemy;
                    break;
                }
                if (slot->type == SKILL_LEGION || slot->type == SKILL_DOME_SHIELD || slot->type == SKILL_RADAR) {
                    cmd->castSlot = sl; break;
                }
            }
            if (cmd->castSlot >= 0) self->botCastDelay = 2.8f;
        } else if (bestRes >= 0) {
            Vec2 rp = s->resources[bestRes].pos;
            float d = core_dist(self->pos, rp);
            if (d > 1.0f) {
                cmd->moveDir = (Vec2){ (rp.x - self->pos.x) / d, (rp.y - self->pos.y) / d };
                cmd->aimWorldPos = rp;
            }
        } else {
            /* 迷雾中虽然不知资源分布，但清楚各星球位置：前往附近已知星球侦察探索 */
            Vec2 patrol = { MAP_W * 0.5f, MAP_H * 0.5f };
            if (s->planetCount > 0) {
                int pid = (i * 3 + (int)(s->frame / 360)) % s->planetCount;
                patrol = s->planets[pid].pos;
            }
            float d = core_dist(self->pos, patrol);
            if (d > 48.0f) {
                cmd->moveDir = (Vec2){ (patrol.x - self->pos.x) / d, (patrol.y - self->pos.y) / d };
                cmd->aimWorldPos = patrol;
            }
        }
    }
}
