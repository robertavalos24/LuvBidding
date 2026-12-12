/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { SheetTabInfo } from '../types/schedule';

interface SheetTabBarProps {
  availableSheets: SheetTabInfo[];
  activeSheetName: string;
  onSelectSheet: (sheetName: string) => void;
}

export const SheetTabBar: React.FC<SheetTabBarProps> = ({ availableSheets, activeSheetName, onSelectSheet }) => {
  if (!availableSheets || availableSheets.length <= 1) return null;

  return (
    <nav aria-label="Work groups">
      <div className="flex items-center gap-3">
        <span className="hidden sm:block text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400 shrink-0">
          Work group
        </span>
        <div
          role="tablist"
          className="flex items-center gap-1 p-1 rounded-2xl bg-white/70 border border-slate-200 shadow-[var(--shadow-1)] overflow-x-auto"
        >
          {availableSheets.map((sheet) => {
            const isActive = sheet.sheetName === activeSheetName;
            return (
              <button
                key={sheet.sheetName}
                role="tab"
                aria-selected={isActive}
                onClick={() => onSelectSheet(sheet.sheetName)}
                className={`shrink-0 flex items-center gap-2 rounded-xl px-3.5 py-1.5 text-[13px] font-semibold transition-all ${
                  isActive
                    ? 'bg-swa-blue text-white shadow-[0_6px_14px_-6px_rgb(48_76_178/0.7)]'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <span>{sheet.sheetName}</span>
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                    isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {sheet.lines.length}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
};
