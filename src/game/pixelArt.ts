import { ALL_LAYERS, ORE_BY_ID, ORE_LIST, TILE_ART_SIZE } from './config';
import type { DrillDirection, LayerDefinition, OreId, StationType } from './types';

export interface PixelSpriteAtlas {
  rockTiles: Record<number, HTMLCanvasElement[]>; // layerIndex -> 4 variants (16x16)
  grassTiles: HTMLCanvasElement[]; // 4 grass-topped Layer 1 variants (16x16)
  backwallTiles: Record<number, HTMLCanvasElement>; // layerIndex -> dug tunnel backwall (16x16)
  boulderTiles: Record<number, HTMLCanvasElement[]>; // layerIndex -> 2 impassable boulder variants (16x16)
  bedrockTile: HTMLCanvasElement;
  foundationTile: HTMLCanvasElement;
  oreOverlays: Record<OreId, [HTMLCanvasElement, HTMLCanvasElement]>; // 2 glint frames (16x16)
  oreIconUrls: Record<OreId, string>; // crisp data URLs for React UI
  stationBuildings: Record<StationType, HTMLCanvasElement>;
  rigSprites: Record<string, HTMLCanvasElement>; // key: `${dir}_${tread}_${drill}_${tier}` (32x32)
  dynamiteFrames: [HTMLCanvasElement, HTMLCanvasElement]; // 2 lit-fuse spark frames (16x16)
}

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
}

function makeRockTile(layer: LayerDefinition, variant: number, withGrass: boolean): HTMLCanvasElement {
  const [c, ctx] = createCanvas(TILE_ART_SIZE, TILE_ART_SIZE);
  // Base fill
  px(ctx, 0, 0, 16, 16, layer.rockBase);

  // Subtle 16-bit beveled tile edges
  px(ctx, 0, 0, 16, 1, layer.rockLight);
  px(ctx, 0, 0, 1, 16, layer.rockLight);
  px(ctx, 0, 15, 16, 1, layer.rockDark);
  px(ctx, 15, 0, 1, 16, layer.rockDark);

  // Geological grain patterns distinct per layer & variant
  const seedOffset = variant * 5 + layer.index * 11;
  if (layer.index === 1) {
    // Topsoil: earthy clods and warm pebbles
    for (let i = 0; i < 12; i++) {
      const gx = (i * 7 + seedOffset) % 13 + 1;
      const gy = (i * 5 + variant * 3) % 12 + 2;
      px(ctx, gx, gy, 2, 1, i % 2 === 0 ? layer.rockDark : layer.rockLight);
    }
    for (let i = 0; i < 6; i++) {
      const sx = (i * 9 + variant * 4 + 2) % 14 + 1;
      const sy = (i * 11 + variant * 2 + 1) % 13 + 2;
      px(ctx, sx, sy, 1, 1, layer.rockSpeck);
    }
  } else if (layer.index === 2) {
    // Sandstone: horizontal sedimentary striations
    px(ctx, 1, 3 + (variant % 2), 14, 1, layer.rockLight);
    px(ctx, 1, 6 + (variant % 3), 14, 1, layer.rockDark);
    px(ctx, 1, 10 + (variant % 2), 14, 2, layer.rockDark);
    px(ctx, 2 + variant * 2, 10 + (variant % 2), 4, 1, layer.rockLight);
    px(ctx, 1, 13, 14, 1, layer.rockSpeck);
    for (let i = 0; i < 5; i++) {
      px(ctx, (i * 5 + variant * 3) % 13 + 1, (i * 3 + 2) % 13 + 1, 1, 1, layer.rockSpeck);
    }
  } else {
    // Blue Slate & deeper dense stone: diagonal fractured plates & crystalline facets
    px(ctx, 1, 4, 7, 1, layer.rockDark);
    px(ctx, 7, 5, 8, 1, layer.rockDark);
    px(ctx, 2, 10, 6, 1, layer.rockSpeck);
    px(ctx, 8, 9, 6, 1, layer.rockLight);
    px(ctx, 5 + (variant % 4), 2, 1, 5, layer.rockDark);
    px(ctx, 10 - (variant % 3), 8, 1, 6, layer.rockSpeck);
    for (let i = 0; i < 6; i++) {
      const fx = (i * 6 + seedOffset) % 13 + 1;
      const fy = (i * 4 + variant * 5) % 13 + 1;
      px(ctx, fx, fy, 2, 1, i % 3 === 0 ? layer.rockLight : layer.rockSpeck);
    }
  }

  // Lush 16-bit surface turf on top row
  if (withGrass) {
    px(ctx, 0, 0, 16, 3, '#4E8C46');
    px(ctx, 0, 0, 16, 1, '#75B85B');
    // Hanging blades
    const blades = [1, 4, 7, 10, 13];
    for (let i = 0; i < blades.length; i++) {
      const bx = (blades[i] + variant) % 15;
      px(ctx, bx, 3, 2, 1, '#3A6E36');
      if (i % 2 === 0) {
        px(ctx, bx, 4, 1, 1, '#2D572B');
      }
    }
  }

  return c;
}

