import { X } from 'lucide-react';
import { useMemo } from 'react';
import {
  DYNAMITE_PRICE,
  FUEL_CELL_AMOUNT,
  FUEL_CELL_PRICE,
  FUEL_PRICE_PER_LITER,
  getTotalCargoValue,
  ORE_LIST,
  TELEPORTER_PRICE,
  UPGRADE_TRACKS,
} from '../game/config';
import { getPixelAtlas } from '../game/pixelArt';
import type { HudSnapshot, OreId, StationType, UpgradeKey } from '../game/types';

interface StationModalProps {
  station: StationType;
  hud: HudSnapshot;
  onClose: () => void;
  onRefuel: (liters?: number) => void;
  onSellOre: (oreId: OreId) => void;
  onSellAll: () => void;
  onBuyUpgrade: (key: UpgradeKey) => void;
  onBuyConsumable: (kind: 'fuelCells' | 'teleporters' | 'dynamite') => void;
}

export function StationModal({
  station,
  hud,
  onClose,
  onRefuel,
  onSellOre,
  onSellAll,
  onBuyUpgrade,
  onBuyConsumable,
}: StationModalProps) {
  const oreIcons = useMemo(() => getPixelAtlas().oreIconUrls, []);

  const titleMap: Record<StationType, { title: string; subtitle: string; accent: string }> = {
    fuel: {
      title: 'Fuel Depot',
      subtitle: `Refill diesel tanks at $${FUEL_PRICE_PER_LITER} per liter`,
      accent: 'text-red-400',
    },
    sell: {
      title: 'Ore Refinery',
      subtitle: 'Smelt and cash in ores hauled from underground',
      accent: 'text-emerald-400',
    },
    shop: {
      title: 'Rig Workshop',
      subtitle: 'Upgrade your drill rig and stock expedition gear',
      accent: 'text-amber-400',
    },
  };

  const meta = titleMap[station];

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/65 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={meta.title}
    >
      <div className="pixel-panel w-full max-w-2xl max-h-[86vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b-2 border-[#2C364A] bg-[#161C28]">
          <div>
            <h2
              className={`text-lg font-bold tracking-tight ${meta.accent}`}
              style={{ fontFamily: 'var(--font-pixel)' }}
            >
              {meta.title}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">{meta.subtitle}</p>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div className="text-right">
              <div className="text-[11px] text-slate-400">Available Cash</div>
              <div className="font-mono tabular-nums text-base font-bold text-emerald-400">
                ${hud.cash.toLocaleString()}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close station"
              className="pixel-btn p-2 bg-[#253045] hover:bg-[#313F59] text-slate-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1">
          {station === 'fuel' && <FuelDepotBody hud={hud} onRefuel={onRefuel} />}
          {station === 'sell' && (
            <OreRefineryBody
              hud={hud}
              oreIcons={oreIcons}
              onSellOre={onSellOre}
              onSellAll={onSellAll}
            />
          )}
          {station === 'shop' && (
            <RigWorkshopBody
              hud={hud}
              onBuyUpgrade={onBuyUpgrade}
              onBuyConsumable={onBuyConsumable}
            />
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t-2 border-[#2C364A] bg-[#141A24] flex items-center justify-between text-xs text-slate-400">
          <span>Press Esc to leave bay</span>
          <button
            type="button"
            onClick={onClose}
            className="pixel-btn px-4 py-1.5 text-xs font-semibold bg-[#28344B] hover:bg-[#344360] text-slate-100 whitespace-nowrap cursor-pointer"
          >
            Back to Surface
          </button>
        </div>
      </div>
    </div>
  );
}

function FuelDepotBody({
  hud,
  onRefuel,
}: {
  hud: HudSnapshot;
  onRefuel: (liters?: number) => void;
}) {
  const missing = Math.max(0, Math.ceil(hud.maxFuel - hud.fuel));
  const fullCost = missing * FUEL_PRICE_PER_LITER;
  const pct = hud.maxFuel > 0 ? Math.min(100, Math.round((hud.fuel / hud.maxFuel) * 100)) : 0;
  const isFull = missing <= 0;

  return (
    <div className="space-y-5">
      <div className="pixel-inset p-4 space-y-3">
        <div className="flex items-center justify-between text-sm">
          <span className="text-slate-300 font-medium">Current Fuel Level</span>
          <span className="font-mono tabular-nums font-bold text-slate-100">
            {Math.floor(hud.fuel)} / {hud.maxFuel} L ({pct}%)
          </span>
        </div>

        <div className="h-5 w-full bg-[#0B0F17] border-2 border-[#2D384D] overflow-hidden">
          <div
            className={`h-full transition-[width] duration-150 ${
              pct <= 22 ? 'bg-red-500' : pct <= 50 ? 'bg-amber-400' : 'bg-emerald-500'
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>

        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>Price: ${FUEL_PRICE_PER_LITER} per liter</span>
          <span className="font-mono tabular-nums">
            {isFull ? 'Tank full' : `Needs ${missing}L · $${fullCost}`}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          type="button"
          disabled={isFull || hud.cash < FUEL_PRICE_PER_LITER}
          onClick={() => onRefuel(10)}
          className="pixel-btn px-4 py-3 text-sm font-semibold bg-[#253045] hover:bg-[#31405C] disabled:opacity-40 disabled:cursor-not-allowed text-slate-100 cursor-pointer whitespace-nowrap"
        >
          +10 Liters ($10)
        </button>

        <button
          type="button"
          disabled={isFull || hud.cash < FUEL_PRICE_PER_LITER}
          onClick={() => onRefuel(25)}
          className="pixel-btn px-4 py-3 text-sm font-semibold bg-[#253045] hover:bg-[#31405C] disabled:opacity-40 disabled:cursor-not-allowed text-slate-100 cursor-pointer whitespace-nowrap"
        >
          +25 Liters ($25)
        </button>

        <button
          type="button"
          disabled={isFull || hud.cash < FUEL_PRICE_PER_LITER}
          onClick={() => onRefuel()}
          className="pixel-btn px-4 py-3 text-sm font-bold bg-amber-500 hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 cursor-pointer whitespace-nowrap"
        >
          {isFull ? 'Tank Full' : `Fill Tank ($${Math.min(fullCost, hud.cash)})`}
        </button>
      </div>
    </div>
  );
}

function OreRefineryBody({
  hud,
  oreIcons,
  onSellOre,
  onSellAll,
}: {
  hud: HudSnapshot;
  oreIcons: Record<OreId, string>;
  onSellOre: (oreId: OreId) => void;
  onSellAll: () => void;
}) {
  const heldOres = ORE_LIST.filter((ore) => hud.cargo[ore.id] > 0);
  const totalValue = getTotalCargoValue(hud.cargo);

  if (heldOres.length === 0) {
    return (
      <div className="pixel-inset p-8 text-center space-y-3">
        <p
          className="text-sm font-bold text-slate-200"
          style={{ fontFamily: 'var(--font-pixel)' }}
        >
          Cargo Hold Empty
        </p>
        <p className="text-sm text-slate-400 max-w-md mx-auto">
          Drive off the concrete pad and hold S, A, or D to bore underground. Dirt clears out of your
          way, while mined ore veins fill your cargo bay for refining here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="pixel-inset divide-y divide-[#253044]">
        {heldOres.map((ore) => {
          const qty = hud.cargo[ore.id];
          const subtotal = qty * ore.price;
          return (
            <div
              key={ore.id}
              className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-[#171E2C] transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={oreIcons[ore.id]}
                  alt={ore.name}
                  className="w-8 h-8 pixel-canvas shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-100">{ore.name}</div>
                  <div className="text-xs text-slate-400 font-mono tabular-nums">
                    ${ore.price} each · {qty} in hold
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <span className="font-mono tabular-nums text-sm font-bold text-emerald-400">
                  ${subtotal.toLocaleString()}
                </span>
                <button
                  type="button"
                  onClick={() => onSellOre(ore.id)}
                  className="pixel-btn px-3 py-1.5 text-xs font-semibold bg-[#253045] hover:bg-[#32415E] text-slate-100 whitespace-nowrap cursor-pointer"
                >
                  Sell
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
        <div className="text-sm text-slate-300">
          Total Haul ({hud.cargoUsed} {hud.cargoUsed === 1 ? 'ore' : 'ores'}):{' '}
          <span className="font-mono tabular-nums font-bold text-emerald-400">
            ${totalValue.toLocaleString()}
          </span>
        </div>

        <button
          type="button"
          onClick={onSellAll}
          className="pixel-btn w-full sm:w-auto px-6 py-2.5 text-sm font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 whitespace-nowrap cursor-pointer"
        >
          Sell All (+${totalValue.toLocaleString()})
        </button>
      </div>
    </div>
  );
}

function RigWorkshopBody({
  hud,
  onBuyUpgrade,
  onBuyConsumable,
}: {
  hud: HudSnapshot;
  onBuyUpgrade: (key: UpgradeKey) => void;
  onBuyConsumable: (kind: 'fuelCells' | 'teleporters' | 'dynamite') => void;
}) {
  return (
    <div className="space-y-6">
      {/* Core Rig Upgrades */}
      <div className="space-y-3">
        {UPGRADE_TRACKS.map((track) => {
          const currentIdx = hud.upgrades[track.key];
          const currentTier = track.tiers[currentIdx];
          const nextTier =
            currentIdx < track.tiers.length - 1 ? track.tiers[currentIdx + 1] : null;
          const canAfford = nextTier ? hud.cash >= nextTier.cost : false;

          return (
            <div
              key={track.key}
              className="pixel-inset p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-3 flex-wrap">
                  <h3 className="text-sm font-bold text-slate-100">{track.title}</h3>
                  <span className="text-xs text-slate-400">
                    Tier {currentTier.level} · {currentTier.name}
                  </span>
                </div>
                <p className="text-xs text-slate-400">{track.description}</p>
                {/* Pixel Tier Pips */}
                <div className="flex items-center gap-1.5 pt-0.5">
                  {track.tiers.map((tier, idx) => (
                    <span
                      key={tier.level}
                      className={`h-2 w-6 border ${
                        idx <= currentIdx
                          ? 'bg-amber-400 border-amber-300'
                          : 'bg-[#1A2232] border-[#2E3A50]'
                      }`}
                    />
                  ))}
                  <span className="ml-2 text-xs font-mono tabular-nums text-slate-300">
                    {currentTier.statLabel}
                    {nextTier ? ` -> ${nextTier.statLabel}` : ' (Max)'}
                  </span>
                </div>
              </div>

              <div className="shrink-0">
                {nextTier ? (
                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={() => onBuyUpgrade(track.key)}
                    className="pixel-btn w-full sm:w-auto px-4 py-2 text-xs font-bold bg-amber-500 hover:bg-amber-400 disabled:bg-[#232D40] disabled:text-slate-500 disabled:cursor-not-allowed text-slate-950 whitespace-nowrap cursor-pointer font-mono tabular-nums"
                  >
                    Buy · ${nextTier.cost.toLocaleString()}
                  </button>
                ) : (
                  <span className="inline-block px-3 py-1.5 text-xs font-mono text-emerald-400">
                    Maxed Out
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Expedition Gear Consumables */}
      <div className="space-y-2.5">
        <h3 className="text-xs font-semibold text-slate-300">Expedition Gear</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="pixel-inset p-3.5 flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-slate-100">Reserve Fuel Cell</div>
              <div className="text-xs text-slate-400">
                Restores +{FUEL_CELL_AMOUNT}L underground (Key F) · Owned: {hud.consumables.fuelCells}
              </div>
            </div>
            <button
              type="button"
              disabled={hud.cash < FUEL_CELL_PRICE}
              onClick={() => onBuyConsumable('fuelCells')}
              className="pixel-btn px-3 py-1.5 text-xs font-bold bg-[#28344B] hover:bg-[#354666] disabled:opacity-40 disabled:cursor-not-allowed text-amber-300 whitespace-nowrap cursor-pointer font-mono tabular-nums"
            >
              ${FUEL_CELL_PRICE}
            </button>
          </div>

          <div className="pixel-inset p-3.5 flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-slate-100">Surface Teleporter</div>
              <div className="text-xs text-slate-400">
                Instant warp to surface (Key T) · Owned: {hud.consumables.teleporters}
              </div>
            </div>
            <button
              type="button"
              disabled={hud.cash < TELEPORTER_PRICE}
              onClick={() => onBuyConsumable('teleporters')}
              className="pixel-btn px-3 py-1.5 text-xs font-bold bg-[#28344B] hover:bg-[#354666] disabled:opacity-40 disabled:cursor-not-allowed text-sky-300 whitespace-nowrap cursor-pointer font-mono tabular-nums"
            >
              ${TELEPORTER_PRICE}
            </button>
          </div>

          <div className="pixel-inset p-3.5 flex items-center justify-between gap-3 sm:col-span-2">
            <div>
              <div className="text-sm font-semibold text-slate-100">Dynamite Stick</div>
              <div className="text-xs text-slate-400">
                Single-use 3s fuse · Destroys a 3×3 area including solid rocks (Key B) · Owned:{' '}
                {hud.consumables.dynamite}
              </div>
            </div>
            <button
              type="button"
              disabled={hud.cash < DYNAMITE_PRICE}
              onClick={() => onBuyConsumable('dynamite')}
              className="pixel-btn px-3 py-1.5 text-xs font-bold bg-[#28344B] hover:bg-[#354666] disabled:opacity-40 disabled:cursor-not-allowed text-red-400 whitespace-nowrap cursor-pointer font-mono tabular-nums"
            >
              ${DYNAMITE_PRICE}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
