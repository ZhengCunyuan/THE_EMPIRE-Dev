#include "vision.h"
#include "core.h"
#include "skill.h"
#include "alliance.h"

#include <stddef.h>

static void clear_all_vision_tables(GameState *s)
{
    int i;
    int j;
    int u;
    int r;

    if (s == NULL) {
        return;
    }

    for (i = 0; i < MAX_FLEETS; i++) {
        for (j = 0; j < MAX_FLEETS; j++) {
            s->visible[i][j] = 0;
        }
        for (u = 0; u < MAX_DEPLOYED_UNITS; u++) {
            s->unitVisible[i][u] = 0;
        }
        for (r = 0; r < MAX_RESOURCES; r++) {
            s->resourceVisible[i][r] = 0;
        }
    }
}

static float calc_fleet_vision_radius(const GameState *s, int fleetId)
{
    float radius;

    if (s == NULL) {
        return 0.0f;
    }
    if (fleetId < 0 || fleetId >= s->fleetCount) {
        return 0.0f;
    }
    if (!s->fleets[fleetId].alive) {
        return 0.0f;
    }

    radius = s->fleets[fleetId].baseVision
           + skill_get_extra_vision(s, fleetId);

    if (radius < 0.0f) {
        radius = 0.0f;
    }
    return radius;
}

static int is_point_in_circle(Vec2 center, float radius, Vec2 pt)
{
    float distanceSq;

    if (radius <= 0.0f) {
        return 0;
    }

    distanceSq = core_dist_sq(center, pt);
    if (distanceSq <= radius * radius) {
        return 1;
    }
    return 0;
}

static int check_beacon_vision(const GameState *s, int viewerFleetId, Vec2 pt)
{
    int u;

    if (s == NULL) {
        return 0;
    }

    for (u = 0; u < MAX_DEPLOYED_UNITS; u++) {
        const DeployedUnit *du = &s->units[u];
        int ownerId;

        if (!du->alive) {
            continue;
        }
        if (du->type != UNIT_SEARCHLIGHT && du->type != UNIT_PHANTOM) {
            continue;
        }
        if (du->visionRadius <= 0.0f) {
            continue;
        }

        ownerId = du->ownerFleetId;
        if (ownerId < 0 || ownerId >= s->fleetCount) {
            continue;
        }

        if (ownerId == viewerFleetId ||
            alliance_is_allied(s, viewerFleetId, ownerId)) {
            if (is_point_in_circle(du->pos, du->visionRadius, pt)) {
                return 1;
            }
        }
    }

    return 0;
}

int vision_is_point_visible(const GameState *s, int viewerFleetId, Vec2 pt)
{
    int k;
    float selfRadius;

    if (s == NULL) {
        return 0;
    }
    if (viewerFleetId < 0 || viewerFleetId >= s->fleetCount) {
        return 0;
    }
    if (!s->fleets[viewerFleetId].alive) {
        return 0;
    }

    selfRadius = calc_fleet_vision_radius(s, viewerFleetId);
    if (is_point_in_circle(s->fleets[viewerFleetId].pos, selfRadius, pt)) {
        return 1;
    }

    for (k = 0; k < s->fleetCount; k++) {
        float allyRadius;

        if (k == viewerFleetId) {
            continue;
        }
        if (!s->fleets[k].alive) {
            continue;
        }
        if (!alliance_is_allied(s, viewerFleetId, k)) {
            continue;
        }

        allyRadius = calc_fleet_vision_radius(s, k);
        if (is_point_in_circle(s->fleets[k].pos, allyRadius, pt)) {
            return 1;
        }
    }

    if (check_beacon_vision(s, viewerFleetId, pt)) {
        return 1;
    }

    return 0;
}

static void refresh_fleet_visibility(GameState *s)
{
    int i;
    int j;

    for (i = 0; i < s->fleetCount; i++) {
        if (!s->fleets[i].alive) {
            continue;
        }

        for (j = 0; j < s->fleetCount; j++) {
            if (!s->fleets[j].alive) {
                continue;
            }

            if (i == j) {
                s->visible[i][j] = 1;
                continue;
            }
            if (alliance_is_allied(s, i, j)) {
                s->visible[i][j] = 1;
                continue;
            }
            if (vision_is_point_visible(s, i, s->fleets[j].pos)) {
                s->visible[i][j] = 1;
                continue;
            }
            if (s->fleets[j].combatRevealTimer > 0.0f &&
                core_dist_sq(s->fleets[i].pos, s->fleets[j].pos)
                    <= 650.0f * 650.0f) {
                s->visible[i][j] = 1;
            }
        }
    }
}

static void refresh_unit_visibility(GameState *s)
{
    int i;
    int u;

    for (i = 0; i < s->fleetCount; i++) {
        if (!s->fleets[i].alive) {
            continue;
        }

        for (u = 0; u < MAX_DEPLOYED_UNITS; u++) {
            const DeployedUnit *du = &s->units[u];
            int ownerId;

            if (!du->alive) {
                continue;
            }

            ownerId = du->ownerFleetId;
            if (ownerId < 0 || ownerId >= s->fleetCount) {
                continue;
            }

            if (ownerId == i || alliance_is_allied(s, i, ownerId)) {
                s->unitVisible[i][u] = 1;
                continue;
            }
            if (du->stealthed && du->revealTimer <= 0.0f) {
                continue;
            }
            if (vision_is_point_visible(s, i, du->pos)) {
                s->unitVisible[i][u] = 1;
            }
        }
    }
}

static void refresh_resource_visibility(GameState *s)
{
    int i;
    int r;

    for (i = 0; i < s->fleetCount; i++) {
        if (!s->fleets[i].alive) {
            continue;
        }

        for (r = 0; r < MAX_RESOURCES; r++) {
            if (!s->resources[r].alive) {
                continue;
            }
            if (vision_is_point_visible(s, i, s->resources[r].pos)) {
                s->resourceVisible[i][r] = 1;
            }
        }
    }
}

void vision_update(GameState *s)
{
    if (s == NULL) {
        return;
    }

    clear_all_vision_tables(s);
    refresh_fleet_visibility(s);
    refresh_unit_visibility(s);
    refresh_resource_visibility(s);
}

int vision_is_visible(const GameState *s, int viewerFleetId, int targetFleetId)
{
    if (s == NULL) {
        return 0;
    }
    if (viewerFleetId < 0 || viewerFleetId >= s->fleetCount) {
        return 0;
    }
    if (targetFleetId < 0 || targetFleetId >= s->fleetCount) {
        return 0;
    }
    if (!s->fleets[viewerFleetId].alive) {
        return 0;
    }
    if (!s->fleets[targetFleetId].alive) {
        return 0;
    }
    if (viewerFleetId == targetFleetId) {
        return 1;
    }

    return s->visible[viewerFleetId][targetFleetId];
}
