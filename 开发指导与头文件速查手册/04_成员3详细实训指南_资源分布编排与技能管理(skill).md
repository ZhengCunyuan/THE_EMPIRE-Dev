# 04｜成员 3 详细实训指南：资源分布编排与技能管理（`src/skill.c`）

- **你的工作文件**：[../src/skill.c](../src/skill.c)（对外接口声明见 [../include/skill.h](../include/skill.h)）
- **预计有效代码量**：约 **250 ~ 285 行**（包含开局资源编排、背包查重与赋技、拾取与炮台联动、释放冷却管理、击杀继承与 5 项属性计算）
- **核心强化教材知识点**：
  - **第 2 章（2.7~2.8 节）**：`SkillType` 枚举类型遍历、符号常量引用。
  - **第 3 章（3.3~3.4 节）**：极坐标三角函数布点（围绕星球圆心定位遗迹）、浮点倍率运算。
  - **第 4 章（4.2 节）**：双层循环遍历与 `break` 防止同帧多人重复拾取同一颗资源。
  - **第 6 章（6.2~6.4 节）**：使用 `static` 内部函数拆分逻辑，协同调用底座技能库。
  - **第 7 章（7.2 节）**：一维结构体数组线性查找、去重插入及被动技能计数数组 `passiveStacks[]` 累加。
  - **第 8 章（8.1 节）**：多结构体指针协同操作（`Resource`、`ActiveSkillSlot`、`Fleet`）。

---

## 一、前置准备：顶部 `#include` 与技能库分工边界

18 项技能的战场底层效果（如环形冲击波、闪烁瞬移、AI 自主躲避军团、幻影巡逻、星球炮台伏击、模糊雷达、神经入侵劫持等）均已由底座在 `src/skills/` 中全部实现。你只需专心做好**“资源怎么分布、怎么捡、放进哪个槽、何时能放、杀敌如何继承、属性加多少”**这六大核心任务。

打开 [../src/skill.c](../src/skill.c)，顶部已引入：
- `#include "skill.h"` & `#include "core.h"`：提供结构体定义、`core_rand_range`、`core_dist_sq`、`core_push_event`；
- `#include "alliance.h"`：提供成员 4 的同盟全队广播接口 `alliance_share_skill`；
- `#include "skills/skill_registry.h"`：一键提供技能库工具 `sk_is_passive_skill`、`skill_get_meta`、`skill_execute_cast`、`sk13_notify_resource_attempt`、`sk07_is_fleet_jammed` 与全部 `SK05_...` ~ `SK17_...` 常量。

---

## 二、分步实训任务详解（任务 3.1 ~ 3.6）

### 任务 3.1：开局资源分布编排 `skill_init_resources`（约 50 行）

#### 1. 问题背景与设计要点（你的新增专属职责）
为了让玩家探索未知迷雾星球时充满战术博弈，底座在初始化 `state_init` 时已经摆好了 `s->planetCount`（14 颗）星球，然后把“28 份遗迹资源怎么散落在宇宙中”的设计权完全交给了你的 `skill_init_resources(GameState *s)` 函数：
- **技能配比均衡**：确保 `1 ~ 18` 号全部 18 种技能至少在战场上出现 1 次（如前 18 份按 `1..18` 顺序配发），其余 10 份可结合游戏平衡性自由配发高频战术资源（例如闪烁、强力激光、永久攻击、永久血量等，可在静态配比表 `extraPool[10]` 中写明）；
- **围绕星球轨道分布（极坐标转直角坐标）**：
  - 选定归属星球下标 `pid` 后，一定要把编号存入 `res->planetId = pid;`（**关键细节**：技能 13 星球炮台正是通过比对 `res->planetId == turret->attachedPlanetId` 来判定敌军是否在偷自己守护的这颗星球的资源！）；
  - 使用 `core_rand_range(0.0f, 6.2831853f)` 随机生成轨道角度 `ang`，使用 `core_rand_range(pl->radius + 28.0f, pl->radius + 62.0f)` 随机生成距星球表面的轨道半径 `orbitR`；
  - 算出坐标：`x = pl->pos.x + cosf(ang) * orbitR; y = pl->pos.y + sinf(ang) * orbitR;`；
