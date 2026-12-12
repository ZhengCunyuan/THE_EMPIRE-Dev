#ifndef GAME_TYPES_H
#define GAME_TYPES_H

#include <stdint.h>

/* =========================================================================
 * 《帝国余烬：暗林法则》(The Empire: Ember Protocol)
 * 全局核心常量与数据结构契约 (AI 公共底座交付 - 全组只读契约)
 * -------------------------------------------------------------------------
 * 注意：
 *   1. 四名组员统一基于本头文件编程，禁止私自在各自 .c 文件中重复定义结构体。
 *   2. 如需新增字段或修改接口签名，需由全组确认后统一调整本文件。
 * ========================================================================= */

/* -------------------- 1. 宇宙地图与实体容量上限 -------------------- */
#define MAP_W                  4800.0f
#define MAP_H                  3600.0f
#define MAP_MARGIN             80.0f

#define MAX_STAR_SYSTEMS       6
#define MAX_PLANETS            14
#define MAX_FLEETS             6
#define MAX_ALLIANCE_MEMBERS   3   /* 临时小队最多容纳 3 名存活成员 */
#define MAX_RESOURCES          36  /* 提高资源池容量以支撑高频动态刷新 */
#define MAX_ACTIVE_SLOTS       8
#define MAX_DEPLOYED_UNITS     64
#define MAX_AREA_EFFECTS       32
#define MAX_RADAR_BLIPS        64
#define MAX_EVENTS             128

/* -------------------- 2. 舰队与旋转激光基础数值 -------------------- */
#define BASE_MAX_HP                500.0f
#define BASE_DEFENSE               15.0f   /* 减伤公式: damage * (100.0f / (100.0f + effectiveDefense)) */
#define BASE_MOVE_SPEED            165.0f  /* 逻辑坐标单位 / 秒 */
#define BASE_VISION_RADIUS         280.0f  /* 基础迷雾探测半径 */
#define BASE_LASER_RANGE           240.0f  /* 基础主激光射程 */
#define BASE_LASER_DPS             38.0f   /* 主激光持续每秒伤害 */
#define LASER_ANGULAR_SPEED        1.35f   /* 降低后的激光最大旋转角速度 (rad/s)，允许高速绕飞闪避 */
#define LASER_HALF_WIDTH           7.0f    /* 激光束碰撞半宽 */
#define BASE_LASER_MAX_ENERGY      100.0f  /* 基础激光充能上限 */
#define LASER_ENERGY_DRAIN_PER_SEC 28.0f   /* 持续发射激光每秒消耗充能 */
#define LASER_ENERGY_REGEN_PER_SEC 18.0f   /* 停火时每秒自动回充速率 */
#define LASER_OVERHEAT_RECOVER_PCT 0.18f   /* 充能耗尽后需回充至此比例才可恢复发射 */
#define LASER_ENERGY_PER_STACK     25.0f   /* 19号资源：每层永久增加充能上限 */
#define LASER_MAX_ENERGY_CAP       300.0f  /* 充能上限封顶 */
#define HEAL_RESOURCE_RATIO        0.35f   /* 20号资源：恢复最大血量的 35% */
#define HEAL_RESOURCE_MIN_HP       160.0f  /* 20号资源：保底恢复血量 */
#define RESOURCE_RESPAWN_INTERVAL  4.5f    /* 对局中常规资源刷新间隔 (秒) */
#define RESOURCE_FAST_RESPAWN_IVL  2.5f    /* 场上资源较少时的加速刷新间隔 (秒) */

#define FLEET_RADIUS           18.0f   /* 舰队碰撞半径 */
#define RESOURCE_RADIUS        14.0f   /* 遗迹资源拾取半径 */
#define MIN_FLEET_SPAWN_DIST   420.0f  /* 开局舰队最小分散间距 */

/* -------------------- 3. 核心枚举定义 -------------------- */
typedef enum {
    PHASE_BATTLE   = 0,  /* 第一阶段：暗林猎杀（允许临时结盟与资源争夺） */
    PHASE_SHOWDOWN = 1,  /* 第二阶段：零号协议熔断（全员解除同盟，决死内战） */
    PHASE_END      = 2   /* 终局：决出唯一胜者或同归于尽 */
} GamePhase;