function makeBackwallTile(layer: LayerDefinition): HTMLCanvasElement {
  const [c, ctx] = createCanvas(TILE_ART_SIZE, TILE_ART_SIZE);
  px(ctx, 0, 0, 16, 16, layer.backwallBase);
  // Recessed cavern rock texture
  px(ctx, 0, 0, 16, 1, layer.backwallDark);
  px(ctx, 0, 8, 16, 1, layer.backwallDark);
  px(ctx, 4, 0, 1, 8, layer.backwallDark);
  px(ctx, 12, 8, 1, 8, layer.backwallDark);
  px(ctx, 2, 3, 2, 1, layer.rockSpeck);
  px(ctx, 10, 11, 2, 1, layer.rockSpeck);
  return c;
}

function makeBedrockTile(): HTMLCanvasElement {
  const [c, ctx] = createCanvas(TILE_ART_SIZE, TILE_ART_SIZE);
  px(ctx, 0, 0, 16, 16, '#232836');
  px(ctx, 0, 0, 16, 2, '#343C4F');
  px(ctx, 0, 0, 2, 16, '#343C4F');
  px(ctx, 0, 14, 16, 2, '#141721');
  px(ctx, 14, 0, 2, 16, '#141721');
  // Heavy angular bedrock facets
  px(ctx, 3, 3, 5, 4, '#2C3242');
  px(ctx, 8, 7, 5, 5, '#1B202C');
  px(ctx, 4, 9, 4, 3, '#31394D');
  px(ctx, 9, 3, 3, 3, '#171B26');
  return c;
}

function makeBoulderTile(layer: LayerDefinition, variant: number): HTMLCanvasElement {
  const [c, ctx] = createCanvas(TILE_ART_SIZE, TILE_ART_SIZE);
  // Start with stratum earth peeking at the outer corners so the boulder sits naturally in the soil
  px(ctx, 0, 0, 16, 16, layer.rockDark);
  px(ctx, 0, 0, 3, 3, layer.rockBase);
  px(ctx, 13, 0, 3, 3, layer.rockBase);
  px(ctx, 0, 13, 3, 3, layer.rockSpeck);
  px(ctx, 13, 13, 3, 3, layer.rockSpeck);

  // Chunky, unmistakably solid dark-granite boulder outline
  px(ctx, 3, 1, 10, 14, '#0F172A');
  px(ctx, 1, 3, 14, 10, '#0F172A');
  px(ctx, 2, 2, 12, 12, '#0F172A');

  // Main dense rock body
  px(ctx, 4, 2, 8, 12, '#475569');
  px(ctx, 2, 4, 12, 8, '#475569');
  px(ctx, 3, 3, 10, 10, '#526075');

  // Bold 16-bit top-left specular bevel & bottom-right heavy shadow
  if (variant === 0) {
    px(ctx, 4, 2, 6, 2, '#94A3B8');
    px(ctx, 3, 4, 3, 3, '#CBD5E1');
    px(ctx, 5, 3, 2, 1, '#E2E8F0');
    px(ctx, 9, 5, 4, 6, '#334155');
    px(ctx, 5, 10, 7, 3, '#1E293B');
    // Craggy fracture lines
    px(ctx, 6, 6, 3, 1, '#1E293B');
    px(ctx, 8, 7, 1, 3, '#1E293B');
    px(ctx, 5, 9, 2, 1, '#334155');
  } else {
    px(ctx, 5, 2, 6, 2, '#94A3B8');
    px(ctx, 3, 3, 4, 4, '#CBD5E1');
    px(ctx, 4, 4, 2, 1, '#E2E8F0');
    px(ctx, 8, 4, 5, 7, '#334155');
    px(ctx, 4, 11, 8, 2, '#1E293B');
    // Alternate angular fracture ridge
    px(ctx, 7, 5, 2, 2, '#1E293B');
    px(ctx, 5, 7, 3, 1, '#1E293B');
    px(ctx, 9, 9, 2, 2, '#0F172A');
  }

  return c;
}

