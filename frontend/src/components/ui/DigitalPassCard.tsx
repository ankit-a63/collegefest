import React from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { CheckCircle2, Sparkles, Utensils, Calendar } from 'lucide-react';

interface DigitalPassCardProps {
  participantId: string;
  studentName: string;
  department: string;
  passTier: string;
  qrPayload: string;
  day1Allowed: boolean;
  day2Allowed: boolean;
  starNightAllowed: boolean;
  foodTokenBalance: number;
}

export function DigitalPassCard({
  participantId,
  studentName,
  department,
  passTier,
  qrPayload,
  day1Allowed,
  day2Allowed,
  starNightAllowed,
  foodTokenBalance
}: DigitalPassCardProps) {
  return (
    <div className="relative overflow-hidden rounded-3xl border border-violet-400/25 bg-gradient-to-br from-[#0e1538] via-[#090e26] to-[#1a0d2e] p-6 shadow-2xl">
      <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              ACTIVATED PASS
            </span>
            <span className="rounded-full border border-fuchsia-400/30 bg-fuchsia-500/15 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-fuchsia-200">
              {passTier.replace('_', ' ')}
            </span>
          </div>

          <div>
            <p className="text-xs uppercase tracking-widest text-indigo-300">
              FESTORA 2027 • Government Polytechnic Bansdeeh, Ballia
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold text-white">{studentName}</h2>
            <p className="text-sm text-slate-300">{department}</p>
          </div>

          <div className="flex flex-wrap gap-3">
            <div className="rounded-xl border border-white/10 bg-black/30 px-4 py-2.5">
              <p className="text-[11px] uppercase tracking-wider text-slate-400">Participant ID</p>
              <p className="font-mono-code text-base font-bold text-sky-300">{participantId}</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/30 px-4 py-2.5">
              <p className="text-[11px] uppercase tracking-wider text-slate-400">Food Balance</p>
              <p className="inline-flex items-center gap-1.5 text-base font-bold text-amber-300">
                <Utensils className="h-4 w-4" aria-hidden="true" />
                {foodTokenBalance} Tokens
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            <span
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 ${
                day1Allowed ? 'bg-blue-500/20 text-blue-200' : 'bg-white/5 text-slate-500'
              }`}
            >
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              Day 1 (13 Feb)
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 ${
                day2Allowed ? 'bg-blue-500/20 text-blue-200' : 'bg-white/5 text-slate-500'
              }`}
            >
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              Day 2 (14 Feb)
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 ${
                starNightAllowed ? 'bg-fuchsia-500/20 text-fuchsia-200' : 'bg-white/5 text-slate-500'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Star Night (14 Feb)
            </span>
          </div>
        </div>

        <div className="flex flex-col items-center rounded-2xl border border-white/15 bg-white p-4 text-slate-900 shadow-lg self-start md:self-center">
          <QRCodeSVG value={qrPayload} size={156} level="M" includeMargin={false} />
          <p className="font-mono-code mt-2 text-[11px] font-semibold tracking-wider text-slate-700">
            {participantId}
          </p>
        </div>
      </div>
    </div>
  );
}
