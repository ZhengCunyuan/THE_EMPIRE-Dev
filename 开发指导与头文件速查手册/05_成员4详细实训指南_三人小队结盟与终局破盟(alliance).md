# 05｜成员 4 详细实训指南：三人小队结盟与终局破盟（`src/alliance.c`）

- **你的工作文件**：[../src/alliance.c](../src/alliance.c)（对外接口声明见 [../include/alliance.h](../include/alliance.h)）
- **预计有效代码量**：约 **235 ~ 270 行**（建议拆分为 6 个 `static` 内部辅助函数 + 4 个对外接口函数）
- **核心强化教材知识点**：
  - **第 2 章（2.7~2.8 节）**：阶段枚举 `GamePhase` 校验、三人小队上限常量 `MAX_ALLIANCE_MEMBERS (3)`。
  - **第 4 章（4.2 节）**：五态条件分支状态机设计。
  - **第 6 章（6.2~6.4 节）**：双向指针与数据一致性维护的模块化封装。
  - **第 7 章（7.2 节）**：**一维数组应用专题强化**——数组查重插入、双指针法原地删除数组中的阵亡成员（阵亡压缩）、桶标记数组 `teamSeen[]` 计数统计。
  - **第 8 章（8.1 节）**：协同维护 `Fleet` 与 `Alliance` 两张结构体数组的双向索引。

---

## 一、前置准备：最新小队规则与顶部 `#include`

根据最新策划约定，你的结盟模块严格执行以下四条核心规则：
1. **单向即时结盟（无需对方同意）**：在当前单人模式下，玩家按 `G` 键或 AI 发出结盟请求时，只要满足阶段与人数上限条件，**直接单方面成立同盟**；
2. **三人小队上限**：每支临时小队最多容纳 **`MAX_ALLIANCE_MEMBERS`（3 名）存活成员**。满 3 人时拒绝新成员加入；两支小队合并时，若两边存活总人数超过 3 人同样拒绝合并；若有成员阵亡，压缩踢出阵亡记录后可腾出空位；
3. **队内免伤与资源共享**：队友间激光免伤，任一成员拾取新技能后全队共享；
4. **《零号皇权协定》自动破盟**：场上所有外敌清空、仅剩唯一一支小队存活时，强制解除全队结盟，进入残酷的终局内战。

打开 [../src/alliance.c](../src/alliance.c)，顶部已引入：
- `#include "alliance.h"`（自动引入 `game_types.h`）
- `#include "core.h"`（提供 `core_push_event`）
- `#include "skill.h"`（提供成员 3 的 `skill_grant` 用于技能共享与同步）
- `#include "skills/sk_passive_stats.h"`（提供 `sk_is_passive_skill`）

---

## 二、分步实训任务详解（任务 4.1 ~ 4.6）

### 任务 4.1：存活校验、空槽查找与阵亡名单数组压缩（约 55 行）

#### 1. 核心难点：为什么要做“阵亡名单压缩”？（教材第 7 章数组删除典型应用）
假设小队里原本有 `0, 1, 2` 三名成员（`count == 3`）。战斗中 `1` 号成员不幸阵亡了，如果不从 `memberIds[]` 里把它清理掉，`count` 依然是 `3`，就会错误地阻挡新成员加入！
- **原地前移删除算法（双下标法）**：定义读下标 `i` 和写下标 `writeIdx = 0`，遍历 `0 .. team->count-1`：每遇到一个存活且编号匹配的成员，就写入 `team->memberIds[writeIdx++] = mid;`；非存活成员则将它的 `allianceId` 重置为 `-1` 并跳过不写入。循环结束后更新 `team->count = writeIdx;`。

#### 2. 参考代码骨架
```c
static int is_valid_living_fleet(const GameState *s, int fleetId)
{
    if (s == NULL || fleetId < 0 || fleetId >= s->fleetCount) return 0;
    return s->fleets[fleetId].alive ? 1 : 0;
}

static int find_free_team_slot(const GameState *s)
{
    for (int t = 0; t < MAX_FLEETS; t++) {
        if (s->alliances[t].count == 0) {
            return t;
        }
    }
    return -1;
}

static void compact_team_members(GameState *s, int teamId)
{
    if (s == NULL || teamId < 0 || teamId >= MAX_FLEETS) return;
    Alliance *team = &s->alliances[teamId];

    int writeIdx = 0;
    for (int i = 0; i < team->count; i++) {
        int mid = team->memberIds[i];
        if (is_valid_living_fleet(s, mid) && s->fleets[mid].allianceId == teamId) {
            team->memberIds[writeIdx++] = mid;
        } else if (mid >= 0 && mid < s->fleetCount && s->fleets[mid].allianceId == teamId) {
            s->fleets[mid].allianceId = -1;
        }
    }
    team->count = writeIdx;
}
```

