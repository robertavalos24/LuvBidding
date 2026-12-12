/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Calendar, ChevronDown, ChevronUp, Clock, CheckCircle2 } from 'lucide-react';
import { BiddingMilestone } from '../types/schedule';

interface MilestonesBannerProps {
  milestones: BiddingMilestone[];
}

export const MilestonesBanner: React.FC<MilestonesBannerProps> = ({ milestones }) => {
  const [isExpanded, setIsExpanded] = useState(false);

  if (!milestones || milestones.length === 0) return null;

  return (
    <div className="bg-sky-950 text-white border-b border-sky-900 px-6 py-2.5 shadow-xs">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-6 h-6 rounded-md bg-sky-900 text-sky-300 flex items-center justify-center shrink-0">
            <Calendar className="w-3.5 h-3.5" />
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold text-sky-100 tracking-tight">
              Bidding Deadlines & Milestones:
            </span>
            {/* Show first 3 milestones inline */}
            <div className="hidden sm:flex items-center gap-2">
              {milestones.slice(0, 3).map((m, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] bg-sky-900/80 text-sky-200 border border-sky-800"
                >
                  <span className="font-semibold text-white">{m.date}:</span>
                  <span className="truncate max-w-[200px]">{m.event}</span>
                </span>
              ))}
            </div>
          </div>
        </div>

        <button
          onClick={() => setIsExpanded(!isExpanded)}
          className="text-xs text-sky-300 hover:text-white flex items-center gap-1 cursor-pointer font-medium"
        >
          <span>{isExpanded ? 'Hide Schedule Timeline' : `View All ${milestones.length} Key Dates`}</span>
          {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Expanded Timeline Table */}
      {isExpanded && (
        <div className="mt-3 pt-3 border-t border-sky-900 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs animate-in fade-in duration-150">
          {milestones.map((m, idx) => (
            <div
              key={idx}
              className="p-2 rounded-lg bg-sky-900/60 border border-sky-800 flex items-start gap-2.5"
            >
              <Clock className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-white text-[11px]">{m.date}</div>
                <div className="text-sky-200 text-[11px] leading-snug">{m.event}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
