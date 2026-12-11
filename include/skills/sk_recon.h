#ifndef SK_RECON_H
#define SK_RECON_H

#include "skill_defs.h"

/* =========================================================================
 * 侦察与信息博弈类技能：
 *   9)  SKILL_SEARCHLIGHT 探照灯（点亮指定区域，具备血量可被破坏）
 *   12) SKILL_RADAR       雷达（模糊标出半径内敌方单位/幻影/炮台，无法区分真假与细节）
 * ========================================================================= */

int  sk09_cast_searchlight(GameState *s, int fleetId, Vec2 targetPos);
int  sk12_cast_radar(GameState *s, int fleetId);

/* 每帧刷新所有开启雷达的舰队的模糊回波列表 s->radarBlips[fleetId][] */
void sk12_update_radar_blips(GameState *s);

/* 供成员 2（vision.c）直接调用：判断 viewerFleetId 的友方探照灯(9)或幻影(11)是否照亮了点 pt */
int  sk_unit_grants_vision_to_point(const GameState *s, int viewerFleetId, Vec2 pt);

#endif /* SK_RECON_H */
