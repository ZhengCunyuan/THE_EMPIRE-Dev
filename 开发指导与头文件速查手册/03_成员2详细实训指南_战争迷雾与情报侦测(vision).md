# 03｜成员 2 详细实训指南：战争迷雾与情报侦测（`src/vision.c`）

- **你的工作文件**：[../src/vision.c](../src/vision.c)（对外接口声明见 [../include/vision.h](../include/vision.h)）
- **预计有效代码量**：约 **230 ~ 265 行**（建议拆分为 6 个 `static` 内部辅助函数 + 3 个对外接口函数）
- **核心强化教材知识点**：
  - **第 4 章（4.2 节）**：多层嵌套 `for` 循环、`continue` 条件跳出。
  - **第 6 章（6.2~6.4 节）**：使用 `const GameState *s` 只读指针参数，确保查询函数绝不意外篡改游戏状态。
  - **第 7 章（7.2~7.3 节）**：**二维数组专题强化**——清零、对称/非对称赋值，以及一维/二维数组上的计数与最值检索算法。
  - **第 8 章（8.1 节）**：综合检索 `fleets[]`、`units[]`、`resources[]` 三种异构结构体数组。

---

## 一、前置准备：最新迷雾规则与 `#include` 说明

根据最新策划规则，全图**星球位置（`planets[]`）始终透明可知**，但以下三类目标必须受战争迷雾遮蔽，由你每帧刷新对应的三张二维矩阵：
1. `s->visible[观察者id][目标舰队id]`（尺寸 `MAX_FLEETS × MAX_FLEETS`）：敌我舰队可见性；
2. `s->unitVisible[观察者id][单位下标]`（尺寸 `MAX_FLEETS × MAX_DEPLOYED_UNITS`）：部署单位（军团/探照灯/幻影/炮台）可见性；
3. `s->resourceVisible[观察者id][资源下标]`（尺寸 `MAX_FLEETS × MAX_RESOURCES`）：地图散落资源分布的可见性。

打开 [../src/vision.c](../src/vision.c)，顶部已引入：
- `#include "vision.h"`（自动引入 `game_types.h`）
- `#include "core.h"`（提供 `core_dist_sq` 与 `core_are_hostile`）
- `#include "skill.h"`（提供成员 3 的视野扩展查询 `skill_get_extra_vision`）
- `#include "alliance.h"`（提供成员 4 的同盟判断 `alliance_is_allied`）

---

## 二、分步实训任务详解（任务 2.1 ~ 2.6）

### 任务 2.1：清零三张二维可见性矩阵（约 30 行）

#### 1. 为什么要先清零？（常见错误提醒）
迷雾表的语义是“**当前这一帧**谁能看见谁”。如果不在每帧刷新前把三张表全部清空，敌舰飞出探测圈、或者资源被别人在迷雾里捡走后，旧的 `1` 标记会残留在数组里造成“鬼影”。
- **数组下标边界陷阱（教材第 7.3.1 节）**：
  - `visible` 的列上限是 `MAX_FLEETS`（`6`）；
  - `unitVisible` 的列上限是 `MAX_DEPLOYED_UNITS`（`64`）；
  - `resourceVisible` 的列上限是 `MAX_RESOURCES`（`28`）。三张表的列数不同，切勿复制粘贴时写错上限导致数组越界！

#### 2. 参考代码骨架
```c
static void clear_all_vision_tables(GameState *s)
{
    if (s == NULL) return;
    for (int i = 0; i < MAX_FLEETS; i++) {
        for (int j = 0; j < MAX_FLEETS; j++) {
            s->visible[i][j] = 0;
        }
        for (int u = 0; u < MAX_DEPLOYED_UNITS; u++) {
            s->unitVisible[i][u] = 0;
        }
        for (int r = 0; r < MAX_RESOURCES; r++) {
            s->resourceVisible[i][r] = 0;
        }
    }
}
```

---

### 任务 2.2：计算真实探测半径与距离平方圆判定（约 35 行）

#### 1. 核心思路与效率考量
- **视野叠加公式**：旗舰基础探测半径为 `f->baseVision`（`280.0f`），拾取技能 10（视野扩大）后需加上 `skill_get_extra_vision(s, fleetId)`。
- **距离平方比较（免开方优化）**：判断点 $pt$ 是否在圆 $(center, radius)$ 内时，数学上 $(d \le r) \iff (d^2 \le r^2)$（前提是 $r > 0$）。使用底座函数 `core_dist_sq(center, pt) <= radius * radius` 可以完全省去耗时的 `sqrtf` 开方运算。

#### 2. 参考代码骨架
```c
static float calc_fleet_vision_radius(const GameState *s, int fleetId)
{
    if (s == NULL || fleetId < 0 || fleetId >= s->fleetCount) return 0.0f;
    const Fleet *f = &s->fleets[fleetId];
    if (!f->alive) return 0.0f;
    return f->baseVision + skill_get_extra_vision(s, fleetId);
}

static int is_point_in_circle(Vec2 center, float radius, Vec2 pt)
{
    if (radius <= 0.0f) return 0;
    return core_dist_sq(center, pt) <= radius * radius;
}
```

