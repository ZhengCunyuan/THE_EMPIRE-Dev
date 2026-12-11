#include "skills/sk_passive_stats.h"
#include "skills/sk_control.h"
#include <stddef.h>

int sk_is_passive_skill(SkillType t)
{
    return (t == SKILL_PERM_SPEED ||
            t == SKILL_PERM_ATK ||
            t == SKILL_PERM_VISION ||
            t == SKILL_PERM_RANGE ||
            t == SKILL_PERM_DEFENSE ||
            t == SKILL_PERM_HP ||
            t == SKILL_PERM_ENERGY ||
            t == SKILL_HEAL);
}

void sk_passive_apply_stack(Fleet *f, SkillType t, int stacks)
{
    if (!f || stacks <= 0 || t <= SKILL_NONE || t >= SKILL_COUNT) return;
    if (!sk_is_passive_skill(t)) return;

    /* 技能 20：血量恢复为即时补给，不计入被动叠加层数 */
    if (t == SKILL_HEAL) {
        float heal = f->maxHp * HEAL_RESOURCE_RATIO;
        if (heal < HEAL_RESOURCE_MIN_HP) heal = HEAL_RESOURCE_MIN_HP;
        f->hp += heal * (float)stacks;
        if (f->hp > f->maxHp) f->hp = f->maxHp;
        return;
    }

    f->passiveStacks[t] += stacks;

    /* 技能 17：血量提高——拾取后同步永久提升最大血量与当前血量 */
    if (t == SKILL_PERM_HP) {
        float bonus = SK17_HP_PER_STACK * (float)stacks;
        f->maxHp += bonus;
        f->hp += bonus;
        if (f->hp > f->maxHp) {
            f->hp = f->maxHp;
        }
    } else if (t == SKILL_PERM_ENERGY) {
        /* 技能 19：激光充能上限提高——扩容上限并同步补能 */
        float add = LASER_ENERGY_PER_STACK * (float)stacks;
        f->laserMaxEnergy += add;
        if (f->laserMaxEnergy > LASER_MAX_ENERGY_CAP) {
            f->laserMaxEnergy = LASER_MAX_ENERGY_CAP;
        }
        f->laserEnergy += add;
        if (f->laserEnergy > f->laserMaxEnergy) {
            f->laserEnergy = f->laserMaxEnergy;
        }
        if (f->laserOverheated && f->laserEnergy >= f->laserMaxEnergy * LASER_OVERHEAT_RECOVER_PCT) {
            f->laserOverheated = 0;
        }
    }
}

float sk_calc_move_speed_mult(const GameState *s, int fleetId)
{
    if (!s || fleetId < 0 || fleetId >= s->fleetCount) return 1.0f;
    const Fleet *f = &s->fleets[fleetId];

    /* 技能 5：长期移速提升（可叠加） */
    float mult = 1.0f + (float)f->passiveStacks[SKILL_PERM_SPEED] * SK05_SPEED_BONUS_PER_STACK;

    /* 技能 7：若处于敌方干扰力场中，移速降低 */
    if (sk07_is_fleet_jammed(s, fleetId)) {
        mult *= SK07_ENEMY_SPEED_MULT;
    }
    return mult;
}

float sk_calc_attack_mult(const GameState *s, int fleetId)
{
    if (!s || fleetId < 0 || fleetId >= s->fleetCount) return 1.0f;
    const Fleet *f = &s->fleets[fleetId];

    /* 技能 6：攻击力提升（可叠加） */
    float mult = 1.0f + (float)f->passiveStacks[SKILL_PERM_ATK] * SK06_ATK_BONUS_PER_STACK;

    /* 技能 7：若处于敌方干扰力场中，攻击力降低 */
    if (sk07_is_fleet_jammed(s, fleetId)) {
        mult *= SK07_ENEMY_ATK_MULT;
    }
    return mult;
}

float sk_calc_extra_vision(const Fleet *f)
{
    if (!f) return 0.0f;
    /* 技能 10：视野扩大（可叠加） */
    return (float)f->passiveStacks[SKILL_PERM_VISION] * SK10_VISION_PER_STACK;
}

float sk_calc_extra_range(const Fleet *f)
{
    if (!f) return 0.0f;
    /* 技能 15：射程提高（可叠加） */
    return (float)f->passiveStacks[SKILL_PERM_RANGE] * SK15_RANGE_PER_STACK;
}

float sk_calc_extra_defense(const Fleet *f)
{
    if (!f) return 0.0f;
    /* 技能 16：防御提高（可叠加） */
    return (float)f->passiveStacks[SKILL_PERM_DEFENSE] * SK16_DEFENSE_PER_STACK;
}
