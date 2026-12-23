import type {
  CargoMap,
  LayerDefinition,
  OreDefinition,
  OreId,
  StationZone,
  UpgradeLevels,
  UpgradeTrack,
} from './types';

// Pixel art resolution & world geometry
export const PIXEL_SCALE = 2; // 16x16 art -> 32x32 world tile pixels
export const TILE_ART_SIZE = 16;
export const TILE_SIZE = TILE_ART_SIZE * PIXEL_SCALE; // 32px

export const WORLD_COLS = 104;
export const SKY_ROWS = 10; // Rows 0..9 are surface sky; Row 10 is the first ground tile (0m)
export const SURFACE_GROUND_ROW = SKY_ROWS;
export const BEDROCK_THICKNESS = 4;

// Start with 3 active layers for testing; change to 6 to unlock the full planned depth!
export const ACTIVE_LAYER_COUNT = 3;

// Exact ore vs dirt ratio: 25% ore, 75% dirt
export const ORE_SPAWN_CHANCE = 0.25;

// Base time in seconds to drill 1 tile of Layer 1 (1.0x) with Tier 1 Drill (1.0x)
export const BASE_DIG_DURATION_SEC = 0.52;

// Physics constants (world pixels & seconds)
export const GRAVITY = 560;
export const MAX_FALL_SPEED = 360;
export const FUEL_PRICE_PER_LITER = 1;
export const EMERGENCY_TOW_FEE = 40;
export const FUEL_CELL_PRICE = 65;
export const FUEL_CELL_AMOUNT = 35;
export const TELEPORTER_PRICE = 140;
export const DYNAMITE_PRICE = 100;
export const DYNAMITE_FUSE_SEC = 3.0;

// Rig collision box (slightly narrower than a 32px tile for smooth vertical shaft flying)
export const RIG_WIDTH = 24;
export const RIG_HEIGHT = 24;

export const ORE_LIST: OreDefinition[] = [
  {
    id: 'coal',
    name: 'Coal',
    price: 6,
    baseColor: '#252A34',
    highlightColor: '#525C70',
    shadowColor: '#12151C',
    description: 'Dense black seam carbon found heavily in shallow topsoil.',
  },
  {
    id: 'tin',
    name: 'Tin',
    price: 14,
    baseColor: '#B5C2CC',
    highlightColor: '#E7F0F5',
    shadowColor: '#6E7C87',
    description: 'Silvery-pale industrial metal abundant across sandstone seams.',
  },
  {
    id: 'iron',
    name: 'Iron',
    price: 24,
    baseColor: '#9C624A',
    highlightColor: '#D6997E',
    shadowColor: '#593324',
    description: 'Sturdy rust-red ore registered in the mineral catalog.',
  },
  {
    id: 'copper',
    name: 'Copper',
    price: 38,
    baseColor: '#D97736',
    highlightColor: '#FDBA74',
    shadowColor: '#7C3A12',
    description: 'Burnished orange veins prized for high-conductivity wiring.',
  },
  {
    id: 'silver',
    name: 'Silver',
    price: 70,
    baseColor: '#CBD5E1',
    highlightColor: '#FFFFFF',
    shadowColor: '#64748B',
    description: 'Mirror-bright precious metal concentrated in deep volcanic rock.',
  },
  {
    id: 'gold',
    name: 'Gold',
    price: 115,
    baseColor: '#EAB308',
    highlightColor: '#FEF08A',
    shadowColor: '#854D0E',
    description: 'Gleaming high-value nuggets glittering inside Blue Slate and below.',
  },
  {
    id: 'cobalt',
    name: 'Cobalt',
    price: 180,
    baseColor: '#2563EB',
    highlightColor: '#93C5FD',
    shadowColor: '#1E3A8A',
    description: 'Electric-blue deep mineral forged under intense subterranean pressure.',
  },
  {
    id: 'platinum',
    name: 'Platinum',
    price: 300,
    baseColor: '#67E8F9',
    highlightColor: '#ECFEFF',
    shadowColor: '#0E7490',
    description: 'Ultra-rare pearl-cyan metal found only near the deepest core.',
  },
];

export const ORE_BY_ID: Record<OreId, OreDefinition> = ORE_LIST.reduce(
  (acc, ore) => {
    acc[ore.id] = ore;
    return acc;
  },
  {} as Record<OreId, OreDefinition>
);

