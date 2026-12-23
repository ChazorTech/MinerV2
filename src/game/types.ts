export type GameState = 'TITLE_MENU' | 'PLAYING' | 'STATION' | 'PAUSED' | 'OUT_OF_FUEL' | 'DISABLED';

export type StationType = 'fuel' | 'sell' | 'shop';

export type OreId =
  | 'coal'
  | 'tin'
  | 'iron'
  | 'copper'
  | 'silver'
  | 'gold'
  | 'cobalt'
  | 'platinum';

export type DrillDirection = 'right' | 'left' | 'down' | 'up';

export type UpgradeKey = 'drill' | 'fuel' | 'cargo' | 'thruster' | 'treads';

export interface OreDefinition {
  id: OreId;
  name: string;
  price: number;
  baseColor: string;
  highlightColor: string;
  shadowColor: string;
  description: string;
}

export interface LayerOreWeight {
  ore: OreId;
  weight: number;
}

export interface LayerDefinition {
  index: number; // 1..6
  id: string;
  name: string;
  startRow: number; // relative to SURFACE_GROUND_ROW (0-based underground depth row)
  endRow: number; // exclusive
  digSlowdown: number; // multiplier on base dig duration
  rockBase: string;
  rockDark: string;
  rockLight: string;
  rockSpeck: string;
  backwallBase: string;
  backwallDark: string;
  ores: LayerOreWeight[];
}

export interface UpgradeTier {
  level: number;
  name: string;
  cost: number;
  value: number;
  statLabel: string;
}

export interface UpgradeTrack {
  key: UpgradeKey;
  title: string;
  description: string;
  tiers: UpgradeTier[];
}

export type TileKind = 'empty' | 'dirt' | 'ore' | 'rock' | 'bedrock';

export interface WorldTile {
  kind: TileKind;
  layerIndex: number; // 1..6 (0 for sky/empty above surface, 99 for bedrock)
  oreId: OreId | null;
  variant: number; // 0..3 visual texture variation
  hasGrass: boolean; // top-most ground row
}

export interface UpgradeLevels {
  drill: number; // 0..4 index into tiers
  fuel: number;
  cargo: number;
  thruster: number;
  treads: number;
}

export interface Consumables {
  fuelCells: number;
  teleporters: number;
  dynamite: number;
}

export interface CargoMap {
  coal: number;
  tin: number;
  iron: number;
  copper: number;
  silver: number;
  gold: number;
  cobalt: number;
  platinum: number;
}

export interface DrillingState {
  active: boolean;
  startX: number;
  startY: number;
  targetCol: number;
  targetRow: number;
  targetX: number;
  targetY: number;
  direction: 'left' | 'right' | 'down';
  elapsed: number;
  duration: number;
  tileLayerIndex: number;
}

export interface RigState {
  x: number; // pixel center X in world space
  y: number; // pixel center Y in world space
  vx: number;
  vy: number;
  grounded: boolean;
  facing: 'left' | 'right';
  drillDirection: DrillDirection;
  thrusting: boolean;
  treadPhase: number;
  drillSpinPhase: number;
  drilling: DrillingState | null;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface StationZone {
  id: StationType;
  name: string;
  shortLabel: string;
  tileStartCol: number;
  tileWidth: number;
  accentColor: string;
}

export interface FallingRock {
  id: number;
  col: number;
  originRow: number;
  x: number;
  y: number;
  vy: number;
  layerIndex: number;
  variant: number;
  state: 'shaking' | 'falling';
  shakeTimer: number;
}

export interface PlacedDynamite {
  id: number;
  col: number;
  row: number;
  x: number;
  y: number;
  fuseTimer: number;
}

export interface HudSnapshot {
  gameState: GameState;
  activeStation: StationType | null;
  nearbyStation: StationType | null;
  cash: number;
  depthMeters: number;
  maxDepthMeters: number;
  currentLayerIndex: number;
  currentLayerName: string;
  currentLayerSlowdown: number;
  fuel: number;
  maxFuel: number;
  cargoUsed: number;
  cargoMax: number;
  cargo: CargoMap;
  upgrades: UpgradeLevels;
  consumables: Consumables;
  muted: boolean;
  volume: number;
  hasSavedGame: boolean;
  totalOresSold: number;
  seed: number;
  statusBanner: string | null;
}

export interface SaveData {
  version: number;
  seed: number;
  activeLayerCount: number;
  worldCols?: number;
  dugTiles: number[]; // flat indices (row * WORLD_COLS + col) that were cleared
  rockMoves?: Array<[number, number]>; // [fromFlatIdx, toFlatIdx] for boulders that fell
  rigX: number;
  rigY: number;
  facing: 'left' | 'right';
  cash: number;
  fuel: number;
  cargo: CargoMap;
  upgrades: UpgradeLevels;
  consumables: Consumables;
  maxDepthMeters: number;
  totalOresSold: number;
}