typedef enum {
    SKILL_NONE            = 0,
    SKILL_RING_BURST      = 1,   /* 1)  范围攻击：向四周环形脉冲爆破伤害 */
    SKILL_PERSONAL_SHIELD = 2,   /* 2)  持续护盾：开启后短时间获得高额减伤 */
    SKILL_BLINK           = 3,   /* 3)  快速移动（闪烁）：可充能连续瞬移 */
    SKILL_LEGION          = 4,   /* 4)  军团：释放AI小型护卫舰协同作战与自主躲避 */
    SKILL_PERM_SPEED      = 5,   /* 5)  长期移速提升（可叠加） */
    SKILL_PERM_ATK        = 6,   /* 6)  攻击力提升（可叠加） */
    SKILL_JAMMING         = 7,   /* 7)  干扰：降低周围敌军移速与攻击力 */
    SKILL_DOME_SHIELD     = 8,   /* 8)  大范围护盾：保护周围区域与友军 */
    SKILL_SEARCHLIGHT     = 9,   /* 9)  探照灯：可被摧毁的区域照明信标 */
    SKILL_PERM_VISION     = 10,  /* 10) 视野扩大（可叠加） */
    SKILL_PHANTOM         = 11,  /* 11) 幻影：自主游走、低伤攻击并提供视野的分身 */
    SKILL_RADAR           = 12,  /* 12) 雷达：模糊标出范围内敌军/幻影/炮台位置 */
    SKILL_PLANET_TURRET   = 13,  /* 13) 炮台：部署于星球上隐形，敌军尝试拾取资源时伏击 */
    SKILL_HEAVY_LASER     = 14,  /* 14) 强力激光：超远高伤光矛且不暴露自身位置 */
    SKILL_PERM_RANGE      = 15,  /* 15) 射程提高（可叠加） */
    SKILL_PERM_DEFENSE    = 16,  /* 16) 防御提高（可叠加） */
    SKILL_PERM_HP         = 17,  /* 17) 血量提高（可叠加） */
    SKILL_INVASION        = 18,  /* 18) 入侵：引导后劫持无盾敌军攻击队友或瘫痪 */
    SKILL_PERM_ENERGY     = 19,  /* 19) 激光充能上限提高（可叠加，并即时补充能量） */
    SKILL_HEAL            = 20,  /* 20) 血量恢复：拾取后即时恢复大量船体血量 */
    SKILL_COUNT           = 21
} SkillType;

typedef enum {
    UNIT_NONE          = 0,
    UNIT_LEGION_DRONE  = 1,  /* 技能 4：军团小型 AI 飞船 */
    UNIT_SEARCHLIGHT   = 2,  /* 技能 9：探照灯 */
    UNIT_PHANTOM       = 3,  /* 技能 11：舰队幻影 */
    UNIT_PLANET_TURRET = 4   /* 技能 13：星球隐形伏击炮台 */
} UnitType;

typedef enum {
    FX_NONE          = 0,
    FX_RING_BURST    = 1,    /* 技能 1：环形能量冲击波 */
    FX_DOME_SHIELD   = 2,    /* 技能 8：大范围护盾力场 */
    FX_HEAVY_LASER   = 3,    /* 技能 14：隐匿强力激光束 */
    FX_BLINK_TRAIL   = 4,    /* 技能 3：跃迁闪烁残影 */
    FX_INVASION_BEAM = 5     /* 技能 18：神经入侵引导光束 */
} EffectType;

typedef enum {
    EVT_NONE             = 0,
    EVT_DEATH            = 1,  /* actorId = 击杀者(-1为环境/炮台), targetId = 死者 */
    EVT_PICKUP           = 2,  /* actorId = 拾取舰队, targetId = 资源id, skill = 技能 */
    EVT_SKILL_CAST       = 3,  /* actorId = 施法舰队, targetId = 目标舰队(-1无), skill = 技能 */
    EVT_ALLY_FORM        = 4,  /* actorId = 发起方, targetId = 接收方 */
    EVT_ALLY_SHARE       = 5,  /* actorId = 分享者, targetId = 战队id, skill = 技能 */
    EVT_ALLY_DISBAND     = 6,  /* 仅剩单一战队触发零号协议解散 */
    EVT_TURRET_AMBUSH    = 7,  /* actorId = 炮台所属舰队, targetId = 受袭敌方舰队 */
    EVT_INVASION_SUCCESS = 8   /* actorId = 入侵方, targetId = 被劫持舰队 */
} EventType;

