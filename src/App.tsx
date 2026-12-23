import { useEffect, useRef, useState } from 'react';
import { HudBar } from './components/HudBar';
import {
  DisabledOverlay,
  OutOfFuelOverlay,
  PauseOverlay,
  TitleOverlay,
} from './components/Overlays';
import { StationModal } from './components/StationModal';
import { createEmptyCargo, createInitialUpgrades, SURFACE_STATIONS } from './game/config';
import { MiningGameEngine } from './game/engine';
import type { HudSnapshot } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  gameState: 'TITLE_MENU',
  activeStation: null,
  nearbyStation: null,
  cash: 50,
  depthMeters: 0,
  maxDepthMeters: 0,
  currentLayerIndex: 0,
  currentLayerName: 'Surface Outpost',
  currentLayerSlowdown: 1.0,
  fuel: 50,
  maxFuel: 50,
  cargoUsed: 0,
  cargoMax: 10,
  cargo: createEmptyCargo(),
  upgrades: createInitialUpgrades(),
  consumables: { fuelCells: 0, teleporters: 0, dynamite: 0 },
  muted: false,
  volume: 0.75,
  hasSavedGame: false,
  totalOresSold: 0,
  seed: 0,
  statusBanner: null,
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MiningGameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const engine = new MiningGameEngine(canvas, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;

    const handleResize = () => {
      const rect = container.getBoundingClientRect();
      engine.resize(rect.width, rect.height);
    };

    handleResize();
    const observer = new ResizeObserver(handleResize);
    observer.observe(container);
    engine.startLoop();

    return () => {
      observer.disconnect();
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const nearbyStationMeta = hud.nearbyStation
    ? SURFACE_STATIONS.find((s) => s.id === hud.nearbyStation) || null
    : null;

  return (
    <div className="w-screen h-screen flex flex-col bg-[#12161F] overflow-hidden select-none">
      {/* Unobtrusive Top HUD Bar (always docked above the playfield, never covering tiles) */}
      <HudBar
        hud={hud}
        onToggleMute={() => engineRef.current?.toggleMute()}
        onChangeVolume={(volume) => engineRef.current?.setVolume(volume)}
        onTogglePause={() => engineRef.current?.togglePause()}
        onUseFuelCell={() => engineRef.current?.useFuelCell()}
        onUseTeleporter={() => engineRef.current?.useTeleporter()}
        onPlaceDynamite={() => engineRef.current?.placeDynamite()}
      />

      {/* Full-Viewport 16-Bit Pixel Game Canvas */}
      <main ref={containerRef} className="relative flex-1 w-full overflow-hidden">
        <canvas ref={canvasRef} className="block w-full h-full pixel-canvas" />

        {/* Subtle Auto-Fading Gameplay Hint Banner */}
        {hud.gameState === 'PLAYING' && hud.statusBanner && (
          <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 z-10 px-4 py-2 bg-[#121722]/90 border-2 border-[#364156] text-xs text-slate-200 font-medium whitespace-nowrap shadow-lg">
            {hud.statusBanner}
          </div>
        )}

        {/* Clickable Surface Station Prompt (also triggered by E / F) */}
        {hud.gameState === 'PLAYING' && nearbyStationMeta && (
          <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-10">
            <button
              type="button"
              onClick={() => engineRef.current?.openStation(nearbyStationMeta.id)}
              className="pixel-btn px-5 py-2.5 text-xs sm:text-sm font-bold bg-[#161C28] hover:bg-[#232D42] text-amber-300 border-amber-400/70 whitespace-nowrap cursor-pointer shadow-xl"
              style={{ fontFamily: 'var(--font-pixel)' }}
            >
              Open {nearbyStationMeta.name} (E / F)
            </button>
          </div>
        )}

        {/* Compact Bottom-Right Controls Reminder while Driving */}
        {hud.gameState === 'PLAYING' && !nearbyStationMeta && (
          <div className="pointer-events-none hidden sm:flex items-center gap-3 absolute bottom-3 right-4 z-10 px-3 py-1.5 bg-[#121722]/80 border border-[#2B3548] text-[11px] text-slate-400">
            <span>A / S / D Move & Dig</span>
            <span aria-hidden="true">·</span>
            <span>Space / ↑ Thrust</span>
            <span aria-hidden="true">·</span>
            <span>E / F Station</span>
            <span aria-hidden="true">·</span>
            <span>Esc Menu</span>
          </div>
        )}
      </main>

      {/* State Machine Overlays */}
      {hud.gameState === 'TITLE_MENU' && (
        <TitleOverlay
          hasSavedGame={hud.hasSavedGame}
          onStartNew={() => engineRef.current?.startNewGame()}
          onContinue={() => engineRef.current?.continueGame()}
        />
      )}

      {hud.gameState === 'STATION' && hud.activeStation && (
        <StationModal
          station={hud.activeStation}
          hud={hud}
          onClose={() => engineRef.current?.closeStation()}
          onRefuel={(liters) => engineRef.current?.refuel(liters)}
          onSellOre={(oreId) => engineRef.current?.sellOre(oreId)}
          onSellAll={() => engineRef.current?.sellAllOres()}
          onBuyUpgrade={(key) => engineRef.current?.buyUpgrade(key)}
          onBuyConsumable={(kind) => engineRef.current?.buyConsumable(kind)}
        />
      )}

      {hud.gameState === 'PAUSED' && (
        <PauseOverlay
          hud={hud}
          onResume={() => engineRef.current?.togglePause()}
          onNewWorld={() => engineRef.current?.startNewGame()}
        />
      )}

      {hud.gameState === 'OUT_OF_FUEL' && (
        <OutOfFuelOverlay
          hud={hud}
          onUseFuelCell={() => engineRef.current?.useFuelCell()}
          onUseTeleporter={() => engineRef.current?.useTeleporter()}
          onCallTow={() => engineRef.current?.callEmergencyTow()}
        />
      )}

      {hud.gameState === 'DISABLED' && (
        <DisabledOverlay
          hud={hud}
          onCallTow={() => engineRef.current?.callEmergencyTow()}
        />
      )}
    </div>
  );
}