- **防彼此重叠与防越界**：用内层重试循环确保新资源不与已生成资源完全叠在同一个像素上（最小间距 `2.5f * RESOURCE_RADIUS`），并将最终坐标钳制在 `[40.0f, MAP_W/H - 40.0f]` 内。

#### 2. 参考代码骨架
```c
static int is_resource_pos_free(const GameState *s, int count, Vec2 cand)
{
    float minD2 = (RESOURCE_RADIUS * 2.5f) * (RESOURCE_RADIUS * 2.5f);
    for (int k = 0; k < count; k++) {
        if (core_dist_sq(s->resources[k].pos, cand) < minD2) {
            return 0;
        }
    }
    return 1;
}

void skill_init_resources(GameState *s)
{
    if (s == NULL || s->planetCount <= 0) return;

    /* 前 18 份保证全技能覆盖，后 10 份补充核心战术与成长属性技能 */
    static const SkillType extraPool[10] = {
        SKILL_BLINK, SKILL_RING_BURST, SKILL_PERM_SPEED, SKILL_PERM_ATK, SKILL_PERM_HP,
        SKILL_PERSONAL_SHIELD, SKILL_HEAVY_LASER, SKILL_PERM_RANGE, SKILL_PERM_VISION, SKILL_PERM_DEFENSE
    };

    for (int r = 0; r < MAX_RESOURCES; r++) {
        Resource *res = &s->resources[r];
        res->id = r;
        res->alive = 1;
        res->grant = (r < 18) ? (SkillType)(r + 1) : extraPool[(r - 18) % 10];

        int pid = r % s->planetCount;
        res->planetId = pid;
        const Planet *pl = &s->planets[pid];

        Vec2 chosen = { pl->pos.x + pl->radius + 36.0f, pl->pos.y };
        for (int tries = 0; tries < 20; tries++) {
            float ang = core_rand_range(0.0f, 6.2831853f);
            float orbitR = pl->radius + core_rand_range(28.0f, 62.0f);
            Vec2 cand = {
                pl->pos.x + cosf(ang) * orbitR,
                pl->pos.y + sinf(ang) * orbitR
            };
            if (cand.x < 40.0f) cand.x = 40.0f;
            if (cand.x > MAP_W - 40.0f) cand.x = MAP_W - 40.0f;
            if (cand.y < 40.0f) cand.y = 40.0f;
            if (cand.y > MAP_H - 40.0f) cand.y = MAP_H - 40.0f;

            chosen = cand;
            if (is_resource_pos_free(s, r, cand)) break;
        }
        res->pos = chosen;
    }
}
```

---

### 任务 3.2：8 格技能背包查找与授予逻辑 `skill_grant`（约 55 行）

#### 1. 核心思路与易错点
- **两类技能必须分流处理**：
  - **6 种永久被动技能**（5 移速、6 攻击、10 视野、15 射程、16 防御、17 血量）：不占用 8 个主动技能槽，而是每次获得都给 `f->passiveStacks[t]` 加 `1`（可无限叠加）；**特判技能 17（血量提高）**，除了叠加层数外，还要立刻让 `f->maxHp` 和 `f->hp` 同步增长 `SK17_HP_PER_STACK`（`35.0f`）！
  - **12 种主动技能**：进入 `f->activeSlots[0 .. MAX_ACTIVE_SLOTS-1]`。**易错点**：必须先扫描背包判重，若已持有同一个主动技能则直接返回，绝不可重复占用第 2 个格子。
- **如何初始化新槽位？** 不要自己硬编码每个技能的冷却时间！直接调用 `const SkillMeta *meta = skill_get_meta(t);` 读取底座标准元数据初始化 `maxCooldown` 和 `maxCharges`（如闪烁 `maxCharges = 3`，其他为 `1`）。