/* -------------------- 4. 基础几何与星图结构 -------------------- */
typedef struct {
    float x;
    float y;
} Vec2;

typedef struct {
    int   id;
    char  name[32];
    Vec2  center;
    float territoryRadius;
    int   colorHex;
} StarSystem;

typedef struct {
    int   id;
    int   systemId;
    char  name[32];
    Vec2  pos;
    float radius;
    int   turretUnitId; /* 当前部署的炮台在 units[] 中的下标，-1 表示无 */
} Planet;

/* -------------------- 5. 技能槽与舰队状态 -------------------- */
typedef struct {
    SkillType type;
    int       owned;
    float     cooldown;
    float     maxCooldown;
    int       charges;
    int       maxCharges;
    float     rechargeTimer;
} ActiveSkillSlot;

typedef struct {
    int   id;
    char  name[32];
    int   alive;
    int   isPlayer;
    int   allianceId;          /* -1 表示无战队；>= 0 表示 alliances[] 下标 */

    /* 核心战斗属性 */
    float hp;
    float maxHp;
    float baseDefense;
    float baseMoveSpeed;
    float baseVision;
    float baseLaserRange;
    float baseLaserDps;

    /* 运动与固定角速度旋转激光状态 */
    Vec2  pos;
    Vec2  vel;
    float heading;             /* 船体朝向角 (rad) */
    float laserAngle;          /* 当前实际激光朝向 (rad) */
    float targetLaserAngle;    /* 鼠标/目标期望激光朝向 (rad) */
    int   laserFiring;         /* 1 表示本帧正在持续发射激光 */
    float laserCurrentLength;  /* 用于渲染本帧激光命中/最大长度 */
    int   laserHitFleetId;     /* 本帧命中的舰队 id，未命中为 -1 */
    int   laserHitUnitId;      /* 本帧命中的单位下标，未命中为 -1 */
    float laserEnergy;         /* 当前激光充能值 (0..laserMaxEnergy) */
    float laserMaxEnergy;      /* 当前激光充能上限 */
    int   laserOverheated;     /* 1 表示充能耗尽处于回充锁定中 */

    /* 战争迷雾暴露与资源拾取尝试状态 */
    float combatRevealTimer;     /* 开火/被发现导致的临时暴露倒计时（技能14不触发此值） */
    float tryingToCollectTimer;  /* >0 表示正在靠近/试图拾取星球资源（触发技能13炮台） */

    /* 技能系统存储：被动叠加层数 & 主动技能槽位 */
    unsigned int grants[SKILL_COUNT]; /* 记录成功获得次数，包括即时修复和共享 */
    int botTarget, botLocked;
    float botThink, botCastDelay;
    Vec2 botAim;
    int             passiveStacks[SKILL_COUNT];
    ActiveSkillSlot activeSlots[MAX_ACTIVE_SLOTS];

    /* 持续状态 / Buff / Debuff 计时器 */
    float personalShieldTimer; /* 技能 2：个人持续护盾剩余时间 */
    float jammingTimer;        /* 技能 7：干扰光环剩余时间 */
    float radarTimer;          /* 技能 12：主动雷达剩余时间 */

    /* 技能 18：神经入侵状态 */
    int   isChannelingInvasion;
    int   invasionTargetId;
    float invasionChannelTimer;
    float invadedTimer;        /* 被入侵后剩余时间 */
    int   invaderFleetId;      /* 施加入侵的敌方 id */
    int   friendlyFireOverride;/* 1 时强制对同队成员也视为敌对 */

    /* 对局统计 */
    int   kills;
    float damageDealt;
} Fleet;

