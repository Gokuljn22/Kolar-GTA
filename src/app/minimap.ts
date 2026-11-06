import type { MinimapModel, MinimapWorld } from '../core/minimapTypes';
import type { Game } from './Game';
import { DEFS } from './defs';
import minimapJson from '../data/minimap.json';
import type { MinimapDef } from '../core/minimapTypes';

export const MINIMAP_DEF = minimapJson as MinimapDef;

/** Static map features, taken from the town data. */
export function buildMinimapWorld(): MinimapWorld {
  const t = DEFS.town;
  const lm = t.landmarks;
  const colors = MINIMAP_DEF.landmarks;
  return {
    townHalf: t.roads.extent,
    roadLines: t.roads.lines,
    roadWidth: t.roads.width,
    roadExtent: t.roads.extent,
    highway: {
      z: t.roads.highway.z,
      width: t.roads.highway.width,
      halfLength: t.roads.highway.halfLength,
    },
    park: { x: lm.park.x, z: lm.park.z, w: lm.park.plaza.w, d: lm.park.plaza.d },
    lake: { x: t.lake.x, z: t.lake.z, radius: t.lake.radius },
    landmarks: [
      { x: lm.market.x, z: lm.market.z, color: colors.market },
      { x: lm.busStand.x, z: lm.busStand.z, color: colors.busStand },
      { x: lm.temple.x, z: lm.temple.z, color: colors.temple },
      { x: lm.dhaba.x, z: lm.dhaba.z, color: colors.dhaba },
    ],
  };
}

/** Things that move: the player, police, parked vehicles and the current target. */
export function buildMinimapModel(game: Game, time: number): MinimapModel {
  const me = game.player.sample();
  const target = game.missions.snapshot().target;
  return {
    player: { x: me.x, z: me.z, h: game.player.heading() },
    police: game.police.cars.map((c) => c.system.current()),
    parked: game.fleet.items
      .filter((_, i) => game.player.activeItem() !== game.fleet.items[i])
      .map((it) => it.system.current()),
    target: { x: target.x, z: target.z, radius: target.radius, color: target.color },
    time,
  };
}
