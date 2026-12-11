# 02｜成员 1 详细实训指南：运动控制、防碰撞与旋转激光（`src/combat.c`）

- **你的工作文件**：[../src/combat.c](../src/combat.c)（对外接口声明见 [../include/combat.h](../include/combat.h)）
- **预计有效代码量**：约 **240 ~ 270 行**（建议拆分为 7 个 `static` 内部辅助函数 + 1 个对外入口 `combat_update`）
- **核心强化教材知识点**：
  - **第 3 章（3.3~3.4 节）**：`<math.h>` 单精度数学库（`sqrtf`、`atan2f`、`cosf`、`sinf`、`fabsf`）、浮点误差控制（`1e-4f` 防除零）。
  - **第 4 章（4.2 节）**：独立多路 `if-else` 边界限制、`for` 循环遍历实体与 `continue` 过滤无效目标。
  - **第 5 章（5.3~5.4 节）**：穷举搜寻最近命中点、跨帧角度平滑步进递推。
  - **第 6 章（6.2~6.4 节）**：`static` 内部模块化分解、函数指针传参修改多返回值。
  - **第 8 章（8.1 节）**：`Fleet`、`Planet`、`DeployedUnit`、`Command` 等结构体数组及指针成员操作。

---

## 一、前置准备：顶部 `#include` 与关键数据说明

打开 [../src/combat.c](../src/combat.c)，顶部已为你引入了全部所需的头文件：
1. `#include "combat.h"`（自动引入 `game_types.h`）：提供 `MAP_W`（`3200.0f`）、`MAP_H`（`2400.0f`）、`FLEET_RADIUS`（`18.0f`）、`LASER_ANGULAR_SPEED`（`2.6f`）、`LASER_HALF_WIDTH`（`7.0f`）等宏观常量与所有结构体；
2. `#include "core.h"`：提供角度差工具 `core_shortest_angle_diff`、敌我判定 `core_are_hostile`、以及伤害结算 `core_apply_fleet_damage` / `core_apply_unit_damage`；
3. `#include "skill.h"`：提供成员 3 的实时属性接口 `skill_get_move_speed_mult`、`skill_get_extra_range`、`skill_get_attack_mult`；
4. `#include <math.h>` & `#include <stddef.h>`：提供单精度数学函数（务必统一使用带 `f` 后缀的 `sqrtf`/`atan2f` 及 `0.0f` 常量，消除隐式类型转换警告）与空指针 `NULL`。

---

## 二、分步实训任务详解（任务 1.1 ~ 1.6）

### 任务 1.1：方向向量求模与安全单位化（约 25 行）

#### 1. 问题背景与核心难点
- **物理问题**：只按 `D` 键时移动向量为 `(1, 0)`，长度为 `1`；同时按 `W+D` 斜向飞行时移动向量为 `(1, -1)`，长度变为 $\sqrt{2} \approx 1.414$。直接乘以速度会导致斜向飞行超速 $41.4\%$，因此必须**单位化（归一化）**。
- **C 语言难点 1（多返回值）**：C 函数只能 `return` 一个结果，这里利用**教材第 8.3.4 节地址传递**，让函数返回 `int` 状态（`1` 有效、`0` 静止），同时通过 `float *outNx, float *outNy` 将单位向量两个分量写回调用方。
- **C 语言难点 2（浮点误差防除零）**：严禁写 `if (len == 0.0f)`（教材第 3.3.4 节），而要设定正阈值 `1e-4f`。当 `len < 1e-4f` 时禁止除法，直接清零返回 `0`。

#### 2. 参考代码骨架
```c
static float vec_length(float dx, float dy)
{
    return sqrtf(dx * dx + dy * dy);
}

static int normalize_dir(float dx, float dy, float *outNx, float *outNy)
{
    if (outNx == NULL || outNy == NULL) return 0;

    float len = vec_length(dx, dy);
    if (len < 1e-4f) {
        *outNx = 0.0f;
        *outNy = 0.0f;
        return 0;
    }
    *outNx = dx / len;
    *outNy = dy / len;
    return 1;
}
```

---

### 任务 1.2：地图边界钳制与星球防穿模推离（约 55 行）