---

### 任务 4.2：安全入队、主动技能互补同步与三人群合并（约 65 行）

#### 1. 核心逻辑与双向一致性
- **双向同步原则**：`s->alliances[teamId].memberIds[]` 里存了某舰队，该舰队的 `s->fleets[fleetId].allianceId` 也必须同时等于 `teamId`。任何只改一边不改另一边的操作都会导致致命 Bug！
- **3 人上限校验**：
  - 单人入队前先压缩清理阵亡成员，再判 `team->count >= MAX_ALLIANCE_MEMBERS` 则拒绝；
  - 两队合并前先压缩两边，再判 `dst->count + src->count > MAX_ALLIANCE_MEMBERS` 则拒绝合并。
- **为什么入队互补同步时要跳过被动技能？** 如果 A 捡过 3 层血量+，B 捡过 2 层攻击+，两人一结盟若连被动也互相复制并再次互相触发，数值就会指数膨胀。因此约定：**入队/合队时仅同步双方已拥有的主动技能（`!sk_is_passive_skill`）；而结盟之后共同冒险新捡到的任何资源（含被动）再由任务 4.5 全队实时共享**。

#### 2. 参考代码骨架
```c
static int add_member_to_team(GameState *s, int teamId, int fleetId)
{
    if (teamId < 0 || teamId >= MAX_FLEETS) return 0;
    if (!is_valid_living_fleet(s, fleetId)) return 0;

    compact_team_members(s, teamId);
    Alliance *team = &s->alliances[teamId];

    for (int i = 0; i < team->count; i++) {
        if (team->memberIds[i] == fleetId) {
            s->fleets[fleetId].allianceId = teamId;
            return 1;
        }
    }
    if (team->count >= MAX_ALLIANCE_MEMBERS) {
        return 0; /* 超过三人小队编制上限 */
    }

    team->memberIds[team->count++] = fleetId;
    s->fleets[fleetId].allianceId = teamId;
    return 1;
}

static void sync_team_active_skills(GameState *s, int teamId)
{
    if (s == NULL || teamId < 0 || teamId >= MAX_FLEETS) return;
    const Alliance *team = &s->alliances[teamId];

    for (int i = 0; i < team->count; i++) {
        int srcId = team->memberIds[i];
        if (!is_valid_living_fleet(s, srcId)) continue;

        for (int sl = 0; sl < MAX_ACTIVE_SLOTS; sl++) {
            SkillType t = s->fleets[srcId].activeSlots[sl].type;
            if (!s->fleets[srcId].activeSlots[sl].owned || sk_is_passive_skill(t)) continue;

            for (int j = 0; j < team->count; j++) {
                int dstId = team->memberIds[j];
                if (dstId != srcId && is_valid_living_fleet(s, dstId)) {
                    skill_grant(s, dstId, t);
                }
            }
        }
    }
}

static int merge_two_teams(GameState *s, int dstTeamId, int srcTeamId)
{
    if (dstTeamId < 0 || dstTeamId >= MAX_FLEETS) return 0;
    if (srcTeamId < 0 || srcTeamId >= MAX_FLEETS || dstTeamId == srcTeamId) return 0;

    compact_team_members(s, dstTeamId);
    compact_team_members(s, srcTeamId);

    Alliance *dst = &s->alliances[dstTeamId];
    Alliance *src = &s->alliances[srcTeamId];
    if (dst->count + src->count > MAX_ALLIANCE_MEMBERS) {
        return 0; /* 两队合计超过 3 人，禁止合并 */
    }

    for (int i = 0; i < src->count; i++) {
        add_member_to_team(s, dstTeamId, src->memberIds[i]);
    }
    src->count = 0;
    return 1;
}
```

