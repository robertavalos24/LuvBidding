/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect } from 'react';
import { ScheduleDataset, DifferentialRates, FilterState, ScheduleLine } from './types/schedule';
import { Header } from './components/Header';
import { SheetTabBar } from './components/SheetTabBar';
import { MilestonesBanner } from './components/MilestonesBanner';
import { FileUploader } from './components/FileUploader';
import { Sidebar } from './components/Sidebar';
import { ScheduleGrid } from './components/ScheduleGrid';
import { ProposedBid } from './components/ProposedBid';
import { DisclaimerModal, hasAcceptedDisclaimer } from './components/DisclaimerModal';
import { Footer } from './components/Footer';
import { BarChart3, PencilLine } from 'lucide-react';
import { calculateLineMetrics } from './utils/shiftParser';
import { DEFAULT_RATES, defaultFilters, getActiveFilterChips, hasWeekendOffEveryMonth, weekendsByMonth } from './utils/filters';

export default function App() {
  const [dataset, setDataset] = useState<ScheduleDataset | null>(null);

  // Dynamic Differential Rates (Sidebar settings panel)
  const [rates, setRates] = useState<DifferentialRates>({ ...DEFAULT_RATES });

  // Bid Filtering State
  const [filters, setFilters] = useState<FilterState>(() => defaultFilters(50));

  const [filtersOpen, setFiltersOpen] = useState(false);
  const [mode, setMode] = useState<'compare' | 'proposed'>('compare');
  const [showDisclaimer, setShowDisclaimer] = useState(() => !hasAcceptedDisclaimer());

  // Pinned lines set
  const [pinnedLineIds, setPinnedLineIds] = useState<Set<string>>(new Set());

  // Dynamically recompute lines when differential rates change
  const currentLinesWithUpdatedRates = useMemo(() => {
    if (!dataset) return [];

    return dataset.lines.map((line) => {
      const updatedMetrics = calculateLineMetrics(
        line.shiftsByDate,
        dataset.dateColumns,
        line.role,
        rates
      );

      return {
        ...line,
        ...updatedMetrics,
        isPinned: pinnedLineIds.has(line.id)
      };
    });
  }, [dataset, rates, pinnedLineIds]);

  // Compute maximum values for slider bounds
  const maxPossibleWeekends = useMemo(() => {
    if (!dataset || currentLinesWithUpdatedRates.length === 0) return 15;
    return Math.max(...currentLinesWithUpdatedRates.map((l) => l.fullWeekendsOff), 15);
  }, [dataset, currentLinesWithUpdatedRates]);

  const maxPossibleDaysOff = useMemo(() => {
    if (!dataset || currentLinesWithUpdatedRates.length === 0) return 45;
    return Math.max(...currentLinesWithUpdatedRates.map((l) => l.totalDaysOff), 45);
  }, [dataset, currentLinesWithUpdatedRates]);

  const maxPossibleMID = useMemo(() => {
    if (!dataset || currentLinesWithUpdatedRates.length === 0) return 30;
    return Math.max(...currentLinesWithUpdatedRates.map((l) => l.totalMIDShifts), 20);
  }, [dataset, currentLinesWithUpdatedRates]);

  const maxPossibleHours = useMemo(() => {
    if (!dataset || currentLinesWithUpdatedRates.length === 0) return 400;
    const maxVal = Math.max(...currentLinesWithUpdatedRates.map((l) => l.totalHoursWorked), 100);
    return Math.ceil(maxVal / 10) * 10;
  }, [dataset, currentLinesWithUpdatedRates]);

  // Filter & Sort lines
  const monthWeekends = useMemo(() => weekendsByMonth(dataset?.dateColumns ?? []), [dataset]);

  const filteredLines = useMemo(() => {
    if (!dataset) return [];

    return currentLinesWithUpdatedRates
      .filter((line) => {
        // Search query: Line Number, Role, Skill
        if (filters.searchQuery) {
          const q = filters.searchQuery.toLowerCase();
          const matchLine = line.lineNumber.toLowerCase().includes(q);
          const matchRole = line.role.toLowerCase().includes(q);
          const matchSkill = (line.skill || '').toLowerCase().includes(q);
          if (!matchLine && !matchRole && !matchSkill) return false;
        }

        // Role filter
        if (filters.roleFilter !== 'ALL') {
          if (!line.role.toLowerCase().includes(filters.roleFilter.toLowerCase())) {
            return false;
          }
        }

        // Work Group filter
        if (filters.workGroupFilter && filters.workGroupFilter !== 'ALL') {
          const g = (line.workGroup || line.skill || line.role || '').toLowerCase();
          if (!g.includes(filters.workGroupFilter.toLowerCase())) {
            return false;
          }
        }

        // Shift Type Filter
        if (filters.shiftTypeFilter && filters.shiftTypeFilter !== 'ALL') {
          if (filters.shiftTypeFilter === 'AM' && line.totalAMShifts === 0) return false;
          if (filters.shiftTypeFilter === 'PM' && line.totalPMShifts === 0) return false;
          if (filters.shiftTypeFilter === 'MID' && line.totalMIDShifts === 0) return false;
          if (
            filters.shiftTypeFilter === 'AM_ONLY' &&
            (line.totalPMShifts > 0 || line.totalMIDShifts > 0 || line.totalAMShifts === 0)
          ) {
            return false;
          }
          if (
            filters.shiftTypeFilter === 'PM_ONLY' &&
            (line.totalAMShifts > 0 || line.totalMIDShifts > 0 || line.totalPMShifts === 0)
          ) {
            return false;
          }
          if (
            filters.shiftTypeFilter === 'MID_ONLY' &&
            (line.totalAMShifts > 0 || line.totalPMShifts > 0 || line.totalMIDShifts === 0)
          ) {
            return false;
          }
          if (filters.shiftTypeFilter === 'NO_MID' && line.totalMIDShifts > 0) return false;
          if (filters.shiftTypeFilter.startsWith('MOSTLY_')) {
            // Keep lines that work the picked shift type more than either other type.
            // Evenly rotating lines (same count of each) only show under "All".
            const counts = { AM: line.totalAMShifts, PM: line.totalPMShifts, MID: line.totalMIDShifts };
            const key = filters.shiftTypeFilter.slice(7) as keyof typeof counts;
            const others = (Object.keys(counts) as (keyof typeof counts)[]).filter((k) => k !== key).map((k) => counts[k]);
            if (counts[key] <= Math.max(...others)) return false;
          }
        }

        // Weekend Shift Filter (Saturday and Sunday assignments)
        if (filters.weekendShiftFilter && filters.weekendShiftFilter !== 'ALL') {
          const weekendShifts = dataset.dateColumns
            .filter((c) => c.isWeekend)
            .map((c) => line.shiftsByDate[c.dateKey]?.type || 'OFF');

          const hasWorkedWeekend = weekendShifts.some((t) => t !== 'OFF');
          const hasAmWeekend = weekendShifts.some((t) => t === 'AM');
          const hasPmWeekend = weekendShifts.some((t) => t === 'PM');
          const hasMidWeekend = weekendShifts.some((t) => t === 'MID');

          if (filters.weekendShiftFilter === 'OFF_WEEKENDS' && hasWorkedWeekend) return false;
          if (filters.weekendShiftFilter === 'WORKS_WEEKENDS' && !hasWorkedWeekend) return false;
          if (filters.weekendShiftFilter === 'AM_WEEKENDS' && !hasAmWeekend) return false;
          if (filters.weekendShiftFilter === 'PM_WEEKENDS' && !hasPmWeekend) return false;
          if (filters.weekendShiftFilter === 'MID_WEEKENDS' && !hasMidWeekend) return false;
        }

        // Min Full Weekends Off
        if (line.fullWeekendsOff < filters.minFullWeekendsOff) {
          return false;
        }

        // At least one full weekend off in every month of the bid
        if (filters.weekendEveryMonth && !hasWeekendOffEveryMonth(line, monthWeekends)) {
          return false;
        }

        // Min Total Days Off
        if (line.totalDaysOff < filters.minTotalDaysOff) {
          return false;
        }

        // Min Total Hours Worked
        if (line.totalHoursWorked < filters.minTotalHoursWorked) {
          return false;
        }

        // Max MID Shifts
        if (filters.requireZeroMID) {
          if (line.totalMIDShifts > 0) return false;
        } else if (line.totalMIDShifts > filters.maxMIDShifts) {
          return false;
        }

        return true;
      })
      .sort((a, b) => {
        // Pinned lines always stay on top
        if (a.isPinned && !b.isPinned) return -1;
        if (!a.isPinned && b.isPinned) return 1;

        switch (filters.sortBy) {
          case 'diffDesc':
            return b.totalShiftDifferential - a.totalShiftDifferential;
          case 'hoursDesc':
            return b.totalHoursWorked - a.totalHoursWorked;
          case 'hoursAsc':
            return a.totalHoursWorked - b.totalHoursWorked;
          case 'fullWeekendsDesc':
            return b.fullWeekendsOff - a.fullWeekendsOff;
          case 'totalOffDesc':
            return b.totalDaysOff - a.totalDaysOff;
          case 'midAsc':
            return a.totalMIDShifts - b.totalMIDShifts;
          case 'amDesc':
            return b.totalAMShifts - a.totalAMShifts;
          case 'pmDesc':
            return b.totalPMShifts - a.totalPMShifts;
          case 'midDesc':
            return b.totalMIDShifts - a.totalMIDShifts;
          case 'lineAsc':
          default:
            return a.lineIndex - b.lineIndex;
        }
      });
  }, [dataset, currentLinesWithUpdatedRates, filters, monthWeekends]);

  const handleTogglePin = (lineId: string) => {
    setPinnedLineIds((prev) => {
      const next = new Set(prev);
      if (next.has(lineId)) {
        next.delete(lineId);
      } else {
        next.add(lineId);
      }
      return next;
    });
  };

  const handleSelectSheet = (sheetName: string) => {
    if (!dataset || !dataset.availableSheets) return;
    const targetSheet = dataset.availableSheets.find((s) => s.sheetName === sheetName);
    if (!targetSheet) return;

    setDataset((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        activeSheetName: targetSheet.sheetName,
        dateColumns: targetSheet.dateColumns,
        lines: targetSheet.lines,
        originalHeaders: targetSheet.originalHeaders,
        totalLinesCount: targetSheet.totalLinesCount
      };
    });

    // Reset filters to bounds of the newly selected sheet
    const maxMidInSheet = Math.max(...targetSheet.lines.map((l) => l.totalMIDShifts), 20);
    setFilters((prev) => ({
      ...prev,
      workGroupFilter: 'ALL',
      minFullWeekendsOff: 0,
      weekendEveryMonth: false,
      minTotalDaysOff: 0,
      maxMIDShifts: maxMidInSheet,
      searchQuery: ''
    }));
  };

  const handleDatasetLoaded = (newDataset: ScheduleDataset) => {
    setDataset(newDataset);
    const maxMidInFile = Math.max(...newDataset.lines.map((l) => l.totalMIDShifts), 20);
    setFilters((prev) => ({
      ...prev,
      workGroupFilter: 'ALL',
      maxMIDShifts: maxMidInFile
    }));
  };

  const handleReset = () => {
    setDataset(null);
    setPinnedLineIds(new Set());
    setFiltersOpen(false);
    setMode('compare');
    setFilters(defaultFilters(50));
  };

  const resetFilters = () => setFilters(defaultFilters(maxPossibleMID));

  const activeChips = useMemo(
    () => getActiveFilterChips(filters, maxPossibleMID),
    [filters, maxPossibleMID]
  );

  // Close the filter drawer with Escape and lock page scroll while it is open
  useEffect(() => {
    if (!filtersOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setFiltersOpen(false);
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [filtersOpen]);

  const sidebarProps = dataset
    ? {
        dataset,
        rates,
        onRatesChange: setRates,
        filters,
        onFiltersChange: setFilters,
        maxPossibleWeekends,
        maxPossibleDaysOff,
        maxPossibleMID,
        maxPossibleHours,
        filteredCount: filteredLines.length,
        totalCount: dataset.lines.length
      }
    : null;

  return (
    <div className="app-shell min-h-dvh lg:h-dvh flex flex-col font-sans">
      <Header
        dataset={dataset}
        filteredLines={filteredLines}
        weekendsOnly={filters.weekendsOnly}
        onReset={handleReset}
        onShowDisclaimer={() => setShowDisclaimer(true)}
      />

      {!dataset || !sidebarProps ? (
        <main className="flex-1 overflow-y-auto">
          <FileUploader onDatasetLoaded={handleDatasetLoaded} rates={rates} />
          <Footer onShowDisclaimer={() => setShowDisclaimer(true)} />
        </main>
      ) : (
        <>
          {/* Bid dates (from the "Bidding Dates" sheet) and work-group tabs */}
          <div className="shrink-0">
            {dataset.biddingMilestones && <MilestonesBanner milestones={dataset.biddingMilestones} />}
            <div className="px-3 sm:px-6 pt-4 flex flex-col md:flex-row md:items-center gap-3">
              <div role="tablist" aria-label="View" className="flex p-1 rounded-2xl bg-swa-blue-dark/90 shadow-[var(--shadow-2)] shrink-0 self-start">
                {([
                  { id: 'compare', label: 'Compare lines', icon: <BarChart3 className="w-4 h-4" /> },
                  { id: 'proposed', label: 'Proposed bid', icon: <PencilLine className="w-4 h-4" /> }
                ] as const).map((m) => (
                  <button
                    key={m.id}
                    role="tab"
                    aria-selected={mode === m.id}
                    onClick={() => setMode(m.id)}
                    className={`flex items-center gap-2 rounded-xl px-4 py-1.5 text-[13px] font-bold transition-all ${
                      mode === m.id ? 'bg-swa-yellow text-swa-blue-dark shadow-sm' : 'text-white/80 hover:text-white'
                    }`}
                  >
                    {m.icon}
                    {m.label}
                  </button>
                ))}
              </div>
              <div className="min-w-0 flex-1">
                <SheetTabBar
                  availableSheets={dataset.availableSheets}
                  activeSheetName={dataset.activeSheetName}
                  onSelectSheet={handleSelectSheet}
                />
              </div>
            </div>
          </div>

          {mode === 'proposed' ? (
            <div className="flex-1 min-h-0 flex flex-col px-3 sm:px-6 py-4 lg:overflow-y-auto">
              <ProposedBid
                key={`${dataset.fileName}::${dataset.activeSheetName}`}
                dataset={dataset}
                rates={rates}
              />
            </div>
          ) : (

          <div className="flex-1 min-h-0 flex gap-4 px-3 sm:px-6 py-4">
            {/* Filters: sidebar on large screens */}
            <aside className="hidden lg:block w-[310px] shrink-0 surface-3d rounded-2xl overflow-y-auto">
              <Sidebar {...sidebarProps} />
            </aside>

            <main className="flex-1 min-w-0 flex flex-col">
              <ScheduleGrid
                dataset={dataset}
                lines={filteredLines}
                filters={filters}
                onFiltersChange={setFilters}
                onTogglePinLine={handleTogglePin}
                activeChips={activeChips}
                onResetFilters={resetFilters}
                onOpenFilters={() => setFiltersOpen(true)}
              />
            </main>
          </div>
          )}

          {/* Filters: slide-out drawer on phones and tablets */}
          {filtersOpen && mode === 'compare' && (
            <div className="lg:hidden fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Filters">
              <div
                className="overlay-in absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]"
                onClick={() => setFiltersOpen(false)}
              />
              <div className="drawer-in absolute inset-y-0 left-0 w-[min(360px,92vw)] bg-[#f8f9fd] shadow-2xl flex flex-col">
                <div className="h-1 shrink-0" style={{ background: 'var(--brand-stripe)' }} />
                <div className="flex-1 overflow-y-auto">
                  <Sidebar {...sidebarProps} onClose={() => setFiltersOpen(false)} />
                </div>
                <div className="shrink-0 p-3 border-t border-slate-200 bg-white">
                  <button
                    onClick={() => setFiltersOpen(false)}
                    className="btn-3d w-full rounded-xl bg-swa-blue text-white py-2.5 text-[14px] font-bold"
                  >
                    Show {filteredLines.length} line{filteredLines.length === 1 ? '' : 's'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {showDisclaimer && <DisclaimerModal onClose={() => setShowDisclaimer(false)} />}
    </div>
  );
}
