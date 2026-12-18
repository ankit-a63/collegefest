import React, { useEffect, useState } from 'react';
import { Utensils, CheckCircle2, AlertTriangle, Package } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { getSocket } from '../lib/socket';
import { QRScannerBox } from '../components/ui/QRScannerBox';
import { DataTable } from '../components/ui/DataTable';

export function VendorPortalPage() {
  const [data, setData] = useState<any>(null);
  const [tokenCount, setTokenCount] = useState(1);
  const [scanResult, setScanResult] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    const res = await apiRequest<any>('/food/vendor/dashboard');
    setData(res);
  };

  useEffect(() => {
    load().catch(console.error);
    const socket = getSocket();
    socket.on('food:updated', () => load().catch(console.error));
    return () => {
      socket.off('food:updated');
    };
  }, []);

  const handleRedeem = async (qrOrCode: string) => {
    setScanResult(null);
    setLoading(true);
    try {
      const res = await apiRequest<any>('/food/vendor/redeem', {
        method: 'POST',
        body: JSON.stringify({ qrOrCode, tokenCount })
      });
      setScanResult({
        type: 'ok',
        text: `Redeemed ${res.redeemedCount} token(s) (${res.tokenCodes.join(', ')}) for ${res.studentName} (${res.participantId}).`
      });
      await load();
    } catch (err: any) {
      setScanResult({ type: 'err', text: err.message });
    } finally {
      setLoading(false);
    }
  };

  const toggleItemAvailability = async (item: any) => {
    await apiRequest(`/food/admin/items/${item.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isAvailable: !item.is_available })
    });
    await load();
  };

  if (!data) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-16 text-center text-sm text-slate-400">
        Loading Food Vendor Terminal...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-amber-300">
            Food Vendor Terminal • {data.stall?.code}
          </p>
          <h1 className="font-display text-3xl font-bold text-white">{data.stall?.name}</h1>
        </div>
        <div className="flex gap-3 text-center">
          <div className="glass-panel rounded-2xl px-4 py-2.5">
            <span className="font-display block text-xl font-bold text-white">
              {data.orders.length}
            </span>
            <span className="text-[11px] text-slate-400">Total Orders</span>
          </div>
          <div className="glass-panel rounded-2xl px-4 py-2.5">
            <span className="font-display block text-xl font-bold text-emerald-300">
              {data.redemptions.length}
            </span>
            <span className="text-[11px] text-slate-400">Tokens Redeemed</span>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center gap-3 text-xs text-slate-300">
            <label htmlFor="tok-cnt">Tokens to redeem when scanning Participant ID:</label>
            <input
              id="tok-cnt"
              type="number"
              min={1}
              max={10}
              value={tokenCount}
              onChange={(e) => setTokenCount(Math.max(1, Number(e.target.value)))}
              className="w-20 rounded-lg border border-white/15 bg-[#050814] px-2.5 py-1.5 text-white"
            />
          </div>
          <QRScannerBox
            label="Scan Student QR, Order Number (ORD-...), or Food Token (FTK-...)"
            placeholder="Paste QR payload, ORD-..., FTK-..., or FST27-0001"
            onScanSubmit={handleRedeem}
            loading={loading}
          />
          {scanResult && (
            <div
              role="status"
              className={`flex items-start gap-2.5 rounded-2xl border p-4 text-sm ${
                scanResult.type === 'ok'
                  ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                  : 'border-rose-400/40 bg-rose-500/15 text-rose-200'
              }`}
            >
              {scanResult.type === 'ok' ? (
                <CheckCircle2 className="h-5 w-5 shrink-0" />
              ) : (
                <AlertTriangle className="h-5 w-5 shrink-0" />
              )}
              <span>{scanResult.text}</span>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 glass-panel rounded-2xl p-5 space-y-3">
          <h2 className="font-display flex items-center gap-2 text-lg font-bold text-white">
            <Package className="h-5 w-5 text-amber-300" aria-hidden="true" />
            Stall Menu &amp; Stock
          </h2>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {data.menuItems.map((it: any) => (
              <div
                key={it.id}
                className="flex items-center justify-between rounded-xl border border-white/10 bg-black/30 px-3.5 py-2.5 text-xs"
              >
                <div>
                  <p className="font-semibold text-white">{it.name}</p>
                  <p className="text-slate-400">
                    {it.token_cost} token • Stock: {it.stock_qty}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => toggleItemAvailability(it)}
                  className={`rounded-lg px-3 py-1 font-semibold ${
                    it.is_available
                      ? 'bg-emerald-500/20 text-emerald-200'
                      : 'bg-rose-500/20 text-rose-200'
                  }`}
                >
                  {it.is_available ? 'Available' : 'Paused'}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Reserved & Collected Orders */}
      <div className="space-y-3">
        <h2 className="font-display flex items-center gap-2 text-xl font-bold text-white">
          <Utensils className="h-5 w-5 text-amber-400" aria-hidden="true" />
          Stall Orders &amp; Redemption Reports
        </h2>
        <DataTable
          caption="Stall Orders"
          rows={data.orders}
          exportFilename="vendor-stall-orders"
          columns={[
            { key: 'order_number', label: 'Order #' },
            { key: 'participant_id', label: 'Participant ID' },
            { key: 'student_name', label: 'Student' },
            { key: 'total_tokens', label: 'Tokens' },
            {
              key: 'items',
              label: 'Items',
              render: (r) => r.items?.map((i: any) => `${i.item_name} ×${i.quantity}`).join(', ') || '—',
              exportValue: (r) =>
                r.items?.map((i: any) => `${i.item_name} x${i.quantity}`).join(', ') || ''
            },
            { key: 'status', label: 'Status' },
            {
              key: 'action',
              label: 'Quick Redeem',
              render: (r) =>
                r.status === 'reserved' ? (
                  <button
                    type="button"
                    onClick={() => handleRedeem(r.order_number)}
                    className="rounded-lg bg-amber-500 px-3 py-1 text-xs font-bold text-slate-950"
                  >
                    Redeem &amp; Collect
                  </button>
                ) : (
                  <span className="text-xs text-emerald-300">Collected</span>
                ),
              exportValue: (r) => r.status
            }
          ]}
        />
      </div>
    </div>
  );
}
