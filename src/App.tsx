/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { ScheduleDataset, DifferentialRates, FilterState, ScheduleLine } from './types/schedule';
import { Header } from './components/Header';
import { SheetTabBar } from './components/SheetTabBar';
import { MilestonesBanner } from './components/MilestonesBanner';
import { FileUploader } from './components/FileUploader';
import { Sidebar } from './components/Sidebar';
import { ScheduleGrid } from './components/ScheduleGrid';
import { calculateLineMetrics } from './utils/shiftParser';

export default function App() {
  const [dataset, setDataset] = useState<ScheduleDataset | null>(null);

  // Dynamic Differential Rates (Sidebar settings panel)
  const [rates, setRates] = useState<DifferentialRates>({
    associateRate: 20,
    schedulerRate: 40,
    seniorRate: 50,
    supervisorRate: 60,
    defaultRate: 20
  });

  // Bid Filtering State
  const [filters, setFilters] = useState<FilterState>({
    searchQuery: '',
    roleFilter: 'ALL',
    workGroupFilter: 'ALL',
    shiftTypeFilter: 'ALL',
    weekendShiftFilter: 'ALL',
    weekendsOnly: false,
    minFullWeekendsOff: 0,
    minTotalDaysOff: 0,
    minTotalHoursWorked: 0,
    maxMIDShifts: 50,
    requireZeroMID: false,
    minDifferential: 0,
    sortBy: 'lineAsc'
  });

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
          case 'lineAsc':
          default:
            return a.lineIndex - b.lineIndex;
        }
      });
  }, [dataset, currentLinesWithUpdatedRates, filters]);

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
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      <Header
        dataset={dataset}
        filteredLines={filteredLines}
        weekendsOnly={filters.weekendsOnly}
        onReset={handleReset}
      />

      {/* Bidding Deadlines & Milestones (extracted from Bidding Dates sheet) */}
      {dataset?.biddingMilestones && (
        <MilestonesBanner milestones={dataset.biddingMilestones} />
      )}

      {/* Multi-Tab Workbook Switcher Bar */}
      {dataset && (
        <SheetTabBar
          availableSheets={dataset.availableSheets}
          activeSheetName={dataset.activeSheetName}
          onSelectSheet={handleSelectSheet}
        />
      )}

      {!dataset ? (
        <main className="flex-1 flex items-center justify-center p-4">
          <FileUploader onDatasetLoaded={handleDatasetLoaded} rates={rates} />
        </main>
      ) : (
        <div className="flex-1 flex min-h-0">
          {/* Left Control Sidebar */}
          <Sidebar
            dataset={dataset}
            rates={rates}
            onRatesChange={setRates}
            filters={filters}
            onFiltersChange={setFilters}
            maxPossibleWeekends={maxPossibleWeekends}
            maxPossibleDaysOff={maxPossibleDaysOff}
            maxPossibleMID={maxPossibleMID}
            maxPossibleHours={maxPossibleHours}
            filteredCount={filteredLines.length}
            totalCount={dataset.lines.length}
          />

          {/* Main Content Area: Pure Schedule Matrix */}
          <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
            <ScheduleGrid
              dataset={dataset}
              lines={filteredLines}
              filters={filters}
              onFiltersChange={setFilters}
              onTogglePinLine={handleTogglePin}
            />
          </main>
        </div>
      )}
    </div>
  );
}
