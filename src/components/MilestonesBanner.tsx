/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { CalendarClock, ChevronDown } from 'lucide-react';
import { BiddingMilestone } from '../types/schedule';

interface MilestonesBannerProps {
  milestones: BiddingMilestone[];
}

export const MilestonesBanner: React.FC<MilestonesBannerProps> = ({ milestones }) => {
  const [isExpanded, setIsExpanded] = useState(false);

  if (!milestones || milestones.length === 0) return null;

  return (
    <section className="px-3 sm:px-6 pt-4">
      <div className="surface-3d rounded-2xl px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-swa-blue-light text-swa-blue flex items-center justify-center shrink-0">
            <CalendarClock className="w-4.5 h-4.5" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">Key bid dates</div>
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar mt-0.5">
              {milestones.slice(0, isExpanded ? 0 : 3).map((m, idx) => (
                <span
                  key={idx}
                  className={`inline-flex items-center gap-1.5 shrink-0 px-2.5 py-1 rounded-full text-[12px] border ${
                    idx === 0
                      ? 'bg-swa-yellow/15 border-swa-yellow/50 text-slate-900'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  <span className="font-bold">{m.date}</span>
                  <span className="truncate max-w-[220px]">{m.event}</span>
                </span>
              ))}
              {isExpanded && (
                <span className="text-[13px] font-semibold text-slate-800">
                  All {milestones.length} dates
                </span>
              )}
            </div>
          </div>
          <button
            onClick={() => setIsExpanded((v) => !v)}
            aria-expanded={isExpanded}
            className="shrink-0 flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[12px] font-semibold text-swa-blue hover:bg-swa-blue-light transition-colors"
          >
            <span className="hidden sm:inline">{isExpanded ? 'Hide' : `See all ${milestones.length}`}</span>
            <ChevronDown className={`w-4 h-4 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
          </button>
        </div>

        {isExpanded && (
          <ol className="pop-in mt-3 pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {milestones.map((m, idx) => (
              <li
                key={idx}
                className="flex items-start gap-3 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2"
              >
                <span className="mt-0.5 w-5 h-5 rounded-full bg-swa-blue text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                  {idx + 1}
                </span>
                <div className="min-w-0">
                  <div className="text-[12px] font-bold text-slate-900">{m.date}</div>
                  <div className="text-[12px] text-slate-600 leading-snug">{m.event}</div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
};