#### 2. 参考代码骨架
```c
static int find_owned_slot(const Fleet *f, SkillType t)
{
    for (int i = 0; i < MAX_ACTIVE_SLOTS; i++) {
        if (f->activeSlots[i].owned && f->activeSlots[i].type == t) {
            return i;
        }
    }
    return -1;
}

static int find_empty_slot(const Fleet *f)
{
    for (int i = 0; i < MAX_ACTIVE_SLOTS; i++) {
        if (!f->activeSlots[i].owned) {
            return i;
        }
    }
    return -1;
}

void skill_grant(GameState *s, int fleetId, SkillType t)
{
    if (s == NULL || fleetId < 0 || fleetId >= s->fleetCount) return;
    if (t <= SKILL_NONE || t >= SKILL_COUNT) return;

    Fleet *f = &s->fleets[fleetId];

    if (sk_is_passive_skill(t)) {
        f->passiveStacks[t] += 1;
        if (t == SKILL_PERM_HP) {
            f->maxHp += SK17_HP_PER_STACK;
            f->hp += SK17_HP_PER_STACK;
        }
        return;
    }

    if (find_owned_slot(f, t) >= 0) return; /* 主动技能已拥有，去重 */

    int emptyIdx = find_empty_slot(f);
    if (emptyIdx < 0) return; /* 8格背包已满 */

    const SkillMeta *meta = skill_get_meta(t);
    ActiveSkillSlot *slot = &f->activeSlots[emptyIdx];
    slot->type = t;
    slot->owned = 1;
    slot->cooldown = 0.0f;
    slot->maxCooldown = meta->cooldown;
    slot->maxCharges = (meta->maxCharges > 0) ? meta->maxCharges : 1;
    slot->charges = slot->maxCharges;
    slot->rechargeTimer = 0.0f;
}
```

---

### 任务 3.3：地图资源拾取判定与星球炮台伏击联动（约 45 行）

#### 1. 核心流程与难点
1. **外圈警戒联动（技能 13 星球炮台）**：当某支存活舰队进入资源外围 `FLEET_RADIUS + RESOURCE_RADIUS + 48.0f` 的接近圈时，**必须先调用 `sk13_notify_resource_attempt(s, i, res->pos)`**。这样埋伏在星球上的隐形炮台才能敏锐捕捉到“有敌舰正在靠近试图拾取资源”，并在真正被捡走前抢先开火伏击！
2. **内圈真正拾取与 `break` 防重复**：当距离进入 `FLEET_RADIUS + RESOURCE_RADIUS` 拾取圈内时，依次执行：
   - 调 `skill_grant` 给拾取者上技能；
   - 调 `core_push_event(s, EVT_PICKUP, i, res->id, res->grant, res->pos)`；
   - 调成员 4 接口 `alliance_share_skill(s, i, res->grant)` 全队分享；
   - 将 `res->alive = 0;` 并立即 `break;` 退出内层舰队循环（**防止同一帧内两个贴在一起的敌对舰队同时捡走同一颗资源**）。

#### 2. 参考代码骨架
```c
void skill_update_resources(GameState *s)
{
    if (s == NULL) return;

    float warnR = FLEET_RADIUS + RESOURCE_RADIUS + 48.0f;
    float pickR = FLEET_RADIUS + RESOURCE_RADIUS;

    for (int r = 0; r < MAX_RESOURCES; r++) {
        Resource *res = &s->resources[r];
        if (!res->alive) continue;

        for (int i = 0; i < s->fleetCount; i++) {
            const Fleet *f = &s->fleets[i];
            if (!f->alive) continue;

            float d2 = core_dist_sq(f->pos, res->pos);
            if (d2 <= warnR * warnR) {
                sk13_notify_resource_attempt(s, i, res->pos);
            }
            if (d2 <= pickR * pickR) {
                skill_grant(s, i, res->grant);
                core_push_event(s, EVT_PICKUP, i, res->id, res->grant, res->pos);
                alliance_share_skill(s, i, res->grant);
                res->alive = 0;
                break;
            }
        }
    }
}
```