#### 1. 核心思路与易错点
- **子任务 A（矩形边界钳制）**：`f->pos` 是舰队圆心，需为船体留出 `FLEET_RADIUS` 的边距。**易错点**：横坐标（左右）与纵坐标（上下）必须是两组独立的 `if-else if` 分支，不能把 `y` 判断接在 `x` 的 `else if` 后面，否则飞往地图角落时无法同时修正两个轴！
- **子任务 B（圆形星球推离）**：
  1. 向量方向必须由**星球圆心指向舰队圆心**：$dx = f.x - pl.x,\ dy = f.y - pl.y$（若写反，飞船一触碰星球边缘会被吸进星球核心）；
  2. 两圆外切最小安全距为 $minDist = pl->radius + \text{FLEET\_RADIUS}$；
  3. 若实际距 `dist < minDist`，复用任务 1.1 的单位化函数求单位外推方向；若两圆心恰巧完全重合导致单位化返回 `0`，则手动指定默认向右推离 `(1.0f, 0.0f)`，并将舰队放回外切表面：$pos = pl.pos + (nx, ny) \times minDist$。

#### 2. 参考代码骨架
```c
static void clamp_map_bounds(Fleet *f)
{
    if (f == NULL) return;
    if (f->pos.x < FLEET_RADIUS) {
        f->pos.x = FLEET_RADIUS;
    } else if (f->pos.x > MAP_W - FLEET_RADIUS) {
        f->pos.x = MAP_W - FLEET_RADIUS;
    }
    if (f->pos.y < FLEET_RADIUS) {
        f->pos.y = FLEET_RADIUS;
    } else if (f->pos.y > MAP_H - FLEET_RADIUS) {
        f->pos.y = MAP_H - FLEET_RADIUS;
    }
}

static void resolve_planet_collision(const GameState *s, Fleet *f)
{
    if (s == NULL || f == NULL) return;
    for (int p = 0; p < s->planetCount; p++) {
        const Planet *pl = &s->planets[p];
        float dx = f->pos.x - pl->pos.x;
        float dy = f->pos.y - pl->pos.y;
        float dist = vec_length(dx, dy);
        float minDist = pl->radius + FLEET_RADIUS;

        if (dist < minDist) {
            float nx = 0.0f, ny = 0.0f;
            if (!normalize_dir(dx, dy, &nx, &ny)) {
                nx = 1.0f;
                ny = 0.0f;
            }
            f->pos.x = pl->pos.x + nx * minDist;
            f->pos.y = pl->pos.y + ny * minDist;
        }
    }
}
```

---

### 任务 1.3：单舰队移动积分与船头朝向更新（约 35 行）

#### 1. 实现逻辑与注意事项
- **调用成员 3 接口**：舰队的最终移速不是固定常量，必须乘上 `skill_get_move_speed_mult(s, f->id)`（自动包含技能 5 永久加速与技能 7 干扰减速效果）。
- **`atan2f` 参数顺序极易写反**：标准数学库签名为 `atan2f(y, x)`——**纵分量 `ny` 在前，横分量 `nx` 在后**！写成 `atan2f(nx, ny)` 会导致飞船横向移动时船头朝向垂直方向。
- **碰撞修正顺序**：先调 `resolve_planet_collision` 把飞船推出星球，再调 `clamp_map_bounds` 兜底，防止靠边界的星球把飞船推出地图外。

#### 2. 参考代码骨架
```c
static void move_single_fleet(GameState *s, Fleet *f, const Command *cmd, float dt)
{
    if (s == NULL || f == NULL || cmd == NULL || !f->alive) return;

    float speed = f->baseMoveSpeed * skill_get_move_speed_mult(s, f->id);
    float nx = 0.0f, ny = 0.0f;

    if (normalize_dir(cmd->moveDir.x, cmd->moveDir.y, &nx, &ny)) {
        f->vel.x = nx * speed;
        f->vel.y = ny * speed;
        f->pos.x += f->vel.x * dt;
        f->pos.y += f->vel.y * dt;
        f->heading = atan2f(ny, nx);
    } else {
        f->vel.x = 0.0f;
        f->vel.y = 0.0f;
    }

    resolve_planet_collision(s, f);
    clamp_map_bounds(f);
}
```

---

### 任务 1.4：固定角速度旋转激光平滑转向（约 35 行）

