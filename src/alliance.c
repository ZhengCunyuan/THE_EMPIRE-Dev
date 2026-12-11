#include "alliance.h"
#include "core.h"
#include "skill.h"
#include "skills/sk_passive_stats.h"
#include <stddef.h>

static int is_valid_living_fleet(const GameState *s, int fleetId)
{
    if (s == NULL || fleetId < 0 || fleetId >= s->fleetCount) return 0;
    return s->fleets[fleetId].alive ? 1 : 0;
}

static int find_free_team_slot(const GameState *s)
{
    for (int t = 0; t < MAX_FLEETS; t++) {
        if (s->alliances[t].count == 0) return t;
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
    if (team->count >= MAX_ALLIANCE_MEMBERS) return 0;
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
        for (int s1 = 0; s1 < MAX_ACTIVE_SLOTS; s1++) {
            SkillType t = s->fleets[srcId].activeSlots[s1].type;
            if (!s->fleets[srcId].activeSlots[s1].owned) continue;
            if (sk_is_passive_skill(t)) continue;
            for (int j = 0; j < team->count; j++) {
                int dstId = team->memberIds[j];
                if (dstId == srcId) continue;
                if (!is_valid_living_fleet(s, dstId)) continue;
                skill_grant(s, dstId, t);
            }
        }
    }
}

static int merge_two_teams(GameState *s, int dstTeamId, int srcTeamId)
{
    if (dstTeamId < 0 || dstTeamId >= MAX_FLEETS) return 0;
    if (srcTeamId < 0 || srcTeamId >= MAX_FLEETS) return 0;
    if (dstTeamId == srcTeamId) return 0;
    compact_team_members(s, dstTeamId);
    compact_team_members(s, srcTeamId);
    Alliance *dst = &s->alliances[dstTeamId];
    Alliance *src = &s->alliances[srcTeamId];
    if (dst->count + src->count > MAX_ALLIANCE_MEMBERS) return 0;
    for (int i = 0; i < src->count; i++) {
        add_member_to_team(s, dstTeamId, src->memberIds[i]);
    }
    src->count = 0;
    return 1;
}

static void dissolve_all_alliances(GameState *s)
{
    for (int i = 0; i < MAX_FLEETS; i++) {
        s->fleets[i].allianceId = -1;
        s->alliances[i].count = 0;
    }
    core_push_event(s, EVT_ALLY_DISBAND, -1, -1, SKILL_NONE, (Vec2){MAP_W * 0.5f, MAP_H * 0.5f});
}

int alliance_is_allied(const GameState *s, int fleetA, int fleetB)
{
    if (s == NULL || fleetA == fleetB) return 0;
    if (!is_valid_living_fleet(s, fleetA)) return 0;
    if (!is_valid_living_fleet(s, fleetB)) return 0;
    int teamA = s->fleets[fleetA].allianceId;
    int teamB = s->fleets[fleetB].allianceId;
    return (teamA >= 0 && teamA == teamB) ? 1 : 0;
}

int alliance_join(GameState *s, int fleetA, int fleetB)
{
    if (s == NULL || s->phase != PHASE_BATTLE) return 0;
    if (fleetA == fleetB) return 0;
    if (!is_valid_living_fleet(s, fleetA)) return 0;
    if (!is_valid_living_fleet(s, fleetB)) return 0;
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
        if (!add_member_to_team(s, freeSlot, fleetA)) return 0;
        if (!add_member_to_team(s, freeSlot, fleetB)) return 0;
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