function makeFoundationTile(): HTMLCanvasElement {
  const [c, ctx] = createCanvas(TILE_ART_SIZE, TILE_ART_SIZE);
  px(ctx, 0, 0, 16, 16, '#4B5563');
  // Top hazard stripe lip
  px(ctx, 0, 0, 16, 3, '#F59E0B');
  for (let x = 0; x < 16; x += 4) {
    px(ctx, x, 0, 2, 3, '#1F2937');
  }
  px(ctx, 0, 3, 16, 1, '#9CA3AF');
  px(ctx, 0, 14, 16, 2, '#2B323D');
  // Rivets & concrete seam
  px(ctx, 2, 6, 2, 2, '#374151');
  px(ctx, 12, 6, 2, 2, '#374151');
  px(ctx, 0, 10, 16, 1, '#374151');
  return c;
}

function makeOreOverlay(oreId: OreId, glintFrame: 0 | 1): HTMLCanvasElement {
  const [c, ctx] = createCanvas(TILE_ART_SIZE, TILE_ART_SIZE);
  const ore = ORE_BY_ID[oreId];

  // Distinct mineral cluster silhouettes so ores are identifiable even at a glance
  const clusters: Record<OreId, Array<[number, number, number, number]>> = {
    coal: [
      [3, 4, 4, 3],
      [9, 3, 3, 4],
      [5, 9, 5, 4],
      [11, 10, 3, 3],
    ],
    tin: [
      [3, 3, 3, 3],
      [9, 4, 4, 2],
      [4, 9, 3, 3],
      [10, 9, 3, 4],
    ],
    iron: [
      [2, 5, 5, 3],
      [8, 3, 4, 4],
      [6, 10, 5, 3],
    ],
    copper: [
      [3, 3, 4, 4],
      [9, 5, 4, 3],
      [4, 9, 4, 4],
      [10, 10, 3, 3],
    ],
    silver: [
      [4, 3, 3, 4],
      [9, 3, 3, 3],
      [3, 9, 4, 3],
      [9, 8, 4, 4],
    ],
    gold: [
      [3, 4, 4, 3],
      [9, 3, 4, 4],
      [5, 9, 5, 4],
      [11, 10, 2, 3],
    ],
    cobalt: [
      [4, 2, 3, 5],
      [9, 4, 4, 4],
      [3, 9, 4, 4],
      [10, 10, 3, 3],
    ],
    platinum: [
      [4, 3, 4, 4],
      [9, 3, 3, 4],
      [3, 9, 4, 4],
      [9, 9, 4, 4],
    ],
  };

  const rects = clusters[oreId];
  for (const [x, y, w, h] of rects) {
    // Dark outline shadow around chunk
    px(ctx, x - 1, y, w + 2, h, ore.shadowColor);
    px(ctx, x, y - 1, w, h + 2, ore.shadowColor);
    // Main ore body
    px(ctx, x, y, w, h, ore.baseColor);
    // Crisp top-left highlight pixel
    px(ctx, x, y, Math.max(1, w - 2), 1, ore.highlightColor);
    px(ctx, x, y, 1, Math.max(1, h - 2), ore.highlightColor);
  }

  // Animated pixel glint cross on higher-luster metals
  if (glintFrame === 1 && oreId !== 'coal') {
    const gx = oreId === 'gold' || oreId === 'platinum' ? 10 : 5;
    const gy = oreId === 'copper' || oreId === 'tin' ? 4 : 10;
    px(ctx, gx, gy, 1, 1, '#FFFFFF');
    px(ctx, gx - 1, gy, 1, 1, ore.highlightColor);
    px(ctx, gx + 1, gy, 1, 1, ore.highlightColor);
    px(ctx, gx, gy - 1, 1, 1, ore.highlightColor);
    px(ctx, gx, gy + 1, 1, 1, ore.highlightColor);
  }

  return c;
}

function makeStandaloneOreIconUrl(oreId: OreId): string {
  const [c, ctx] = createCanvas(16, 16);
  const ore = ORE_BY_ID[oreId];

  // Hand-crafted pixel mineral chunk icon centered on 16x16
  // Shadow silhouette
  px(ctx, 4, 3, 8, 10, ore.shadowColor);
  px(ctx, 3, 5, 10, 7, ore.shadowColor);
  px(ctx, 5, 2, 6, 12, ore.shadowColor);

  // Main faceted chunk
  px(ctx, 5, 3, 6, 10, ore.baseColor);
  px(ctx, 4, 5, 8, 6, ore.baseColor);

  // Specular ridges
  px(ctx, 5, 4, 4, 2, ore.highlightColor);
  px(ctx, 4, 5, 2, 3, ore.highlightColor);
  px(ctx, 9, 8, 2, 2, ore.shadowColor);
  px(ctx, 6, 10, 4, 2, ore.shadowColor);
  if (oreId !== 'coal') {
    px(ctx, 6, 4, 1, 1, '#FFFFFF');
    px(ctx, 10, 6, 1, 1, ore.highlightColor);
  }

  return c.toDataURL('image/png');
}

