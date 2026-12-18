import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Utensils, Sparkles } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { FoodItem, FoodStall } from '../types';

export function FoodCourtPublicPage() {
  const [stalls, setStalls] = useState<FoodStall[]>([]);
  const [items, setItems] = useState<FoodItem[]>([]);

  useEffect(() => {
    apiRequest<{ stalls: FoodStall[]; items: FoodItem[] }>('/food/stalls')
      .then((res) => {
        setStalls(res.stalls);
        setItems(res.items);
      })
      .catch(console.error);
  }, []);

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-amber-400">
            <Utensils className="h-4 w-4" aria-hidden="true" /> Prepaid Digital Food Court
          </span>
          <h1 className="font-display mt-1 text-4xl font-bold text-white">
            Stalls &amp; Digital Token Menus
          </h1>
          <p className="mt-2 text-sm text-slate-300">
            Redeem your prepaid food token entitlements directly from the Student Portal — no double
            payment required.
          </p>
        </div>
        <Link
          to="/student"
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-amber-500 px-5 text-xs font-bold text-slate-950 hover:bg-amber-400"
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          Order with My Food Tokens
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {stalls.map((stall) => {
          const stallItems = items.filter((i) => i.stall_id === stall.id);
          return (
            <section key={stall.id} className="glass-panel rounded-3xl p-6 space-y-4">
              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono-code text-amber-300">{stall.code}</span>
                  <span className="text-slate-400">{stall.location_zone}</span>
                </div>
                <h2 className="font-display mt-1 text-2xl font-bold text-white">{stall.name}</h2>
                <p className="text-xs text-slate-400">{stall.description}</p>
              </div>

              <div className="space-y-2.5 border-t border-white/10 pt-4">
                {stallItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between rounded-xl border border-white/10 bg-black/30 px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-white">{item.name}</p>
                      <p className="text-[11px] text-slate-400">
                        {item.category} • Stock: {item.stock_qty}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="block rounded-lg bg-amber-500/20 px-2.5 py-1 font-bold text-amber-200">
                        {item.token_cost} Token{item.token_cost > 1 ? 's' : ''}
                      </span>
                      <span className="text-[10px] text-slate-500">Ref ₹{item.price_inr}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
