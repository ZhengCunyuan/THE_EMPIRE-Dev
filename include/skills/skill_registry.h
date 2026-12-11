#ifndef SKILL_REGISTRY_H
#define SKILL_REGISTRY_H

#include "skill_defs.h"
#include "sk_passive_stats.h"
#include "sk_offense.h"
#include "sk_defense_mobility.h"
#include "sk_summons.h"
#include "sk_recon.h"
#include "sk_control.h"

/* =========================================================================
 * 18 项技能统一注册表与调度器（供成员 3 直接引用）
 * ========================================================================= */

/* 查询技能元数据（名称、冷却、充能、半径、中文说明等） */
const SkillMeta *skill_get_meta(SkillType t);

/* 向舰队授予任意技能（1..18）：
 * - 被动技能 (5,6,10,15,16,17) 自动叠加层数并立即更新属性；
 * - 主动技能自动去重写入 activeSlots[]（若已拥有则忽略不重复占槽）。
 * 返回 1 表示成功新增或叠加，0 表示槽满或无效。 */
int skill_catalog_grant(Fleet *f, SkillType t);

/* 单纯按 SkillType 分发执行对应技能效果（不检查、不修改槽位冷却与充能），
 * 成功返回 1，失败返回 0（供成员 3 在校验冷却/充能后直接调用） */
int skill_execute_cast(GameState *s, int fleetId, SkillType type, Vec2 targetPos, int targetFleetId);

/* 从技能槽释放主动技能（含冷却、充能检查与扣减，内部自动路由至 sk01..sk18） */
int skill_catalog_cast(GameState *s, int fleetId, int slotIdx, Vec2 targetPos, int targetFleetId);

/* 每帧由 core.c 自动调用：更新所有槽位冷却/充能、护盾/干扰/雷达计时、
 * 军团AI、幻影AI、星球隐形炮台AI、入侵引导与战场特效生命周期 */
void skill_catalog_tick(GameState *s, float dt);

#endif /* SKILL_REGISTRY_H */
