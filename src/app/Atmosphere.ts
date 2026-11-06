import type { PerspectiveCamera, Scene } from 'three';
import type { EventBus } from '../core/EventBus';
import type { EnvironmentDef, EnvState } from '../core/environmentTypes';
import type { GameEvents } from '../core/missionTypes';
import { EnvironmentView } from '../engine/EnvironmentView';
import { CloudView } from '../engine/CloudView';
import { RainView } from '../engine/RainView';
import type { TreeSway } from '../engine/town/TreeSway';
import { DayClock } from '../systems/DayClock';
import { environmentAt } from '../systems/environment';
import { WeatherSystem } from '../systems/WeatherSystem';

export interface NightTarget {
  setNight(n: number): void;
}

/** Ties together time of day, weather, sky/sun/moon, rain and everything that reacts to night. */
export class Atmosphere {
  readonly clock: DayClock;
  readonly weather: WeatherSystem;
  readonly sky: EnvironmentView;
  readonly rain: RainView;
  state: EnvState;
  private time = 0;

  constructor(
    scene: Scene,
    private readonly def: EnvironmentDef,
    bus: EventBus<GameEvents>,
    private readonly nightTargets: readonly NightTarget[],
    private readonly trees: TreeSway,
    private readonly clouds: CloudView,
    rng: () => number,
  ) {
    this.clock = new DayClock(def.dayLength, def.startHour);
    this.weather = new WeatherSystem(bus, def.rain.fadeSeconds);
    this.sky = new EnvironmentView(scene, def);
    this.rain = new RainView(def.particles, rng);
    this.state = environmentAt(def, this.clock.hour, 0);
  }

  /** dt = 0 while paused. */
  update(dt: number, camera: PerspectiveCamera, focusX: number, focusZ: number): void {
    this.time += dt;
    this.clock.update(dt);
    this.weather.update(dt);
    this.state = environmentAt(this.def, this.clock.hour, this.weather.amount);
    this.sky.apply(this.state, focusX, focusZ, camera);
    this.rain.update(dt, this.weather.amount, camera);
    this.trees.update(this.time, this.weather.amount);
    this.clouds.update(dt, this.state.night, this.weather.amount);
    for (const t of this.nightTargets) t.setNight(this.state.night);
  }

  dispose(): void {
    this.clock.dispose();
    this.weather.dispose();
    this.sky.dispose();
    this.rain.dispose();
  }
}