/* -------------------- 6. 召唤物、战场效果、雷达、资源与结盟 -------------------- */
typedef struct {
    int      id;
    int      alive;
    UnitType type;
    int      ownerFleetId;
    Vec2     pos;
    Vec2     vel;
    Vec2     anchorPos;
    int      attachedPlanetId;
    float    hp;
    float    maxHp;
    float    radius;
    float    attackDps;
    float    attackRange;
    float    visionRadius;
    float    moveSpeed;
    float    laserAngle;
    int      isFiring;
    Vec2     laserEndPos;
    int      stealthed;       /* 1 表示对常规视野隐身（技能 13 炮台） */
    float    revealTimer;     /* 伏击开火后短暂显形计时 */
    float    orbitAngle;
    float    lifetime;        /* <0 表示永久（直到被摧毁） */
} DeployedUnit;

typedef struct {
    int        id;
    int        alive;
    EffectType type;
    int        ownerFleetId;
    Vec2       pos;
    Vec2       endPos;
    float      radius;
    float      maxRadius;
    float      timer;
    float      maxDuration;
    float      shieldHp;
    float      shieldMaxHp;
} AreaEffect;

/* 技能 12 雷达回波：刻意剥离目标类型、身份、血量，保证无法分辨真实敌军/幻影/炮台 */
typedef struct {
    Vec2 pos;
    int  active;
} RadarBlip;

typedef struct {
    int       id;
    int       alive;
    int       planetId;
    Vec2      pos;
    SkillType grant;
} Resource;

typedef struct {
    int memberIds[MAX_ALLIANCE_MEMBERS];
    int count;
} Alliance;

/* -------------------- 7. 外部指令与事件流 -------------------- */
typedef struct {
    int   fleetId;
    Vec2  moveDir;            /* 归一化或零向量移动方向 */
    Vec2  aimWorldPos;        /* 鼠标在世界坐标系中的位置 */
    int   firingLaser;        /* 1 = 按住左键持续发射激光 */
    int   castSlot;           /* 0..MAX_ACTIVE_SLOTS-1 触发对应槽位主动技能；-1 不释放 */
    Vec2  skillTargetPos;     /* 技能释放目标世界坐标 */
    int   skillTargetFleetId; /* 指向型技能（如技能18入侵）目标舰队 id；-1 自动选取光标附近目标 */
    int   requestAllyFleetId; /* 请求结盟的目标舰队 id；-1 无结盟请求 */
} Command;

typedef struct {
    EventType type;
    int       actorId;
    int       targetId;
    SkillType skill;
    Vec2      pos;
} Event;

/* -------------------- 8. 全局核心游戏状态 -------------------- */
typedef struct {
    uint32_t    frame;
    float       elapsedTime;
    GamePhase   phase;
    int         winnerFleetId;

    int         starSystemCount;
    StarSystem  systems[MAX_STAR_SYSTEMS];

    int         planetCount;
    Planet      planets[MAX_PLANETS];

    int         fleetCount;
    Fleet       fleets[MAX_FLEETS];

    Resource    resources[MAX_RESOURCES];
    DeployedUnit units[MAX_DEPLOYED_UNITS];
    AreaEffect  effects[MAX_AREA_EFFECTS];
    Alliance    alliances[MAX_FLEETS];

    /* 成员 2 维护：战争迷雾可见性矩阵（星球位置全图可知，但敌舰、单位与资源分布受迷雾遮蔽） */
    int         visible[MAX_FLEETS][MAX_FLEETS];
    int         unitVisible[MAX_FLEETS][MAX_DEPLOYED_UNITS];
    int         resourceVisible[MAX_FLEETS][MAX_RESOURCES];

    /* 技能 12 维护：各舰队当前雷达模糊回波 */
    RadarBlip   radarBlips[MAX_FLEETS][MAX_RADAR_BLIPS];
    int         radarBlipCount[MAX_FLEETS];

    /* 帧内事件队列 */
    Event       events[MAX_EVENTS];
    int         eventCount;

    /* 资源动态刷新计时器 */
    int         lesson; /* 0 = 正式战役，1..20 = 技能，21..27 = 航行与规则 */
    float       resourceRespawnTimer;
} GameState;

#endif /* GAME_TYPES_H */
