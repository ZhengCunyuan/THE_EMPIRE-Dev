#ifndef SK_OFFENSE_H
#define SK_OFFENSE_H

#include "skill_defs.h"

/* =========================================================================
 * 进攻爆破类技能：
 *   1)  SKILL_RING_BURST  范围攻击（环形脉冲波，命中范围内全部敌方与召唤物）
 *   14) SKILL_HEAVY_LASER 强力激光（超远高伤光矛，且不会暴露自身战争迷雾位置）
 * ========================================================================= */

int sk01_cast_ring_burst(GameState *s, int fleetId);
int sk14_cast_heavy_laser(GameState *s, int fleetId, Vec2 aimPos);

#endif /* SK_OFFENSE_H */