---

### 任务 3.4：主动技能释放指令响应与冷却/充能管理（约 45 行）

#### 1. 核心边界条件
- **被技能 18 入侵期间禁止施法**：检查 `f->invadedTimer > 0.0f` 时必须跳过。
- **先执行、成功后再扣冷却**：有些技能释放时会检验条件（如技能 18 入侵要求目标无护盾且在射程内，技能 13 炮台要求附近有星球）。因此要先调用底座 `skill_execute_cast(...)`，**只有返回 `1` 时才进入冷却/扣次数**；若返回 `0` 说明释放条件不满足，不要白白进入冷却！
- **技能 3（闪烁）的多层充能逻辑**：`charges` 减 `1`，`cooldown` 设为短间隔 `SK03_CAST_COOLDOWN`（`0.35s`），若 `charges < maxCharges` 且 `rechargeTimer <= 0.0f` 则启动充能计时器 `SK03_RECHARGE_TIME`（底座 `skill_catalog_tick` 每帧会自动帮你倒数并在归零时加回 1 层充能）。

#### 2. 参考代码骨架
```c
void skill_handle_commands(GameState *s, const Command *cmds, int cmdCount)
{
    if (s == NULL || cmds == NULL) return;

    for (int i = 0; i < cmdCount; i++) {
        const Command *c = &cmds[i];
        if (c->fleetId < 0 || c->fleetId >= s->fleetCount) continue;
        if (c->castSlot < 0 || c->castSlot >= MAX_ACTIVE_SLOTS) continue;

        Fleet *f = &s->fleets[c->fleetId];
        if (!f->alive || f->invadedTimer > 0.0f) continue;

        ActiveSkillSlot *slot = &f->activeSlots[c->castSlot];
        if (!slot->owned || slot->cooldown > 0.0f || slot->charges <= 0) continue;

        int ok = skill_execute_cast(s, c->fleetId, slot->type, c->skillTargetPos, c->skillTargetFleetId);
        if (!ok) continue;

        if (slot->type == SKILL_BLINK) {
            slot->charges -= 1;
            slot->cooldown = SK03_CAST_COOLDOWN;
            if (slot->charges < slot->maxCharges && slot->rechargeTimer <= 0.0f) {
                slot->rechargeTimer = SK03_RECHARGE_TIME;
            }
        } else {
            slot->cooldown = slot->maxCooldown;
        }
    }
}
```

---

### 任务 3.5：击杀继承（舔包吞噬死者全部技能，约 40 行）

#### 1. 极易踩坑点
`core.c` 在结算 `EVT_DEATH` 时才会调用你的 `skill_inherit(s, killer, victim)`——**此时死者刚刚阵亡，它的 `victim->alive` 已经是 `0` 了**！如果函数开头习惯性地写了 `if (!k->alive || !v->alive) return;`，击杀继承将永远失效！只能检查击杀者 `k->alive`。

#### 2. 参考代码骨架
```c
void skill_inherit(GameState *s, int killerFleetId, int victimFleetId)
{
    if (s == NULL) return;
    if (killerFleetId < 0 || killerFleetId >= s->fleetCount) return;
    if (victimFleetId < 0 || victimFleetId >= s->fleetCount) return;
    if (killerFleetId == victimFleetId) return;

    const Fleet *k = &s->fleets[killerFleetId];
    const Fleet *v = &s->fleets[victimFleetId];
    if (!k->alive) return; /* 切记不可要求 v->alive == 1 */

    /* 1. 继承全部主动技能（skill_grant 内部自动去重） */
    for (int sl = 0; sl < MAX_ACTIVE_SLOTS; sl++) {
        if (v->activeSlots[sl].owned) {
            skill_grant(s, killerFleetId, v->activeSlots[sl].type);
        }
    }

    /* 2. 继承全部被动属性叠加层数（技能17同步增长血量） */
    for (int t = 1; t < SKILL_COUNT; t++) {
        if (sk_is_passive_skill((SkillType)t) && v->passiveStacks[t] > 0) {
            for (int c = 0; c < v->passiveStacks[t]; c++) {
                skill_grant(s, killerFleetId, (SkillType)t);
            }
        }
    }
}
```