#### 1. 核心难点：跨越 $\pm\pi$ 分界线时的“绕远路”问题
- `atan2f` 返回的角度区间是 $[-\pi, +\pi]$。假设激光当前朝向 $+3.0\text{ rad}$，鼠标稍微越过左水平线到达 $-3.0\text{ rad}$，两者实际只差 $0.28\text{ rad}$；如果直接用 `target - current` 做减法会得到 $-6.0\text{ rad}$，激光炮塔就会向反方向猛转将近一整圈！
- **解决方法**：直接调用底座工具 `core_shortest_angle_diff(f->laserAngle, target)`，它会帮你把角差归约到 $[-\pi, +\pi]$ 之间最短的一侧。
- **固定角速度步进**：单帧最大可转弧度为 $maxStep = \text{LASER\_ANGULAR\_SPEED} \times dt$。若 `fabsf(diff) <= maxStep` 则直接对齐；否则按 `diff` 符号步进 `maxStep`。

#### 2. 参考代码骨架
```c
static void rotate_laser_toward_aim(Fleet *f, Vec2 aimWorldPos, float dt)
{
    if (f == NULL || !f->alive) return;

    float dx = aimWorldPos.x - f->pos.x;
    float dy = aimWorldPos.y - f->pos.y;
    /* 若鼠标恰好压在飞船中心，保持当前目标角不变 */
    if (vec_length(dx, dy) > 1e-4f) {
        f->targetLaserAngle = atan2f(dy, dx);
    }

    float diff = core_shortest_angle_diff(f->laserAngle, f->targetLaserAngle);
    float maxStep = LASER_ANGULAR_SPEED * dt;

    if (fabsf(diff) <= maxStep) {
        f->laserAngle = f->targetLaserAngle;
    } else if (diff > 0.0f) {
        f->laserAngle += maxStep;
    } else {
        f->laserAngle -= maxStep;
    }
}
```

---

### 任务 1.5：激光射线与圆形目标的几何求交（约 45 行）

#### 1. 数学推导（平面解析几何 + 勾股定理）
设激光起点为 `origin`，当前弧度角为 `angleRad`，最大射程为 `maxRange`；目标圆心为 `center`，半径为 `targetRadius`：
1. 激光单位方向向量：$lx = \cos(\text{angleRad}),\ ly = \sin(\text{angleRad})$；
2. 从起点指向圆心的向量：$ex = \text{center}.x - \text{origin}.x,\ ey = \text{center}.y - \text{origin}.y$；
3. **投影长度**（点乘）：$proj = ex \cdot lx + ey \cdot ly$。
   - 若 $proj < 0.0f$，说明目标在炮口**背后**；
   - 若 $proj > maxRange$，说明目标**超出射程**；两种情况均直接返回 `-1.0f`；
4. **圆心到光束中心线的垂直距离平方**（勾股定理）：
   $$perpSq = (ex^2 + ey^2) - proj^2$$
   *(精度提示：由于浮点误差，当目标正好在光束轴线上时 `perpSq` 可能出现极其微小的负数如 `-1e-6f`，与正数 `hitR * hitR` 比较依然成立)*。
5. 考虑光束自身半宽，综合命中阈值半径为 $hitR = targetRadius + \text{LASER\_HALF\_WIDTH}$。若 $perpSq \le hitR^2$，则判定击中，返回命中距离 $proj$；否则返回 `-1.0f`。

#### 2. 参考代码骨架
```c
static float ray_hit_circle(Vec2 origin, float angleRad, float maxRange, Vec2 center, float targetRadius)
{
    float lx = cosf(angleRad);
    float ly = sinf(angleRad);

    float ex = center.x - origin.x;
    float ey = center.y - origin.y;

    float proj = ex * lx + ey * ly;
    if (proj < 0.0f || proj > maxRange) {
        return -1.0f;
    }

    float distSq = ex * ex + ey * ey;
    float perpSq = distSq - proj * proj;
    float hitR = targetRadius + LASER_HALF_WIDTH;

    if (perpSq <= hitR * hitR) {
        return proj;
    }
    return -1.0f;
}
```

---

### 任务 1.6：持续激光命中搜寻、光束截断与总控入口（约 70 行）