---

### 任务 4.3：$O(1)$ 同盟友军判定 `alliance_is_allied`（约 20 行）

#### 1. 细节提醒
- **自己不算自己的队友**（必须判 `fleetA != fleetB`），因为主炮虽然不会打自己，但大范围护盾、同盟视野或技能共享等调用方有时需要准确区分“本人”和“友军”。
- 无战队者编号为 `-1`，因此必须检查 `>= 0` 再比对相等，防止两个 `-1` 误判为同盟！

#### 2. 参考代码骨架
```c
int alliance_is_allied(const GameState *s, int fleetA, int fleetB)
{
    if (s == NULL || fleetA == fleetB) return 0;
    if (!is_valid_living_fleet(s, fleetA) || !is_valid_living_fleet(s, fleetB)) return 0;

    int teamA = s->fleets[fleetA].allianceId;
    int teamB = s->fleets[fleetB].allianceId;
    return (teamA >= 0 && teamA == teamB) ? 1 : 0;
}
```

---

### 任务 4.4：单向即时结盟状态机 `alliance_join`（约 50 行）

#### 1. 五种状态分支全梳理
1. **非法/阶段禁止**：若已进入决战/结束阶段（`s->phase != PHASE_BATTLE`）、或自己结盟自己、或任一方未存活，返回 `0`；
2. **已经同队**：调 `alliance_is_allied(s, fleetA, fleetB)` 为真，无需重复操作，返回 `0`；
3. **两人都无队（`teamA < 0 && teamB < 0`）**：寻找一个空槽位，依次将两人加入，记录 `finalTeam`；
4. **一方在队、一方无队**：把无队者加入有队者的小队（若该队已满 3 人则返回 `0`）；
5. **双方各有不同小队（`teamA >= 0 && teamB >= 0`）**：尝试合并两队（若合计超过 3 人则返回 `0`）；
6. 结盟成功后调用 `sync_team_active_skills(s, finalTeam)` 并写入 `EVT_ALLY_FORM` 事件，返回 `1`。

#### 2. 参考代码骨架
```c
int alliance_join(GameState *s, int fleetA, int fleetB)
{
    if (s == NULL || s->phase != PHASE_BATTLE) return 0;
    if (fleetA == fleetB) return 0;
    if (!is_valid_living_fleet(s, fleetA) || !is_valid_living_fleet(s, fleetB)) return 0;
    if (alliance_is_allied(s, fleetA, fleetB)) return 0;

    int teamA = s->fleets[fleetA].allianceId;
    int teamB = s->fleets[fleetB].allianceId;
    if (teamA >= 0) compact_team_members(s, teamA);
    if (teamB >= 0) compact_team_members(s, teamB);
    teamA = s->fleets[fleetA].allianceId;
    teamB = s->fleets[fleetB].allianceId;

    int finalTeam = -1;
    if (teamA < 0 && teamB < 0) {
        int freeSlot = find_free_team_slot(s);
        if (freeSlot < 0) return 0;
        if (!add_member_to_team(s, freeSlot, fleetA) || !add_member_to_team(s, freeSlot, fleetB)) {
            return 0;
        }
        finalTeam = freeSlot;
    } else if (teamA >= 0 && teamB < 0) {
        if (!add_member_to_team(s, teamA, fleetB)) return 0;
        finalTeam = teamA;
    } else if (teamA < 0 && teamB >= 0) {
        if (!add_member_to_team(s, teamB, fleetA)) return 0;
        finalTeam = teamB;
    } else {
        if (!merge_two_teams(s, teamA, teamB)) return 0;
        finalTeam = teamA;
    }

    sync_team_active_skills(s, finalTeam);
    core_push_event(s, EVT_ALLY_FORM, fleetA, fleetB, SKILL_NONE, s->fleets[fleetA].pos);
    return 1;
}
```

---

### 任务 4.5：拾取技能后的全队共享 `alliance_share_skill`（约 25 行）

#### 1. 核心易错点：务必跳过本人！
成员 3 在拾取资源时会先调用 `skill_grant` 给拾取者本人赋技能，随后才调用你的 `alliance_share_skill`。如果你在循环遍历小队名单时**没有跳过 `mateId == memberFleetId`**，当捡到“移速+”或“血量+”等可叠加被动技能时，拾取者本人会多领一份双倍属性！

