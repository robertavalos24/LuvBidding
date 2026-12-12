/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { Download, ChevronDown, FileSpreadsheet, Upload, CalendarRange, Table2, Layers, ShieldCheck } from 'lucide-react';
import { ScheduleDataset, ScheduleLine } from '../types/schedule';
import { exportAnalyzedDataset } from '../utils/exporter';
import { BrandMark } from './BrandMark';

interface HeaderProps {
  dataset: ScheduleDataset | null;
  filteredLines: ScheduleLine[];
  weekendsOnly?: boolean;
  onReset: () => void;
  onShowDisclaimer: () => void;
}

export const Header: React.FC<HeaderProps> = ({ dataset, filteredLines, weekendsOnly = false, onReset, onShowDisclaimer }) => {
  const [showExportMenu, setShowExportMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const hasMultipleSheets = !!dataset?.availableSheets && dataset.availableSheets.length > 1;

  useEffect(() => {
    if (!showExportMenu) return;
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setShowExportMenu(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowExportMenu(false);
    };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [showExportMenu]);

  const runExport = (fn: () => void) => {
    fn();
    setShowExportMenu(false);
  };

  return (
    <header className="glass-header sticky top-0 z-40 text-white px-3 sm:px-6 min-h-[64px] py-2 flex items-center justify-between gap-3">
      {/* Brand */}
      <div className="flex items-center gap-3 min-w-0">
        <BrandMark />
        <div className="flex flex-col leading-tight min-w-0">
          <h1 className="text-base sm:text-lg font-extrabold tracking-tight whitespace-nowrap">
            LUV <span className="text-swa-yellow tracking-wide">BIDDER</span>
          </h1>
          {dataset ? (
            <span className="flex items-center gap-1.5 text-[11px] font-medium text-blue-100/90 min-w-0">
              <FileSpreadsheet className="w-3 h-3 shrink-0" />
              <span className="truncate max-w-[34vw] sm:max-w-[260px]" title={dataset.fileName}>
                {dataset.fileName}
              </span>
              {hasMultipleSheets && (
                <span className="hidden md:inline-flex items-center gap-1 text-white/90">
                  <span className="text-white/40">/</span>
                  <Layers className="w-3 h-3" />
                  {dataset.activeSheetName}
                </span>
              )}
            </span>
          ) : (
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-blue-100/90 whitespace-nowrap">
              Schedule Line Bidding Assistant
            </span>
          )}
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          onClick={onShowDisclaimer}
          className="w-9 h-9 rounded-xl flex items-center justify-center text-white/80 hover:text-white hover:bg-white/15 transition-colors"
          title="Disclaimer"
          aria-label="Show disclaimer"
        >
          <ShieldCheck className="w-4.5 h-4.5" />
        </button>
      {dataset && (
        <>
          <div className="relative" ref={menuRef}>
            <button
              onClick={() => setShowExportMenu((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={showExportMenu}
              className="btn-3d flex items-center gap-2 rounded-xl bg-swa-yellow text-swa-blue-dark px-3 sm:px-4 py-2 text-[13px] font-bold"
            >
              <Download className="w-4 h-4" />
              <span className="hidden sm:inline">Export</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showExportMenu ? 'rotate-180' : ''}`} />
            </button>

            {showExportMenu && (
              <div
                role="menu"
                className="pop-in absolute right-0 mt-2 w-72 surface-3d rounded-2xl p-1.5 z-50 text-slate-800"
              >
                <div className="px-3 pt-2 pb-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                  Export {filteredLines.length} visible lines
                </div>
                <MenuItem
                  icon={<Table2 className="w-4 h-4 text-swa-blue" />}
                  title="This tab"
                  sub={weekendsOnly ? 'Weekend columns only' : 'All days'}
                  ext=".xlsx"
                  onClick={() =>
                    runExport(() => exportAnalyzedDataset(dataset, filteredLines, 'xlsx', false, weekendsOnly))
                  }
                />
                <MenuItem
                  icon={<CalendarRange className="w-4 h-4 text-swa-blue" />}
                  title="Weekend matrix"
                  sub="Saturdays & Sundays only"
                  ext=".xlsx"
                  onClick={() => runExport(() => exportAnalyzedDataset(dataset, filteredLines, 'xlsx', false, true))}
                />
                {hasMultipleSheets && (
                  <MenuItem
                    icon={<Layers className="w-4 h-4 text-swa-blue" />}
                    title="All tabs"
                    sub={`${dataset.availableSheets.length} work groups in one workbook`}
                    ext=".xlsx"
                    onClick={() =>
                      runExport(() => exportAnalyzedDataset(dataset, filteredLines, 'xlsx', true, weekendsOnly))
                    }
                  />
                )}
                <div className="h-px bg-slate-100 my-1" />
                <MenuItem
                  icon={<FileSpreadsheet className="w-4 h-4 text-slate-500" />}
                  title="Current view"
                  sub="Plain spreadsheet text"
                  ext=".csv"
                  onClick={() =>
                    runExport(() => exportAnalyzedDataset(dataset, filteredLines, 'csv', false, weekendsOnly))
                  }
                />
              </div>
            )}
          </div>

          <button
            onClick={onReset}
            className="flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 px-3 py-2 text-[13px] font-semibold transition-colors"
            title="Open a different schedule file"
          >
            <Upload className="w-4 h-4" />
            <span className="hidden sm:inline">New file</span>
          </button>
        </>
      )}
      </div>
    </header>
  );
};

const MenuItem: React.FC<{
  icon: React.ReactNode;
  title: string;
  sub: string;
  ext: string;
  onClick: () => void;
}> = ({ icon, title, sub, ext, onClick }) => (
  <button
    role="menuitem"
    onClick={onClick}
    className="w-full text-left px-3 py-2 rounded-xl hover:bg-swa-blue-light flex items-center gap-3 transition-colors"
  >
    <span className="w-8 h-8 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0">
      {icon}
    </span>
    <span className="flex-1 min-w-0">
      <span className="block text-[13px] font-semibold text-slate-900">{title}</span>
      <span className="block text-[11px] text-slate-500 truncate">{sub}</span>
    </span>
    <span className="text-[10px] font-mono text-slate-400">{ext}</span>
  </button>
);
