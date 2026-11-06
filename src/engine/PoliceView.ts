import { BoxGeometry, Group, Mesh, MeshBasicMaterial } from 'three';
import type { PoliceDef } from '../core/policeTypes';
import type { VehicleDef } from '../core/vehicleTypes';
import type { PoliceCar } from '../systems/PoliceSystem';
import { VehicleModel } from './VehicleModel';

const RED = 0xff2020;
const BLUE = 0x2060ff;
const LIGHT_X = 0.45;
const LIGHT_Y = 1.68;
const LIGHT_Z = -0.2;
const LIGHT_SIZE = [0.4, 0.14, 0.3] as const;

/** Police cars: white body with blue stripe, and a red and a blue light that take turns flashing. */
export class PoliceView {
  readonly group = new Group();
  private readonly models: VehicleModel[] = [];
  private readonly geometry = new BoxGeometry(...LIGHT_SIZE);
  private readonly materials = [
    new MeshBasicMaterial({ color: RED }),
    new MeshBasicMaterial({ color: BLUE }),
  ];
  private readonly lights: [Mesh, Mesh][] = [];

  constructor(
    private readonly cars: readonly PoliceCar[],
    vehicle: VehicleDef,
    private readonly flash: PoliceDef['flash'],
  ) {
    cars.forEach(() => {
      const model = new VehicleModel(vehicle.model);
      const red = new Mesh(this.geometry, this.materials[0]);
      const blue = new Mesh(this.geometry, this.materials[1]);
      red.position.set(-LIGHT_X, LIGHT_Y, LIGHT_Z);
      blue.position.set(LIGHT_X, LIGHT_Y, LIGHT_Z);
      model.group.add(red, blue);
      this.models.push(model);
      this.lights.push([red, blue]);
      this.group.add(model.group);
    });
  }

  update(alpha: number): void {
    this.cars.forEach((car, i) => {
      const pose = car.system.pose(alpha);
      const g = this.models[i]?.group;
      const lights = this.lights[i];
      if (!g || !lights) return;
      g.position.set(pose.x, 0, pose.z);
      g.rotation.y = pose.h;
      const redOn = Math.sin(car.clock * this.flash.rate * Math.PI * 2) > 0;
      lights[0].visible = redOn;
      lights[1].visible = !redOn;
    });
  }

  dispose(): void {
    this.models.forEach((m) => m.dispose());
    this.geometry.dispose();
    this.materials.forEach((m) => m.dispose());
    this.group.clear();
  }
}