// Drill bit color schemes matching the 5 Workshop upgrade tiers
const DRILL_TIER_PALETTES = [
  { dark: '#4B5563', mid: '#9CA3AF', light: '#E5E7EB' }, // Tier 1: Iron Auger
  { dark: '#78350F', mid: '#D97706', light: '#FDE68A' }, // Tier 2: Bronze Bore
  { dark: '#334155', mid: '#CBD5E1', light: '#FFFFFF' }, // Tier 3: Tempered Steel
  { dark: '#854D0E', mid: '#FACC15', light: '#FEF9C3' }, // Tier 4: Gilded Carbide
  { dark: '#1E3A8A', mid: '#3B82F6', light: '#BAE6FD' }, // Tier 5: Cobalt Crusher
];

function drawHorizontalTank(
  ctx: CanvasRenderingContext2D,
  treadFrame: number,
  drillFrame: number,
  drillTier: number,
  flipLeft: boolean
) {
  ctx.save();
  if (flipLeft) {
    ctx.translate(32, 0);
    ctx.scale(-1, 1);
  }

  const dp = DRILL_TIER_PALETTES[Math.min(drillTier, DRILL_TIER_PALETTES.length - 1)];

  // Exhaust pipe at rear-left
  px(ctx, 4, 9, 3, 7, '#374151');
  px(ctx, 3, 8, 4, 2, '#6B7280');

  // Armored yellow-amber turret cab
  px(ctx, 7, 7, 11, 9, '#1F2937'); // dark outline
  px(ctx, 8, 8, 9, 7, '#F59E0B'); // amber armor
  px(ctx, 8, 8, 9, 2, '#FCD34D'); // top highlight
  px(ctx, 8, 13, 9, 2, '#B45309'); // bottom bevel

  // Glass cockpit window facing forward (right)
  px(ctx, 12, 9, 5, 4, '#0F172A');
  px(ctx, 13, 10, 4, 2, '#38BDF8');
  px(ctx, 15, 10, 1, 1, '#E0F2FE'); // glint

  // Lower main chassis hull
  px(ctx, 5, 15, 16, 7, '#111827'); // outline
  px(ctx, 6, 16, 14, 5, '#D97706');
  px(ctx, 6, 16, 14, 1, '#FBBF24');
  // Rivets & hazard panel
  px(ctx, 7, 18, 2, 2, '#92400E');
  px(ctx, 11, 18, 4, 2, '#1F2937');
  px(ctx, 12, 18, 2, 2, '#F59E0B');

  // Heavy caterpillar treads along the bottom (y=21..29)
  px(ctx, 4, 21, 18, 8, '#0F172A');
  px(ctx, 5, 22, 16, 6, '#334155');
  px(ctx, 6, 23, 14, 4, '#1E293B');

  // Road wheels inside treads
  const wheelXs = [7, 12, 17];
  for (const wx of wheelXs) {
    px(ctx, wx, 23, 3, 4, '#64748B');
    px(ctx, wx + 1, 24, 1, 2, '#CBD5E1');
  }

  // Animated track cleats around top & bottom belt
  for (let i = 0; i < 6; i++) {
    const offsetTop = 5 + ((i * 3 + treadFrame) % 16);
    const offsetBot = 5 + ((i * 3 + (2 - treadFrame)) % 16);
    px(ctx, offsetTop, 21, 2, 1, '#94A3B8');
    px(ctx, offsetBot, 28, 2, 1, '#94A3B8');
  }

  // Front drill collar mount (x=20..22, y=14..22)
  px(ctx, 20, 14, 3, 8, '#1F2937');
  px(ctx, 20, 15, 2, 6, '#64748B');

  // Conical 16-bit spiral drill tip pointing RIGHT (x=22..31, y=14..22)
  px(ctx, 22, 14, 2, 8, dp.dark);
  px(ctx, 24, 15, 3, 6, dp.mid);
  px(ctx, 27, 16, 3, 4, dp.mid);
  px(ctx, 30, 17, 2, 2, dp.light); // sharp drill point

  // Animated spiral auger flutes shifting with drillFrame
  const f = drillFrame;
  px(ctx, 22, 15 + f, 2, 1, dp.light);
  px(ctx, 22, 19 + (f % 2), 2, 1, dp.dark);
  px(ctx, 24, 16 + ((f + 1) % 3), 3, 1, dp.light);
  px(ctx, 24, 18 + ((f + 2) % 3), 3, 1, dp.dark);
  px(ctx, 27, 16 + (f % 3), 2, 1, dp.light);
  px(ctx, 28, 18 - (f % 2), 2, 1, dp.dark);

  ctx.restore();
}

