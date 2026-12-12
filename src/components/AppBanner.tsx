/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Sparkles } from 'lucide-react';
import { BrandMark } from './BrandMark';

type Cell = 'AM' | 'PM' | 'MID' | 'OFF';

/** Decorative mini bid sheet; the middle row is the "picked" line. */
const ROWS: { label: string; cells: Cell[]; picked?: boolean }[] = [
  { label: 'Line 4', cells: ['AM', 'AM', 'OFF', 'OFF', 'PM', 'PM', 'PM'] },
  { label: 'Line 9', cells: ['OFF', 'AM', 'AM', 'AM', 'AM', 'OFF', 'OFF'], picked: true },
  { label: 'Line 12', cells: ['MID', 'MID', 'MID', 'OFF', 'OFF', 'AM', 'AM'] }
];
const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

const cellClass: Record<Cell, string> = {
  AM: 'bg-amber-100 text-amber-800',
  PM: 'bg-orange-100 text-orange-800',
  MID: 'bg-swa-blue-dark text-white',
  OFF: 'bg-emerald-50 text-emerald-700'
};

/** Brand banner shown at the top of the start screen. */
export const AppBanner: React.FC = () => (
  <section
    aria-label="LUV BIDDER"
    className="app-banner relative overflow-hidden rounded-3xl text-white px-5 py-6 sm:px-8 sm:py-8 shadow-[var(--shadow-2)]"
  >
    {/* soft light blobs */}
    <div aria-hidden="true" className="absolute -top-24 -right-16 w-72 h-72 rounded-full bg-white/10 blur-2xl" />
    <div aria-hidden="true" className="absolute -bottom-28 left-1/3 w-80 h-80 rounded-full bg-swa-yellow/10 blur-3xl" />

    <div className="relative flex flex-col md:flex-row md:items-center gap-6 md:gap-8">
      {/* Logo + words */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-3 sm:gap-4">
          <BrandMark className="w-14 h-14 sm:w-20 sm:h-20 !rounded-2xl sm:!rounded-[22px]" />
          <div className="min-w-0">
            <div className="text-[30px] sm:text-[44px] font-extrabold tracking-tight leading-none whitespace-nowrap">
              LUV <span className="text-swa-yellow">BIDDER</span>
            </div>
            <div className="mt-1.5 text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.16em] text-blue-100/90">
              Schedule Line Bidding Assistant
            </div>
          </div>
        </div>

        <h2 className="mt-5 text-xl sm:text-2xl font-extrabold tracking-tight">Find your best bid line.</h2>
        <p className="mt-1.5 text-[14px] sm:text-[15px] text-blue-50/90 max-w-xl">
          Upload the bid workbook and instantly compare every line: weekends off, AM / PM / MID mix, hours and
          night pay. Then build a proposed bid with extra holiday coverage.
        </p>
        <div className="mt-4 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-[12px] font-semibold">
          <Sparkles className="w-3.5 h-3.5 text-swa-yellow" />
          Part of the LUV family · Trader · Tracker · Bidder
        </div>
      </div>

      {/* Mini bid sheet (decorative) */}
      <div
        aria-hidden="true"
        className="hidden sm:block shrink-0 self-center md:rotate-[-3deg] rounded-2xl bg-white text-slate-800 p-3.5 shadow-[0_18px_40px_-16px_rgb(10_20_60/0.6)]"
      >
        <div className="flex items-center justify-between mb-2 px-0.5">
          <span className="text-[12px] font-extrabold text-swa-blue-dark">Bid lines</span>
          <span className="text-[10px] font-bold text-swa-blue">1 picked</span>
        </div>
        <div className="grid grid-cols-[52px_repeat(7,30px)] gap-1 items-center">
          <span />
          {DAYS.map((d, i) => (
            <span key={i} className="text-center text-[9px] font-bold text-slate-400">
              {d}
            </span>
          ))}
          {ROWS.map((r) => (
            <React.Fragment key={r.label}>
              <span
                className={`text-[10px] font-mono font-bold ${r.picked ? 'text-swa-red' : 'text-slate-600'}`}
              >
                {r.label}
              </span>
              {r.cells.map((c, i) => (
                <span
                  key={i}
                  className={`h-6 rounded-md text-[8.5px] font-bold flex items-center justify-center ${cellClass[c]} ${
                    r.picked ? 'ring-2 ring-swa-yellow ring-offset-1' : ''
                  }`}
                >
                  {c}
                </span>
              ))}
            </React.Fragment>
          ))}
        </div>
      </div>
    </div>
  </section>
);