// All 6 planned geological layers (Layers 1–3 active when ACTIVE_LAYER_COUNT = 3)
export const ALL_LAYERS: LayerDefinition[] = [
  {
    index: 1,
    id: 'topsoil',
    name: 'Topsoil',
    startRow: 0,
    endRow: 28,
    digSlowdown: 1.0,
    rockBase: '#87583B',
    rockDark: '#694029',
    rockLight: '#A46E4B',
    rockSpeck: '#52301E',
    backwallBase: '#3A261B',
    backwallDark: '#2A1B13',
    ores: [
      { ore: 'coal', weight: 80 },
      { ore: 'tin', weight: 20 },
    ],
  },
  {
    index: 2,
    id: 'sandstone',
    name: 'Sandstone',
    startRow: 28,
    endRow: 60,
    digSlowdown: 1.85,
    rockBase: '#B07D4F',
    rockDark: '#8A5D36',
    rockLight: '#C99665',
    rockSpeck: '#6E4826',
    backwallBase: '#453120',
    backwallDark: '#322216',
    ores: [
      { ore: 'coal', weight: 20 },
      { ore: 'tin', weight: 70 },
      { ore: 'copper', weight: 10 },
    ],
  },
  {
    index: 3,
    id: 'blue_slate',
    name: 'Blue Slate',
    startRow: 60,
    endRow: 96,
    digSlowdown: 3.1,
    rockBase: '#4A586E',
    rockDark: '#344052',
    rockLight: '#63748F',
    rockSpeck: '#263040',
    backwallBase: '#222A36',
    backwallDark: '#181E28',
    ores: [
      { ore: 'coal', weight: 10 },
      { ore: 'tin', weight: 40 },
      { ore: 'copper', weight: 40 },
      { ore: 'gold', weight: 10 },
    ],
  },
  {
    index: 4,
    id: 'volcanic_basalt',
    name: 'Volcanic Basalt',
    startRow: 96,
    endRow: 134,
    digSlowdown: 4.5,
    rockBase: '#3F3647',
    rockDark: '#2C2533',
    rockLight: '#564B61',
    rockSpeck: '#1F1A24',
    backwallBase: '#201B26',
    backwallDark: '#16121A',
    ores: [
      { ore: 'tin', weight: 15 },
      { ore: 'copper', weight: 25 },
      { ore: 'gold', weight: 10 },
      { ore: 'silver', weight: 40 },
      { ore: 'cobalt', weight: 10 },
    ],
  },
  {
    index: 5,
    id: 'deep_granite',
    name: 'Deep Granite',
    startRow: 134,
    endRow: 174,
    digSlowdown: 6.5,
    rockBase: '#2F3B47',
    rockDark: '#202933',
    rockLight: '#455566',
    rockSpeck: '#151B22',
    backwallBase: '#182028',
    backwallDark: '#11171D',
    ores: [
      { ore: 'copper', weight: 10 },
      { ore: 'gold', weight: 20 },
      { ore: 'silver', weight: 40 },
      { ore: 'cobalt', weight: 20 },
      { ore: 'platinum', weight: 10 },
    ],
  },
  {
    index: 6,
    id: 'obsidian_core',
    name: 'Obsidian Core',
    startRow: 174,
    endRow: 216,
    digSlowdown: 9.0,
    rockBase: '#221C30',
    rockDark: '#161221',
    rockLight: '#362D4A',
    rockSpeck: '#0E0B17',
    backwallBase: '#130F1C',
    backwallDark: '#0C0912',
    ores: [
      { ore: 'cobalt', weight: 50 },
      { ore: 'platinum', weight: 50 },
    ],
  },
];

export const ACTIVE_LAYERS: LayerDefinition[] = ALL_LAYERS.slice(0, ACTIVE_LAYER_COUNT);
export const ACTIVE_UNDERGROUND_ROWS = ACTIVE_LAYERS[ACTIVE_LAYERS.length - 1].endRow;
export const TOTAL_WORLD_ROWS = SURFACE_GROUND_ROW + ACTIVE_UNDERGROUND_ROWS + BEDROCK_THICKNESS;

export function getLayerByIndex(layerIndex: number): LayerDefinition {
  const clamped = Math.max(1, Math.min(ALL_LAYERS.length, layerIndex));
  return ALL_LAYERS[clamped - 1];
}

// Surface buildings arranged cleanly across the center of the outpost
export const SURFACE_STATIONS: StationZone[] = [
  {
    id: 'fuel',
    name: 'Fuel Depot',
    shortLabel: 'FUEL',
    tileStartCol: 40,
    tileWidth: 5,
    accentColor: '#EF4444',
  },
  {
    id: 'sell',
    name: 'Ore Refinery',
    shortLabel: 'SELL',
    tileStartCol: 49,
    tileWidth: 6,
    accentColor: '#10B981',
  },
  {
    id: 'shop',
    name: 'Rig Workshop',
    shortLabel: 'SHOP',
    tileStartCol: 59,
    tileWidth: 5,
    accentColor: '#F59E0B',
  },
];

// Starting rig spawn right between Fuel Depot and Ore Refinery
export const SPAWN_TILE_COL = 47;

