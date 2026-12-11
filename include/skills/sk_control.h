#ifndef SK_CONTROL_H
#define SK_CONTROL_H

#include "skill_defs.h"

/* =========================================================================
 * 电子战与控制类技能：
 *   7)  SKILL_JAMMING  干扰（周围一定范围内敌军移速、攻击力降低）
 *   18) SKILL_INVASION 入侵（引导后劫持无护盾敌军攻击其队友；若无队友则瘫痪一切行动）
 * ========================================================================= */

int  sk07_cast_jamming(GameState *s, int fleetId);
int  sk07_is_fleet_jammed(const GameState *s, int targetFleetId);

int  sk18_cast_invasion(GameState *s, int fleetId, int targetFleetId, Vec2 targetPos);
void sk18_tick_invasions(GameState *s, float dt);

/* 在 combat_update 之前由核心调用：覆写被入侵舰队的 Command（攻击队友或彻底停摆） */
void sk18_apply_command_hijack(GameState *s, Command *cmds, int cmdCount);

#endif /* SK_CONTROL_H */
