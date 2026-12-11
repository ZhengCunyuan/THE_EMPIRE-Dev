#ifndef SK_PASSIVE_STATS_H
#define SK_PASSIVE_STATS_H

#include "skill_defs.h"

/* =========================================================================
 * 永久叠加属性类技能：
 *   5)  SKILL_PERM_SPEED   长期移速提升
 *   6)  SKILL_PERM_ATK     攻击力提升
 *   10) SKILL_PERM_VISION  视野扩大
 *   15) SKILL_PERM_RANGE   射程提高
 *   16) SKILL_PERM_DEFENSE 防御提高
 *   17) SKILL_PERM_HP      血量提高
 * ========================================================================= */

int   sk_is_passive_skill(SkillType t);

/* 给舰队施加 stacks 层永久被动技能（技能 17 会同步增加 maxHp 和当前 hp） */
void  sk_passive_apply_stack(Fleet *f, SkillType t, int stacks);

/* 计算当前最终移速倍率（含技能5叠加 + 技能7敌方干扰减速） */
float sk_calc_move_speed_mult(const GameState *s, int fleetId);

/* 计算当前最终攻击倍率（含技能6叠加 + 技能7敌方干扰降攻） */
float sk_calc_attack_mult(const GameState *s, int fleetId);

/* 计算当前额外视野半径（技能10叠加） */
float sk_calc_extra_vision(const Fleet *f);

/* 计算当前额外激光射程（技能15叠加） */
float sk_calc_extra_range(const Fleet *f);

/* 计算当前额外防御力（技能16叠加） */
float sk_calc_extra_defense(const Fleet *f);

#endif /* SK_PASSIVE_STATS_H */
