#ifndef ALLIANCE_H
#define ALLIANCE_H

#include "game_types.h"

/* =========================================================================
 * 成员 4 负责模块：三人小队单向结盟、技能共享与终局自动破盟 (alliance)
 * -------------------------------------------------------------------------
 * 对应实训指导：开发指导与头文件速查手册/05_成员4详细实训指南_三人小队结盟与终局破盟(alliance).md
 * 规则：单人模式下结盟指令单方面即时生效，每支小队最多容纳 MAX_ALLIANCE_MEMBERS (3) 名成员。
 * ========================================================================= */

/* 单方面发起结盟（无需目标同意）：处理新建、入队与合队，受上限 3 人约束；成功返回 1 */
int  alliance_join(GameState *s, int fleetA, int fleetB);

/* 查询两支存活舰队是否同队（自己不算自己的队友） */
int  alliance_is_allied(const GameState *s, int fleetA, int fleetB);

/* 成员拾取新技能 t 后，同步共享给小队内的其余存活成员 */
void alliance_share_skill(GameState *s, int memberFleetId, SkillType t);

/* 检测终局破盟条件：仅剩单一小队存活时清空所有结盟关系并写入 EVT_ALLY_DISBAND */
void alliance_check_dissolve(GameState *s);

#endif /* ALLIANCE_H */