function drawDownwardTank(
  ctx: CanvasRenderingContext2D,
  treadFrame: number,
  drillFrame: number,
  drillTier: number
) {
  const dp = DRILL_TIER_PALETTES[Math.min(drillTier, DRILL_TIER_PALETTES.length - 1)];

  // Top armored cab centered
  px(ctx, 9, 4, 14, 9, '#1F2937');
  px(ctx, 10, 5, 12, 7, '#F59E0B');
  px(ctx, 10, 5, 12, 2, '#FCD34D');
  // Front-facing dual viewport goggles looking downward
  px(ctx, 11, 8, 10, 3, '#0F172A');
  px(ctx, 12, 9, 8, 2, '#38BDF8');
  px(ctx, 13, 9, 2, 1, '#E0F2FE');

  // Central chassis block
  px(ctx, 9, 12, 14, 7, '#111827');
  px(ctx, 10, 13, 12, 5, '#D97706');
  px(ctx, 10, 13, 12, 1, '#FBBF24');

  // Left & Right side caterpillar track pods gripping the shaft walls
  const podXs = [4, 23];
  for (const pxStart of podXs) {
    px(ctx, pxStart, 9, 5, 13, '#0F172A');
    px(ctx, pxStart + 1, 10, 3, 11, '#334155');
    for (let i = 0; i < 4; i++) {
      const cy = 10 + ((i * 3 + treadFrame) % 10);
      px(ctx, pxStart, cy, 5, 1, '#94A3B8');
    }
  }

  // Underside drill collar (x=11..20, y=18..21)
  px(ctx, 11, 18, 10, 3, '#1F2937');
  px(ctx, 12, 19, 8, 2, '#64748B');

  // Heavy conical drill pointing STRAIGHT DOWN (y=21..31)
  px(ctx, 11, 21, 10, 2, dp.dark);
  px(ctx, 12, 23, 8, 3, dp.mid);
  px(ctx, 13, 26, 6, 3, dp.mid);
  px(ctx, 14, 29, 4, 2, dp.light);
  px(ctx, 15, 30, 2, 2, '#FFFFFF'); // biting point

  // Animated horizontal spiral flutes moving vertically
  const f = drillFrame;
  px(ctx, 12 + f, 21, 3, 1, dp.light);
  px(ctx, 13 + ((f + 1) % 3), 24, 3, 1, dp.light);
  px(ctx, 12 + ((f + 2) % 3), 25, 4, 1, dp.dark);
  px(ctx, 14 + (f % 2), 27, 2, 1, dp.light);
  px(ctx, 14, 28, 4, 1, dp.dark);
}

function drawUpwardThrustTank(
  ctx: CanvasRenderingContext2D,
  treadFrame: number,
  drillFrame: number,
  drillTier: number
) {
  const dp = DRILL_TIER_PALETTES[Math.min(drillTier, DRILL_TIER_PALETTES.length - 1)];

  // Articulated drill raised and pointing UPWARD on top turret (shows upward movement clearly)
  px(ctx, 15, 1, 2, 2, '#FFFFFF');
  px(ctx, 14, 3, 4, 2, dp.light);
  px(ctx, 13, 5, 6, 3, dp.mid);
  px(ctx, 12, 8, 8, 2, dp.dark);
  // Spiral flutes on raised drill
  const f = drillFrame;
  px(ctx, 13 + (f % 2), 6, 3, 1, dp.light);
  px(ctx, 12 + ((f + 1) % 3), 8, 3, 1, dp.light);

  // Drill collar & armored turret cab
  px(ctx, 11, 10, 10, 2, '#475569');
  px(ctx, 9, 12, 14, 8, '#1F2937');
  px(ctx, 10, 13, 12, 6, '#F59E0B');
  px(ctx, 10, 13, 12, 1, '#FCD34D');
  // Visor
  px(ctx, 12, 14, 8, 3, '#0F172A');
  px(ctx, 13, 15, 6, 2, '#38BDF8');

  // Compact tracks tucked on left/right
  for (const pxStart of [5, 22]) {
    px(ctx, pxStart, 16, 5, 9, '#0F172A');
    px(ctx, pxStart + 1, 17, 3, 7, '#334155');
    px(ctx, pxStart, 18 + treadFrame, 5, 1, '#94A3B8');
  }

  // Twin belly thruster nozzles glowing hot beneath chassis
  px(ctx, 10, 20, 4, 3, '#374151');
  px(ctx, 18, 20, 4, 3, '#374151');
  px(ctx, 11, 22, 2, 2, '#F97316');
  px(ctx, 19, 22, 2, 2, '#F97316');
  // Flickering jet flames
  const flameH = 4 + (drillFrame % 3);
  px(ctx, 10, 24, 4, flameH, '#F97316');
  px(ctx, 11, 24, 2, flameH - 1, '#FEF08A');
  px(ctx, 18, 24, 4, flameH, '#F97316');
  px(ctx, 19, 24, 2, flameH - 1, '#FEF08A');
}

