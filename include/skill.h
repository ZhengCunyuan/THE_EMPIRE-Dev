#ifndef SKILL_H
#define SKILL_H

#include "game_types.h"

/* =========================================================================
 * 成员 3 负责模块：资源编排分布、遗迹拾取、技能管理与击杀继承 (skill)
 * -------------------------------------------------------------------------
 * 对应实训指导：开发指导与头文件速查手册/04_成员3详细实训指南_资源分布编排与技能管理(skill).md
 * ========================================================================= */

/* 开局初始化：由成员 3 负责编排全部 28 份遗迹资源在地图星球周围的分布与种类配置 */
void  skill_init_resources(GameState *s);

/* 每帧扫描地图资源：触发星球炮台警戒(技能13)、拾取入包、写事件并调用同盟共享 */
void  skill_update_resources(GameState *s);

/* 给指定舰队授予技能 t（区分被动叠加与主动槽位去重） */
void  skill_grant(GameState *s, int fleetId, SkillType t);

/* 响应玩家/AI 指令中的主动技能释放请求，校验冷却与充能并调用底座执行 */
void  skill_handle_commands(GameState *s, const Command *cmds, int cmdCount);

/* 击杀继承：将死者生前持有的全部主动技能与被动属性层数转移给击杀者 */
void  skill_inherit(GameState *s, int killerFleetId, int victimFleetId);

/* 供其他模块查询的 5 项实时属性加成接口 */
float skill_get_move_speed_mult(const GameState *s, int fleetId);
float skill_get_attack_mult(const GameState *s, int fleetId);
float skill_get_extra_vision(const GameState *s, int fleetId);
float skill_get_extra_range(const GameState *s, int fleetId);
float skill_get_extra_defense(const GameState *s, int fleetId);

#endif /* SKILL_H */
