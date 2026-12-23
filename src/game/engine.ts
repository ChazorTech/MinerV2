import { RetroAudioEngine } from './audio';
import {
  BASE_DIG_DURATION_SEC,
  createEmptyCargo,
  createInitialUpgrades,
  DYNAMITE_FUSE_SEC,
  DYNAMITE_PRICE,
  EMERGENCY_TOW_FEE,
  FUEL_CELL_AMOUNT,
  FUEL_CELL_PRICE,
  FUEL_PRICE_PER_LITER,
  getLayerByIndex,
  getTotalCargoCount,
  GRAVITY,
  MAX_FALL_SPEED,
  ORE_BY_ID,
  ORE_LIST,
  PIXEL_SCALE,
  RIG_HEIGHT,
  RIG_WIDTH,
  SPAWN_TILE_COL,
  SURFACE_GROUND_ROW,
  SURFACE_STATIONS,
  TELEPORTER_PRICE,
  TILE_SIZE,
  TOTAL_WORLD_ROWS,
  UPGRADE_BY_KEY,
  WORLD_COLS,
} from './config';
import { getPixelAtlas, type PixelSpriteAtlas } from './pixelArt';
import {
  clearSavedGame,
  createSavePayload,
  hasSavedWorld,
  loadSavedGame,
  saveGameSnapshot,
} from './storage';
import type {
  CargoMap,
  Consumables,
  FallingRock,
  FloatingText,
  GameState,
  HudSnapshot,
  OreId,
  Particle,
  PlacedDynamite,
  RigState,
  StationType,
  UpgradeKey,
  UpgradeLevels,
  WorldTile,
} from './types';
import {
  generateRandomSeed,
  generateWorldGrid,
  getLayerMetadataAtDepthRow,
} from './worldGen';

