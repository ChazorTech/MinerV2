import { ACTIVE_LAYER_COUNT, WORLD_COLS } from './config';
import type { SaveData, WorldTile } from './types';

const STORAGE_KEY = 'deep_seam_save_v1';

export function hasSavedWorld(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

export function loadSavedGame(): SaveData | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SaveData;
    if (
      !parsed ||
      typeof parsed.seed !== 'number' ||
      !Array.isArray(parsed.dugTiles) ||
      typeof parsed.cash !== 'number'
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveGameSnapshot(data: SaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function clearSavedGame(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function extractDugTiles(grid: WorldTile[][], surfaceGroundRow: number): number[] {
  const dug: number[] = [];
  for (let r = surfaceGroundRow; r < grid.length; r++) {
    const row = grid[r];
    for (let c = 1; c < WORLD_COLS - 1; c++) {
      if (row[c].kind === 'empty') {
        dug.push(r * WORLD_COLS + c);
      }
    }
  }
  return dug;
}

export function createSavePayload(
  seed: number,
  grid: WorldTile[][],
  surfaceGroundRow: number,
  rigX: number,
  rigY: number,
  facing: 'left' | 'right',
  cash: number,
  fuel: number,
  cargo: SaveData['cargo'],
  upgrades: SaveData['upgrades'],
  consumables: SaveData['consumables'],
  maxDepthMeters: number,
  totalOresSold: number,
  rockMoves: Array<[number, number]>
): SaveData {
  return {
    version: 1,
    seed,
    activeLayerCount: ACTIVE_LAYER_COUNT,
    worldCols: WORLD_COLS,
    dugTiles: extractDugTiles(grid, surfaceGroundRow),
    rockMoves: [...rockMoves],
    rigX,
    rigY,
    facing,
    cash,
    fuel,
    cargo: { ...cargo },
    upgrades: { ...upgrades },
    consumables: { ...consumables },
    maxDepthMeters,
    totalOresSold,
  };
}
