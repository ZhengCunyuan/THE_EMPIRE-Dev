#ifndef SKILL_DEFS_H
#define SKILL_DEFS_H

#include "../game_types.h"

/* =========================================================================
 * 18 种技能全局数值定义与元数据表
 * ========================================================================= */

/* 1) 范围攻击 */
#define SK01_COOLDOWN            8.0f
#define SK01_RADIUS              220.0f
#define SK01_BASE_DAMAGE         55.0f

/* 2) 持续护盾 */
#define SK02_COOLDOWN            14.0f
#define SK02_DURATION            5.0f
#define SK02_DAMAGE_REDUCTION    0.75f  /* 减伤 75% */

/* 3) 快速移动（闪烁） */
#define SK03_MAX_CHARGES         3
#define SK03_RECHARGE_TIME       5.5f
#define SK03_CAST_COOLDOWN       0.35f  /* 支持短间隔连续闪烁躲避 */
#define SK03_MAX_BLINK_DIST      280.0f

/* 4) 军团 */
#define SK04_COOLDOWN            18.0f
#define SK04_SPAWN_COUNT         3
#define SK04_MAX_DRONES_PER_FLEET 9
#define SK04_DRONE_HP            45.0f
#define SK04_DRONE_DPS           11.0f
#define SK04_DRONE_RANGE         175.0f
#define SK04_DRONE_SPEED         225.0f

/* 5) 长期移速提升（可叠加） */
#define SK05_SPEED_BONUS_PER_STACK 0.08f /* 每层 +8% 移速 */

/* 6) 攻击力提升（可叠加） */
#define SK06_ATK_BONUS_PER_STACK   0.12f /* 每层 +12% 攻击力 */

/* 7) 干扰 */
#define SK07_COOLDOWN            15.0f
#define SK07_DURATION            6.0f
#define SK07_RADIUS              280.0f
#define SK07_ENEMY_SPEED_MULT    0.65f  /* 敌军移速降至 65% */
#define SK07_ENEMY_ATK_MULT      0.65f  /* 敌军攻击降至 65% */

/* 8) 大范围护盾 */
#define SK08_COOLDOWN            20.0f
#define SK08_DURATION            7.0f
#define SK08_RADIUS              250.0f
#define SK08_SHIELD_HP           350.0f
#define SK08_DAMAGE_REDUCTION    0.65f  /* 区域内友军额外 65% 减伤 */

/* 9) 探照灯 */
#define SK09_COOLDOWN            14.0f
#define SK09_CAST_RANGE          650.0f
#define SK09_HP                  80.0f
#define SK09_VISION_RADIUS       260.0f

/* 10) 视野扩大（可叠加） */
#define SK10_VISION_PER_STACK    45.0f  /* 每层 +45 视野半径 */

/* 11) 幻影 */
#define SK11_COOLDOWN            16.0f
#define SK11_CAST_RANGE          360.0f
#define SK11_HP                  75.0f
#define SK11_VISION_RADIUS       240.0f
#define SK11_DPS_RATIO           0.30f  /* 本体激光伤害的 30% */
#define SK11_RANGE               190.0f
#define SK11_SPEED               150.0f
#define SK11_ROAM_RADIUS         180.0f
#define SK11_LIFETIME            45.0f

/* 12) 雷达 */
#define SK12_COOLDOWN            16.0f
#define SK12_DURATION            8.0f
#define SK12_RADIUS              700.0f

/* 13) 星球隐形炮台 */
#define SK13_COOLDOWN            22.0f
#define SK13_DEPLOY_RANGE        300.0f
#define SK13_HP                  130.0f
#define SK13_AMBUSH_DPS          58.0f  /* 强力伏击火力 */
#define SK13_REVEAL_DURATION     4.0f

/* 14) 强力激光（隐匿开火不暴露） */
#define SK14_COOLDOWN            12.0f
#define SK14_RANGE_MULT          2.2f
#define SK14_BASE_DAMAGE         95.0f
#define SK14_BEAM_HALF_WIDTH     12.0f

/* 15) 射程提高（可叠加） */
#define SK15_RANGE_PER_STACK     32.0f  /* 每层 +32 激光射程 */

/* 16) 防御提高（可叠加） */
#define SK16_DEFENSE_PER_STACK   10.0f  /* 每层 +10 点防御值 */

/* 17) 血量提高（可叠加） */
#define SK17_HP_PER_STACK        35.0f  /* 每层 +35 最大血量与当前血量 */

/* 18) 入侵 */
#define SK18_COOLDOWN            22.0f
#define SK18_CAST_RANGE          320.0f
#define SK18_CHANNEL_BREAK_RANGE 420.0f
#define SK18_CHANNEL_TIME        1.5f
#define SK18_HIJACK_DURATION     5.0f

typedef struct {
    SkillType   type;
    const char *nameZh;
    const char *codeName;
    int         isPassive;
    float       cooldown;
    int         maxCharges;
    float       castRange;
    float       effectRadius;
    float       duration;
    const char *description;
} SkillMeta;

#endif /* SKILL_DEFS_H */