function makeFuelDepotBuilding(): HTMLCanvasElement {
  // 5 tiles wide = 80x48 art pixels
  const [c, ctx] = createCanvas(80, 48);

  // Storage cylinder tank on left
  px(ctx, 4, 24, 20, 24, '#334155');
  px(ctx, 5, 22, 18, 26, '#94A3B8');
  px(ctx, 6, 22, 5, 26, '#CBD5E1');
  px(ctx, 18, 22, 4, 26, '#64748B');
  // Red stripe band on tank
  px(ctx, 5, 31, 18, 5, '#DC2626');
  px(ctx, 6, 31, 5, 5, '#EF4444');
  // Pipe connecting tank to canopy
  px(ctx, 22, 28, 8, 3, '#475569');

  // Steel pillars supporting awning
  px(ctx, 28, 16, 4, 32, '#475569');
  px(ctx, 72, 16, 4, 32, '#475569');
  px(ctx, 29, 16, 1, 32, '#94A3B8');
  px(ctx, 73, 16, 1, 32, '#94A3B8');

  // Back booth wall
  px(ctx, 32, 24, 40, 24, '#1E293B');
  px(ctx, 34, 26, 36, 22, '#283548');
  // Illuminated service window
  px(ctx, 37, 29, 14, 9, '#0F172A');
  px(ctx, 38, 30, 12, 7, '#FDE68A');
  px(ctx, 38, 30, 12, 2, '#FEF9C3');

  // Twin retro fuel pumps
  for (const pumpX of [54, 63]) {
    px(ctx, pumpX, 32, 7, 16, '#991B1B');
    px(ctx, pumpX + 1, 33, 5, 15, '#EF4444');
    px(ctx, pumpX + 2, 34, 3, 4, '#E2E8F0');
    px(ctx, pumpX + 1, 41, 5, 2, '#F59E0B');
  }

  // Awning canopy roof
  px(ctx, 24, 8, 54, 10, '#1E293B');
  px(ctx, 25, 9, 52, 8, '#DC2626');
  px(ctx, 25, 9, 52, 2, '#F87171');
  // White awning stripes
  for (let x = 28; x < 74; x += 8) {
    px(ctx, x, 13, 4, 4, '#F8FAFC');
  }

  // Pixel sign header block above canopy
  px(ctx, 34, 1, 34, 8, '#0F172A');
  px(ctx, 35, 2, 32, 6, '#991B1B');
  // Crisp pixel letters: F U E L
  // F
  px(ctx, 39, 3, 1, 4, '#FEF08A');
  px(ctx, 39, 3, 3, 1, '#FEF08A');
  px(ctx, 39, 5, 2, 1, '#FEF08A');
  // U
  px(ctx, 44, 3, 1, 4, '#FEF08A');
  px(ctx, 46, 3, 1, 4, '#FEF08A');
  px(ctx, 44, 6, 3, 1, '#FEF08A');
  // E
  px(ctx, 49, 3, 1, 4, '#FEF08A');
  px(ctx, 49, 3, 3, 1, '#FEF08A');
  px(ctx, 49, 5, 2, 1, '#FEF08A');
  px(ctx, 49, 6, 3, 1, '#FEF08A');
  // L
  px(ctx, 54, 3, 1, 4, '#FEF08A');
  px(ctx, 54, 6, 3, 1, '#FEF08A');

  return c;
}

