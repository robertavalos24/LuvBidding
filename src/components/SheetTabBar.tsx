/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Layers, FileSpreadsheet, Check } from 'lucide-react';
import { SheetTabInfo } from '../types/schedule';

interface SheetTabBarProps {
  availableSheets: SheetTabInfo[];
  activeSheetName: string;
  onSelectSheet: (sheetName: string) => void;
}

export const SheetTabBar: React.FC<SheetTabBarProps> = ({
  availableSheets,
  activeSheetName,
  onSelectSheet
}) => {
  if (!availableSheets || availableSheets.length <= 1) {
    return null;
  }

  return (
    <div className="bg-slate-100/90 border-b border-slate-200 px-6 py-2 flex items-center justify-between gap-4 overflow-x-auto select-none">
      <div className="flex items-center gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 uppercase tracking-wider mr-1 shrink-0">
          <Layers className="w-3.5 h-3.5 text-sky-700" />
          <span>Work Groups & Sheets ({availableSheets.length}):</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {availableSheets.map((sheet) => {
            const isActive = sheet.sheetName === activeSheetName;

            return (
              <button
                key={sheet.sheetName}
                onClick={() => onSelectSheet(sheet.sheetName)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-2 border cursor-pointer ${
                  isActive
                    ? 'bg-white text-sky-950 border-sky-300 shadow-xs font-semibold ring-1 ring-sky-200/50'
                    : 'bg-slate-200/60 text-slate-700 hover:bg-white hover:text-slate-900 border-transparent'
                }`}
                title={`Switch to work group / sheet "${sheet.sheetName}" with ${sheet.lines.length} lines`}
              >
                <FileSpreadsheet className={`w-3.5 h-3.5 ${isActive ? 'text-sky-700' : 'text-slate-400'}`} />
                <span>{sheet.sheetName}</span>
                <span
                  className={`font-mono text-[10px] px-1.5 py-0.5 rounded-full font-tabular ${
                    isActive ? 'bg-sky-100 text-sky-900 font-semibold' : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {sheet.lines.length} lines
                </span>
                {isActive && <Check className="w-3 h-3 text-sky-700 ml-0.5" />}
              </button>
            );
          })}
        </div>
      </div>

      <div className="hidden lg:flex items-center gap-2 text-[11px] text-slate-500 font-mono font-tabular shrink-0">
        <span>Active Tab:</span>
        <span className="font-semibold text-slate-800">{activeSheetName}</span>
      </div>
    </div>
  );
};
