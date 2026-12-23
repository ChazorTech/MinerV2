import {
  ACTIVE_LAYERS,
  ACTIVE_UNDERGROUND_ROWS,
  ORE_SPAWN_CHANCE,
  SURFACE_GROUND_ROW,
  SURFACE_STATIONS,
  TOTAL_WORLD_ROWS,
  WORLD_COLS,
} from './config';
import type { LayerDefinition, OreId, WorldTile } from './types';

// Mulberry32 deterministic PRNG so a world seed always reconstructs identically
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateRandomSeed(): number {
  return Math.floor(Math.random() * 0x7fffffff) + 1;
}

function isStationFoundationTile(col: number, row: number): boolean {
  if (row !== SURFACE_GROUND_ROW) return false;
  for (const station of SURFACE_STATIONS) {
    if (col >= station.tileStartCol && col < station.tileStartCol + station.tileWidth) {
      return true;
    }
  }
  return false;
}

function pickWeightedOre(layer: LayerDefinition, rng: () => number): OreId {
  let totalWeight = 0;
  for (const entry of layer.ores) {
    totalWeight += entry.weight;
  }
  let roll = rng() * totalWeight;
  for (const entry of layer.ores) {
    roll -= entry.weight;
    if (roll <= 0) {
      return entry.ore;
    }
  }
  return layer.ores[layer.ores.length - 1].ore;
}

function getLayerForUndergroundRow(
  undergroundRow: number,
  col: number,
  seed: number
): LayerDefinition {
  // Subtle organic +/-1 row geological seam wave between layers
  const seamJitter =
    Math.round(Math.sin(col * 0.45 + (seed % 97)) * 0.8 + Math.cos(col * 0.19 + (seed % 31)) * 0.6);

  for (let i = 0; i < ACTIVE_LAYERS.length; i++) {
    const layer = ACTIVE_LAYERS[i];
    const isFirst = i === 0;
    const isLast = i === ACTIVE_LAYERS.length - 1;
    const adjustedEnd = isLast ? layer.endRow : layer.endRow + seamJitter;
    const adjustedStart = isFirst ? 0 : layer.startRow + seamJitter;

    if (undergroundRow >= adjustedStart && undergroundRow < adjustedEnd) {
      return layer;
    }
  }
  return ACTIVE_LAYERS[ACTIVE_LAYERS.length - 1];
}