---

### 任务 2.3：照明信标视野检索与多源点视野判定 `vision_is_point_visible`（约 55 行）

#### 1. 核心逻辑：如何合并三路视野源？
在我们的游戏里，玩家不仅靠主舰队的雷达看世界，还拥有：
1. **主旗舰自身探测圈**（半径由任务 2.2 算出）；
2. **同盟队友的旗舰探测圈**（若两人已通过成员 4 结成三人小队，遍历所有存活舰队检验 `alliance_is_allied(s, viewerFleetId, k)`，视野共享让小队联手侦查效率倍增！）；
3. **己方及队友部署的照明信标**：遍历 `s->units[0 .. MAX_DEPLOYED_UNITS-1]`，只有存活、归属为自己或队友、且类型为 **`UNIT_SEARCHLIGHT`（技能 9 探照灯）** 或 **`UNIT_PHANTOM`（技能 11 幻影）** 的单位才具备照明半径 `du->visionRadius`（注意跳过军团小飞船和炮台）。

#### 2. 参考代码骨架
```c
static int check_beacon_vision(const GameState *s, int viewerFleetId, Vec2 pt)
{
    for (int u = 0; u < MAX_DEPLOYED_UNITS; u++) {
        const DeployedUnit *du = &s->units[u];
        if (!du->alive) continue;
        if (du->type != UNIT_SEARCHLIGHT && du->type != UNIT_PHANTOM) continue;

        int isOwnOrAlly = (du->ownerFleetId == viewerFleetId) ||
                          alliance_is_allied(s, viewerFleetId, du->ownerFleetId);
        if (!isOwnOrAlly) continue;

        if (is_point_in_circle(du->pos, du->visionRadius, pt)) {
            return 1;
        }
    }
    return 0;
}

int vision_is_point_visible(const GameState *s, int viewerFleetId, Vec2 pt)
{
    if (s == NULL || viewerFleetId < 0 || viewerFleetId >= s->fleetCount) return 0;
    if (!s->fleets[viewerFleetId].alive) return 0;

    /* 1. 自身旗舰视野 */
    float selfR = calc_fleet_vision_radius(s, viewerFleetId);
    if (is_point_in_circle(s->fleets[viewerFleetId].pos, selfR, pt)) {
        return 1;
    }

    /* 2. 同盟队友共享视野 */
    for (int k = 0; k < s->fleetCount; k++) {
        if (k == viewerFleetId || !s->fleets[k].alive) continue;
        if (alliance_is_allied(s, viewerFleetId, k)) {
            float allyR = calc_fleet_vision_radius(s, k);
            if (is_point_in_circle(s->fleets[k].pos, allyR, pt)) {
                return 1;
            }
        }
    }

    /* 3. 友方探照灯（技能9）与幻影（技能11）视野 */
    return check_beacon_vision(s, viewerFleetId, pt);
}
```

---

### 任务 2.4：刷新部署单位矩阵与隐形炮台过滤（约 45 行）

#### 1. 难点与隐身规则
- 己方以及同盟队友部署的任何单位（包括自己埋在星球上的隐形炮台），自己人永远可见（置 `1`）；
- **敌方星球隐形炮台（技能 13）的严格隐身保护**：当敌方单位的 `du->stealthed == 1` 且 `du->revealTimer <= 0.0f` 时，即使你飞到它脸上，它在普通视野下依然保持隐形，**必须强行保持 `unitVisible = 0` 并 `continue` 跳过**！只有当它伏击开火导致底座把 `revealTimer` 设为 `4.0f` 后，才能按点视野判定显形。

#### 2. 参考代码骨架
```c
static void refresh_unit_visibility(GameState *s)
{
    for (int i = 0; i < s->fleetCount; i++) {
        if (!s->fleets[i].alive) continue;

        for (int u = 0; u < MAX_DEPLOYED_UNITS; u++) {
            const DeployedUnit *du = &s->units[u];
            if (!du->alive) continue;

            if (du->ownerFleetId == i || alliance_is_allied(s, i, du->ownerFleetId)) {
                s->unitVisible[i][u] = 1;
                continue;
            }
            if (du->stealthed && du->revealTimer <= 0.0f) {
                s->unitVisible[i][u] = 0;
                continue;
            }
            if (vision_is_point_visible(s, i, du->pos)) {
                s->unitVisible[i][u] = 1;
            }
        }
    }
}
```

---

### 任务 2.5：刷新资源分布迷雾矩阵（约 30 行）

#### 1. 核心目标（落实“星球可知、资源隐藏”）
全图所有星球信息不受迷雾约束，但散落在星球周围的 `MAX_RESOURCES` 份遗迹资源必须受 `s->resourceVisible[i][r]` 严格把关——只要某颗资源未处于 `i` 的真实视野圈内，它对 `i` 就是未知状态（`0`）。前端渲染器与 AI 舰长都靠这张表决定是否能看见资源。

