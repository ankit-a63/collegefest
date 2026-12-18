import React, { useState } from 'react';
import { CampusZone } from '../../types';
import { MapPin, Users, Compass } from 'lucide-react';

export function CampusMap3D({ zones }: { zones: CampusZone[] }) {
  const [selected, setSelected] = useState<CampusZone | null>(zones[2] || zones[0] || null);

  const activeZone = selected || zones[0] || null;

  const zoneColor = (type: string) => {
    switch (type) {
      case 'stage':
        return 'border-fuchsia-400 bg-fuchsia-500/25 text-fuchsia-200';
      case 'technical':
        return 'border-sky-400 bg-sky-500/25 text-sky-200';
      case 'food':
        return 'border-amber-400 bg-amber-500/25 text-amber-200';
      case 'emergency':
        return 'border-rose-400 bg-rose-500/25 text-rose-200';
      default:
        return 'border-violet-400 bg-violet-500/25 text-violet-200';
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <div className="lg:col-span-8">
        <div className="relative aspect-[16/10] w-full overflow-hidden rounded-3xl border border-indigo-400/20 bg-gradient-to-br from-[#070d24] via-[#0a1230] to-[#130c2e] p-4 shadow-2xl">
          {/* Isometric campus grid overlay */}
          <div
            className="pointer-events-none absolute inset-0 opacity-25"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(99,102,241,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(99,102,241,0.22) 1px, transparent 1px)',
              backgroundSize: '40px 40px'
            }}
          />

          <div className="relative z-10 flex items-center justify-between text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-black/40 px-3 py-1">
              <Compass className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
              Government Polytechnic Bansdeeh Campus Blueprint
            </span>
            <span className="hidden sm:inline text-slate-400">Select a pin to inspect venue details</span>
          </div>

          {zones.map((zone) => {
            const isSelected = activeZone?.id === zone.id;
            return (
              <button
                key={zone.id}
                type="button"
                onClick={() => setSelected(zone)}
                style={{ left: `${zone.map_x}%`, top: `${zone.map_y}%` }}
                className={`absolute z-10 -translate-x-1/2 -translate-y-1/2 rounded-xl border px-2.5 py-1.5 text-left text-xs font-semibold backdrop-blur-md transition ${zoneColor(
                  zone.zone_type
                )} ${isSelected ? 'scale-110 ring-2 ring-white/80 shadow-lg' : 'hover:scale-105'}`}
              >
                <span className="flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="whitespace-nowrap">{zone.zone_code}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="lg:col-span-4 space-y-4">
        {activeZone && (
          <div className="glass-panel rounded-3xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-mono-code rounded-lg border border-indigo-400/30 bg-indigo-500/15 px-2.5 py-1 text-xs font-semibold text-indigo-200">
                {activeZone.zone_code}
              </span>
              <span className="text-xs uppercase tracking-wider text-slate-400">
                {activeZone.zone_type}
              </span>
            </div>
            <h3 className="font-display text-xl font-bold text-white">{activeZone.name}</h3>
            <p className="text-sm leading-relaxed text-slate-300">{activeZone.description}</p>
            <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/25 px-3.5 py-2.5 text-xs text-slate-200">
              <Users className="h-4 w-4 text-fuchsia-400" aria-hidden="true" />
              Estimated Zone Capacity: <strong>{activeZone.capacity}</strong>
            </div>
          </div>
        )}

        <div className="glass-panel rounded-2xl p-4">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            All Campus Zones
          </p>
          <div className="grid grid-cols-1 gap-1.5 max-h-48 overflow-y-auto pr-1">
            {zones.map((z) => (
              <button
                key={z.id}
                type="button"
                onClick={() => setSelected(z)}
                className={`flex items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition ${
                  activeZone?.id === z.id
                    ? 'bg-violet-600/25 text-white border border-violet-400/30'
                    : 'text-slate-300 hover:bg-white/5'
                }`}
              >
                <span>{z.name}</span>
                <span className="font-mono-code text-[11px] text-slate-400">{z.zone_code}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