#### 1. 核心逻辑与注意事项
- **必须先重置激光状态**：无论本帧是否开火，都要先算有效射程 $maxRange = f->baseLaserRange + skill\_get\_extra\_range(s, f->id)$，并将 `laserCurrentLength = maxRange`、`laserHitFleetId = -1`、`laserHitUnitId = -1`。
- **最近目标打擂台（教材第 5 章穷举思想）**：如果激光沿途穿过了两艘排成一列的敌舰，只能击中并截断在**最前面（距离最近）**那一艘上。因此设置 `float bestDist = maxRange;`，每测到一个更小的有效命中距离 `hit >= 0.0f && hit < bestDist` 就更新 `bestDist` 与命中对象编号（注意命中舰队时要清空单位命中编号，反之亦然）。
- **过滤未显形的星球隐形炮台**：遍历 `s->units[]` 时，若某个敌方单位满足 `du->stealthed && du->revealTimer <= 0.0f`，代表它是尚未伏击开火的隐形炮台，主激光扫射时不可提前将其作为普通目标打中（应使用技能 1 范围攻击或等其显形后反击）。
- **持续伤害计算**：主激光按时间连续扣血，单帧伤害 $= f->baseLaserDps \times skill\_get\_attack\_mult(s, f->id) \times dt$。调用 `core_apply_fleet_damage(s, f->id, hitFleet, dmg, 0)` 时最后一个参数传 `0`（普通主激光会触发开火位置暴露计时）。

#### 2. 参考代码骨架
```c
static void fire_laser_tick(GameState *s, Fleet *f, int wantFire, float dt)
{
    if (s == NULL || f == NULL || !f->alive) return;

    float maxRange = f->baseLaserRange + skill_get_extra_range(s, f->id);
    f->laserFiring = wantFire ? 1 : 0;
    f->laserCurrentLength = maxRange;
    f->laserHitFleetId = -1;
    f->laserHitUnitId = -1;

    if (!f->laserFiring) return;

    float bestDist = maxRange;

    /* 1. 检测所有敌对存活舰队 */
    for (int e = 0; e < s->fleetCount; e++) {
        if (!core_are_hostile(s, f->id, e)) continue;
        float hit = ray_hit_circle(f->pos, f->laserAngle, bestDist, s->fleets[e].pos, FLEET_RADIUS);
        if (hit >= 0.0f && hit < bestDist) {
            bestDist = hit;
            f->laserHitFleetId = e;
            f->laserHitUnitId = -1;
        }
    }

    /* 2. 检测所有敌对已显形部署单位（军团小飞船/探照灯/幻影/显形炮台） */
    for (int u = 0; u < MAX_DEPLOYED_UNITS; u++) {
        const DeployedUnit *du = &s->units[u];
        if (!du->alive) continue;
        if (!core_are_hostile(s, f->id, du->ownerFleetId)) continue;
        if (du->stealthed && du->revealTimer <= 0.0f) continue;

        float hit = ray_hit_circle(f->pos, f->laserAngle, bestDist, du->pos, du->radius);
        if (hit >= 0.0f && hit < bestDist) {
            bestDist = hit;
            f->laserHitFleetId = -1;
            f->laserHitUnitId = u;
        }
    }

    /* 3. 截断激光显示长度并施加本帧持续伤害 */
    f->laserCurrentLength = bestDist;
    float rawDmg = f->baseLaserDps * skill_get_attack_mult(s, f->id) * dt;
    if (f->laserHitFleetId >= 0) {
        core_apply_fleet_damage(s, f->id, f->laserHitFleetId, rawDmg, 0);
    } else if (f->laserHitUnitId >= 0) {
        core_apply_unit_damage(s, f->id, f->laserHitUnitId, rawDmg);
    }
}

void combat_update(GameState *s, const Command *cmds, int cmdCount, float dt)
{
    if (s == NULL || cmds == NULL || dt <= 0.0f) return;

    for (int i = 0; i < cmdCount; i++) {
        const Command *c = &cmds[i];
        if (c->fleetId < 0 || c->fleetId >= s->fleetCount) continue;
        Fleet *f = &s->fleets[c->fleetId];
        if (!f->alive) continue;

        move_single_fleet(s, f, c, dt);
        rotate_laser_toward_aim(f, c->aimWorldPos, dt);
        fire_laser_tick(s, f, c->firingLaser, dt);
    }
}
```

---

## 三、联调验收步骤

1. 双击根目录 `build.bat`，确认输出 `0 Error, 0 Warning`（注意：所有 `static` 辅助函数都必须在 `combat_update` 或其子链条中被调用，否则 `-Wall` 会报 unused function 警告）；
2. 双击 `run_game.bat`（按 `F1` 切换到上帝视角对照测试）：
   - `W/A/S/D` 斜向飞与单向飞速度完全一致，贴着地图边缘或星球表面滑动时平滑推离不卡死；
   - 快速画圈晃动鼠标，观察蓝色主激光束以恒定角速度追随目标虚线转动；
   - 靠近敌舰按住鼠标左键，激光精准截断在敌方舰体边缘，敌方血条持续减少直至炸毁。
