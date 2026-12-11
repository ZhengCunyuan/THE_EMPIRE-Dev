#ifndef SK_SUMMONS_H
#define SK_SUMMONS_H

#include "skill_defs.h"

/* =========================================================================
 * AI 召唤与部署类技能：
 *   4)  SKILL_LEGION        军团（AI小型护卫舰，自动索敌与自主躲避，摧毁前不消失）
 *   11) SKILL_PHANTOM       幻影（指定区域自主游走、低伤攻击并提供视野的分身）
 *   13) SKILL_PLANET_TURRET 炮台（部署在星球上对一般视野隐身，敌军试图拾取资源时强力伏击）
 * ========================================================================= */

int  sk04_cast_legion(GameState *s, int fleetId);
int  sk11_cast_phantom(GameState *s, int fleetId, Vec2 targetPos);
int  sk13_cast_planet_turret(GameState *s, int fleetId, Vec2 targetPos);

void sk04_tick_legion_drone(GameState *s, int unitIdx, float dt);
void sk11_tick_phantom(GameState *s, int unitIdx, float dt);
void sk13_tick_planet_turret(GameState *s, int unitIdx, float dt);

/* 当某舰队靠近/试图拾取资源时调用，标记其正在采集资源以供星球炮台触发伏击 */
void sk13_notify_resource_attempt(GameState *s, int fleetId, Vec2 resPos);

#endif /* SK_SUMMONS_H */