#### 2. 参考代码骨架
```c
static void refresh_resource_visibility(GameState *s)
{
    for (int i = 0; i < s->fleetCount; i++) {
        if (!s->fleets[i].alive) continue;

        for (int r = 0; r < MAX_RESOURCES; r++) {
            const Resource *res = &s->resources[r];
            if (!res->alive) continue;

            if (vision_is_point_visible(s, i, res->pos)) {
                s->resourceVisible[i][r] = 1;
            }
        }
    }
}
```

---

### 任务 2.6：舰队迷雾刷新 `vision_update`、安全查询与战况统计（约 60 行）

#### 1. 核心思路与注意事项
- **开火暴露与隐匿打击**：敌舰普通开火时底座会把其 `combatRevealTimer` 设为 `1.5f`（可在 `650.0f` 较远警戒圈内暴露位置）；而技能 14（强力激光）传入 `isStealthAttack = 1` 不会改变此值，天然保持隐匿。
- **死者不可见**：若观察者或目标有一方 `!alive`，`vision_is_visible` 必须返回 `0`。
- **教材第 7 章数组强化小工具**：顺带完成两个经典的 `static` 统计工具（统计视野内可见敌舰数 + 寻找最近可见敌舰下标），供未来或自测使用。

#### 2. 参考代码骨架
```c
static void refresh_fleet_visibility(GameState *s)
{
    for (int i = 0; i < s->fleetCount; i++) {
        if (!s->fleets[i].alive) continue;

        for (int j = 0; j < s->fleetCount; j++) {
            if (!s->fleets[j].alive) continue;

            if (i == j || alliance_is_allied(s, i, j)) {
                s->visible[i][j] = 1;
                continue;
            }
            if (vision_is_point_visible(s, i, s->fleets[j].pos)) {
                s->visible[i][j] = 1;
                continue;
            }
            /* 普通攻击会在一定警戒距离内暴露开火者位置（技能14不触发此值） */
            if (s->fleets[j].combatRevealTimer > 0.0f &&
                core_dist_sq(s->fleets[i].pos, s->fleets[j].pos) <= 650.0f * 650.0f) {
                s->visible[i][j] = 1;
            }
        }
    }
}

void vision_update(GameState *s)
{
    if (s == NULL) return;
    clear_all_vision_tables(s);
    refresh_fleet_visibility(s);
    refresh_unit_visibility(s);
    refresh_resource_visibility(s);
}

int vision_is_visible(const GameState *s, int viewerFleetId, int targetFleetId)
{
    if (s == NULL) return 0;
    if (viewerFleetId < 0 || viewerFleetId >= s->fleetCount) return 0;
    if (targetFleetId < 0 || targetFleetId >= s->fleetCount) return 0;
    if (!s->fleets[viewerFleetId].alive || !s->fleets[targetFleetId].alive) return 0;
    if (viewerFleetId == targetFleetId) return 1;
    return s->visible[viewerFleetId][targetFleetId];
}

/* 第 7 章数组应用强化：统计视野内敌舰数量与搜索最近敌舰 */
static int count_visible_enemies(const GameState *s, int viewerId)
{
    int count = 0;
    for (int j = 0; j < s->fleetCount; j++) {
        if (core_are_hostile(s, viewerId, j) && vision_is_visible(s, viewerId, j)) {
            count++;
        }
    }
    return count;
}

static int find_nearest_visible_enemy(const GameState *s, int viewerId)
{
    int bestId = -1;
    float bestDistSq = 1e18f;
    for (int j = 0; j < s->fleetCount; j++) {
        if (!core_are_hostile(s, viewerId, j) || !vision_is_visible(s, viewerId, j)) continue;
        float d2 = core_dist_sq(s->fleets[viewerId].pos, s->fleets[j].pos);
        if (d2 < bestDistSq) {
            bestDistSq = d2;
            bestId = j;
        }
    }
    (void)count_visible_enemies; /* 若暂未在外部调用可防编译未使用警告，或写入测试验证 */
    return bestId;
}
```

---

## 三、联调验收步骤

1. 双击根目录 `build.bat`，确认 `src/vision.c` 0 错误 0 警告；
2. 双击 `run_game.bat` 实机测试：
   - **星球可见 / 资源隐藏验证**：正常迷雾下能看到全图 14 颗星球名称与轮廓，但看不到远处星球附近的菱形资源结晶；按下 `F1` 对比上帝视角，确认远处确实存在资源但正常迷雾下正确隐去；
   - **多源视野验证**：向测试台给自己发放“9.探照灯”放到远处黑暗区域，黑雾被挖亮且该区域资源与敌舰立即显形；
   - **隐形炮台验证**：敌方在星球上埋设“13.星球炮台”且未开火时，即使飞进你的视野圈也保持隐身；一旦靠近资源触发伏击，炮台短暂显形（可配合 `F1` 对照确认）。