export const UPGRADE_TRACKS: UpgradeTrack[] = [
  {
    key: 'drill',
    title: 'Drill Bit',
    description: 'Cuts faster through denser Sandstone and Blue Slate layers.',
    tiers: [
      { level: 1, name: 'Iron Auger', cost: 0, value: 1.0, statLabel: '1.0x Speed' },
      { level: 2, name: 'Bronze Bore', cost: 160, value: 1.5, statLabel: '1.5x Speed' },
      { level: 3, name: 'Tempered Steel', cost: 450, value: 2.2, statLabel: '2.2x Speed' },
      { level: 4, name: 'Gilded Carbide', cost: 1100, value: 3.1, statLabel: '3.1x Speed' },
      { level: 5, name: 'Cobalt Crusher', cost: 2400, value: 4.3, statLabel: '4.3x Speed' },
    ],
  },
  {
    key: 'fuel',
    title: 'Fuel Tank',
    description: 'Holds more diesel for deeper mining expeditions and thruster climbs.',
    tiers: [
      { level: 1, name: 'Standard Drum', cost: 0, value: 50, statLabel: '50 L' },
      { level: 2, name: 'Twin Cell', cost: 140, value: 85, statLabel: '85 L' },
      { level: 3, name: 'Pressurized Barrel', cost: 380, value: 130, statLabel: '130 L' },
      { level: 4, name: 'Deep Reserve Tank', cost: 900, value: 190, statLabel: '190 L' },
      { level: 5, name: 'Expedition Core', cost: 2000, value: 270, statLabel: '270 L' },
    ],
  },
  {
    key: 'cargo',
    title: 'Cargo Bay',
    description: 'Expands how many mined ores you can haul per trip to the surface.',
    tiers: [
      { level: 1, name: 'Small Hopper', cost: 0, value: 10, statLabel: '10 Ores' },
      { level: 2, name: 'Riveted Bed', cost: 150, value: 18, statLabel: '18 Ores' },
      { level: 3, name: 'Dual Chute Bay', cost: 420, value: 28, statLabel: '28 Ores' },
      { level: 4, name: 'Heavy Ore Vault', cost: 1000, value: 42, statLabel: '42 Ores' },
      { level: 5, name: 'Bulk Freighter', cost: 2200, value: 60, statLabel: '60 Ores' },
    ],
  },
  {
    key: 'thruster',
    title: 'Thruster Engine',
    description: 'Stronger vertical lift and better fuel efficiency when climbing shafts.',
    tiers: [
      { level: 1, name: 'Vent Jet Mk I', cost: 0, value: 1.0, statLabel: '1.0x Lift' },
      { level: 2, name: 'Afterburn Mk II', cost: 180, value: 1.22, statLabel: '1.22x Lift' },
      { level: 3, name: 'Twin Nozzle Mk III', cost: 480, value: 1.45, statLabel: '1.45x Lift' },
      { level: 4, name: 'Turbo Lift Mk IV', cost: 1150, value: 1.7, statLabel: '1.70x Lift' },
      { level: 5, name: 'Ion Booster Mk V', cost: 2300, value: 2.0, statLabel: '2.00x Lift' },
    ],
  },
  {
    key: 'treads',
    title: 'Drive Treads',
    description: 'Faster driving speed across the surface and underground tunnels.',
    tiers: [
      { level: 1, name: 'Basic Tracks', cost: 0, value: 130, statLabel: '130 px/s' },
      { level: 2, name: 'Cleated Belt', cost: 130, value: 162, statLabel: '162 px/s' },
      { level: 3, name: 'Reinforced Links', cost: 360, value: 196, statLabel: '196 px/s' },
      { level: 4, name: 'High-Torque Drive', cost: 850, value: 232, statLabel: '232 px/s' },
      { level: 5, name: 'All-Terrain Turbo', cost: 1800, value: 270, statLabel: '270 px/s' },
    ],
  },
];

export const UPGRADE_BY_KEY: Record<UpgradeTrack['key'], UpgradeTrack> = UPGRADE_TRACKS.reduce(
  (acc, track) => {
    acc[track.key] = track;
    return acc;
  },
  {} as Record<UpgradeTrack['key'], UpgradeTrack>
);

export function createEmptyCargo(): CargoMap {
  return {
    coal: 0,
    tin: 0,
    iron: 0,
    copper: 0,
    silver: 0,
    gold: 0,
    cobalt: 0,
    platinum: 0,
  };
}

export function createInitialUpgrades(): UpgradeLevels {
  return {
    drill: 0,
    fuel: 0,
    cargo: 0,
    thruster: 0,
    treads: 0,
  };
}

export function getTotalCargoCount(cargo: CargoMap): number {
  return (
    cargo.coal +
    cargo.tin +
    cargo.iron +
    cargo.copper +
    cargo.silver +
    cargo.gold +
    cargo.cobalt +
    cargo.platinum
  );
}

export function getTotalCargoValue(cargo: CargoMap): number {
  let total = 0;
  for (const ore of ORE_LIST) {
    total += cargo[ore.id] * ore.price;
  }
  return total;
}