#### 2. 参考代码骨架
```c
void alliance_share_skill(GameState *s, int memberFleetId, SkillType t)
{
    if (!is_valid_living_fleet(s, memberFleetId)) return;
    int teamId = s->fleets[memberFleetId].allianceId;
    if (teamId < 0 || teamId >= MAX_FLEETS) return;

    compact_team_members(s, teamId);
    const Alliance *team = &s->alliances[teamId];

    int sharedAny = 0;
    for (int i = 0; i < team->count; i++) {
        int mateId = team->memberIds[i];
        if (mateId == memberFleetId || !is_valid_living_fleet(s, mateId)) continue;
        skill_grant(s, mateId, t);
        sharedAny = 1;
    }

    if (sharedAny) {
        core_push_event(s, EVT_ALLY_SHARE, memberFleetId, teamId, t, s->fleets[memberFleetId].pos);
    }
}
```

---

### 任务 4.6：《零号皇权协定》检测与全体自动破盟 `alliance_check_dissolve`（约 45 行）

#### 1. 桶数组计数法与触发边界（教材第 7 章经典应用）
用三个量刻画当前战场态势：
- `aliveTotal`：全图当前存活舰队总数；
- `soloAlive`：存活但无任何战队的孤狼舰队数（`allianceId < 0`）；
- `distinctTeams`：存活且有战队的舰队一共属于**几种不同的**小队编号——用长度为 `MAX_FLEETS` 的整型桶数组 `int teamSeen[MAX_FLEETS] = {0};` 标记，最后数一数有几个 `1` 即可，简单又绝不出错！

**唯一解散条件**：`aliveTotal >= 2 && soloAlive == 0 && distinctTeams == 1`。
- 若只剩 1 人活着：直接让 `core.c` 判他获胜，无需解散；
- 若场上还有任何一名孤狼（`soloAlive > 0`），说明还有外部敌人，不解散；
- 若全员都是单身汉（`distinctTeams == 0`），本身就没有战队，不解散。

#### 2. 参考代码骨架
```c
static void dissolve_all_alliances(GameState *s)
{
    for (int i = 0; i < MAX_FLEETS; i++) {
        s->fleets[i].allianceId = -1;
        s->alliances[i].count = 0;
    }
    core_push_event(s, EVT_ALLY_DISBAND, -1, -1, SKILL_NONE, (Vec2){ MAP_W * 0.5f, MAP_H * 0.5f });
}

void alliance_check_dissolve(GameState *s)
{
    if (s == NULL || s->phase != PHASE_BATTLE) return;

    int aliveTotal = 0;
    int soloAlive = 0;
    int teamSeen[MAX_FLEETS] = {0};

    for (int i = 0; i < s->fleetCount; i++) {
        if (!s->fleets[i].alive) continue;
        aliveTotal++;

        int aid = s->fleets[i].allianceId;
        if (aid < 0 || aid >= MAX_FLEETS) {
            soloAlive++;
        } else {
            teamSeen[aid] = 1;
        }
    }

    int distinctTeams = 0;
    for (int t = 0; t < MAX_FLEETS; t++) {
        if (teamSeen[t]) distinctTeams++;
    }

    if (aliveTotal >= 2 && soloAlive == 0 && distinctTeams == 1) {
        dissolve_all_alliances(s);
    }
}
```

---

## 三、联调验收步骤

1. 双击根目录 `build.bat`，确认 `src/alliance.c` 0 错误 0 警告；
2. 双击 `run_game.bat` 完成四项联调检验：
   - **单向结盟与免伤**：靠近可见敌舰按 `G` 键，无需对方确认立即出现绿色同盟连线；用主激光照射该队友血条不掉血；
   - **三人上限校验**：再找一艘未结盟敌舰按 `G` 键可成功组满 3 人小队；继续尝试拉入第 4 支舰队时被上限拦截；
   - **全队技能共享**：同队任一人捡到资源后，左下角战报日志出现共享通知；
   - **终局自动破盟**：用激光消灭小队之外的所有对手后，画面顶部瞬间弹出红色 **“《零号皇权协定》触发：临时同盟已自动熔断，决死内战开启！”** 提示，原队友连线断开并进入自由互攻状态。
