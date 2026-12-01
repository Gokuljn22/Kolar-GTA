import type { AudioDef } from '../core/audioTypes';
import type { CharacterDef } from '../core/characterTypes';
import type { EnvironmentDef } from '../core/environmentTypes';
import type { HumanoidDef } from '../core/humanoidTypes';
import type { MissionDef } from '../core/missionTypes';
import type { PedDef } from '../core/pedTypes';
import type { PeopleDef } from '../core/peopleDefTypes';
import type { RolesDef } from '../core/rolesTypes';
import type { HeatDef, PoliceDef } from '../core/policeTypes';
import type { SignalDef } from '../core/signalTypes';
import type { TownDef } from '../core/townTypes';
import type { TrafficDef } from '../core/trafficTypes';
import type { FleetDef, VehicleDef } from '../core/vehicleTypes';
import audioJson from '../data/audio.json';
import controlsJson from '../data/controls.json';
import envJson from '../data/environment.json';
import fleetJson from '../data/fleet.json';
import tomato from '../data/missions/tomato.json';
import heatJson from '../data/heat.json';
import humanoidJson from '../data/humanoid.json';
import pedJson from '../data/pedestrians.json';
import peopleJson from '../data/people.json';
import rolesJson from '../data/roles.json';
import policeJson from '../data/police.json';
import signalsJson from '../data/signals.json';
import playerJson from '../data/player.json';
import townJson from '../data/town.json';
import trafficJson from '../data/traffic.json';
import autoJson from '../data/vehicles/auto.json';
import carJson from '../data/vehicles/car.json';
import mopedJson from '../data/vehicles/moped.json';
import policeCarJson from '../data/vehicles/police.json';
import tractorJson from '../data/vehicles/tractor.json';
import type { ControlMap } from '../engine/input';

/** Every JSON data file, typed once here so the rest of the code never casts. */
export const DEFS = {
  town: townJson as TownDef,
  traffic: trafficJson as TrafficDef,
  env: envJson as EnvironmentDef,
  audio: audioJson as AudioDef,
  mission: tomato as MissionDef,
  character: playerJson as CharacterDef,
  humanoid: humanoidJson as HumanoidDef,
  ped: pedJson as PedDef,
  people: peopleJson as PeopleDef,
  roles: rolesJson as RolesDef,
  signals: signalsJson as SignalDef,
  heat: heatJson as HeatDef,
  police: policeJson as PoliceDef,
  policeCar: policeCarJson as VehicleDef,
  fleet: fleetJson as FleetDef,
  controls: controlsJson as ControlMap,
  vehicles: {
    auto: autoJson as VehicleDef,
    tractor: tractorJson as VehicleDef,
    moped: mopedJson as VehicleDef,
    car: carJson as VehicleDef,
  } as Readonly<Record<string, VehicleDef>>,
} as const;

/** The vehicle the player starts in and returns to from "Back to market". */
export const START_VEHICLE = 'tractor';
