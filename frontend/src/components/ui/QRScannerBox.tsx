import React, { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CameraOff, ScanLine } from 'lucide-react';

interface QRScannerBoxProps {
  label: string;
  placeholder?: string;
  onScanSubmit: (value: string) => void | Promise<void>;
  loading?: boolean;
}

export function QRScannerBox({
  label,
  placeholder = 'Scan camera QR or paste Participant ID / Pass / Token code...',
  onScanSubmit,
  loading = false
}: QRScannerBoxProps) {
  const scannerId = useId().replace(/:/g, '_');
  const inputId = useId();
  const [manualValue, setManualValue] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const scannerRef = useRef<Html5Qrcode | null>(null);

  const stopCamera = async () => {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
        scannerRef.current.clear();
      } catch {
        // ignore stop errors
      }
      scannerRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const startCamera = async () => {
    setCameraError('');
    try {
      const qr = new Html5Qrcode(scannerId);
      scannerRef.current = qr;
      setCameraActive(true);
      await qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        async (decodedText) => {
          setManualValue(decodedText);
          await stopCamera();
          await onScanSubmit(decodedText);
        },
        () => {
          // frame decode ignore
        }
      );
    } catch (err: any) {
      setCameraActive(false);
      setCameraError(
        err?.message || 'Camera access unavailable. Use handheld scanner or manual code input below.'
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualValue.trim()) return;
    await onScanSubmit(manualValue.trim());
  };

  return (
    <div className="glass-panel rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ScanLine className="h-5 w-5 text-fuchsia-400" aria-hidden="true" />
          <h2 className="font-display text-base font-semibold text-white">{label}</h2>
        </div>

        <button
          type="button"
          onClick={cameraActive ? stopCamera : startCamera}
          className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-indigo-400/30 bg-indigo-500/15 px-3.5 text-xs font-semibold text-indigo-200 transition hover:bg-indigo-500/25"
        >
          {cameraActive ? (
            <>
              <CameraOff className="h-4 w-4" aria-hidden="true" /> Stop Camera
            </>
          ) : (
            <>
              <Camera className="h-4 w-4" aria-hidden="true" /> Start Camera QR
            </>
          )}
        </button>
      </div>

      <div
        id={scannerId}
        className={`overflow-hidden rounded-xl border border-white/10 bg-black/50 ${
          cameraActive ? 'min-h-[240px]' : 'hidden'
        }`}
      />

      {cameraError && (
        <p role="status" className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          {cameraError}
        </p>
      )}

      <form onSubmit={handleSubmit} className="space-y-2">
        <label htmlFor={inputId} className="block text-xs font-medium text-slate-300">
          QR Payload / ID / Token Entry
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id={inputId}
            type="text"
            value={manualValue}
            onChange={(e) => setManualValue(e.target.value)}
            placeholder={placeholder}
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            required
            className="font-mono-code min-h-12 flex-1 rounded-xl border border-white/15 bg-[#050918] px-3.5 text-sm text-white placeholder:text-slate-500"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-12 items-center justify-center rounded-xl bg-gradient-to-r from-violet-600 via-blue-600 to-fuchsia-600 px-6 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-60"
          >
            {loading ? 'Verifying...' : 'Verify & Process'}
          </button>
        </div>
      </form>
    </div>
  );
}
