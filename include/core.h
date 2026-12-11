#ifndef CORE_H
#define CORE_H

#include "game_types.h"

/* =========================================================================
 * 核心引擎调度与公共工具接口 (AI 公共底座提供)
 * ========================================================================= */

/* 初始化一局完整星域对局（含 6 大星系、14 颗星球、6 支随机分散舰队、28 处资源） */
void state_init(GameState *s, unsigned int seed);

/* 推进一帧主循环：外部指令 -> 结盟/入侵劫持 -> 战斗 -> 技能 -> 迷雾 -> 拾取 -> 解散 -> 胜负 */
void state_update(GameState *s, Command *cmds, int cmdCount, float dt);

/* 查询当前胜者舰队 id；未分胜负或全灭返回 -1 */
int state_winner(const GameState *s);

/* 阶段名称字符串，用于日志和界面显示 */
const char *phase_name(GamePhase phase);

/* -------------------- 供四名组员与 18 个技能模块复用的底座工具 -------------------- */

/* 向事件队列追加一条事件（自带 MAX_EVENTS 防溢出保护） */
void core_push_event(GameState *s, EventType type, int actorId, int targetId, SkillType skill, Vec2 pos);

/* 判定 attackerFleetId 是否可将 targetFleetId 视为攻击目标：
 * 自动检查双方存活、非自伤、同盟免伤（以及技能 18 入侵后的 friendlyFireOverride） */
int core_are_hostile(const GameState *s, int attackerFleetId, int targetFleetId);

/* 对目标舰队施加伤害（统一结算防御公式、技能2个人护盾、技能8大范围护盾吸收与死亡事件）
 * 参数 isStealthAttack == 1 时（如技能14强力激光），不会暴露攻击者位置 */
float core_apply_fleet_damage(GameState *s, int attackerFleetId, int targetFleetId, float rawDamage, int isStealthAttack);

/* 对召唤单位（军团飞船/探照灯/幻影/炮台）施加伤害并处理摧毁 */
float core_apply_unit_damage(GameState *s, int attackerFleetId, int unitIdx, float rawDamage);

/* 计算从 fromRad 到 toRad 的最短有符号角差 (-PI .. +PI)，用于固定角速度激光转向 */
float core_shortest_angle_diff(float fromRad, float toRad);

/* 两点距离、距离平方与均匀随机数工具 */
float core_dist_sq(Vec2 a, Vec2 b);
float core_dist(Vec2 a, Vec2 b);
float core_rand_range(float lo, float hi);

#endif /* CORE_H */
