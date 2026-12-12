#ifndef BRIDGE_API_H
#define BRIDGE_API_H

#include "game_types.h"

#ifdef _WIN32
#define EMPIRE_API __declspec(dllexport)
#else
#define EMPIRE_API
#endif

/* =========================================================================
 * C 动态库桥接导出接口 (供 Python ctypes / 前端图形界面 60FPS 调用)
 * ========================================================================= */

EMPIRE_API GameState *empire_create(unsigned int seed);
EMPIRE_API void       empire_destroy(GameState *s);
EMPIRE_API void       empire_train(GameState *s, int lesson);
EMPIRE_API void       empire_reset(GameState *s, unsigned int seed);

/* 接收前端键鼠指令推进一帧（含外部 AI 舰长自动决策） */
EMPIRE_API void empire_step(
    GameState *s,
    float moveX, float moveY,
    float aimX, float aimY,
    int firingLaser,
    int castSlot,
    float skillX, float skillY,
    int skillTargetId,
    int allyTargetId,
    float dt
);

/* 将当前状态（按 viewerFleetId 战争迷雾过滤，godView=1 时上帝视角全显）序列化为 JSON */
EMPIRE_API int empire_export_json(const GameState *s, int viewerFleetId, int godView, char *outBuf, int maxLen);

/* 联调辅助接口：直接给指定舰队发放任意 1..18 号技能 / 在坐标生成测试目标 */
EMPIRE_API void empire_debug_grant_skill(GameState *s, int fleetId, int skillType);
EMPIRE_API void empire_debug_set_alliance(GameState *s, int fleetA, int fleetB);
EMPIRE_API int  empire_is_demo_mode(void);

#endif /* BRIDGE_API_H */