export class MiningGameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private atlas: PixelSpriteAtlas;
  private audio: RetroAudioEngine;
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private hudSyncAccumulator = 0;
  private worldTime = 0;
  private smokeTimer = 0;
  private outOfFuelTimer = 0;
  private autoSaveTimer = 0;
  private screenShake = 0;
  private lastRockHintTime = 0;

  private gameState: GameState = 'TITLE_MENU';
  private activeStation: StationType | null = null;
  private nearbyStation: StationType | null = null;
  private statusBanner: string | null = null;
  private statusBannerTimer = 0;

  private seed: number = generateRandomSeed();
  private grid: WorldTile[][] = [];
  private rig: RigState;

  private cash = 50;
  private fuel = 50;
  private cargo: CargoMap = createEmptyCargo();
  private upgrades: UpgradeLevels = createInitialUpgrades();
  private consumables: Consumables = { fuelCells: 0, teleporters: 0, dynamite: 0 };
  private maxDepthMeters = 0;
  private totalOresSold = 0;

  private cameraX = 0;
  private cameraY = 0;
  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];
  private fallingRocks: FallingRock[] = [];
  private placedDynamites: PlacedDynamite[] = [];
  private nextRockId = 1;
  private nextDynamiteId = 1;
  private rockMoves: Array<[number, number]> = [];

  private keys = new Set<string>();
  private keyDownHandler: (e: KeyboardEvent) => void;
  private keyUpHandler: (e: KeyboardEvent) => void;
  private blurHandler: () => void;

  constructor(canvas: HTMLCanvasElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = context;
    this.ctx.imageSmoothingEnabled = false;
    this.atlas = getPixelAtlas();
    this.audio = new RetroAudioEngine();
    this.onHudUpdate = onHudUpdate;

    this.rig = this.createInitialRig();

    // Load saved world preview if one exists, otherwise generate a fresh preview map
    const saved = loadSavedGame();
    if (saved) {
      this.applySaveData(saved);
    } else {
      this.resetWorldState(generateRandomSeed(), false);
    }

    this.keyDownHandler = (e: KeyboardEvent) => this.handleKeyDown(e);
    this.keyUpHandler = (e: KeyboardEvent) => this.handleKeyUp(e);
    this.blurHandler = () => this.keys.clear();

    window.addEventListener('keydown', this.keyDownHandler);
    window.addEventListener('keyup', this.keyUpHandler);
    window.addEventListener('blur', this.blurHandler);

    this.audio.startMusic();
    this.emitHud();
  }

  private createInitialRig(): RigState {
    const startX = (SPAWN_TILE_COL + 0.5) * TILE_SIZE;
    const startY = SURFACE_GROUND_ROW * TILE_SIZE - RIG_HEIGHT / 2;
    return {
      x: startX,
      y: startY,
      vx: 0,
      vy: 0,
      grounded: true,
      facing: 'right',
      drillDirection: 'right',
      thrusting: false,
      treadPhase: 0,
      drillSpinPhase: 0,
      drilling: null,
    };
  }

  private getMaxFuel(): number {
    return UPGRADE_BY_KEY.fuel.tiers[this.upgrades.fuel].value;
  }

  private getCargoMax(): number {
    return UPGRADE_BY_KEY.cargo.tiers[this.upgrades.cargo].value;
  }

  private getDrillSpeed(): number {
    return UPGRADE_BY_KEY.drill.tiers[this.upgrades.drill].value;
  }

  private getThrusterPower(): number {
    return UPGRADE_BY_KEY.thruster.tiers[this.upgrades.thruster].value;
  }

  private getTreadSpeed(): number {
    return UPGRADE_BY_KEY.treads.tiers[this.upgrades.treads].value;
  }

  public startLoop(): void {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(rawDt, 0.05);
      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('keydown', this.keyDownHandler);
    window.removeEventListener('keyup', this.keyUpHandler);
    window.removeEventListener('blur', this.blurHandler);
    this.audio.destroy();
  }

  public resize(width: number, height: number): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(320, Math.floor(width * dpr));
    this.canvas.height = Math.max(240, Math.floor(height * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
  }

  private getLogicalViewport(): { w: number; h: number } {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    return {
      w: this.canvas.width / dpr,
      h: this.canvas.height / dpr,
    };
  }

  private resetWorldState(newSeed: number, shouldSave: boolean): void {
    this.seed = newSeed;
    this.rockMoves = [];
    this.fallingRocks = [];
    this.placedDynamites = [];
    this.grid = generateWorldGrid(newSeed);
    this.upgrades = createInitialUpgrades();
    this.cargo = createEmptyCargo();
    this.consumables = { fuelCells: 0, teleporters: 0, dynamite: 0 };
    this.cash = 50;
    this.fuel = this.getMaxFuel();
    this.maxDepthMeters = 0;
    this.totalOresSold = 0;
    this.rig = this.createInitialRig();
    this.particles = [];
    this.floatingTexts = [];
    this.activeStation = null;
    this.nearbyStation = null;
    this.outOfFuelTimer = 0;
    this.statusBanner = null;
    this.centerCameraImmediate();
    if (shouldSave) {
      this.persistSave();
    }
  }

  private applySaveData(save: ReturnType<typeof loadSavedGame>): void {
    if (!save) return;
    const sameWidth = save.worldCols === WORLD_COLS;
    this.seed = save.seed;
    this.rockMoves = sameWidth && Array.isArray(save.rockMoves) ? [...save.rockMoves] : [];
    this.fallingRocks = [];
    this.placedDynamites = [];
    this.grid = sameWidth
      ? generateWorldGrid(save.seed, save.dugTiles, this.rockMoves)
      : generateWorldGrid(save.seed);
    this.upgrades = { ...createInitialUpgrades(), ...save.upgrades };
    this.cargo = { ...createEmptyCargo(), ...save.cargo };
    this.consumables = {
      fuelCells: save.consumables?.fuelCells ?? 0,
      teleporters: save.consumables?.teleporters ?? 0,
      dynamite: save.consumables?.dynamite ?? 0,
    };
    this.cash = Math.max(0, Math.floor(save.cash));
    this.fuel = Math.max(0, Math.min(this.getMaxFuel(), save.fuel));
    this.maxDepthMeters = Math.max(0, save.maxDepthMeters || 0);
    this.totalOresSold = Math.max(0, save.totalOresSold || 0);
    const baseRig = this.createInitialRig();
    this.rig = sameWidth
      ? {
          ...baseRig,
          x: save.rigX,
          y: save.rigY,
          facing: save.facing || 'right',
          drillDirection: save.facing || 'right',
        }
      : baseRig;
    this.centerCameraImmediate();
    if (!sameWidth) {
      this.persistSave();
    }
  }

  private centerCameraImmediate(): void {
    const { w, h } = this.getLogicalViewport();
    const worldW = WORLD_COLS * TILE_SIZE;
    const worldH = TOTAL_WORLD_ROWS * TILE_SIZE;
    this.cameraX = Math.max(0, Math.min(worldW - w, this.rig.x - w / 2));
    this.cameraY = Math.max(0, Math.min(worldH - h, this.rig.y - h * 0.45));
  }

  public persistSave(): void {
    const payload = createSavePayload(
      this.seed,
      this.grid,
      SURFACE_GROUND_ROW,
      this.rig.x,
      this.rig.y,
      this.rig.facing,
      this.cash,
      this.fuel,
      this.cargo,
      this.upgrades,
      this.consumables,
      this.maxDepthMeters,
      this.totalOresSold,
      this.rockMoves
    );
    saveGameSnapshot(payload);
  }

  // --- Public UI Actions ---

  public startNewGame(): void {
    this.audio.playUiClick();
    clearSavedGame();
    this.resetWorldState(generateRandomSeed(), true);
    this.gameState = 'PLAYING';
    this.showBanner('Drive A/D/S into earth to dig · W fires thrusters');
    this.emitHud();
  }

  public continueGame(): void {
    this.audio.playUiClick();
    const saved = loadSavedGame();
    if (saved) {
      this.applySaveData(saved);
    }
    this.gameState = 'PLAYING';
    this.activeStation = null;
    this.emitHud();
  }

  public togglePause(): void {
    if (this.gameState === 'PLAYING') {
      this.audio.playUiClick();
      this.keys.clear();
      this.persistSave();
      this.gameState = 'PAUSED';
      this.emitHud();
    } else if (this.gameState === 'PAUSED') {
      this.audio.playUiClick();
      this.gameState = 'PLAYING';
      this.emitHud();
    } else if (this.gameState === 'STATION') {
      this.closeStation();
    }
  }

  public openStation(station: StationType): void {
    if (this.gameState !== 'PLAYING' && this.gameState !== 'STATION') return;
    this.audio.playUiClick();
    this.keys.clear();
    this.rig.vx = 0;
    this.rig.thrusting = false;
    this.activeStation = station;
    this.gameState = 'STATION';
    this.persistSave();
    this.emitHud();
  }

  public closeStation(): void {
    this.audio.playUiClick();
    this.activeStation = null;
    this.gameState = 'PLAYING';
    this.persistSave();
    this.emitHud();
  }

  public toggleMute(): void {
    this.audio.toggleMute();
    this.emitHud();
  }

  public setVolume(volume: number): void {
    this.audio.setVolume(volume);
    this.emitHud();
  }

  public refuel(litersRequested?: number): void {
    const maxFuel = this.getMaxFuel();
    const missing = Math.max(0, maxFuel - this.fuel);
    if (missing < 0.05) return;

    const desired = litersRequested !== undefined ? Math.min(missing, litersRequested) : missing;
    const maxAffordable = Math.floor(this.cash / FUEL_PRICE_PER_LITER);
    const actualLiters = Math.min(desired, maxAffordable);
    if (actualLiters <= 0) {
      this.showBanner('Not enough cash for fuel');
      this.emitHud();
      return;
    }

    const cost = Math.ceil(actualLiters * FUEL_PRICE_PER_LITER);
    this.cash = Math.max(0, this.cash - cost);
    this.fuel = Math.min(maxFuel, this.fuel + actualLiters);
    this.audio.playRefuel();
    this.spawnFloatingText(
      this.rig.x,
      this.rig.y - 24,
      `+${Math.round(actualLiters)}L FUEL`,
      '#F87171'
    );
    this.persistSave();
    this.emitHud();
  }

  public sellOre(oreId: OreId): void {
    const count = this.cargo[oreId];
    if (count <= 0) return;
    const payout = count * ORE_BY_ID[oreId].price;
    this.cargo[oreId] = 0;
    this.cash += payout;
    this.totalOresSold += count;
    this.audio.playSellChime();
    this.spawnFloatingText(this.rig.x, this.rig.y - 24, `+$${payout}`, '#34D399');
    this.persistSave();
    this.emitHud();
  }

  public sellAllOres(): void {
    let totalPayout = 0;
    let totalCount = 0;
    for (const ore of ORE_LIST) {
      const qty = this.cargo[ore.id];
      if (qty > 0) {
        totalPayout += qty * ore.price;
        totalCount += qty;
        this.cargo[ore.id] = 0;
      }
    }
    if (totalCount <= 0) return;
    this.cash += totalPayout;
    this.totalOresSold += totalCount;
    this.audio.playSellChime();
    this.spawnFloatingText(this.rig.x, this.rig.y - 24, `+$${totalPayout}`, '#34D399');
    this.persistSave();
    this.emitHud();
  }

  public buyUpgrade(key: UpgradeKey): void {
    const track = UPGRADE_BY_KEY[key];
    const currentIdx = this.upgrades[key];
    if (currentIdx >= track.tiers.length - 1) return;
    const nextTier = track.tiers[currentIdx + 1];
    if (this.cash < nextTier.cost) return;

    this.cash -= nextTier.cost;
    this.upgrades[key] = currentIdx + 1;
    // Topping off fuel bonus if Fuel Tank was upgraded
    if (key === 'fuel') {
      this.fuel = this.getMaxFuel();
    }
    this.audio.playUpgrade();
    this.spawnFloatingText(this.rig.x, this.rig.y - 26, `${nextTier.name}!`, '#FBBF24');
    this.persistSave();
    this.emitHud();
  }

  public buyConsumable(kind: 'fuelCells' | 'teleporters' | 'dynamite'): void {
    const price =
      kind === 'fuelCells'
        ? FUEL_CELL_PRICE
        : kind === 'teleporters'
          ? TELEPORTER_PRICE
          : DYNAMITE_PRICE;
    if (this.cash < price) return;
    this.cash -= price;
    this.consumables[kind] += 1;
    this.audio.playUiClick();
    this.persistSave();
    this.emitHud();
  }

  public placeDynamite(): void {
    if (this.gameState !== 'PLAYING') return;
    if (this.consumables.dynamite <= 0) return;

    const col = Math.max(1, Math.min(WORLD_COLS - 2, Math.floor(this.rig.x / TILE_SIZE)));
    const row = Math.max(
      SURFACE_GROUND_ROW - 1,
      Math.min(TOTAL_WORLD_ROWS - 2, Math.floor(this.rig.y / TILE_SIZE))
    );

    // Avoid double-stacking on the exact same tile
    const alreadyHere = this.placedDynamites.some((d) => d.col === col && d.row === row);
    if (alreadyHere) return;

    this.consumables.dynamite -= 1;
    const cx = (col + 0.5) * TILE_SIZE;
    const cy = (row + 0.5) * TILE_SIZE;

    this.placedDynamites.push({
      id: this.nextDynamiteId++,
      col,
      row,
      x: cx,
      y: cy,
      fuseTimer: DYNAMITE_FUSE_SEC,
    });

    this.audio.playUiClick();
    this.spawnFloatingText(cx, cy - 18, 'FUSE LIT!', '#F97316');
    this.persistSave();
    this.emitHud();
  }

  public useFuelCell(): void {
    if (this.consumables.fuelCells <= 0) return;
    const maxFuel = this.getMaxFuel();
    if (this.fuel >= maxFuel - 0.1 && this.gameState !== 'OUT_OF_FUEL') return;

    this.consumables.fuelCells -= 1;
    this.fuel = Math.min(maxFuel, this.fuel + FUEL_CELL_AMOUNT);
    this.outOfFuelTimer = 0;
    if (this.gameState === 'OUT_OF_FUEL') {
      this.gameState = 'PLAYING';
    }
    this.audio.playRefuel();
    this.spawnFloatingText(this.rig.x, this.rig.y - 24, `+${FUEL_CELL_AMOUNT}L CELL`, '#F87171');
    this.persistSave();
    this.emitHud();
  }

  public useTeleporter(): void {
    if (this.consumables.teleporters <= 0) return;
    if (this.gameState !== 'PLAYING' && this.gameState !== 'OUT_OF_FUEL') return;

    this.consumables.teleporters -= 1;
    this.rig.drilling = null;
    this.rig.vx = 0;
    this.rig.vy = 0;
    this.rig.x = (SPAWN_TILE_COL + 0.5) * TILE_SIZE;
    this.rig.y = SURFACE_GROUND_ROW * TILE_SIZE - RIG_HEIGHT / 2;
    this.rig.drillDirection = this.rig.facing;
    this.outOfFuelTimer = 0;
    this.gameState = 'PLAYING';
    this.audio.playTeleport();
    this.spawnBurst(this.rig.x, this.rig.y, '#38BDF8', 18);
    this.spawnFloatingText(this.rig.x, this.rig.y - 26, 'SURFACED!', '#38BDF8');
    this.persistSave();
    this.emitHud();
  }

  public callEmergencyTow(): void {
    const fee = Math.min(this.cash, EMERGENCY_TOW_FEE);
    const lostCargoCount = getTotalCargoCount(this.cargo);
    this.cash -= fee;
    this.cargo = createEmptyCargo();
    // Settle any remaining mid-air boulders cleanly before surfacing
    for (const rock of this.fallingRocks) {
      if (rock.state === 'falling') {
        this.settleRockAtFloor(rock);
      }
    }
    this.fallingRocks = [];
    this.rig.drilling = null;
    this.rig.vx = 0;
    this.rig.vy = 0;
    // Park right at the Fuel Depot pad
    const fuelStation = SURFACE_STATIONS[0];
    this.rig.x = (fuelStation.tileStartCol + fuelStation.tileWidth / 2) * TILE_SIZE;
    this.rig.y = SURFACE_GROUND_ROW * TILE_SIZE - RIG_HEIGHT / 2;
    this.rig.drillDirection = 'right';
    this.rig.facing = 'right';
    // Give a small reserve splash so the player can drive immediately
    this.fuel = Math.max(this.fuel, 10);
    this.outOfFuelTimer = 0;
    this.gameState = 'PLAYING';
    this.audio.playTeleport();
    const msg =
      lostCargoCount > 0
        ? fee > 0
          ? `TOWED (-$${fee} · CARGO LOST)`
          : 'TOWED · CARGO LOST'
        : fee > 0
          ? `TOWED (-$${fee})`
          : 'FREE TOW';
    this.spawnFloatingText(
      this.rig.x,
      this.rig.y - 26,
      msg,
      lostCargoCount > 0 ? '#F87171' : '#FBBF24'
    );
    this.persistSave();
    this.emitHud();
  }

  // --- Input ---

  private handleKeyDown(e: KeyboardEvent): void {
    const code = e.code;
    if (
      code === 'KeyW' ||
      code === 'KeyA' ||
      code === 'KeyS' ||
      code === 'KeyD' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    if (code === 'Escape' || (code === 'KeyP' && this.gameState !== 'TITLE_MENU')) {
      if (this.gameState === 'STATION') {
        this.closeStation();
      } else if (this.gameState === 'PLAYING' || this.gameState === 'PAUSED') {
        this.togglePause();
      }
      return;
    }

    if (code === 'KeyM' && !e.repeat) {
      this.toggleMute();
      return;
    }

    if (this.gameState === 'PLAYING' && !e.repeat) {
      if ((code === 'KeyE' || code === 'Space') && this.nearbyStation) {
        this.openStation(this.nearbyStation);
        return;
      }
      if (code === 'KeyF') {
        this.useFuelCell();
        return;
      }
      if (code === 'KeyT') {
        this.useTeleporter();
        return;
      }
      if (code === 'KeyB') {
        this.placeDynamite();
        return;
      }
    }

    this.keys.add(code);
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private isLeftPressed(): boolean {
    return this.keys.has('KeyA') || this.keys.has('ArrowLeft');
  }

  private isRightPressed(): boolean {
    return this.keys.has('KeyD') || this.keys.has('ArrowRight');
  }

  private isUpPressed(): boolean {
    return this.keys.has('KeyW') || this.keys.has('ArrowUp');
  }

  private isDownPressed(): boolean {
    return this.keys.has('KeyS') || this.keys.has('ArrowDown');
  }

  // --- Simulation Loop ---

  private update(dt: number): void {
    this.worldTime += dt;

    if (this.statusBannerTimer > 0) {
      this.statusBannerTimer -= dt;
      if (this.statusBannerTimer <= 0) {
        this.statusBanner = null;
        this.emitHud();
      }
    }

    if (this.screenShake > 0) {
      this.screenShake = Math.max(0, this.screenShake - dt * 18);
    }

    // Gentle animated chimney smoke on the surface Refinery
    this.smokeTimer += dt;
    if (this.smokeTimer >= 0.42) {
      this.smokeTimer = 0;
      const sellStation = SURFACE_STATIONS[1];
      const chimneyX = (sellStation.tileStartCol + 5.0) * TILE_SIZE;
      const chimneyY = SURFACE_GROUND_ROW * TILE_SIZE - 52 * PIXEL_SCALE;
      this.particles.push({
        x: chimneyX + (Math.random() - 0.5) * 6,
        y: chimneyY,
        vx: 10 + Math.random() * 10,
        vy: -18 - Math.random() * 10,
        size: 6,
        color: '#94A3B8',
        life: 1.5,
        maxLife: 1.5,
        gravity: -4,
      });
    }

    this.updateParticles(dt);
    this.updateFloatingTexts(dt);

    if (this.gameState === 'TITLE_MENU') {
      // Gentle scenic pan across the surface outpost and Layer 1-2 cross-section
      const { w, h } = this.getLogicalViewport();
      const centerOutpost = (WORLD_COLS / 2) * TILE_SIZE - w / 2;
      const targetX = centerOutpost + Math.sin(this.worldTime * 0.25) * 180;
      const targetY = SURFACE_GROUND_ROW * TILE_SIZE - h * 0.38;
      this.cameraX = Math.max(0, Math.min(WORLD_COLS * TILE_SIZE - w, targetX));
      this.cameraY = Math.max(0, Math.min(TOTAL_WORLD_ROWS * TILE_SIZE - h, targetY));
      return;
    }

    if (this.gameState !== 'PLAYING') {
      return;
    }

    this.updateRig(dt);
    this.updateFallingRocks(dt);
    this.updateDynamites(dt);
    this.updateCamera(dt);
    this.updateNearbyStation();

    // Depth tracking
    const depthMeters = this.getCurrentDepthMeters();
    if (depthMeters > this.maxDepthMeters) {
      this.maxDepthMeters = depthMeters;
    }

    // Auto-save periodically when playing
    this.autoSaveTimer += dt;
    if (this.autoSaveTimer >= 6) {
      this.autoSaveTimer = 0;
      this.persistSave();
    }

    // Throttled HUD state emission (~15Hz)
    this.hudSyncAccumulator += dt;
    if (this.hudSyncAccumulator >= 0.065) {
      this.hudSyncAccumulator = 0;
      this.emitHud();
    }
  }

  private getCurrentDepthMeters(): number {
    const surfaceBottomY = SURFACE_GROUND_ROW * TILE_SIZE;
    const rawMeters = Math.floor((this.rig.y + RIG_HEIGHT / 2 - surfaceBottomY) / TILE_SIZE);
    return Math.max(0, rawMeters);
  }

  private isOnSurface(): boolean {
    return this.getCurrentDepthMeters() <= 0;
  }

  private isTileSolid(col: number, row: number): boolean {
    if (col < 0 || col >= WORLD_COLS || row >= TOTAL_WORLD_ROWS) return true;
    if (row < 0) return false;
    return this.grid[row][col].kind !== 'empty';
  }

  private canMineTile(col: number, row: number): boolean {
    if (col <= 0 || col >= WORLD_COLS - 1 || row < SURFACE_GROUND_ROW || row >= TOTAL_WORLD_ROWS) {
      return false;
    }
    const tile = this.grid[row][col];
    return tile.kind === 'dirt' || tile.kind === 'ore';
  }

  private startDrilling(targetCol: number, targetRow: number, direction: 'left' | 'right' | 'down'): void {
    const tile = this.grid[targetRow][targetCol];
    const layer = getLayerByIndex(tile.layerIndex || 1);
    const duration = (BASE_DIG_DURATION_SEC * layer.digSlowdown) / this.getDrillSpeed();

    const targetX = (targetCol + 0.5) * TILE_SIZE;
    // Align rig slightly above tile floor when sitting inside the newly carved space
    const targetY = (targetRow + 1) * TILE_SIZE - RIG_HEIGHT / 2;

    this.rig.drilling = {
      active: true,
      startX: this.rig.x,
      startY: this.rig.y,
      targetCol,
      targetRow,
      targetX,
      targetY,
      direction,
      elapsed: 0,
      duration,
      tileLayerIndex: layer.index,
    };
    this.rig.vx = 0;
    this.rig.vy = 0;
    this.rig.thrusting = false;
    this.rig.drillDirection = direction;
    if (direction === 'left' || direction === 'right') {
      this.rig.facing = direction;
    }
  }

  private completeDrilling(): void {
    const drill = this.rig.drilling;
    if (!drill) return;

    const { targetCol, targetRow, targetX, targetY } = drill;
    const tile = this.grid[targetRow][targetCol];
    const layer = getLayerByIndex(tile.layerIndex || 1);

    // Move rig cleanly into carved tile
    this.rig.x = targetX;
    this.rig.y = targetY;
    this.rig.drilling = null;

    const centerPxX = (targetCol + 0.5) * TILE_SIZE;
    const centerPxY = (targetRow + 0.5) * TILE_SIZE;

    // Subtle crunch feedback scaled by rock density
    this.screenShake = Math.min(4, 1.1 + (layer.index - 1) * 0.9);
    this.spawnBurst(centerPxX, centerPxY, layer.rockBase, 10);
    this.spawnBurst(centerPxX, centerPxY, layer.rockLight, 5);

    if (tile.kind === 'ore' && tile.oreId) {
      const oreDef = ORE_BY_ID[tile.oreId];
      this.spawnBurst(centerPxX, centerPxY, oreDef.highlightColor, 9);

      const used = getTotalCargoCount(this.cargo);
      const max = this.getCargoMax();
      if (used < max) {
        this.cargo[tile.oreId] += 1;
        this.audio.playOreCollect(tile.oreId);
        this.spawnFloatingText(
          centerPxX,
          centerPxY - 8,
          `+1 ${oreDef.name} ($${oreDef.price})`,
          oreDef.highlightColor
        );
      } else {
        this.audio.playCargoFull();
        this.spawnFloatingText(centerPxX, centerPxY - 8, 'CARGO FULL!', '#F87171');
      }
    } else {
      // Dirt vanishes cleanly and is never added to cargo
      this.audio.playDirtBreak(layer.index);
    }

    // Clear tile into empty mined tunnel
    tile.kind = 'empty';
    tile.oreId = null;
    tile.hasGrass = false;

    // Trigger 2-second shake on any impassable rock directly above this newly dug space
    this.checkRockAbove(targetCol, targetRow);

    this.emitHud();
  }

  private checkRockAbove(col: number, emptyRow: number): void {
    const rockRow = emptyRow - 1;
    if (rockRow < SURFACE_GROUND_ROW || rockRow >= TOTAL_WORLD_ROWS) return;
    const aboveTile = this.grid[rockRow][col];
    if (aboveTile.kind !== 'rock') return;

    // Already shaking or falling?
    const alreadyTracked = this.fallingRocks.some(
      (r) => r.state === 'shaking' && r.col === col && r.originRow === rockRow
    );
    if (alreadyTracked) return;

    this.fallingRocks.push({
      id: this.nextRockId++,
      col,
      originRow: rockRow,
      x: (col + 0.5) * TILE_SIZE,
      y: (rockRow + 0.5) * TILE_SIZE,
      vy: 0,
      layerIndex: aboveTile.layerIndex || 1,
      variant: aboveTile.variant,
      state: 'shaking',
      shakeTimer: 2.0,
    });
  }

  private settleRockAtFloor(rock: FallingRock): void {
    let landRow = Math.max(
      SURFACE_GROUND_ROW,
      Math.min(TOTAL_WORLD_ROWS - 2, Math.floor(rock.y / TILE_SIZE))
    );
    while (landRow + 1 < TOTAL_WORLD_ROWS && !this.isTileSolid(rock.col, landRow + 1)) {
      landRow++;
    }
    const dst = this.grid[landRow][rock.col];
    if (dst.kind !== 'bedrock') {
      dst.kind = 'rock';
      dst.oreId = null;
      dst.hasGrass = false;
      dst.variant = rock.variant;
    }
    const fromIdx = rock.originRow * WORLD_COLS + rock.col;
    const toIdx = landRow * WORLD_COLS + rock.col;
    if (fromIdx !== toIdx) {
      this.rockMoves.push([fromIdx, toIdx]);
    }
  }

  private updateFallingRocks(dt: number): void {
    if (this.fallingRocks.length === 0) return;

    for (let i = this.fallingRocks.length - 1; i >= 0; i--) {
      const rock = this.fallingRocks[i];

      if (rock.state === 'shaking') {
        // If support returned beneath it before it dropped, cancel shake
        if (rock.originRow + 1 < TOTAL_WORLD_ROWS && this.isTileSolid(rock.col, rock.originRow + 1)) {
          this.fallingRocks.splice(i, 1);
          continue;
        }

        rock.shakeTimer -= dt;
        this.audio.playRockRumble();

        // Trickling warning pebbles underneath the shaking boulder
        if (Math.random() < 0.4) {
          this.particles.push({
            x: rock.x + (Math.random() - 0.5) * (TILE_SIZE - 8),
            y: rock.y + TILE_SIZE / 2 - 2,
            vx: (Math.random() - 0.5) * 18,
            vy: 25 + Math.random() * 45,
            size: 3,
            color: Math.random() < 0.5 ? '#94A3B8' : '#475569',
            life: 0.4,
            maxLife: 0.4,
            gravity: 280,
          });
        }

        if (rock.shakeTimer <= 0) {
          // Vacate origin tile and begin dropping through all empty spaces below
          const originTile = this.grid[rock.originRow][rock.col];
          originTile.kind = 'empty';
          originTile.oreId = null;
          originTile.hasGrass = false;

          rock.state = 'falling';
          rock.vy = 40;

          // Check for another rock stacked directly above for natural chain reactions
          this.checkRockAbove(rock.col, rock.originRow);
        }
        continue;
      }

      // Falling state
      rock.vy = Math.min(440, rock.vy + GRAVITY * 1.15 * dt);
      rock.y += rock.vy * dt;

      // Check crush collision with player rig (rock landing on player from above)
      const horizOverlap = Math.abs(rock.x - this.rig.x) < TILE_SIZE * 0.42 + RIG_WIDTH * 0.42;
      const vertOverlap =
        rock.y <= this.rig.y + RIG_HEIGHT * 0.35 &&
        rock.y + TILE_SIZE * 0.45 >= this.rig.y - RIG_HEIGHT * 0.45;

      if (horizOverlap && vertOverlap && this.gameState === 'PLAYING') {
        this.rig.drilling = null;
        this.rig.vx = 0;
        this.rig.vy = 0;
        this.rig.thrusting = false;
        this.keys.clear();

        this.screenShake = 8;
        this.audio.playRigCrush();
        this.spawnBurst(this.rig.x, this.rig.y, '#94A3B8', 14);
        this.spawnBurst(this.rig.x, this.rig.y, '#F59E0B', 10);
        this.spawnFloatingText(this.rig.x, this.rig.y - 24, 'RIG DISABLED!', '#EF4444');

        // Settle the boulder cleanly onto the floor beneath and switch to DISABLED tow state
        this.settleRockAtFloor(rock);
        this.fallingRocks.splice(i, 1);

        this.gameState = 'DISABLED';
        this.persistSave();
        this.emitHud();
        return;
      }

      // Check solid ground beneath falling boulder
      const bottomRow = Math.floor((rock.y + TILE_SIZE / 2) / TILE_SIZE);
      if (this.isTileSolid(rock.col, bottomRow)) {
        const landRow = Math.max(SURFACE_GROUND_ROW, bottomRow - 1);
        const dst = this.grid[landRow][rock.col];
        if (dst.kind !== 'bedrock') {
          dst.kind = 'rock';
          dst.oreId = null;
          dst.hasGrass = false;
          dst.variant = rock.variant;
        }
        const fromIdx = rock.originRow * WORLD_COLS + rock.col;
        const toIdx = landRow * WORLD_COLS + rock.col;
        if (fromIdx !== toIdx) {
          this.rockMoves.push([fromIdx, toIdx]);
        }

        const impactX = (rock.col + 0.5) * TILE_SIZE;
        const impactY = (landRow + 1) * TILE_SIZE - 4;
        this.spawnBurst(impactX, impactY, '#64748B', 10);
        this.audio.playRockImpact();

        const dist = Math.hypot(impactX - this.rig.x, impactY - this.rig.y);
        if (dist < 320) {
          this.screenShake = Math.max(this.screenShake, 3.2 * (1 - dist / 320));
        }

        this.fallingRocks.splice(i, 1);
        this.persistSave();
      }
    }
  }

  private updateDynamites(dt: number): void {
    if (this.placedDynamites.length === 0) return;

    for (let i = this.placedDynamites.length - 1; i >= 0; i--) {
      const dyn = this.placedDynamites[i];
      dyn.fuseTimer -= dt;

      this.audio.playFuseTick(dyn.fuseTimer <= 1.0);

      // Sputtering fuse sparks
      if (Math.random() < 0.7) {
        this.particles.push({
          x: dyn.x + 5 + (Math.random() - 0.5) * 4,
          y: dyn.y - 9 + (Math.random() - 0.5) * 3,
          vx: (Math.random() - 0.5) * 55,
          vy: -35 - Math.random() * 55,
          size: Math.random() < 0.45 ? 4 : 3,
          color: Math.random() < 0.5 ? '#FACC15' : '#F97316',
          life: 0.25,
          maxLife: 0.25,
          gravity: 160,
        });
      }

      if (dyn.fuseTimer <= 0) {
        this.detonateDynamite(dyn);
        this.placedDynamites.splice(i, 1);
      }
    }
  }

  private detonateDynamite(dyn: PlacedDynamite): void {
    const cargoMax = this.getCargoMax();
    let collectedCount = 0;
    let bestOreCollected: OreId | null = null;
    let bestOrePrice = -1;
    let hitCargoFull = false;

    // Destroy a 3x3 tile set centered on the dynamite (destroys rocks, dirt, and ores; never bedrock)
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const r = dyn.row + dr;
        const c = dyn.col + dc;
        if (r < SURFACE_GROUND_ROW || r >= TOTAL_WORLD_ROWS || c <= 0 || c >= WORLD_COLS - 1) {
          continue;
        }
        const tile = this.grid[r][c];
        if (tile.kind === 'bedrock') continue;

        const tilePxX = (c + 0.5) * TILE_SIZE;
        const tilePxY = (r + 0.5) * TILE_SIZE;

        if (tile.kind === 'rock') {
          this.spawnBurst(tilePxX, tilePxY, '#94A3B8', 8);
          this.spawnBurst(tilePxX, tilePxY, '#475569', 6);
        } else if (tile.kind === 'ore' && tile.oreId) {
          const layer = getLayerByIndex(tile.layerIndex || 1);
          const oreDef = ORE_BY_ID[tile.oreId];
          this.spawnBurst(tilePxX, tilePxY, layer.rockBase, 4);
          this.spawnBurst(tilePxX, tilePxY, oreDef.highlightColor, 8);

          if (getTotalCargoCount(this.cargo) < cargoMax) {
            this.cargo[tile.oreId] += 1;
            collectedCount++;
            if (oreDef.price > bestOrePrice) {
              bestOrePrice = oreDef.price;
              bestOreCollected = tile.oreId;
            }
            this.spawnFloatingText(
              tilePxX,
              tilePxY - 10 - (collectedCount % 3) * 10,
              `+1 ${oreDef.name} ($${oreDef.price})`,
              oreDef.highlightColor
            );
          } else {
            hitCargoFull = true;
          }
        } else if (tile.kind === 'dirt') {
          const layer = getLayerByIndex(tile.layerIndex || 1);
          this.spawnBurst(tilePxX, tilePxY, layer.rockBase, 5);
        }

        tile.kind = 'empty';
        tile.oreId = null;
        tile.hasGrass = false;
      }
    }

    if (bestOreCollected) {
      this.audio.playOreCollect(bestOreCollected);
    } else if (hitCargoFull) {
      this.audio.playCargoFull();
    }
    if (hitCargoFull) {
      this.spawnFloatingText(dyn.x, dyn.y - 34, 'CARGO FULL!', '#F87171');
    }

    // Destroy any shaking or falling boulders currently inside the 3x3 blast radius
    for (let j = this.fallingRocks.length - 1; j >= 0; j--) {
      const rock = this.fallingRocks[j];
      const rockRow = rock.state === 'shaking' ? rock.originRow : Math.floor(rock.y / TILE_SIZE);
      if (Math.abs(rock.col - dyn.col) <= 1 && Math.abs(rockRow - dyn.row) <= 1) {
        this.spawnBurst(rock.x, rock.y, '#94A3B8', 10);
        this.fallingRocks.splice(j, 1);
      }
    }

    // Check for unsupported rocks directly above the blasted 3x3 crater
    const topCraterRow = Math.max(SURFACE_GROUND_ROW, dyn.row - 1);
    for (let dc = -1; dc <= 1; dc++) {
      const c = dyn.col + dc;
      if (c > 0 && c < WORLD_COLS - 1 && this.grid[topCraterRow][c].kind === 'empty') {
        this.checkRockAbove(c, topCraterRow);
      }
    }

    // Big fiery 16-bit explosion burst & rumble
    this.spawnBurst(dyn.x, dyn.y, '#FEF08A', 18);
    this.spawnBurst(dyn.x, dyn.y, '#F97316', 22);
    this.spawnBurst(dyn.x, dyn.y, '#EF4444', 14);
    this.spawnBurst(dyn.x, dyn.y, '#64748B', 12);

    this.audio.playExplosion();
    this.screenShake = Math.max(this.screenShake, 9.5);
    this.spawnFloatingText(dyn.x, dyn.y - 20, 'BOOM!', '#FACC15');

    this.persistSave();
    this.emitHud();
  }

  private updateRig(dt: number): void {
    const onSurface = this.isOnSurface();
    const hasFuel = this.fuel > 0 || onSurface;

    // 1. Handle active tile drilling interpolation
    if (this.rig.drilling) {
      const d = this.rig.drilling;
      d.elapsed += dt;
      this.rig.drillSpinPhase += dt * 24;
      this.rig.treadPhase += dt * 10;

      // Burn drilling fuel (slightly reduced when on surface row edge)
      if (!onSurface) {
        this.fuel = Math.max(0, this.fuel - 2.0 * dt);
      }

      // Smooth eased movement into the tile being bored
      const progress = Math.min(1, d.elapsed / d.duration);
      this.rig.x = d.startX + (d.targetX - d.startX) * progress;
      this.rig.y = d.startY + (d.targetY - d.startY) * progress;

      this.audio.playDrillPulse(d.tileLayerIndex);

      // Continuous sparks & rock dust at the drill tip
      if (Math.random() < 0.65) {
        const layer = getLayerByIndex(d.tileLayerIndex);
        const tipX =
          d.direction === 'right'
            ? this.rig.x + 15
            : d.direction === 'left'
              ? this.rig.x - 15
              : this.rig.x + (Math.random() - 0.5) * 10;
        const tipY = d.direction === 'down' ? this.rig.y + 15 : this.rig.y + (Math.random() - 0.5) * 8;
        this.particles.push({
          x: tipX,
          y: tipY,
          vx: (Math.random() - 0.5) * 90,
          vy: -30 - Math.random() * 60,
          size: Math.random() < 0.35 ? 4 : 3,
          color: Math.random() < 0.25 ? '#FDE047' : layer.rockLight,
          life: 0.32,
          maxLife: 0.32,
          gravity: 300,
        });
      }

      if (progress >= 1) {
        this.completeDrilling();
      }
      return;
    }

    // 2. Normal driving, gravity, and thrusters
    const left = this.isLeftPressed();
    const right = this.isRightPressed();
    const up = this.isUpPressed();
    const down = this.isDownPressed();

    const maxHorizSpeed = this.getTreadSpeed();
    const thrusterMult = this.getThrusterPower();

    // Horizontal movement
    let moveDir = 0;
    if (left && !right) moveDir = -1;
    if (right && !left) moveDir = 1;

    if (moveDir !== 0 && hasFuel) {
      const accel = this.rig.grounded ? 980 : 620;
      this.rig.vx += moveDir * accel * dt;
      this.rig.vx = Math.max(-maxHorizSpeed, Math.min(maxHorizSpeed, this.rig.vx));
      this.rig.facing = moveDir < 0 ? 'left' : 'right';
      this.rig.treadPhase += Math.abs(this.rig.vx) * dt * 0.14;
      if (!onSurface) {
        this.fuel = Math.max(0, this.fuel - 0.95 * dt);
      }
    } else {
      // Crisp friction
      const friction = this.rig.grounded ? 1100 : 280;
      if (Math.abs(this.rig.vx) <= friction * dt) {
        this.rig.vx = 0;
      } else {
        this.rig.vx -= Math.sign(this.rig.vx) * friction * dt;
      }
    }

    // Thruster upward lift on W (only while fuel > 0 or on surface)
    this.rig.thrusting = false;
    if (up && hasFuel) {
      const thrustAccel = GRAVITY + 290 * thrusterMult;
      const maxClimbSpeed = 165 * Math.sqrt(thrusterMult);
      this.rig.vy -= thrustAccel * dt;
      if (this.rig.vy < -maxClimbSpeed) {
        this.rig.vy = -maxClimbSpeed;
      }
      this.rig.thrusting = true;
      this.rig.grounded = false;
      this.rig.drillDirection = 'up';
      this.rig.drillSpinPhase += dt * 10;

      if (!onSurface) {
        const burnRate = 1.5 / (0.85 + 0.15 * thrusterMult);
        this.fuel = Math.max(0, this.fuel - burnRate * dt);
      }

      this.audio.playThrustPulse();

      // Belly thruster exhaust particles
      if (Math.random() < 0.85) {
        for (const nozzleOffset of [-6, 6]) {
          this.particles.push({
            x: this.rig.x + nozzleOffset + (Math.random() - 0.5) * 3,
            y: this.rig.y + 12,
            vx: (Math.random() - 0.5) * 28,
            vy: 90 + Math.random() * 55,
            size: Math.random() < 0.5 ? 4 : 3,
            color: Math.random() < 0.55 ? '#F97316' : '#FEF08A',
            life: 0.24,
            maxLife: 0.24,
            gravity: 30,
          });
        }
      }
    } else {
      // Apply classic gravity
      this.rig.vy = Math.min(MAX_FALL_SPEED, this.rig.vy + GRAVITY * dt);
    }

    // Update drill tip visual orientation to mirror movement direction
    if (this.rig.thrusting) {
      this.rig.drillDirection = 'up';
    } else if (down) {
      this.rig.drillDirection = 'down';
      this.rig.drillSpinPhase += dt * 12;
    } else if (moveDir < 0) {
      this.rig.drillDirection = 'left';
      this.rig.drillSpinPhase += dt * 8;
    } else if (moveDir > 0) {
      this.rig.drillDirection = 'right';
      this.rig.drillSpinPhase += dt * 8;
    } else {
      this.rig.drillDirection = this.rig.facing;
    }

    // --- Resolve Horizontal Collision & Side Drilling ---
    const halfW = RIG_WIDTH / 2;
    const halfH = RIG_HEIGHT / 2;

    const nextX = this.rig.x + this.rig.vx * dt;
    const topRow = Math.floor((this.rig.y - halfH + 2) / TILE_SIZE);
    const botRow = Math.floor((this.rig.y + halfH - 2) / TILE_SIZE);

    let blockedLeft = false;
    let blockedRight = false;

    if (this.rig.vx > 0) {
      const rightCol = Math.floor((nextX + halfW) / TILE_SIZE);
      if (this.isTileSolid(rightCol, topRow) || this.isTileSolid(rightCol, botRow)) {
        this.rig.x = rightCol * TILE_SIZE - halfW - 0.01;
        this.rig.vx = 0;
        blockedRight = true;
      } else {
        this.rig.x = nextX;
      }
    } else if (this.rig.vx < 0) {
      const leftCol = Math.floor((nextX - halfW) / TILE_SIZE);
      if (this.isTileSolid(leftCol, topRow) || this.isTileSolid(leftCol, botRow)) {
        this.rig.x = (leftCol + 1) * TILE_SIZE + halfW + 0.01;
        this.rig.vx = 0;
        blockedLeft = true;
      } else {
        this.rig.x = nextX;
      }
    }

    // Keep within world horizontal sky bounds
    const minWorldX = TILE_SIZE + halfW;
    const maxWorldX = (WORLD_COLS - 1) * TILE_SIZE - halfW;
    if (this.rig.x < minWorldX) {
      this.rig.x = minWorldX;
      this.rig.vx = 0;
    } else if (this.rig.x > maxWorldX) {
      this.rig.x = maxWorldX;
      this.rig.vx = 0;
    }

    // --- Resolve Vertical Collision (Gravity & Ceiling Stop) ---
    const nextY = this.rig.y + this.rig.vy * dt;
    const leftColCheck = Math.floor((this.rig.x - halfW + 2) / TILE_SIZE);
    const rightColCheck = Math.floor((this.rig.x + halfW - 2) / TILE_SIZE);

    this.rig.grounded = false;

    if (this.rig.vy >= 0) {
      const bottomRow = Math.floor((nextY + halfH) / TILE_SIZE);
      if (this.isTileSolid(leftColCheck, bottomRow) || this.isTileSolid(rightColCheck, bottomRow)) {
        this.rig.y = bottomRow * TILE_SIZE - halfH - 0.01;
        this.rig.vy = 0;
        this.rig.grounded = true;
      } else {
        this.rig.y = nextY;
      }
    } else {
      // Moving upward: overhead solid tiles strictly block like a ceiling (left/right/down drilling only)
      const ceilRow = Math.floor((nextY - halfH) / TILE_SIZE);
      if (this.isTileSolid(leftColCheck, ceilRow) || this.isTileSolid(rightColCheck, ceilRow)) {
        this.rig.y = (ceilRow + 1) * TILE_SIZE + halfH + 0.01;
        this.rig.vy = 0;
      } else {
        this.rig.y = Math.max(TILE_SIZE, nextY);
      }
    }

    // --- Trigger Seamless Tile-Entry Drilling (Left / Right / Down) ---
    if (this.rig.grounded && hasFuel) {
      const centerCol = Math.floor(this.rig.x / TILE_SIZE);
      const centerRow = Math.floor(this.rig.y / TILE_SIZE);

      // 1. Downward drilling when pressing S
      if (down && !up) {
        const belowRow = Math.floor((this.rig.y + halfH + 4) / TILE_SIZE);
        if (this.canMineTile(centerCol, belowRow)) {
          this.startDrilling(centerCol, belowRow, 'down');
          return;
        } else if (
          belowRow >= SURFACE_GROUND_ROW &&
          belowRow < TOTAL_WORLD_ROWS &&
          (this.grid[belowRow][centerCol].kind === 'rock' ||
            this.grid[belowRow][centerCol].kind === 'bedrock')
        ) {
          this.handleImpassableHit(
            this.rig.x,
            this.rig.y + 14,
            this.grid[belowRow][centerCol].kind === 'rock'
          );
        }
      }

      // 2. Sideways drilling when pressing A or D against an adjacent solid tile
      if (right && !left) {
        const rightNeighborCol = Math.floor((this.rig.x + halfW + 4) / TILE_SIZE);
        const touchingRight =
          blockedRight ||
          (rightNeighborCol !== centerCol && this.isTileSolid(rightNeighborCol, centerRow));
        if (touchingRight) {
          if (this.canMineTile(rightNeighborCol, centerRow)) {
            this.startDrilling(rightNeighborCol, centerRow, 'right');
            return;
          } else if (
            centerRow >= SURFACE_GROUND_ROW &&
            centerRow < TOTAL_WORLD_ROWS &&
            rightNeighborCol >= 0 &&
            rightNeighborCol < WORLD_COLS &&
            this.grid[centerRow][rightNeighborCol].kind === 'rock'
          ) {
            this.handleImpassableHit(this.rig.x + 15, this.rig.y, true);
          }
        }
      } else if (left && !right) {
        const leftNeighborCol = Math.floor((this.rig.x - halfW - 4) / TILE_SIZE);
        const touchingLeft =
          blockedLeft ||
          (leftNeighborCol !== centerCol && this.isTileSolid(leftNeighborCol, centerRow));
        if (touchingLeft) {
          if (this.canMineTile(leftNeighborCol, centerRow)) {
            this.startDrilling(leftNeighborCol, centerRow, 'left');
            return;
          } else if (
            centerRow >= SURFACE_GROUND_ROW &&
            centerRow < TOTAL_WORLD_ROWS &&
            leftNeighborCol >= 0 &&
            leftNeighborCol < WORLD_COLS &&
            this.grid[centerRow][leftNeighborCol].kind === 'rock'
          ) {
            this.handleImpassableHit(this.rig.x - 15, this.rig.y, true);
          }
        }
      }
    }

    // --- Out-of-Fuel Underground Rescue Detection ---
    if (this.fuel <= 0 && !onSurface && this.rig.grounded && Math.abs(this.rig.vx) < 4) {
      this.outOfFuelTimer += dt;
      if (this.outOfFuelTimer >= 0.65) {
        this.keys.clear();
        this.gameState = 'OUT_OF_FUEL';
        this.persistSave();
        this.emitHud();
      }
    } else {
      this.outOfFuelTimer = 0;
    }
  }

  private handleImpassableHit(sparkX: number, sparkY: number, isRock: boolean): void {
    if (Math.random() < 0.3) {
      this.spawnBurst(sparkX, sparkY, isRock ? '#FDE047' : '#94A3B8', 2);
    }
    if (isRock) {
      this.audio.playRockClank();
      const now = performance.now();
      if (now - this.lastRockHintTime > 1250) {
        this.lastRockHintTime = now;
        this.spawnFloatingText(this.rig.x, this.rig.y - 22, 'SOLID ROCK', '#CBD5E1');
      }
    }
  }

  private updateNearbyStation(): void {
    if (!this.isOnSurface() || !this.rig.grounded) {
      if (this.nearbyStation !== null) {
        this.nearbyStation = null;
        this.emitHud();
      }
      return;
    }

    const col = this.rig.x / TILE_SIZE;
    let found: StationType | null = null;
    for (const st of SURFACE_STATIONS) {
      if (col >= st.tileStartCol - 0.15 && col <= st.tileStartCol + st.tileWidth + 0.15) {
        found = st.id;
        break;
      }
    }
    if (found !== this.nearbyStation) {
      this.nearbyStation = found;
      this.emitHud();
    }
  }

  private updateCamera(dt: number): void {
    const { w, h } = this.getLogicalViewport();
    const worldW = WORLD_COLS * TILE_SIZE;
    const worldH = TOTAL_WORLD_ROWS * TILE_SIZE;

    const targetX = Math.max(0, Math.min(worldW - w, this.rig.x - w / 2));
    const targetY = Math.max(0, Math.min(worldH - h, this.rig.y - h * 0.45));

    const smooth = 1 - Math.exp(-8.5 * dt);
    this.cameraX += (targetX - this.cameraX) * smooth;
    this.cameraY += (targetY - this.cameraY) * smooth;
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  private updateFloatingTexts(dt: number): void {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      if (ft.life <= 0) {
        this.floatingTexts.splice(i, 1);
        continue;
      }
      ft.y += ft.vy * dt;
    }
  }

  private spawnBurst(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 35 + Math.random() * 115;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 35,
        size: Math.random() < 0.4 ? 5 : 3,
        color,
        life: 0.35 + Math.random() * 0.3,
        maxLife: 0.65,
        gravity: 340,
      });
    }
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string): void {
    this.floatingTexts.push({
      x,
      y,
      vy: -36,
      text,
      color,
      life: 1.35,
      maxLife: 1.35,
    });
  }

  private showBanner(msg: string): void {
    this.statusBanner = msg;
    this.statusBannerTimer = 4.2;
  }

  private emitHud(): void {
    const depth = this.getCurrentDepthMeters();
    const layer = getLayerMetadataAtDepthRow(depth);

    this.onHudUpdate({
      gameState: this.gameState,
      activeStation: this.activeStation,
      nearbyStation: this.nearbyStation,
      cash: this.cash,
      depthMeters: depth,
      maxDepthMeters: this.maxDepthMeters,
      currentLayerIndex: depth === 0 ? 0 : layer.index,
      currentLayerName: depth === 0 ? 'Surface Outpost' : layer.name,
      currentLayerSlowdown: depth === 0 ? 1.0 : layer.digSlowdown,
      fuel: this.fuel,
      maxFuel: this.getMaxFuel(),
      cargoUsed: getTotalCargoCount(this.cargo),
      cargoMax: this.getCargoMax(),
      cargo: { ...this.cargo },
      upgrades: { ...this.upgrades },
      consumables: { ...this.consumables },
      muted: this.audio.isMuted(),
      volume: this.audio.getVolume(),
      hasSavedGame: hasSavedWorld(),
      totalOresSold: this.totalOresSold,
      seed: this.seed,
      statusBanner: this.statusBanner,
    });
  }

  // --- 16-Bit Pixel Canvas Renderer ---

  private render(): void {
    const ctx = this.ctx;
    const { w, h } = this.getLogicalViewport();
    ctx.imageSmoothingEnabled = false;

    const shakeX = this.screenShake > 0 ? Math.round((Math.random() - 0.5) * this.screenShake * 2) : 0;
    const shakeY = this.screenShake > 0 ? Math.round((Math.random() - 0.5) * this.screenShake * 2) : 0;

    const camX = Math.round(this.cameraX) + shakeX;
    const camY = Math.round(this.cameraY) + shakeY;

    // 1. Background Sky & Subterranean Cavern Backdrop
    const surfaceScreenY = SURFACE_GROUND_ROW * TILE_SIZE - camY;
    ctx.fillStyle = '#12161F';
    ctx.fillRect(0, 0, w, h);

    if (surfaceScreenY > 0) {
      const skyHeight = Math.min(h, surfaceScreenY + 4);
      const grad = ctx.createLinearGradient(0, Math.max(-240, surfaceScreenY - 340), 0, surfaceScreenY);
      grad.addColorStop(0, '#36658A');
      grad.addColorStop(0.55, '#6BA0BE');
      grad.addColorStop(1, '#B8D8E3');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, skyHeight);

      this.renderParallaxSurfaceSky(ctx, w, surfaceScreenY, camX);
    }

    // 2. Visible Tile Range
    const startCol = Math.max(0, Math.floor(camX / TILE_SIZE) - 1);
    const endCol = Math.min(WORLD_COLS - 1, Math.ceil((camX + w) / TILE_SIZE) + 1);
    const startRow = Math.max(SURFACE_GROUND_ROW, Math.floor(camY / TILE_SIZE) - 1);
    const endRow = Math.min(TOTAL_WORLD_ROWS - 1, Math.ceil((camY + h) / TILE_SIZE) + 1);

    const glintTick = Math.floor(this.worldTime * 2.2) % 4 === 0 ? 1 : 0;

    for (let r = startRow; r <= endRow; r++) {
      const rowTiles = this.grid[r];
      const screenY = r * TILE_SIZE - camY;

      for (let c = startCol; c <= endCol; c++) {
        const tile = rowTiles[c];
        const screenX = c * TILE_SIZE - camX;

        if (tile.kind === 'empty') {
          // Dug tunnel backwall
          const backLayerIdx = tile.layerIndex || 1;
          const bw = this.atlas.backwallTiles[backLayerIdx] || this.atlas.backwallTiles[1];
          ctx.drawImage(bw, screenX, screenY, TILE_SIZE, TILE_SIZE);
          continue;
        }

        if (tile.kind === 'bedrock') {
          const sprite = tile.layerIndex === 0 ? this.atlas.foundationTile : this.atlas.bedrockTile;
          ctx.drawImage(sprite, screenX, screenY, TILE_SIZE, TILE_SIZE);
          continue;
        }

        if (tile.kind === 'rock') {
          // If this rock is currently shaking, draw backwall now and draw shaking boulder in dynamic pass
          const isShaking = this.fallingRocks.some(
            (fr) => fr.state === 'shaking' && fr.col === c && fr.originRow === r
          );
          if (isShaking) {
            const backLayerIdx = tile.layerIndex || 1;
            const bw = this.atlas.backwallTiles[backLayerIdx] || this.atlas.backwallTiles[1];
            ctx.drawImage(bw, screenX, screenY, TILE_SIZE, TILE_SIZE);
            continue;
          }
          const boulderSet = this.atlas.boulderTiles[tile.layerIndex] || this.atlas.boulderTiles[1];
          const boulderSprite = boulderSet[tile.variant % boulderSet.length];
          ctx.drawImage(boulderSprite, screenX, screenY, TILE_SIZE, TILE_SIZE);
        } else {
          // Solid Dirt or Ore tile
          const rockSprite = tile.hasGrass
            ? this.atlas.grassTiles[tile.variant]
            : (this.atlas.rockTiles[tile.layerIndex] || this.atlas.rockTiles[1])[tile.variant];

          ctx.drawImage(rockSprite, screenX, screenY, TILE_SIZE, TILE_SIZE);

          // Embedded Ore Nuggets + Shimmer Glint
          if (tile.kind === 'ore' && tile.oreId) {
            const tileGlint: 0 | 1 = (glintTick === 1 && (r + c) % 3 === 0) ? 1 : 0;
            const overlay = this.atlas.oreOverlays[tile.oreId][tileGlint];
            ctx.drawImage(overlay, screenX, screenY, TILE_SIZE, TILE_SIZE);
          }
        }

        // Crisp 2px cavern lip shadows where solid rock meets an empty mined tunnel
        ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
        if (r > SURFACE_GROUND_ROW && this.grid[r - 1][c].kind === 'empty') {
          ctx.fillRect(screenX, screenY, TILE_SIZE, 2);
        }
        if (r < TOTAL_WORLD_ROWS - 1 && this.grid[r + 1][c].kind === 'empty') {
          ctx.fillRect(screenX, screenY + TILE_SIZE - 2, TILE_SIZE, 2);
        }
        if (c > 0 && this.grid[r][c - 1].kind === 'empty') {
          ctx.fillRect(screenX, screenY, 2, TILE_SIZE);
        }
        if (c < WORLD_COLS - 1 && this.grid[r][c + 1].kind === 'empty') {
          ctx.fillRect(screenX + TILE_SIZE - 2, screenY, 2, TILE_SIZE);
        }
      }
    }

    // 2b. Shaking & Falling Boulders
    for (const rock of this.fallingRocks) {
      const boulderSet = this.atlas.boulderTiles[rock.layerIndex] || this.atlas.boulderTiles[1];
      const boulderSprite = boulderSet[rock.variant % boulderSet.length];
      let drawX = Math.round(rock.x - TILE_SIZE / 2 - camX);
      let drawY = Math.round(rock.y - TILE_SIZE / 2 - camY);

      if (rock.state === 'shaking') {
        const urgency = 1 + (1 - Math.max(0, rock.shakeTimer) / 2.0) * 1.4;
        drawX += Math.round(Math.sin(this.worldTime * 54 + rock.id) * 1.8 * urgency);
        drawY += Math.round(Math.cos(this.worldTime * 42 + rock.id) * 0.9);
      }

      ctx.drawImage(boulderSprite, drawX, drawY, TILE_SIZE, TILE_SIZE);
    }

    // 2c. Placed Dynamite Sticks (3-second burning fuse)
    const sparkFrame: 0 | 1 = Math.floor(this.worldTime * 12) % 2 === 0 ? 0 : 1;
    for (const dyn of this.placedDynamites) {
      const sprite = this.atlas.dynamiteFrames[sparkFrame];
      const drawX = Math.round(dyn.x - TILE_SIZE / 2 - camX);
      const drawY = Math.round(dyn.y - TILE_SIZE / 2 - camY + 2);

      // Subtle urgent pulse on the final second before blast
      const flash = dyn.fuseTimer <= 1.0 && Math.floor(this.worldTime * 16) % 2 === 0;
      if (flash) {
        ctx.fillStyle = 'rgba(250, 204, 21, 0.35)';
        ctx.fillRect(drawX + 4, drawY + 4, TILE_SIZE - 8, TILE_SIZE - 8);
      }
      ctx.drawImage(sprite, drawX, drawY, TILE_SIZE, TILE_SIZE);
    }

    // 3. Active Drilling Cracks & Progress Bar on Target Tile
    if (this.rig.drilling) {
      const d = this.rig.drilling;
      const prog = Math.min(1, d.elapsed / d.duration);
      const tx = d.targetCol * TILE_SIZE - camX;
      const ty = d.targetRow * TILE_SIZE - camY;

      // Pixel crack lines growing with progress
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      const crackLen = Math.floor(prog * 22);
      ctx.fillRect(tx + 6, ty + 14, crackLen, 2);
      ctx.fillRect(tx + 14, ty + 6, 2, crackLen);
      if (prog > 0.45) {
        ctx.fillRect(tx + 8, ty + 22, Math.floor(crackLen * 0.75), 2);
      }

      // Slim crisp progress bar above/below drilled tile
      const barY = d.direction === 'down' ? ty + TILE_SIZE + 4 : ty - 8;
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(tx + 2, barY, TILE_SIZE - 4, 5);
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(tx + 3, barY + 1, Math.round((TILE_SIZE - 6) * prog), 3);
    }

    // 4. Surface Outpost Buildings
    if (surfaceScreenY > -140) {
      for (const station of SURFACE_STATIONS) {
        const bSprite = this.atlas.stationBuildings[station.id];
        const drawW = bSprite.width * PIXEL_SCALE;
        const drawH = bSprite.height * PIXEL_SCALE;
        const drawX = station.tileStartCol * TILE_SIZE - camX;
        const drawY = surfaceScreenY - drawH;
        ctx.drawImage(bSprite, drawX, drawY, drawW, drawH);

        // Highlight active bay pad prompt when player parks on it
        if (this.gameState === 'PLAYING' && this.nearbyStation === station.id) {
          const promptX = drawX + drawW / 2;
          const promptY = drawY - 14 + Math.sin(this.worldTime * 6) * 2;
          const label = `PRESS E · ${station.name.toUpperCase()}`;
          ctx.font = '700 11px "Silkscreen", monospace';
          const textW = ctx.measureText(label).width;
          const boxW = textW + 18;
          ctx.fillStyle = '#121722';
          ctx.fillRect(Math.round(promptX - boxW / 2), Math.round(promptY - 14), boxW, 20);
          ctx.strokeStyle = station.accentColor;
          ctx.lineWidth = 2;
          ctx.strokeRect(Math.round(promptX - boxW / 2) + 1, Math.round(promptY - 13), boxW - 2, 18);
          ctx.fillStyle = '#F8FAFC';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, Math.round(promptX), Math.round(promptY - 4));
        }
      }
    }

    // 5. Tracked Drill Rig
    const treadIdx = Math.floor(this.rig.treadPhase) % 3;
    const drillIdx = Math.floor(this.rig.drillSpinPhase) % 3;
    const spriteKey = `${this.rig.drillDirection}_${treadIdx}_${drillIdx}_${this.upgrades.drill}`;
    const rigSprite = this.atlas.rigSprites[spriteKey];

    const rigJitterX = this.rig.drilling ? Math.round((Math.random() - 0.5) * 2) : 0;
    const rigJitterY = this.rig.drilling ? Math.round((Math.random() - 0.5) * 2) : 0;
    const rigDrawSize = 32 * 1.15; // crisp ~37px tank visual with prominent drill tip
    const rigScreenX = Math.round(this.rig.x - camX - rigDrawSize / 2) + rigJitterX;
    const rigScreenY = Math.round(this.rig.y - camY - rigDrawSize / 2 - 2) + rigJitterY;

    if (rigSprite) {
      ctx.drawImage(rigSprite, rigScreenX, rigScreenY, Math.round(rigDrawSize), Math.round(rigDrawSize));
    }

    // 6. Particles (Rock chips, Ore sparks, Thruster flames, Chimney smoke)
    for (const p of this.particles) {
      const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x - camX - p.size / 2), Math.round(p.y - camY - p.size / 2), p.size, p.size);
    }
    ctx.globalAlpha = 1;

    // 7. Gentle Underground Headlamp Vignette (deepens softly with depth, keeps nearby rock crisp)
    const depthMeters = this.getCurrentDepthMeters();
    if (depthMeters > 4 && this.gameState !== 'TITLE_MENU') {
      const darkness = Math.min(0.58, ((depthMeters - 4) / 75) * 0.58);
      const rigCenterX = this.rig.x - camX;
      const rigCenterY = this.rig.y - camY;
      const lightGrad = ctx.createRadialGradient(
        rigCenterX,
        rigCenterY,
        95,
        rigCenterX,
        rigCenterY,
        Math.max(w, h) * 0.65
      );
      lightGrad.addColorStop(0, 'rgba(12, 16, 26, 0)');
      lightGrad.addColorStop(0.45, `rgba(12, 16, 26, ${(darkness * 0.35).toFixed(3)})`);
      lightGrad.addColorStop(1, `rgba(10, 13, 22, ${darkness.toFixed(3)})`);
      ctx.fillStyle = lightGrad;
      ctx.fillRect(0, 0, w, h);
    }

    // 8. Floating Pixel Readouts (+1 Gold, +$240, CARGO FULL)
    ctx.font = '700 11px "Silkscreen", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const ft of this.floatingTexts) {
      const alpha = Math.max(0, Math.min(1, ft.life / ft.maxLife));
      ctx.globalAlpha = alpha;
      const fx = Math.round(ft.x - camX);
      const fy = Math.round(ft.y - camY);
      ctx.fillStyle = '#0B0F17';
      ctx.fillText(ft.text, fx + 1, fy + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, fx, fy);
    }
    ctx.globalAlpha = 1;
  }

  private renderParallaxSurfaceSky(
    ctx: CanvasRenderingContext2D,
    w: number,
    surfaceScreenY: number,
    camX: number
  ): void {
    // Pixel sun
    const sunX = Math.round(w * 0.82 - camX * 0.025);
    const sunY = Math.round(surfaceScreenY - 210);
    ctx.fillStyle = '#FEF9C3';
    ctx.fillRect(sunX, sunY, 28, 28);
    ctx.fillStyle = 'rgba(254, 240, 138, 0.3)';
    ctx.fillRect(sunX - 6, sunY - 6, 40, 40);

    // Slow drifting 16-bit blocky clouds (positive modulo wrap across wide worlds)
    ctx.fillStyle = 'rgba(241, 245, 249, 0.82)';
    const cloudSpan = w + 260;
    const cloudDrift = (this.worldTime * 8) % cloudSpan;
    for (let i = 0; i < 6; i++) {
      const rawX = i * 280 + cloudDrift - camX * 0.12;
      const cx = Math.round((((rawX % cloudSpan) + cloudSpan) % cloudSpan) - 120);
      const cy = Math.round(surfaceScreenY - 195 + (i % 3) * 32);
      ctx.fillRect(cx, cy, 48, 12);
      ctx.fillRect(cx + 10, cy - 8, 28, 8);
      ctx.fillRect(cx - 8, cy + 4, 64, 8);
    }

    // Far mountain silhouette (parallax 0.18x)
    ctx.fillStyle = '#4B6982';
    const farOffset = -(camX * 0.18) % 240;
    for (let x = farOffset - 240; x < w + 240; x += 240) {
      this.drawPixelMountain(ctx, Math.round(x), surfaceScreenY, 240, 118);
    }

    // Mid foothill ridge (parallax 0.35x)
    ctx.fillStyle = '#3A5368';
    const midOffset = -(camX * 0.35) % 180;
    for (let x = midOffset - 180; x < w + 180; x += 180) {
      this.drawPixelMountain(ctx, Math.round(x + 40), surfaceScreenY, 180, 68);
    }
  }

  private drawPixelMountain(
    ctx: CanvasRenderingContext2D,
    baseX: number,
    baseY: number,
    width: number,
    height: number
  ): void {
    const steps = 12;
    const stepH = Math.ceil(height / steps);
    for (let i = 0; i < steps; i++) {
      const frac = i / steps;
      const sliceW = Math.round(width * (1 - frac * 0.92));
      const sliceX = Math.round(baseX + (width - sliceW) / 2);
      const sliceY = Math.round(baseY - (i + 1) * stepH);
      ctx.fillRect(sliceX, sliceY, sliceW, stepH + 1);
    }
  }
}
