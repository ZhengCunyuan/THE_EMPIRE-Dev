#ifndef SK_DEFENSE_MOBILITY_H
#define SK_DEFENSE_MOBILITY_H

#include "skill_defs.h"

/* =========================================================================
 * 防御与机动类技能：
 *   2) SKILL_PERSONAL_SHIELD 持续护盾（主动开启后获得大量减伤）
 *   3) SKILL_BLINK           快速移动（充能型闪烁瞬移，可连续释放躲避伤害）
 *   8) SKILL_DOME_SHIELD     大范围护盾（生成区域力场保护自己和周围友军）
 * ========================================================================= */

int sk02_cast_personal_shield(GameState *s, int fleetId);
int sk03_cast_blink(GameState *s, int fleetId, Vec2 targetPos);
int sk08_cast_dome_shield(GameState *s, int fleetId);

/* 检查 fleetId 是否正受到我方或友方的大范围护盾保护；若受保护且 outEffectIdx != NULL，返回其下标 */
int sk08_is_protected_by_dome(const GameState *s, int fleetId, int *outEffectIdx);

/* 综合判定舰队当前是否带有任意护盾（技能2个人护盾 OR 技能8大范围护盾）；
 * 用于伤害减免以及技能18（入侵）对护盾目标免疫的判定 */
int sk_fleet_has_shield(const GameState *s, int fleetId);

#endif /* SK_DEFENSE_MOBILITY_H */
