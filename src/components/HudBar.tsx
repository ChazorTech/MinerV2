import { Pause, Volume2, VolumeX } from 'lucide-react';
import type { HudSnapshot } from '../game/types';

interface HudBarProps {
  hud: HudSnapshot;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onUseFuelCell: () => void;
  onUseTeleporter: () => void;
  onPlaceDynamite: () => void;
}

export function HudBar({
  hud,
  onToggleMute,
  onTogglePause,
  onUseFuelCell,
  onUseTeleporter,
  onPlaceDynamite,
}: HudBarProps) {
  const fuelPct = hud.maxFuel > 0 ? Math.max(0, Math.min(100, (hud.fuel / hud.maxFuel) * 100)) : 0;
  const cargoPct =
    hud.cargoMax > 0 ? Math.max(0, Math.min(100, (hud.cargoUsed / hud.cargoMax) * 100)) : 0;

  const fuelStatus =
    hud.fuel <= 0 ? 'EMPTY' : fuelPct <= 22 ? 'LOW' : 'OK';
  const fuelBarColor =
    fuelStatus === 'EMPTY'
      ? 'bg-red-500'
      : fuelStatus === 'LOW'
        ? 'bg-amber-400'
        : 'bg-emerald-500';

  const cargoFull = hud.cargoUsed >= hud.cargoMax;
  const cargoBarColor = cargoFull ? 'bg-red-500' : cargoPct >= 75 ? 'bg-amber-400' : 'bg-sky-400';

  const layerSummary =
    hud.currentLayerIndex === 0
      ? 'Surface Outpost'
      : `Layer ${hud.currentLayerIndex} · ${hud.currentLayerName} (${hud.currentLayerSlowdown.toFixed(1)}x)`;

  return (
    <header className="w-full bg-[#161C28] border-b-2 border-[#2D384D] px-4 py-2.5 flex items-center justify-between gap-4 shrink-0 select-none">
      {/* Left: Brand & Cash + Depth */}
      <div className="flex items-center gap-5 min-w-0">
        <span
          className="text-sm sm:text-base font-bold tracking-tight text-amber-400 whitespace-nowrap shrink-0"
          style={{ fontFamily: 'var(--font-pixel)' }}
        >
          Deep Seam
        </span>

        <div className="h-5 w-px bg-[#2D384D] shrink-0" aria-hidden="true" />

        <div className="flex items-baseline gap-2 whitespace-nowrap shrink-0">
          <span className="text-xs text-slate-400">Cash</span>
          <span className="font-mono tabular-nums text-sm sm:text-base font-bold text-emerald-400">
            ${hud.cash.toLocaleString()}
          </span>
        </div>

        <div className="hidden md:flex items-baseline gap-2 text-xs text-slate-300 whitespace-nowrap shrink-0">
          <span className="font-mono tabular-nums font-bold text-slate-100">
            {hud.depthMeters > 0 ? `-${hud.depthMeters}m` : '0m'}
          </span>
          <span className="text-slate-500" aria-hidden="true">
            ·
          </span>
          <span className="text-slate-300">{layerSummary}</span>
        </div>
      </div>

      {/* Center: Fuel & Cargo Telemetry Meters */}
      <div className="flex items-center gap-5 shrink-0">
        {/* Fuel Meter */}
        <div className="flex flex-col gap-1 w-32 sm:w-40">
          <div className="flex items-center justify-between text-[11px] leading-none">
            <span className="text-slate-400 font-medium">Fuel</span>
            <span
              className={`font-mono tabular-nums font-bold ${
                fuelStatus === 'EMPTY'
                  ? 'text-red-400'
                  : fuelStatus === 'LOW'
                    ? 'text-amber-300'
                    : 'text-slate-200'
              }`}
            >
              {Math.ceil(hud.fuel)}/{hud.maxFuel}L · {fuelStatus}
            </span>
          </div>
          <div className="h-2.5 w-full bg-[#0E131D] border border-[#2D384D] overflow-hidden">
            <div
              className={`h-full transition-[width] duration-100 ${fuelBarColor}`}
              style={{ width: `${fuelPct}%` }}
            />
          </div>
        </div>

        {/* Cargo Meter */}
        <div className="flex flex-col gap-1 w-28 sm:w-36">
          <div className="flex items-center justify-between text-[11px] leading-none">
            <span className="text-slate-400 font-medium">Cargo</span>
            <span
              className={`font-mono tabular-nums font-bold ${
                cargoFull ? 'text-red-400' : 'text-slate-200'
              }`}
            >
              {hud.cargoUsed}/{hud.cargoMax} {cargoFull ? '· FULL' : ''}
            </span>
          </div>
          <div className="h-2.5 w-full bg-[#0E131D] border border-[#2D384D] overflow-hidden">
            <div
              className={`h-full transition-[width] duration-100 ${cargoBarColor}`}
              style={{ width: `${cargoPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Right: Consumable Quick-Use & Audio/Pause Controls */}
      <div className="flex items-center gap-2 shrink-0">
        {hud.consumables.fuelCells > 0 && (
          <button
            type="button"
            onClick={onUseFuelCell}
            className="pixel-btn px-2.5 py-1.5 text-xs font-mono tabular-nums font-bold bg-[#283347] hover:bg-[#33415A] text-amber-300 whitespace-nowrap shrink-0 cursor-pointer"
            title="Use Reserve Fuel Cell (Press F)"
          >
            [F] Fuel x{hud.consumables.fuelCells}
          </button>
        )}

        {hud.consumables.teleporters > 0 && (
          <button
            type="button"
            onClick={onUseTeleporter}
            className="pixel-btn px-2.5 py-1.5 text-xs font-mono tabular-nums font-bold bg-[#283347] hover:bg-[#33415A] text-sky-300 whitespace-nowrap shrink-0 cursor-pointer"
            title="Teleport to Surface (Press T)"
          >
            [T] Warp x{hud.consumables.teleporters}
          </button>
        )}

        {hud.consumables.dynamite > 0 && (
          <button
            type="button"
            onClick={onPlaceDynamite}
            className="pixel-btn px-2.5 py-1.5 text-xs font-mono tabular-nums font-bold bg-[#283347] hover:bg-[#33415A] text-red-400 whitespace-nowrap shrink-0 cursor-pointer"
            title="Place Dynamite — 3s fuse, 3x3 blast (Press B)"
          >
            [B] Dynamite x{hud.consumables.dynamite}
          </button>
        )}

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
          title={hud.muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
          className="pixel-btn p-2 bg-[#232C3D] hover:bg-[#2F3B52] text-slate-200 cursor-pointer shrink-0"
        >
          {hud.muted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={onTogglePause}
          aria-label="Pause game"
          title="Pause & Layer Guide (Esc)"
          className="pixel-btn px-3 py-1.5 text-xs font-semibold bg-[#232C3D] hover:bg-[#2F3B52] text-slate-100 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Pause className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Menu</span>
        </button>
      </div>
    </header>
  );
}
