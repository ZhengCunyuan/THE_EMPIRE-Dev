#include "core.h"
#include "bot.h"
#include "combat.h"
#include "vision.h"
#include "alliance.h"
#include "skill.h"
#include "skills/skill_registry.h"
#include <assert.h>
#include <math.h>
#include <stdio.h>
#include <string.h>

/* =========================================================================
 * AI 公共底座自检测试程序 (empire_cli.exe)
 * 用于验证：
 *   1. 全局核心常量、星系/星球/舰队/资源初始化
 *   2. 防御减伤、护盾吸收、隐匿攻击不暴露、死亡结算
 *   3. 20 项技能与资源核心接口全部可独立正常运行
 *   4. 四位组员工程可一次性编译链接通过
 * ========================================================================= */

static int tests_run = 0;
static int tests_passed = 0;

#define CHECK(cond, msg) do { \
    tests_run++; \
    if (cond) { \
        tests_passed++; \
        printf("  [PASS] %s\n", (msg)); \
    } else { \
        printf("  [FAIL] %s (line %d)\n", (msg), __LINE__); \
    } \
} while (0)

static GameState g_testState;

static void check_v38(void)
{
    static GameState s;
    int clear = 1, safeSpawn = 1;
    for (unsigned seed = 1; seed <= 256; seed++) {
        state_init(&s, seed);
        for (int i = 0; i < s.planetCount; i++) {
            const Planet *a = &s.planets[i];
            float bound = a->radius + MAP_MARGIN + 66;
            if (a->pos.x < bound || a->pos.y < bound ||
                a->pos.x > MAP_W-bound || a->pos.y > MAP_H-bound) clear = 0;
            for (int j = 0; j < i; j++) {
                const Planet *b = &s.planets[j];
                if (core_dist(a->pos,b->pos) < a->radius+b->radius+170) clear = 0;
            }
            for (int j = 0; j < s.fleetCount; j++)
                if (core_dist(a->pos,s.fleets[j].pos) < a->radius+FLEET_RADIUS+59) safeSpawn = 0;
        }
    }
    CHECK(clear && safeSpawn, "256 组星图的资源环、航路与出生点有足够净空");
    state_init(&s, 38);
    Fleet *f = s.fleets;
    f[0].pos = (Vec2){1000,1000};
    f[1].pos = (Vec2){1000,850};  /* 最近可见敌舰 */
    f[2].pos = (Vec2){1190,1000};
    f[3].pos = (Vec2){900,1000};  /* 迷雾 */
    f[4].pos = (Vec2){1000,1090}; /* 盟友 */
    f[5].pos = (Vec2){1040,1040};
    f[5].alive = 0;
    alliance_join(&s, 0, 4);
    for (int i = 1; i < MAX_FLEETS; i++) s.visible[0][i] = i != 3;
    sk14_cast_heavy_laser(&s, 0, f[2].pos);
    CHECK(f[1].hp < f[1].maxHp && f[2].hp == f[2].maxHp && f[4].hp == f[4].maxHp,
          "远程激光优先瞄准最近可见敌舰，忽略盟友、阵亡和迷雾目标");
    s.visible[0][1] = 0;
    f[2].pos = (Vec2){1800,1000};
    sk14_cast_heavy_laser(&s, 0, f[3].pos);
    CHECK(f[3].hp < f[3].maxHp, "仅有射程外目标时保留手动方向");
    skill_grant(&s,0,SKILL_HEAL);
    skill_grant(&s,0,SKILL_PERM_ENERGY);
    skill_grant(&s,0,SKILL_BLINK);
    CHECK(f[0].grants[20] == 1 && f[0].grants[19] == 1 && f[0].grants[3] == 1,
          "即时修复、被动、主动均记录获得次数");

    state_init(&s, 45);
    Command cmd[MAX_FLEETS];
    f[1].pos = (Vec2){1100,1000};
    f[0].pos = (Vec2){1000,1000};
    for (int j = 0; j < MAX_FLEETS; j++) s.visible[1][j] = j == 0;
    skill_grant(&s,1,SKILL_RING_BURST);
    bot_generate_commands(&s,cmd,MAX_FLEETS,.016f);
    CHECK(!cmd[1].firingLaser && cmd[1].castSlot < 0, "AI 遭遇时有反应延迟");
    for (int k = 0; k < 50; k++) bot_generate_commands(&s,cmd,MAX_FLEETS,.016f);
    f[0].pos.y += 35;
    bot_generate_commands(&s,cmd,MAX_FLEETS,.016f);
    CHECK(f[1].botLocked && cmd[1].aimWorldPos.y == 1000 && cmd[1].castSlot < 0,
          "AI 锁定后间隔更新目标，避免连放技能");
}

