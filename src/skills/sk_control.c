#include "skills/sk_control.h"
#include "skills/sk_defense_mobility.h"
#include "alliance.h"
#include "vision.h"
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

/* =========================================================================
 * 技能 7：干扰 —— 降低周围一定范围内敌军的移速与攻击力
 * ========================================================================= */
int sk07_cast_jamming(GameState *s, int fleetId)
{
    if (!s || fleetId < 0 || fleetId >= s->fleetCount) return 0;
    Fleet *f = &s->fleets[fleetId];
    if (!f->alive) return 0;

    f->jammingTimer = SK07_DURATION;
    core_push_event(s, EVT_SKILL_CAST, fleetId, -1, SKILL_JAMMING, f->pos);
    return 1;
}

int sk07_is_fleet_jammed(const GameState *s, int targetFleetId)
{
    if (!s || targetFleetId < 0 || targetFleetId >= s->fleetCount) return 0;
    const Fleet *target = &s->fleets[targetFleetId];
    if (!target->alive) return 0;

    float rSq = SK07_RADIUS * SK07_RADIUS;
    for (int i = 0; i < s->fleetCount; i++) {
        if (i == targetFleetId || !s->fleets[i].alive) continue;
        if (s->fleets[i].jammingTimer <= 0.0f) continue;
        if (!core_are_hostile(s, i, targetFleetId)) continue;

        if (core_dist_sq(s->fleets[i].pos, target->pos) <= rSq) {
            return 1;
        }
    }
    return 0;
}

/* =========================================================================
 * 技能 18：入侵 —— 引导后使无护盾敌军在一段时间内转头攻击队友；
 *                   若无队友，则停止一切行动；对持有护盾的目标无效。
 * ========================================================================= */
int sk18_cast_invasion(GameState *s, int fleetId, int targetFleetId, Vec2 targetPos)
{
    if (!s || fleetId < 0 || fleetId >= s->fleetCount) return 0;
    Fleet *caster = &s->fleets[fleetId];
    if (!caster->alive) return 0;

    int chosen = targetFleetId;
    /* 若前端/AI 只传入了鼠标坐标未指定 id，自动吸附光标附近可见敌舰 */
    if (chosen < 0 || chosen >= s->fleetCount) {
        float bestD2 = 110.0f * 110.0f;
        for (int i = 0; i < s->fleetCount; i++) {
            if (!core_are_hostile(s, fleetId, i)) continue;
            if (!vision_is_visible(s, fleetId, i)) continue;
            float d2 = core_dist_sq(targetPos, s->fleets[i].pos);
            if (d2 < bestD2) {
                bestD2 = d2;
                chosen = i;
            }
        }
    }

    if (chosen < 0 || chosen >= s->fleetCount) return 0;
    if (!core_are_hostile(s, fleetId, chosen)) return 0;
    if (!vision_is_visible(s, fleetId, chosen)) return 0;

    /* 射程校验 */
    if (core_dist_sq(caster->pos, s->fleets[chosen].pos) > SK18_CAST_RANGE * SK18_CAST_RANGE) {
        return 0;
    }

    /* 关键规则：对持有任意护盾（技能2个人护盾或技能8大范围护盾）的敌军无效 */
    if (sk_fleet_has_shield(s, chosen)) {
        return 0;
    }

    caster->isChannelingInvasion = 1;
    caster->invasionTargetId = chosen;
    caster->invasionChannelTimer = SK18_CHANNEL_TIME;

    int fxIdx = alloc_effect_slot(s);
    if (fxIdx >= 0) {
        AreaEffect *fx = &s->effects[fxIdx];
        fx->id = fxIdx;
        fx->alive = 1;
        fx->type = FX_INVASION_BEAM;
        fx->ownerFleetId = fleetId;
        fx->pos = caster->pos;
        fx->endPos = s->fleets[chosen].pos;
        fx->radius = 4.0f;
        fx->maxRadius = 4.0f;
        fx->timer = SK18_CHANNEL_TIME;
        fx->maxDuration = SK18_CHANNEL_TIME;
        fx->shieldHp = 0.0f;
        fx->shieldMaxHp = 0.0f;
    }

    core_push_event(s, EVT_SKILL_CAST, fleetId, chosen, SKILL_INVASION, s->fleets[chosen].pos);
    return 1;
}

