#ifndef VISION_H
#define VISION_H

#include "game_types.h"

/* =========================================================================
 * 成员 2 负责模块：战争迷雾、多源视野与资源/敌情遮蔽 (vision)
 * -------------------------------------------------------------------------
 * 对应实训指导：开发指导与头文件速查手册/03_成员2详细实训指南_战争迷雾与情报侦测(vision).md
 * 规则：全图始终可知各星球位置，但敌舰、部署单位与资源分布受战争迷雾遮蔽。
 * ========================================================================= */

/* 每帧刷新三张可见性矩阵：visible[][]、unitVisible[][]、resourceVisible[][] */
void vision_update(GameState *s);

/* 查询 viewerFleetId 当前是否可见 targetFleetId（自己对自己始终可见） */
int  vision_is_visible(const GameState *s, int viewerFleetId, int targetFleetId);

/* 查询地图任意坐标点 pt 是否处于 viewerFleetId（含同盟、探照灯、幻影）的真实视野内 */
int  vision_is_point_visible(const GameState *s, int viewerFleetId, Vec2 pt);

#endif /* VISION_H */
