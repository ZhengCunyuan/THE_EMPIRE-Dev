#ifndef BOT_H
#define BOT_H

#include "game_types.h"

/* =========================================================================
 * 外部 AI 舰长决策控制器（独立于四名组员的底层逻辑之外）
 * -------------------------------------------------------------------------
 * 严格遵守战争迷雾契约：只通过 vision_is_visible / vision_is_point_visible
 * 获取敌方信息，不透视作弊；只输出 Command，不直接篡改 GameState。
 * ========================================================================= */

void bot_generate_commands(const GameState *s, Command *outCmds, int maxCmds, float dt);

#endif /* BOT_H */