function makeOreRefineryBuilding(): HTMLCanvasElement {
  // 6 tiles wide = 96x56 art pixels
  const [c, ctx] = createCanvas(96, 56);

  // Tall smelter chimney on right
  px(ctx, 74, 4, 12, 52, '#1E293B');
  px(ctx, 75, 5, 10, 51, '#475569');
  px(ctx, 76, 5, 3, 51, '#64748B');
  px(ctx, 73, 4, 14, 3, '#334155');
  px(ctx, 75, 10, 10, 3, '#10B981');

  // Main brick/steel refinery building
  px(ctx, 10, 18, 66, 38, '#1E293B');
  px(ctx, 11, 19, 64, 37, '#334155');
  px(ctx, 11, 19, 64, 3, '#475569');

  // Corrugated vertical steel siding lines
  for (let x = 14; x < 74; x += 5) {
    px(ctx, x, 22, 1, 34, '#273244');
  }

  // Left ore hopper chute
  px(ctx, 3, 30, 12, 10, '#1E293B');
  px(ctx, 4, 31, 10, 8, '#64748B');
  px(ctx, 6, 29, 6, 3, '#EAB308'); // gold ore pile peaking out
  px(ctx, 5, 30, 3, 2, '#D97736'); // copper chunk
  px(ctx, 6, 40, 6, 16, '#475569');

  // Glowing smelter bay arch in center
  px(ctx, 30, 32, 24, 24, '#0F172A');
  px(ctx, 32, 34, 20, 22, '#1E293B');
  // Warm furnace glow inside
  px(ctx, 35, 38, 14, 14, '#7C2D12');
  px(ctx, 37, 41, 10, 11, '#EA580C');
  px(ctx, 39, 44, 6, 8, '#FACC15');

  // Roof cornice & emerald signage
  px(ctx, 8, 15, 68, 4, '#0F172A');
  px(ctx, 9, 16, 66, 2, '#10B981');

  // Pixel signboard: S E L L
  px(ctx, 25, 6, 36, 9, '#0F172A');
  px(ctx, 26, 7, 34, 7, '#065F46');
  // S
  px(ctx, 31, 8, 3, 1, '#A7F3D0');
  px(ctx, 31, 8, 1, 3, '#A7F3D0');
  px(ctx, 31, 10, 3, 1, '#A7F3D0');
  px(ctx, 33, 10, 1, 3, '#A7F3D0');
  px(ctx, 31, 12, 3, 1, '#A7F3D0');
  // E
  px(ctx, 36, 8, 1, 5, '#A7F3D0');
  px(ctx, 36, 8, 3, 1, '#A7F3D0');
  px(ctx, 36, 10, 2, 1, '#A7F3D0');
  px(ctx, 36, 12, 3, 1, '#A7F3D0');
  // L
  px(ctx, 41, 8, 1, 5, '#A7F3D0');
  px(ctx, 41, 12, 3, 1, '#A7F3D0');
  // L
  px(ctx, 46, 8, 1, 5, '#A7F3D0');
  px(ctx, 46, 12, 3, 1, '#A7F3D0');

  return c;
}

function makeRigWorkshopBuilding(): HTMLCanvasElement {
  // 5 tiles wide = 80x52 art pixels
  const [c, ctx] = createCanvas(80, 52);

  // Slanted industrial hangar roof
  px(ctx, 4, 14, 72, 38, '#1E293B');
  px(ctx, 5, 15, 70, 37, '#334155');
  px(ctx, 3, 12, 74, 5, '#475569');
  px(ctx, 4, 12, 72, 2, '#94A3B8');

  // Garage bay door frame with amber-black hazard trim
  px(ctx, 18, 24, 44, 28, '#0F172A');
  for (let x = 18; x < 62; x += 4) {
    px(ctx, x, 24, 2, 3, '#F59E0B');
  }
  // Open workshop interior with hanging gantry hook & warm lights
  px(ctx, 21, 27, 38, 25, '#171E2B');
  px(ctx, 21, 27, 38, 2, '#F59E0B');
  px(ctx, 26, 29, 6, 2, '#FEF08A');
  px(ctx, 48, 29, 6, 2, '#FEF08A');
  // Tool rack silhouette inside
  px(ctx, 24, 37, 10, 15, '#273244');
  px(ctx, 46, 37, 10, 15, '#273244');
  // Overhead crane hook
  px(ctx, 39, 29, 2, 8, '#94A3B8');
  px(ctx, 38, 37, 4, 2, '#F59E0B');

  // Signboard: S H O P
  px(ctx, 22, 3, 36, 9, '#0F172A');
  px(ctx, 23, 4, 34, 7, '#92400E');
  // S
  px(ctx, 28, 5, 3, 1, '#FEF08A');
  px(ctx, 28, 5, 1, 3, '#FEF08A');
  px(ctx, 28, 7, 3, 1, '#FEF08A');
  px(ctx, 30, 7, 1, 3, '#FEF08A');
  px(ctx, 28, 9, 3, 1, '#FEF08A');
  // H
  px(ctx, 33, 5, 1, 5, '#FEF08A');
  px(ctx, 35, 5, 1, 5, '#FEF08A');
  px(ctx, 33, 7, 3, 1, '#FEF08A');
  // O
  px(ctx, 38, 5, 3, 5, '#FEF08A');
  px(ctx, 39, 6, 1, 3, '#92400E');
  // P
  px(ctx, 43, 5, 1, 5, '#FEF08A');
  px(ctx, 43, 5, 3, 3, '#FEF08A');
  px(ctx, 44, 6, 1, 1, '#92400E');

  return c;
}