---

### 任务 3.6：5 项实时属性计算接口（约 55 行）

#### 1. 业务规则与返回值基准
- 无论舰队有没有捡到任何被动技能，**移速倍率**与**攻击倍率**作为乘法因子基准必须是 **`1.0f`**（绝不能返回 `0.0f`，否则全图飞船都站着不动或激光零伤害！），而额外视野、射程、防御作为加法增量基准是 **`0.0f`**；
- **联动技能 7（干扰）**：计算移速倍率与攻击倍率时，还要调用 `sk07_is_fleet_jammed(s, fleetId)`，若正被敌方干扰力场笼罩，需再乘上 `SK07_ENEMY_SPEED_MULT`（`0.65f`）和 `SK07_ENEMY_ATK_MULT`（`0.65f`）。

#### 2. 参考代码骨架
```c
float skill_get_move_speed_mult(const GameState *s, int fleetId)
{
    if (s == NULL || fleetId < 0 || fleetId >= s->fleetCount) return 1.0f;
    float mult = 1.0f + (float)s->fleets[fleetId].passiveStacks[SKILL_PERM_SPEED] * SK05_SPEED_BONUS_PER_STACK;
    if (sk07_is_fleet_jammed(s, fleetId)) {
        mult *= SK07_ENEMY_SPEED_MULT;
    }
    return mult;
}

float skill_get_attack_mult(const GameState *s, int fleetId)
{
    if (s == NULL || fleetId < 0 || fleetId >= s->fleetCount) return 1.0f;
    float mult = 1.0f + (float)s->fleets[fleetId].passiveStacks[SKILL_PERM_ATK] * SK06_ATK_BONUS_PER_STACK;
    if (sk07_is_fleet_jammed(s, fleetId)) {
        mult *= SK07_ENEMY_ATK_MULT;
    }
    return mult;
}

float skill_get_extra_vision(const GameState *s, int fleetId)
{
    if (s == NULL || fleetId < 0 || fleetId >= s->fleetCount) return 0.0f;
    return (float)s->fleets[fleetId].passiveStacks[SKILL_PERM_VISION] * SK10_VISION_PER_STACK;
}

float skill_get_extra_range(const GameState *s, int fleetId)
{
    if (s == NULL || fleetId < 0 || fleetId >= s->fleetCount) return 0.0f;
    return (float)s->fleets[fleetId].passiveStacks[SKILL_PERM_RANGE] * SK15_RANGE_PER_STACK;
}

float skill_get_extra_defense(const GameState *s, int fleetId)
{
    if (s == NULL || fleetId < 0 || fleetId >= s->fleetCount) return 0.0f;
    return (float)s->fleets[fleetId].passiveStacks[SKILL_PERM_DEFENSE] * SK16_DEFENSE_PER_STACK;
}
```

---

## 三、联调验收步骤

1. 双击根目录 `build.bat`，确认 `src/skill.c` 0 错误 0 警告；
2. 双击 `run_game.bat`（配合 `F1` 对比全图）：
   - 开局 14 颗星球周围按你的分布策略出现了 28 份遗迹资源；
   - 飞船靠近并拾取资源后，底部技能栏与左下角血量/防御/移速/射程/视野实时上涨，按 `1~8` 可正常触发全部 18 种技能与冷却计时；
   - 敌方星球部署了“13.星球炮台”时，只要你的飞船靠近该星球附近资源外圈，炮台立刻显形并发起伏击；
   - 击毁敌舰后，左下角战报出现击毁记录且击杀者顺利继承死者技能。
