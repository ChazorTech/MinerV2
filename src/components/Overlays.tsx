import { useMemo } from 'react';
import {
  ACTIVE_LAYERS,
  ALL_LAYERS,
  EMERGENCY_TOW_FEE,
  ORE_BY_ID,
} from '../game/config';
import { getPixelAtlas } from '../game/pixelArt';
import type { HudSnapshot } from '../game/types';

interface TitleOverlayProps {
  hasSavedGame: boolean;
  onStartNew: () => void;
  onContinue: () => void;
}

export function TitleOverlay({ hasSavedGame, onStartNew, onContinue }: TitleOverlayProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0B0F17]/60 p-6">
      <div className="pixel-panel w-full max-w-xl p-7 sm:p-8 text-center space-y-6">
        <div className="space-y-2">
          <h1
            className="text-3xl sm:text-4xl font-bold uppercase tracking-wider text-amber-400"
            style={{ fontFamily: 'var(--font-pixel)', textWrap: 'balance' }}
          >
            Deep Seam
          </h1>
          <p className="text-sm text-slate-300 max-w-md mx-auto leading-relaxed">
            Pilot your tracked drill rig underground, cut through progressively denser strata, haul
            precious ores back to daylight, and upgrade your machine.
          </p>
        </div>

        {/* Crisp Controls Legend */}
        <div className="pixel-inset p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-left">
          <div>
            <div className="font-mono text-xs font-bold text-amber-300">A / D</div>
            <div className="text-xs text-slate-400 mt-0.5">Drive & dig sides</div>
          </div>
          <div>
            <div className="font-mono text-xs font-bold text-amber-300">S</div>
            <div className="text-xs text-slate-400 mt-0.5">Drill straight down</div>
          </div>
          <div>
            <div className="font-mono text-xs font-bold text-amber-300">Space / ↑</div>
            <div className="text-xs text-slate-400 mt-0.5">Hold to thrust upward</div>
          </div>
          <div>
            <div className="font-mono text-xs font-bold text-amber-300">E / F</div>
            <div className="text-xs text-slate-400 mt-0.5">Enter surface station</div>
          </div>
        </div>

        {/* Active Layers Summary */}
        <div className="text-xs text-slate-400">
          Active Depth: 3 Layers (Topsoil · Sandstone · Blue Slate) · 25% Ore / 75% Dirt
        </div>

        {/* Primary Actions */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
          {hasSavedGame ? (
            <>
              <button
                type="button"
                onClick={onContinue}
                className="pixel-btn w-full sm:w-auto px-7 py-3 text-sm font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 whitespace-nowrap cursor-pointer"
                style={{ fontFamily: 'var(--font-pixel)' }}
              >
                Continue Dig
              </button>
              <button
                type="button"
                onClick={onStartNew}
                className="pixel-btn w-full sm:w-auto px-6 py-3 text-sm font-medium bg-[#253045] hover:bg-[#31405C] text-slate-100 whitespace-nowrap cursor-pointer"
                style={{ fontFamily: 'var(--font-pixel)' }}
              >
                New Random World
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onStartNew}
              className="pixel-btn w-full sm:w-auto px-8 py-3 text-sm font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 whitespace-nowrap cursor-pointer"
              style={{ fontFamily: 'var(--font-pixel)' }}
            >
              Start Digging
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

interface PauseOverlayProps {
  hud: HudSnapshot;
  onResume: () => void;
  onNewWorld: () => void;
}

export function PauseOverlay({ hud, onResume, onNewWorld }: PauseOverlayProps) {
  const oreIcons = useMemo(() => getPixelAtlas().oreIconUrls, []);

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Game Menu"
    >
      <div className="pixel-panel w-full max-w-2xl max-h-[86vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b-2 border-[#2C364A] bg-[#161C28] flex items-center justify-between">
          <div>
            <h2
              className="text-lg font-bold text-amber-400"
              style={{ fontFamily: 'var(--font-pixel)' }}
            >
              Field Guide & Menu
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 font-mono tabular-nums">
              Best Depth: -{hud.maxDepthMeters}m · Total Ores Sold: {hud.totalOresSold}
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onNewWorld}
              className="pixel-btn px-3.5 py-2 text-xs font-semibold bg-[#253045] hover:bg-red-900/60 text-slate-200 whitespace-nowrap cursor-pointer"
            >
              New Dig
            </button>
            <button
              type="button"
              onClick={onResume}
              className="pixel-btn px-4 py-2 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 whitespace-nowrap cursor-pointer"
            >
              Resume
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {/* Active Testing Strata */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span className="font-semibold">Geological Layers (3 Active · 6 Planned)</span>
              <span className="text-slate-400">25% Ore / 75% Dirt</span>
            </div>

            <div className="pixel-inset divide-y divide-[#253044]">
              {ALL_LAYERS.map((layer) => {
                const isActive = layer.index <= ACTIVE_LAYERS.length;
                return (
                  <div
                    key={layer.id}
                    className={`px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                      isActive ? '' : 'opacity-50'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className="w-4 h-4 border border-white/25 shrink-0"
                        style={{ backgroundColor: layer.rockBase }}
                      />
                      <div>
                        <div className="text-sm font-semibold text-slate-100">
                          Layer {layer.index} · {layer.name}
                          {!isActive && (
                            <span className="ml-2 text-xs font-normal text-slate-400">
                              (Planned)
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-400 font-mono tabular-nums">
                          {layer.startRow}m–{layer.endRow}m · Dig Slowdown {layer.digSlowdown}x
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 flex-wrap text-xs text-slate-300 font-mono tabular-nums">
                      {layer.ores.map((entry) => {
                        const ore = ORE_BY_ID[entry.ore];
                        return (
                          <span key={entry.ore} className="inline-flex items-center gap-1">
                            <img
                              src={oreIcons[entry.ore]}
                              alt={ore.name}
                              className="w-4 h-4 pixel-canvas"
                            />
                            <span>
                              {ore.name} {entry.weight}%
                            </span>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Controls quick reminder */}
          <div className="text-xs text-slate-400 flex flex-wrap gap-x-5 gap-y-1">
            <span>A / S / D or ← ↓ →: Move & Drill</span>
            <span>Space / ↑: Thrust Up</span>
            <span>E / F: Open Station</span>
            <span>B: Dynamite</span>
            <span>R: Fuel Cell</span>
            <span>T: Teleporter</span>
            <span>M: Mute</span>
            <span>Esc: Menu</span>
          </div>
        </div>
      </div>
    </div>
  );
}

interface OutOfFuelOverlayProps {
  hud: HudSnapshot;
  onUseFuelCell: () => void;
  onUseTeleporter: () => void;
  onCallTow: () => void;
}

export function OutOfFuelOverlay({
  hud,
  onUseFuelCell,
  onUseTeleporter,
  onCallTow,
}: OutOfFuelOverlayProps) {
  const towCost = Math.min(hud.cash, EMERGENCY_TOW_FEE);

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Out of Fuel"
    >
      <div className="pixel-panel w-full max-w-md p-6 text-center space-y-5">
        <div className="space-y-2">
          <h2
            className="text-xl font-bold text-amber-400"
            style={{ fontFamily: 'var(--font-pixel)' }}
          >
            Tank Ran Dry
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Your rig ran out of diesel at <span className="font-mono font-bold">-{hud.depthMeters}m</span>.
            {hud.cargoUsed > 0 ? (
              <>
                {' '}
                Calling an emergency Surface Tow will{' '}
                <span className="text-red-400 font-semibold">
                  forfeit all {hud.cargoUsed} {hud.cargoUsed === 1 ? 'ore' : 'ores'} in your cargo hold
                </span>
                .
              </>
            ) : (
              ' Call the Surface Tow to return to the Fuel Depot.'
            )}
          </p>
        </div>

        <div className="flex flex-col gap-2.5">
          {hud.consumables.fuelCells > 0 && (
            <button
              type="button"
              onClick={onUseFuelCell}
              className="pixel-btn w-full px-4 py-2.5 text-sm font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer"
            >
              Use Reserve Fuel Cell · Keep Cargo ({hud.consumables.fuelCells} owned)
            </button>
          )}

          {hud.consumables.teleporters > 0 && (
            <button
              type="button"
              onClick={onUseTeleporter}
              className="pixel-btn w-full px-4 py-2.5 text-sm font-bold bg-sky-400 hover:bg-sky-300 text-slate-950 cursor-pointer"
            >
              Use Surface Teleporter · Keep Cargo ({hud.consumables.teleporters} owned)
            </button>
          )}

          <button
            type="button"
            onClick={onCallTow}
            className="pixel-btn w-full px-4 py-2.5 text-sm font-bold bg-red-500 hover:bg-red-400 text-slate-950 cursor-pointer"
          >
            {towCost > 0
              ? `Call Surface Tow (-$${towCost} · Lose All Cargo)`
              : 'Call Surface Tow (Lose All Cargo)'}
          </button>
        </div>
      </div>
    </div>
  );
}

interface DisabledOverlayProps {
  hud: HudSnapshot;
  onCallTow: () => void;
}

export function DisabledOverlay({ hud, onCallTow }: DisabledOverlayProps) {
  const towCost = Math.min(hud.cash, EMERGENCY_TOW_FEE);

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Rig Disabled"
    >
      <div className="pixel-panel w-full max-w-md p-6 text-center space-y-5">
        <div className="space-y-2">
          <h2
            className="text-xl font-bold text-red-400"
            style={{ fontFamily: 'var(--font-pixel)' }}
          >
            Rig Disabled
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            A falling boulder crushed your rig at{' '}
            <span className="font-mono font-bold">-{hud.depthMeters}m</span>. Your drive and
            thruster systems are offline—call an emergency Surface Tow to recover your vehicle.
            {hud.cargoUsed > 0 && (
              <>
                {' '}
                All{' '}
                <span className="text-red-400 font-semibold">
                  {hud.cargoUsed} {hud.cargoUsed === 1 ? 'ore' : 'ores'} in your cargo hold will be
                  lost
                </span>
                .
              </>
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={onCallTow}
          className="pixel-btn w-full px-4 py-2.5 text-sm font-bold bg-red-500 hover:bg-red-400 text-slate-950 cursor-pointer"
        >
          {towCost > 0
            ? `Call Surface Tow (-$${towCost}${hud.cargoUsed > 0 ? ' · Lose Cargo' : ''})`
            : `Call Surface Tow${hud.cargoUsed > 0 ? ' (Lose Cargo)' : ' (Free)'}`}
        </button>
      </div>
    </div>
  );
}
