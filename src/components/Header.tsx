/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { CalendarDays, Download, FileSpreadsheet, RefreshCw, ChevronDown, Layers } from 'lucide-react';
import { ScheduleDataset, ScheduleLine } from '../types/schedule';
import { exportAnalyzedDataset } from '../utils/exporter';

interface HeaderProps {
  dataset: ScheduleDataset | null;
  filteredLines: ScheduleLine[];
  weekendsOnly?: boolean;
  onReset: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  dataset,
  filteredLines,
  weekendsOnly = false,
  onReset
}) => {
  const [showExportMenu, setShowExportMenu] = useState(false);

  const hasMultipleSheets = dataset?.availableSheets && dataset.availableSheets.length > 1;

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-6 py-3 flex items-center justify-between">
      {/* Zone 1: Wordmark & File/Tab Info */}
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-sky-950 text-white flex items-center justify-center shadow-xs">
          <CalendarDays className="w-4 h-4 text-sky-400" />
        </div>
        <div className="flex items-baseline gap-2.5">
          <h1 className="text-base font-bold tracking-tight text-slate-900">
            Schedule Bidding Assistant
          </h1>
          {dataset && (
            <div className="hidden sm:inline-flex items-center gap-1.5 text-xs font-mono text-slate-500 font-tabular">
              <span>{dataset.fileName}</span>
              {hasMultipleSheets && (
                <>
                  <span className="text-slate-300">/</span>
                  <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-800 font-semibold border border-sky-200/60 flex items-center gap-1">
                    <Layers className="w-3 h-3 text-sky-600" />
                    <span>{dataset.activeSheetName}</span>
                  </span>
                </>
              )}
              {weekendsOnly && (
                <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-900 font-semibold text-[10px] border border-sky-300">
                  Sat/Sun Only
                </span>
              )}
              <span className="text-slate-300">·</span>
              <span>{dataset.lines.length} lines</span>
            </div>
          )}
        </div>
      </div>

      {/* Zone 2: Schedule View Indicator */}
      {dataset && (
        <div className="hidden md:flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-700 bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200/60">
            Schedule Matrix ({filteredLines.length} lines {weekendsOnly ? '· Sat & Sun Only' : ''})
          </span>
        </div>
      )}

      {/* Zone 3: Actions */}
      <div className="flex items-center gap-2">
        {dataset ? (
          <>
            <div className="relative">
              <button
                onClick={() => setShowExportMenu(!showExportMenu)}
                className="px-3.5 py-1.5 text-xs font-medium text-white bg-sky-900 hover:bg-sky-950 rounded-lg transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Bids</span>
                <ChevronDown className="w-3 h-3 text-sky-200" />
              </button>

              {showExportMenu && (
                <div className="absolute right-0 mt-1 w-64 bg-white border border-slate-200 rounded-xl shadow-lg p-1.5 z-50 text-xs flex flex-col gap-1">
                  <button
                    onClick={() => {
                      exportAnalyzedDataset(dataset, filteredLines, 'xlsx', false, weekendsOnly);
                      setShowExportMenu(false);
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-100 text-slate-800 font-medium flex items-center justify-between"
                  >
                    <span>
                      Export Active Tab ({weekendsOnly ? 'Weekends Only' : 'All Days'})
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">.xlsx</span>
                  </button>
                  <button
                    onClick={() => {
                      exportAnalyzedDataset(dataset, filteredLines, 'xlsx', false, true);
                      setShowExportMenu(false);
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg hover:bg-sky-50 text-sky-900 font-semibold flex items-center justify-between"
                  >
                    <span>Export Weekend Matrix (Sat & Sun Only)</span>
                    <span className="text-[10px] text-sky-600 font-mono">.xlsx</span>
                  </button>
                  {hasMultipleSheets && (
                    <button
                      onClick={() => {
                        exportAnalyzedDataset(dataset, filteredLines, 'xlsx', true, weekendsOnly);
                        setShowExportMenu(false);
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-100 text-slate-700 font-medium flex items-center justify-between"
                    >
                      <span>Export All Tabs ({dataset.availableSheets.length} tabs)</span>
                      <span className="text-[10px] text-slate-400 font-mono">.xlsx</span>
                    </button>
                  )}
                  <div className="h-px bg-slate-100 my-0.5" />
                  <button
                    onClick={() => {
                      exportAnalyzedDataset(dataset, filteredLines, 'csv', false, weekendsOnly);
                      setShowExportMenu(false);
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-100 text-slate-600 flex items-center justify-between"
                  >
                    <span>Export Current View as CSV</span>
                    <span className="text-[10px] text-slate-400 font-mono">.csv</span>
                  </button>
                </div>
              )}
            </div>

            <button
              onClick={onReset}
              className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              title="Upload different spreadsheet"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </>
        ) : (
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <FileSpreadsheet className="w-4 h-4 text-sky-700" />
            <span>Multi-Tab CSV / XLSX Ingestion</span>
          </div>
        )}
      </div>
    </header>
  );
};