function makeDynamiteSprite(sparkFrame: 0 | 1): HTMLCanvasElement {
  const [c, ctx] = createCanvas(16, 16);
  // Dark outline for crisp silhouette against dark cavern backwalls
  px(ctx, 4, 6, 8, 9, '#0F172A');
  // Red dynamite stick body (triple-stick bundle look)
  px(ctx, 5, 7, 2, 7, '#DC2626');
  px(ctx, 7, 7, 2, 7, '#EF4444');
  px(ctx, 9, 7, 2, 7, '#B91C1C');
  // Specular highlight along left/center stick
  px(ctx, 7, 7, 1, 7, '#FCA5A5');
  // Black binding straps
  px(ctx, 5, 8, 6, 1, '#1E293B');
  px(ctx, 5, 12, 6, 1, '#1E293B');
  // Top cap & curved fuse wick
  px(ctx, 7, 5, 2, 2, '#D6D3D1');
  px(ctx, 8, 4, 2, 1, '#A8A29E');
  px(ctx, 9, 3, 2, 1, '#D6D3D1');

  // Sputtering pixel spark at fuse tip
  if (sparkFrame === 0) {
    px(ctx, 10, 2, 2, 2, '#FACC15');
    px(ctx, 11, 1, 1, 1, '#FFFFFF');
    px(ctx, 9, 2, 1, 1, '#F97316');
    px(ctx, 12, 3, 1, 1, '#F97316');
  } else {
    px(ctx, 10, 2, 2, 2, '#FFFFFF');
    px(ctx, 10, 1, 2, 1, '#F97316');
    px(ctx, 12, 2, 1, 2, '#FACC15');
    px(ctx, 9, 1, 1, 1, '#FEF08A');
  }

  return c;
}

let cachedAtlas: PixelSpriteAtlas | null = null;

export function getPixelAtlas(): PixelSpriteAtlas {
  if (cachedAtlas) return cachedAtlas;

  const rockTiles: Record<number, HTMLCanvasElement[]> = {};
  const backwallTiles: Record<number, HTMLCanvasElement> = {};
  const boulderTiles: Record<number, HTMLCanvasElement[]> = {};
  for (const layer of ALL_LAYERS) {
    rockTiles[layer.index] = [0, 1, 2, 3].map((v) => makeRockTile(layer, v, false));
    backwallTiles[layer.index] = makeBackwallTile(layer);
    boulderTiles[layer.index] = [0, 1].map((v) => makeBoulderTile(layer, v));
  }

  const grassTiles = [0, 1, 2, 3].map((v) => makeRockTile(ALL_LAYERS[0], v, true));
  const bedrockTile = makeBedrockTile();
  const foundationTile = makeFoundationTile();

  const oreOverlays = {} as Record<OreId, [HTMLCanvasElement, HTMLCanvasElement]>;
  const oreIconUrls = {} as Record<OreId, string>;
  for (const ore of ORE_LIST) {
    oreOverlays[ore.id] = [makeOreOverlay(ore.id, 0), makeOreOverlay(ore.id, 1)];
    oreIconUrls[ore.id] = makeStandaloneOreIconUrl(ore.id);
  }

  const stationBuildings: Record<StationType, HTMLCanvasElement> = {
    fuel: makeFuelDepotBuilding(),
    sell: makeOreRefineryBuilding(),
    shop: makeRigWorkshopBuilding(),
  };

  // Pre-bake all tracked drill rig sprite frames for crisp zero-GC blitting
  const rigSprites: Record<string, HTMLCanvasElement> = {};
  const directions: DrillDirection[] = ['right', 'left', 'down', 'up'];
  for (const dir of directions) {
    for (let tread = 0; tread < 3; tread++) {
      for (let drill = 0; drill < 3; drill++) {
        for (let tier = 0; tier < 5; tier++) {
          const [c, ctx] = createCanvas(32, 32);
          if (dir === 'right') {
            drawHorizontalTank(ctx, tread, drill, tier, false);
          } else if (dir === 'left') {
            drawHorizontalTank(ctx, tread, drill, tier, true);
          } else if (dir === 'down') {
            drawDownwardTank(ctx, tread, drill, tier);
          } else {
            drawUpwardThrustTank(ctx, tread, drill, tier);
          }
          rigSprites[`${dir}_${tread}_${drill}_${tier}`] = c;
        }
      }
    }
  }

  const dynamiteFrames: [HTMLCanvasElement, HTMLCanvasElement] = [
    makeDynamiteSprite(0),
    makeDynamiteSprite(1),
  ];

  cachedAtlas = {
    rockTiles,
    grassTiles,
    backwallTiles,
    boulderTiles,
    bedrockTile,
    foundationTile,
    oreOverlays,
    oreIconUrls,
    stationBuildings,
    rigSprites,
    dynamiteFrames,
  };

  return cachedAtlas;
}