void sk18_tick_invasions(GameState *s, float dt)
{
    if (!s) return;

    for (int i = 0; i < s->fleetCount; i++) {
        Fleet *f = &s->fleets[i];

        /* 1. 更新已被入侵状态的剩余时间 */
        if (f->invadedTimer > 0.0f) {
            if (!f->alive || sk_fleet_has_shield(s, i)) {
                f->invadedTimer = 0.0f;
                f->friendlyFireOverride = 0;
                f->invaderFleetId = -1;
            } else {
                f->invadedTimer -= dt;
                if (f->invadedTimer <= 0.0f) {
                    f->invadedTimer = 0.0f;
                    f->friendlyFireOverride = 0;
                    f->invaderFleetId = -1;
                }
            }
        }

        /* 2. 更新正在引导入侵的施法者 */
        if (!f->alive || !f->isChannelingInvasion) continue;

        int tid = f->invasionTargetId;
        if (tid < 0 || tid >= s->fleetCount || !s->fleets[tid].alive ||
            sk_fleet_has_shield(s, tid) ||
            core_dist_sq(f->pos, s->fleets[tid].pos) > SK18_CHANNEL_BREAK_RANGE * SK18_CHANNEL_BREAK_RANGE) {
            f->isChannelingInvasion = 0;
            f->invasionTargetId = -1;
            f->invasionChannelTimer = 0.0f;
            continue;
        }

        /* 同步更新引导激光束两端坐标 */
        for (int fx = 0; fx < MAX_AREA_EFFECTS; fx++) {
            if (s->effects[fx].alive &&
                s->effects[fx].type == FX_INVASION_BEAM &&
                s->effects[fx].ownerFleetId == i) {
                s->effects[fx].pos = f->pos;
                s->effects[fx].endPos = s->fleets[tid].pos;
            }
        }

        f->invasionChannelTimer -= dt;
        if (f->invasionChannelTimer <= 0.0f) {
            f->isChannelingInvasion = 0;
            f->invasionTargetId = -1;
            f->invasionChannelTimer = 0.0f;

            Fleet *victim = &s->fleets[tid];
            victim->invadedTimer = SK18_HIJACK_DURATION;
            victim->invaderFleetId = i;
            core_push_event(s, EVT_INVASION_SUCCESS, i, tid, SKILL_INVASION, victim->pos);
        }
    }
}

void sk18_apply_command_hijack(GameState *s, Command *cmds, int cmdCount)
{
    if (!s || !cmds) return;

    for (int idx = 0; idx < cmdCount; idx++) {
        Command *c = &cmds[idx];
        if (c->fleetId < 0 || c->fleetId >= s->fleetCount) continue;
        Fleet *victim = &s->fleets[c->fleetId];

        if (!victim->alive || victim->invadedTimer <= 0.0f) {
            victim->friendlyFireOverride = 0;
            continue;
        }

        /* 查找是否存在存活队友 */
        int nearestAlly = -1;
        float bestD2 = 1e18f;
        for (int k = 0; k < s->fleetCount; k++) {
            if (k == c->fleetId || !s->fleets[k].alive) continue;
            if (alliance_is_allied(s, c->fleetId, k)) {
                float d2 = core_dist_sq(victim->pos, s->fleets[k].pos);
                if (d2 < bestD2) {
                    bestD2 = d2;
                    nearestAlly = k;
                }
            }
        }

        /* 无论是否有队友，都禁止其使用主动技能或主动结盟 */
        c->castSlot = -1;
        c->requestAllyFleetId = -1;

        if (nearestAlly >= 0) {
            /* 有队友：开启友军误伤覆盖，强制转向追击并用主激光攻击队友 */
            const Fleet *ally = &s->fleets[nearestAlly];
            float dx = ally->pos.x - victim->pos.x;
            float dy = ally->pos.y - victim->pos.y;
            float d = sqrtf(dx * dx + dy * dy);
            victim->friendlyFireOverride = 1;
            if (d > 90.0f) {
                c->moveDir.x = dx / d;
                c->moveDir.y = dy / d;
            } else {
                c->moveDir.x = 0.0f;
                c->moveDir.y = 0.0f;
            }
            c->aimWorldPos = ally->pos;
            c->firingLaser = 1;
        } else {
            /* 无队友：彻底停止一切移动与攻击行动 */
            victim->friendlyFireOverride = 0;
            c->moveDir.x = 0.0f;
            c->moveDir.y = 0.0f;
            c->firingLaser = 0;
        }
    }
}