export function generateWorldGrid(
  seed: number,
  dugTiles?: number[],
  rockMoves?: Array<[number, number]>
): WorldTile[][] {
  const rng = createSeededRng(seed);
  const grid: WorldTile[][] = [];

  for (let row = 0; row < TOTAL_WORLD_ROWS; row++) {
    const rowTiles: WorldTile[] = [];
    for (let col = 0; col < WORLD_COLS; col++) {
      // Sky rows above ground
      if (row < SURFACE_GROUND_ROW) {
        rowTiles.push({
          kind: 'empty',
          layerIndex: 0,
          oreId: null,
          variant: 0,
          hasGrass: false,
        });
        continue;
      }

      const undergroundRow = row - SURFACE_GROUND_ROW;

      // Left/right border walls and bottom bedrock seal
      const isSideWall = col === 0 || col === WORLD_COLS - 1;
      const isBottomBedrock = undergroundRow >= ACTIVE_UNDERGROUND_ROWS;
      const isFoundation = isStationFoundationTile(col, row);

      if (isSideWall || isBottomBedrock || isFoundation) {
        rowTiles.push({
          kind: 'bedrock',
          layerIndex: isFoundation ? 0 : 99,
          oreId: null,
          variant: (row * 7 + col * 13) % 4,
          hasGrass: false,
        });
        continue;
      }

      const layer = getLayerForUndergroundRow(undergroundRow, col, seed);
      const variant = Math.floor(rng() * 4);
      const hasGrass = undergroundRow === 0;

      // Exact 25% ore / 75% dirt split per tile (keep very top grass row slightly cleaner or exact 25% across all underground)
      const isOre = rng() < ORE_SPAWN_CHANCE;
      if (isOre) {
        const oreId = pickWeightedOre(layer, rng);
        rowTiles.push({
          kind: 'ore',
          layerIndex: layer.index,
          oreId,
          variant,
          hasGrass,
        });
      } else {
        rowTiles.push({
          kind: 'dirt',
          layerIndex: layer.index,
          oreId: null,
          variant,
          hasGrass,
        });
      }
    }
    grid.push(rowTiles);
  }

  // Carve irregular underground voids strictly sized between 1 and 10 tiles
  const minVoidRow = SURFACE_GROUND_ROW + 2;
  const maxVoidRow = SURFACE_GROUND_ROW + ACTIVE_UNDERGROUND_ROWS - 2;
  const minVoidCol = 2;
  const maxVoidCol = WORLD_COLS - 3;
  const cardinalDirs: ReadonlyArray<[number, number]> = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];

  // Slightly more void pockets since many are small 1–4 tile cracks/pockets (+10% occurrence)
  const voidCount = Math.round(((WORLD_COLS * ACTIVE_UNDERGROUND_ROWS) / 72) * 1.1);
  const voidOwner = new Int16Array(TOTAL_WORLD_ROWS * WORLD_COLS); // 0 = none, 1..N = void id

  const touchesOtherVoid = (r: number, c: number, currentVoidId: number): boolean => {
    for (const [dr, dc] of cardinalDirs) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= TOTAL_WORLD_ROWS || nc < 0 || nc >= WORLD_COLS) continue;
      const owner = voidOwner[nr * WORLD_COLS + nc];
      if (owner !== 0 && owner !== currentVoidId) {
        return true;
      }
    }
    return false;
  };

  for (let voidId = 1; voidId <= voidCount; voidId++) {
    const startRow = minVoidRow + Math.floor(rng() * Math.max(1, maxVoidRow - minVoidRow + 1));
    const startCol = minVoidCol + Math.floor(rng() * Math.max(1, maxVoidCol - minVoidCol + 1));
    const startTile = grid[startRow][startCol];

    if (
      (startTile.kind !== 'dirt' && startTile.kind !== 'ore') ||
      touchesOtherVoid(startRow, startCol, voidId)
    ) {
      continue;
    }

    // Strict 1..10 tiles per void with varied organic sizing (tiny holes, jagged crevices, crooked caverns)
    const targetSize = 1 + Math.floor(rng() * 10);
    const cells: Array<[number, number]> = [[startRow, startCol]];
    voidOwner[startRow * WORLD_COLS + startCol] = voidId;

    let attempts = 0;
    while (cells.length < targetSize && attempts < 40) {
      attempts++;
      // Bias toward extending from the tip (~55%) for crooked/snaking shapes, or branching from any cell (~45%)
      const sourceIdx =
        rng() < 0.55 ? cells.length - 1 : Math.floor(rng() * cells.length);
      const [sr, sc] = cells[sourceIdx];
      const [dr, dc] = cardinalDirs[Math.floor(rng() * cardinalDirs.length)];
      const nr = sr + dr;
      const nc = sc + dc;

      if (nr < minVoidRow || nr > maxVoidRow || nc < minVoidCol || nc > maxVoidCol) {
        continue;
      }
      const flatIdx = nr * WORLD_COLS + nc;
      if (voidOwner[flatIdx] !== 0) continue;

      const candidate = grid[nr][nc];
      if (candidate.kind !== 'dirt' && candidate.kind !== 'ore') continue;
      if (touchesOtherVoid(nr, nc, voidId)) continue;

      voidOwner[flatIdx] = voidId;
      cells.push([nr, nc]);
    }

    for (const [r, c] of cells) {
      const tile = grid[r][c];
      tile.kind = 'empty';
      tile.oreId = null;
      tile.hasGrass = false;
    }
  }

  // Place impassable solid rocks/boulders with anti-trap spacing rules
  for (let row = SURFACE_GROUND_ROW + 2; row < SURFACE_GROUND_ROW + ACTIVE_UNDERGROUND_ROWS - 1; row++) {
    for (let col = 2; col < WORLD_COLS - 2; col++) {
      const tile = grid[row][col];
      if (tile.kind !== 'dirt' && tile.kind !== 'ore') continue;

      // Never spawn a rock hovering above an empty void so boulders only fall when dug under
      if (grid[row + 1][col].kind === 'empty') continue;

      // Slightly denser rocks in deeper strata (~3.5% L1, ~5.5% L2, ~7.5% L3)
      const rockChance = Math.min(0.11, 0.015 + tile.layerIndex * 0.02);
      if (rng() >= rockChance) continue;

      // Count nearby rocks so impassable boulders never form impassable walls or cages
      let nearbyRocks = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          if (grid[row + dr][col + dc].kind === 'rock') {
            nearbyRocks++;
          }
        }
      }
      if (nearbyRocks > 1) continue;

      // Also avoid blocking a narrow 1-tile corridor directly adjacent to 2 horizontal rocks
      if (
        grid[row][col - 1].kind === 'rock' &&
        (col >= 3 && grid[row][col - 2].kind === 'rock')
      ) {
        continue;
      }

      tile.kind = 'rock';
      tile.oreId = null;
      tile.hasGrass = false;
    }
  }

  // Replay boulders that previously fell and settled in new positions
  if (rockMoves && rockMoves.length > 0) {
    for (const [fromIdx, toIdx] of rockMoves) {
      const fr = Math.floor(fromIdx / WORLD_COLS);
      const fc = fromIdx % WORLD_COLS;
      const tr = Math.floor(toIdx / WORLD_COLS);
      const tc = toIdx % WORLD_COLS;
      if (
        fr >= SURFACE_GROUND_ROW &&
        fr < TOTAL_WORLD_ROWS &&
        tr >= SURFACE_GROUND_ROW &&
        tr < TOTAL_WORLD_ROWS &&
        fc > 0 &&
        fc < WORLD_COLS - 1 &&
        tc > 0 &&
        tc < WORLD_COLS - 1
      ) {
        const src = grid[fr][fc];
        const dst = grid[tr][tc];
        const savedVariant = src.variant;
        src.kind = 'empty';
        src.oreId = null;
        src.hasGrass = false;
        if (dst.kind !== 'bedrock') {
          dst.kind = 'rock';
          dst.oreId = null;
          dst.hasGrass = false;
          dst.variant = savedVariant;
        }
      }
    }
  }

  // Restore any already-mined or dynamite-blasted tiles from save data
  if (dugTiles && dugTiles.length > 0) {
    for (const flatIdx of dugTiles) {
      const r = Math.floor(flatIdx / WORLD_COLS);
      const c = flatIdx % WORLD_COLS;
      if (r >= SURFACE_GROUND_ROW && r < TOTAL_WORLD_ROWS && c > 0 && c < WORLD_COLS - 1) {
        const tile = grid[r][c];
        if (tile.kind !== 'bedrock') {
          tile.kind = 'empty';
          tile.oreId = null;
          tile.hasGrass = false;
        }
      }
    }
  }

  return grid;
}

export function getLayerMetadataAtDepthRow(undergroundRow: number): LayerDefinition {
  if (undergroundRow <= 0) {
    return ACTIVE_LAYERS[0];
  }
  for (const layer of ACTIVE_LAYERS) {
    if (undergroundRow >= layer.startRow && undergroundRow < layer.endRow) {
      return layer;
    }
  }
  return ACTIVE_LAYERS[ACTIVE_LAYERS.length - 1];
}