int main(void)
{
    printf("============================================================\n");
    printf("  《帝国余烬：暗林法则》 C 核心公共底座 & 20 项技能与资源自检\n");
    printf("  制作团队：南京大学新生学院 · 《智能程序设计-C》课程设计 · THE EMPIRE 项目组\n");
    printf("============================================================\n\n");

    /* 1. 初始化检验 */
    state_init(&g_testState, 20261202u);
    CHECK(g_testState.starSystemCount == MAX_STAR_SYSTEMS, "6 大星系初始化完成");
    CHECK(g_testState.planetCount == MAX_PLANETS, "14 颗星球初始化完成");
    CHECK(g_testState.fleetCount == MAX_FLEETS, "6 支舰队随机分散初始化完成");

    int minSpawnOk = 1;
    for (int i = 0; i < g_testState.fleetCount; i++) {
        for (int j = i + 1; j < g_testState.fleetCount; j++) {
            if (core_dist(g_testState.fleets[i].pos, g_testState.fleets[j].pos) < 120.0f) {
                minSpawnOk = 0;
            }
        }
    }
    CHECK(minSpawnOk, "开局舰队坐标防重叠检验");

    /* 2. 被动叠加技能检验 (5, 6, 10, 15, 16, 17) */
    Fleet *p0 = &g_testState.fleets[0];
    float origMaxHp = p0->maxHp;
    skill_catalog_grant(p0, SKILL_PERM_SPEED);
    skill_catalog_grant(p0, SKILL_PERM_SPEED);
    skill_catalog_grant(p0, SKILL_PERM_ATK);
    skill_catalog_grant(p0, SKILL_PERM_VISION);
    skill_catalog_grant(p0, SKILL_PERM_RANGE);
    skill_catalog_grant(p0, SKILL_PERM_DEFENSE);
    skill_catalog_grant(p0, SKILL_PERM_HP);
    CHECK(sk_calc_move_speed_mult(&g_testState, 0) > 1.15f, "技能5：长期移速提升叠加生效");
    CHECK(sk_calc_attack_mult(&g_testState, 0) > 1.11f, "技能6：攻击力提升叠加生效");
    CHECK(sk_calc_extra_vision(p0) == SK10_VISION_PER_STACK, "技能10：视野扩大叠加生效");
    CHECK(sk_calc_extra_range(p0) == SK15_RANGE_PER_STACK, "技能15：射程提高叠加生效");
    CHECK(sk_calc_extra_defense(p0) == SK16_DEFENSE_PER_STACK, "技能16：防御提高叠加生效");
    CHECK(p0->maxHp > origMaxHp, "技能17：血量永久提高生效");

    /* 3. 技能 1 范围攻击 & 技能 14 强力激光(不暴露位置) */
    Fleet *p1 = &g_testState.fleets[1];
    p1->pos = (Vec2){ p0->pos.x + 120.0f, p0->pos.y };
    float hpBefore = p1->hp;
    skill_catalog_grant(p0, SKILL_RING_BURST);
    CHECK(skill_catalog_cast(&g_testState, 0, 0, p1->pos, -1) == 1, "技能1：范围攻击释放成功");
    CHECK(p1->hp < hpBefore, "技能1：范围内敌舰受到脉冲伤害");

    p0->combatRevealTimer = 0.0f;
    p1->pos = (Vec2){ p0->pos.x + 360.0f, p0->pos.y };
    hpBefore = p1->hp;
    skill_catalog_grant(p0, SKILL_HEAVY_LASER);
    CHECK(skill_catalog_cast(&g_testState, 0, 1, p1->pos, -1) == 1, "技能14：强力激光释放成功");
    CHECK(p1->hp < hpBefore && p0->combatRevealTimer == 0.0f, "技能14：超远高伤命中且不暴露自身位置");

    /* 4. 技能 2 个人护盾 / 技能 3 闪烁充能 / 技能 8 大范围护盾 */
    skill_catalog_grant(p1, SKILL_PERSONAL_SHIELD);
    skill_catalog_cast(&g_testState, 1, 0, p1->pos, -1);
    CHECK(sk_fleet_has_shield(&g_testState, 1) == 1, "技能2：持续护盾开启生效");

    skill_catalog_grant(p0, SKILL_BLINK);
    Vec2 oldPos = p0->pos;
    CHECK(skill_catalog_cast(&g_testState, 0, 2, (Vec2){ oldPos.x + 200.0f, oldPos.y }, -1) == 1, "技能3：第1段闪烁瞬移成功");
    skill_catalog_tick(&g_testState, SK03_CAST_COOLDOWN + 0.05f);
    CHECK(skill_catalog_cast(&g_testState, 0, 2, (Vec2){ oldPos.x + 400.0f, oldPos.y }, -1) == 1, "技能3：连续第2段闪烁成功");

    skill_catalog_grant(p0, SKILL_DOME_SHIELD);
    CHECK(skill_catalog_cast(&g_testState, 0, 3, p0->pos, -1) == 1, "技能8：大范围穹顶护盾部署成功");
    CHECK(sk08_is_protected_by_dome(&g_testState, 0, NULL) == 1, "技能8：范围内舰队获得护盾庇护");

    /* 5. 技能 4 军团 AI / 技能 9 探照灯 / 技能 11 幻影 / 技能 12 模糊雷达 / 技能 13 星球隐形炮台 */
    skill_catalog_grant(p0, SKILL_LEGION);
    CHECK(skill_catalog_cast(&g_testState, 0, 4, p0->pos, -1) == 1, "技能4：军团 AI 小型护卫舰出击");

    skill_catalog_grant(p0, SKILL_SEARCHLIGHT);
    Vec2 lightPos = { p0->pos.x + 450.0f, p0->pos.y };
    CHECK(skill_catalog_cast(&g_testState, 0, 5, lightPos, -1) == 1, "技能9：探照灯部署成功");
    CHECK(sk_unit_grants_vision_to_point(&g_testState, 0, lightPos) == 1, "技能9：探照灯点亮指定区域视野");

    skill_catalog_grant(p0, SKILL_PHANTOM);
    Vec2 phantomPos = { p0->pos.x + 250.0f, p0->pos.y + 120.0f };
    CHECK(skill_catalog_cast(&g_testState, 0, 6, phantomPos, -1) == 1, "技能11：幻影生成成功");
    CHECK(sk_unit_grants_vision_to_point(&g_testState, 0, phantomPos) == 1, "技能11：幻影提供自身周围视野");

    /* 星球炮台部署与伏击测试 */
    Fleet *p2 = &g_testState.fleets[2];
    p2->pos = (Vec2){ g_testState.planets[0].pos.x + 50.0f, g_testState.planets[0].pos.y };
    skill_catalog_grant(p2, SKILL_PLANET_TURRET);
    CHECK(skill_catalog_cast(&g_testState, 2, 0, g_testState.planets[0].pos, -1) == 1, "技能13：星球隐形炮台部署成功");
    int turretIdx = g_testState.planets[0].turretUnitId;
    CHECK(turretIdx >= 0 && g_testState.units[turretIdx].stealthed == 1, "技能13：炮台对一般视野默认保持隐藏");

    /* 技能 12 雷达模糊探测 */
    p2->pos = (Vec2){ p0->pos.x + 420.0f, p0->pos.y };
    skill_catalog_grant(p0, SKILL_RADAR);
    skill_catalog_cast(&g_testState, 0, 7, p0->pos, -1);
    sk12_update_radar_blips(&g_testState);
    CHECK(g_testState.radarBlipCount[0] >= 1, "技能12：雷达在半径内标出模糊敌方信号");

    /* 6. 技能 7 干扰 & 技能 18 入侵（对有护盾目标无效，对无护盾无队友目标瘫痪） */
    p1->pos = (Vec2){ p0->pos.x + 140.0f, p0->pos.y };
    skill_catalog_grant(p1, SKILL_JAMMING);
    skill_catalog_cast(&g_testState, 1, 1, p1->pos, -1);
    CHECK(sk07_is_fleet_jammed(&g_testState, 0) == 1, "技能7：干扰降低敌军移速与攻击生效");

    /* p1 有个人护盾 -> 入侵必须失败 */
    g_testState.visible[0][1] = 1;
    CHECK(sk18_cast_invasion(&g_testState, 0, 1, p1->pos) == 0, "技能18：对有护盾敌军入侵无效");

    /* p1 护盾结束后 -> 入侵引导成功，无队友时彻底停止一切行动 */
    p1->personalShieldTimer = 0.0f;
    CHECK(sk18_cast_invasion(&g_testState, 0, 1, p1->pos) == 1, "技能18：对无护盾敌军开始入侵引导");
    sk18_tick_invasions(&g_testState, SK18_CHANNEL_TIME + 0.1f);
    CHECK(p1->invadedTimer > 0.0f, "技能18：入侵引导完成，目标进入被劫持状态");

    Command testCmds[MAX_FLEETS];
    memset(testCmds, 0, sizeof(testCmds));
    testCmds[1].fleetId = 1;
    testCmds[1].moveDir = (Vec2){ 1.0f, 0.0f };
    testCmds[1].firingLaser = 1;
    testCmds[1].castSlot = 0;
    sk18_apply_command_hijack(&g_testState, testCmds, MAX_FLEETS);
    CHECK(testCmds[1].firingLaser == 0 && fabsf(testCmds[1].moveDir.x) < 1e-6f, "技能18：无队友敌军被入侵后停止一切行动");

    /* 7. 成员 1 战斗模块全流程与第 9 章文件操作自检 */
    GameState combatTest;
    state_init(&combatTest, 998877u);
    /* 把所有星球暂时移出测试走廊，确保纯移动与激光测试不受无关星球遮挡 */
    for (int p = 0; p < combatTest.planetCount; p++) {
        combatTest.planets[p].pos = (Vec2){ 2900.0f, 2100.0f };
    }
    combatTest.planets[0].pos = (Vec2){ 1200.0f, 1200.0f };
    combatTest.planets[0].radius = 45.0f;

    Command cCmds[MAX_FLEETS];
    memset(cCmds, 0, sizeof(cCmds));
    for (int i = 0; i < MAX_FLEETS; i++) {
        cCmds[i].fleetId = i;
        combatTest.fleets[i].pos = (Vec2){ 2600.0f, 300.0f + (float)i * 120.0f };
    }

    /* 7a. 斜向单位化移动测试 */
    Fleet *cf0 = &combatTest.fleets[0];
    cf0->pos = (Vec2){ 500.0f, 500.0f };
    cCmds[0].moveDir = (Vec2){ 1.0f, 1.0f };
    cCmds[0].aimWorldPos = (Vec2){ 600.0f, 500.0f };
    combat_update(&combatTest, cCmds, 1, 0.5f);
    float movedDist = core_dist((Vec2){ 500.0f, 500.0f }, cf0->pos);
    CHECK(fabsf(movedDist - BASE_MOVE_SPEED * 0.5f) < 0.5f, "成员1：斜向移动方向单位化无超速偏差");

    /* 7b. 地图边界钳制测试 */
    cf0->pos = (Vec2){ 5.0f, 5.0f };
    cCmds[0].moveDir = (Vec2){ -1.0f, -1.0f };
    combat_update(&combatTest, cCmds, 1, 0.5f);
    CHECK(fabsf(cf0->pos.x - FLEET_RADIUS) < 1e-3f && fabsf(cf0->pos.y - FLEET_RADIUS) < 1e-3f,
          "成员1：地图左上角双轴边界钳制正确");

    /* 7c. 星球防穿模推离（含圆心完全重合兜底） */
    cf0->pos = combatTest.planets[0].pos;
    cCmds[0].moveDir = (Vec2){ 0.0f, 0.0f };
    combat_update(&combatTest, cCmds, 1, 0.016f);
    float planetDist = core_dist(cf0->pos, combatTest.planets[0].pos);
    CHECK(fabsf(planetDist - (combatTest.planets[0].radius + FLEET_RADIUS)) < 0.5f,
          "成员1：星球圆心重合防穿模推离至表面成功");

    /* 7d. 固定角速度激光跨越 +-PI 分界线最短弧旋转 */
    cf0->pos = (Vec2){ 500.0f, 500.0f };
    cf0->laserAngle = 3.0f;
    cCmds[0].aimWorldPos = (Vec2){ 300.0f, 470.0f }; /* 目标角约 -2.99 rad，最短路径应正方向递增 */
    combat_update(&combatTest, cCmds, 1, 0.1f);
    CHECK(fabsf(cf0->laserAngle - (3.0f + LASER_ANGULAR_SPEED * 0.1f)) < 1e-3f,
          "成员1：激光跨+-PI边界沿最短弧以固定角速度平滑旋转");

    /* 7e. 射线最近目标截断、背后目标免疫、隐形炮台忽略与持续扣血 */
    cf0->laserAngle = 0.0f;
    cCmds[0].aimWorldPos = (Vec2){ 900.0f, 500.0f };
    cCmds[0].firingLaser = 1;
    Fleet *cf1 = &combatTest.fleets[1]; /* 正前方近处敌舰 */
    Fleet *cf2 = &combatTest.fleets[2]; /* 正前方远处被遮挡敌舰 */
    Fleet *cf3 = &combatTest.fleets[3]; /* 背后敌舰 */
    cf1->pos = (Vec2){ 620.0f, 500.0f };
    cf2->pos = (Vec2){ 700.0f, 500.0f };
    cf3->pos = (Vec2){ 400.0f, 500.0f };
    float hp1Before = cf1->hp;
    float hp2Before = cf2->hp;
    float hp3Before = cf3->hp;

    /* 在光路中间放一个未显形隐形炮台（应被主激光跳过不挡光束） */
    combatTest.units[0].alive = 1;
    combatTest.units[0].type = UNIT_PLANET_TURRET;
    combatTest.units[0].ownerFleetId = 1;
    combatTest.units[0].pos = (Vec2){ 560.0f, 500.0f };
    combatTest.units[0].radius = 15.0f;
    combatTest.units[0].hp = 100.0f;
    combatTest.units[0].stealthed = 1;
    combatTest.units[0].revealTimer = 0.0f;

    combat_update(&combatTest, cCmds, 1, 0.1f);
    CHECK(cf1->hp < hp1Before && fabsf(cf0->laserCurrentLength - 120.0f) < 1.0f,
          "成员1：主激光精确截断在最近敌舰并造成持续扣血");
    CHECK(cf2->hp == hp2Before && cf3->hp == hp3Before && combatTest.units[0].hp == 100.0f,
          "成员1：激光不穿透前排敌舰、不误伤背后目标且跳过未显形隐形炮台");

    /* 7f. 第 9 章文件操作：战报导出、文件大小/行数巡检、配置文件加载与重置 */
    const char *reportPath = "build/combat_report_test.txt";
    const char *cfgPath    = "build/combat_cfg_test.txt";
    long reportBytes = 0;
    int reportLines = 0;
    CHECK(combat_export_report(&combatTest, reportPath) == 1, "成员1(第9章)：战报文本文件导出成功");
    CHECK(combat_inspect_report(reportPath, &reportBytes, &reportLines) == 1 &&
          reportBytes > 100L && reportLines >= 9,
          "成员1(第9章)：fseek/ftell/fgets 巡检战报字节数与行数成功");

    FILE *cfgFp = fopen(cfgPath, "w");
    if (cfgFp != NULL) {
        fprintf(cfgFp, "laser_angular_speed 5.0\ndps_scale 1.5\n");
        fclose(cfgFp);
    }
    CHECK(combat_load_config(cfgPath) == 1, "成员1(第9章)：fscanf 解析战斗配置文件成功");
    cf0->laserAngle = 0.0f;
    cCmds[0].aimWorldPos = (Vec2){ 500.0f, 700.0f }; /* +PI/2 */
    cCmds[0].firingLaser = 0;
    combat_update(&combatTest, cCmds, 1, 0.1f);
    CHECK(fabsf(cf0->laserAngle - 0.5f) < 1e-3f, "成员1(第9章)：加载配置后的激光角速度 5.0 生效");
    combat_reset_config();
    remove(reportPath);
    remove(cfgPath);

    /* 8. 成员 2(战争迷雾) & 成员 4(三人结盟与破盟) & 成员1+2+4跨模块联调自检 */
    GameState integ;
    state_init(&integ, 13579u);
    for (int p = 0; p < integ.planetCount; p++) {
        integ.planets[p].pos = (Vec2){ 2900.0f, 2100.0f };
    }
    integ.fleets[0].pos = (Vec2){ 400.0f, 400.0f };
    integ.fleets[1].pos = (Vec2){ 900.0f, 400.0f };  /* 距 0 号 500 > BASE_VISION_RADIUS(280) */
    integ.fleets[2].pos = (Vec2){ 550.0f, 400.0f };  /* 距 0 号 150 <= 280 */
    integ.fleets[3].pos = (Vec2){ 1600.0f, 1600.0f };
    integ.fleets[4].pos = (Vec2){ 2000.0f, 1600.0f };
    integ.fleets[5].pos = (Vec2){ 2400.0f, 1600.0f };

    /* 放置两份测试资源：0号视野外(r0) 与 0号视野内(r1) */
    integ.resources[0].alive = 1;
    integ.resources[0].pos = (Vec2){ 920.0f, 420.0f };
    integ.resources[1].alive = 1;
    integ.resources[1].pos = (Vec2){ 480.0f, 400.0f };

    /* 在 0 号视野内放置敌方隐形星球炮台 */
    integ.units[0].alive = 1;
    integ.units[0].type = UNIT_PLANET_TURRET;
    integ.units[0].ownerFleetId = 2;
    integ.units[0].pos = (Vec2){ 500.0f, 420.0f };
    integ.units[0].stealthed = 1;
    integ.units[0].revealTimer = 0.0f;

    vision_update(&integ);
    CHECK(vision_is_visible(&integ, 0, 1) == 0 && vision_is_visible(&integ, 0, 2) == 1,
          "成员2：视野外敌舰隐藏、视野内敌舰可见");
    CHECK(integ.resourceVisible[0][0] == 0 && integ.resourceVisible[0][1] == 1,
          "成员2：迷雾外资源隐藏、迷雾内资源可见");
    CHECK(integ.unitVisible[0][0] == 0,
          "成员2：未显形星球隐形炮台在视野内仍保持隐藏");

    integ.units[0].revealTimer = 2.0f;
    vision_update(&integ);
    CHECK(integ.unitVisible[0][0] == 1,
          "成员2：隐形炮台伏击显形后可被侦测");

    /* 探照灯远距照亮 1 号敌舰与 r0 资源 */
    integ.units[1].alive = 1;
    integ.units[1].type = UNIT_SEARCHLIGHT;
    integ.units[1].ownerFleetId = 0;
    integ.units[1].pos = (Vec2){ 880.0f, 400.0f };
    integ.units[1].visionRadius = 260.0f;
    vision_update(&integ);
    CHECK(vision_is_visible(&integ, 0, 1) == 1 && integ.resourceVisible[0][0] == 1,
          "成员2：探照灯远程点亮敌舰与迷雾外资源");

    /* 成员 4 单向即时结盟、同盟激光免伤、3 人上限与阵亡名额腾出 */
    CHECK(alliance_join(&integ, 0, 1) == 1 && alliance_is_allied(&integ, 0, 1) == 1,
          "成员4：单方面即时结盟成功");

    /* 成员 1 + 成员 4 联调：0 号用主激光照射同盟队友 1 号，队友必须不掉血 */
    integ.fleets[1].pos = (Vec2){ 520.0f, 400.0f };
    integ.fleets[2].pos = (Vec2){ 1800.0f, 1800.0f };
    integ.fleets[0].laserAngle = 0.0f;
    float allyHpBefore = integ.fleets[1].hp;
    Command allyFireCmd = { 0 };
    allyFireCmd.fleetId = 0;
    allyFireCmd.aimWorldPos = integ.fleets[1].pos;
    allyFireCmd.firingLaser = 1;
    combat_update(&integ, &allyFireCmd, 1, 0.2f);
    CHECK(integ.fleets[1].hp == allyHpBefore,
          "联调(成员1+成员4)：同盟队友承受主激光照射完全免伤");

    CHECK(alliance_join(&integ, 0, 2) == 1, "成员4：第3名成员加入三人小队成功");
    CHECK(alliance_join(&integ, 0, 3) == 0, "成员4：小队满3人后拒绝第4名成员加入");

    /* 2 号成员阵亡后，压缩名单腾出名额，3 号应能顺利补入 */
    integ.fleets[2].alive = 0;
    CHECK(alliance_join(&integ, 0, 3) == 1 && alliance_is_allied(&integ, 0, 3) == 1,
          "成员4：队内成员阵亡后压缩名额并允许新队友补入");

    /* 清灭同盟外剩余全部敌人(4、5 号)，推进主循环验证《零号皇权协定》自动破盟 */
    integ.fleets[4].alive = 0;
    integ.fleets[5].alive = 0;
    Command idleCmds[MAX_FLEETS];
    memset(idleCmds, 0, sizeof(idleCmds));
    for (int i = 0; i < MAX_FLEETS; i++) idleCmds[i].fleetId = i;
    state_update(&integ, idleCmds, MAX_FLEETS, 0.016f);
    CHECK(alliance_is_allied(&integ, 0, 1) == 0 &&
          integ.fleets[0].allianceId == -1 &&
          integ.phase == PHASE_SHOWDOWN,
          "联调(核心+成员4)：外敌清零后触发《零号皇权协定》全体自动破盟并切入决战阶段");

    /* ==================== 9. 成员 3：资源 / 背包 / 继承 / 属性 ==================== */
    printf("\n[9] 成员 3 资源与技能背包 (skill.c)\n");
    static GameState m3;
    state_init(&m3, 24680u);

    int resOk = 1, gapOk = 1;
    for (int r = 0; r < MAX_RESOURCES; r++) {
        const Resource *rs = &m3.resources[r];
        SkillType want = r < 18 ? (SkillType)(r + 1) : SKILL_NONE;
        if (!rs->alive || rs->pos.x < 40.0f || rs->pos.x > MAP_W - 40.0f ||
            rs->pos.y < 40.0f || rs->pos.y > MAP_H - 40.0f ||
            rs->grant <= SKILL_NONE || rs->grant >= SKILL_COUNT ||
            (want != SKILL_NONE && rs->grant != want)) resOk = 0;
        for (int q = 0; q < r; q++)
            if (core_dist_sq(rs->pos, m3.resources[q].pos) < 1.0f) gapOk = 0;
    }
    CHECK(resOk, "成员3：生成 28 个资源，前 18 个依次覆盖技能 1..18，且位于地图边距内");
    CHECK(gapOk, "成员3：资源之间不出现完全重叠");

    /* 主动技能升级：重复获得同一技能冷却缩短 5% */
    for (int i = 0; i < MAX_FLEETS; i++) {
        memset(m3.fleets[i].activeSlots, 0, sizeof(m3.fleets[i].activeSlots));
        memset(m3.fleets[i].passiveStacks, 0, sizeof(m3.fleets[i].passiveStacks));
        m3.fleets[i].allianceId = -1;
        m3.fleets[i].jammingTimer = 0.0f;
    }
    skill_grant(&m3, 0, SKILL_RING_BURST);
    float cd1 = m3.fleets[0].activeSlots[0].maxCooldown;
    skill_grant(&m3, 0, SKILL_RING_BURST);
    float cd2 = m3.fleets[0].activeSlots[0].maxCooldown;
    CHECK(m3.fleets[0].activeSlots[0].type == SKILL_RING_BURST &&
          m3.fleets[0].activeSlots[1].owned == 0 && cd2 < cd1,
          "成员3：重复获得主动技能不重复占槽，而是升级缩短冷却");

    /* 被动叠加与血量扩容 */
    float hp0 = m3.fleets[0].maxHp;
    skill_grant(&m3, 0, SKILL_PERM_HP);
    skill_grant(&m3, 0, SKILL_PERM_SPEED);
    skill_grant(&m3, 0, SKILL_PERM_SPEED);
    CHECK(m3.fleets[0].maxHp > hp0 && m3.fleets[0].passiveStacks[SKILL_PERM_SPEED] == 2 &&
          skill_get_move_speed_mult(&m3, 0) > 1.0f,
          "成员3：被动技能叠加生效（血量扩容、移速倍率提升）");

    skill_grant(&m3, 0, SKILL_PERM_DEFENSE);
    skill_grant(&m3, 0, SKILL_PERM_RANGE);
    skill_grant(&m3, 0, SKILL_PERM_VISION);
    skill_grant(&m3, 0, SKILL_PERM_ATK);
    CHECK(skill_get_extra_defense(&m3, 0) > 0.0f && skill_get_extra_range(&m3, 0) > 0.0f &&
          skill_get_extra_vision(&m3, 0) > 0.0f && skill_get_attack_mult(&m3, 0) > 1.0f,
          "成员3：五个属性查询接口均返回加成");

    /* 拾取 + 战队共享 */
    for (int r = 0; r < MAX_RESOURCES; r++) m3.resources[r].alive = 0;
    alliance_join(&m3, 0, 1);
    m3.resources[0].alive = 1;
    m3.resources[0].grant = SKILL_PERM_VISION;
    m3.resources[0].pos = m3.fleets[0].pos;
    int v0 = m3.fleets[0].passiveStacks[SKILL_PERM_VISION];
    int v1 = m3.fleets[1].passiveStacks[SKILL_PERM_VISION];
    skill_update_resources(&m3);
    CHECK(m3.resources[0].alive == 0 &&
          m3.fleets[0].passiveStacks[SKILL_PERM_VISION] == v0 + 1 &&
          m3.fleets[1].passiveStacks[SKILL_PERM_VISION] == v1 + 1,
          "联调(成员3+成员4)：拾取资源后本人获得 1 层，队友同步共享 1 层");

    /* 施法：星环震荡波进入冷却 */
    Command cc;
    memset(&cc, 0, sizeof(cc));
    cc.fleetId = 0; cc.castSlot = 0; cc.skillTargetFleetId = -1; cc.requestAllyFleetId = -1;
    skill_handle_commands(&m3, &cc, 1);
    CHECK(m3.fleets[0].activeSlots[0].cooldown > 0.0f, "成员3：技能槽施法后进入冷却");

    /* 击杀继承：主动全继承、被动继承 50% 向上取整 */
    memset(m3.fleets[3].activeSlots, 0, sizeof(m3.fleets[3].activeSlots));
    memset(m3.fleets[3].passiveStacks, 0, sizeof(m3.fleets[3].passiveStacks));
    m3.fleets[3].alive = 1;
    skill_grant(&m3, 3, SKILL_BLINK);
    for (int k = 0; k < 3; k++) skill_grant(&m3, 3, SKILL_PERM_ATK);
    m3.fleets[3].alive = 0;
    int atkBefore = m3.fleets[0].passiveStacks[SKILL_PERM_ATK];
    skill_inherit(&m3, 0, 3);
    int hasBlink = 0;
    for (int k = 0; k < MAX_ACTIVE_SLOTS; k++)
        if (m3.fleets[0].activeSlots[k].owned && m3.fleets[0].activeSlots[k].type == SKILL_BLINK) hasBlink = 1;
    CHECK(hasBlink && m3.fleets[0].passiveStacks[SKILL_PERM_ATK] == atkBefore + 2,
          "成员3：击杀继承全部主动技能，被动 3 层继承 2 层（50% 向上取整）");

    printf("\n------------------------------------------------------------\n");
    check_v38();
    printf("自检完成: %d / %d 项测试通过！\n", tests_passed, tests_run);
    printf("============================================================\n");
    return (tests_passed == tests_run) ? 0 : 1;
}
