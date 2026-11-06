/** Landmark definitions from town.json. */

export interface PlazaDef {
  w: number;
  d: number;
  color: string;
  height: number;
}

export interface MarketDef {
  x: number;
  z: number;
  plaza: PlazaDef;
  stalls: {
    perSide: number;
    inset: number;
    spacing: number;
    w: number;
    h: number;
    d: number;
    awningHeight: number;
    awningThickness: number;
    awningOverhang: number;
    tableColor: string;
    awningColors: string[];
    tomatoColor: string;
    tomatoHeight: number;
    tomatoMargin: number;
  };
}

export interface BusStandDef {
  x: number;
  z: number;
  plaza: PlazaDef;
  shelter: {
    offsetZ: number;
    w: number;
    d: number;
    h: number;
    pillar: number;
    roofThickness: number;
    color: string;
    roofColor: string;
  };
  buses: {
    count: number;
    w: number;
    h: number;
    d: number;
    offsetZ: number;
    spacing: number;
    colors: string[];
    glassColor: string;
    glassHeight: number;
    glassY: number;
  };
}

export interface TempleDef {
  x: number;
  z: number;
  plaza: PlazaDef;
  hall: {
    offsetZ: number;
    w: number;
    d: number;
    h: number;
    color: string;
    roofColor: string;
    roofThickness: number;
  };
  tower: {
    offsetZ: number;
    tiers: number;
    baseW: number;
    tierH: number;
    shrink: number;
    colors: string[];
    topColor: string;
    topD: number;
    topH: number;
  };
}

export interface ParkDef {
  x: number;
  z: number;
  plaza: PlazaDef;
  path: { width: number; color: string; thickness: number };
  trees: {
    grid: number;
    spacing: number;
    jitter: number;
    trunkD: number;
    trunkH: number;
    crownD: number;
    crownH: number;
    trunkColor: string;
    crownColors: string[];
  };
}

export interface DhabaDef {
  x: number;
  z: number;
  plaza: PlazaDef;
  building: {
    offsetZ: number;
    w: number;
    d: number;
    h: number;
    color: string;
    roofColor: string;
    roofThickness: number;
  };
  charpoys: {
    count: number;
    spacing: number;
    offsetZ: number;
    w: number;
    d: number;
    h: number;
    color: string;
  };
  truck: {
    offsetX: number;
    w: number;
    h: number;
    d: number;
    color: string;
    cabColor: string;
    cabD: number;
    cabH: number;
  };
}
