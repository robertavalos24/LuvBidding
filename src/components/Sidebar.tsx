/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { SlidersHorizontal, DollarSign, Filter, Search, RotateCcw, Moon, Sun, Sunrise, Coffee, Calendar, CalendarDays, Sunset } from 'lucide-react';
import { FilterState, DifferentialRates, ScheduleDataset, ShiftTypeFilter, WeekendShiftFilter } from '../types/schedule';

interface SidebarProps {
  dataset: ScheduleDataset;
  rates: DifferentialRates;
  onRatesChange: (newRates: DifferentialRates) => void;
  filters: FilterState;
  onFiltersChange: (newFilters: FilterState) => void;
  maxPossibleWeekends: number;
  maxPossibleDaysOff: number;
  maxPossibleMID: number;
  maxPossibleHours: number;
  filteredCount: number;
  totalCount: number;
}

export const Sidebar: React.FC<SidebarProps> = ({
  dataset,
  rates,
  onRatesChange,
  filters,
  onFiltersChange,
  maxPossibleWeekends,
  maxPossibleDaysOff,
  maxPossibleMID,
  maxPossibleHours,
  filteredCount,
  totalCount
}) => {
  const handleResetFilters = () => {
    onFiltersChange({
      searchQuery: '',
      roleFilter: 'ALL',
      workGroupFilter: 'ALL',
      shiftTypeFilter: 'ALL',
      weekendShiftFilter: 'ALL',
      weekendsOnly: false,
      minFullWeekendsOff: 0,
      minTotalDaysOff: 0,
      minTotalHoursWorked: 0,
      maxMIDShifts: maxPossibleMID,
      requireZeroMID: false,
      minDifferential: 0,
      sortBy: 'lineAsc'
    });
  };

  const availableWorkGroups = React.useMemo(() => {
    if (!dataset || !dataset.lines) return [];
    const groups = new Set<string>();
    dataset.lines.forEach((l) => {
      if (l.workGroup) groups.add(l.workGroup);
      else if (l.skill) groups.add(l.skill);
    });
    return Array.from(groups).filter(Boolean).sort();
  }, [dataset]);

  const handleResetRates = () => {
    onRatesChange({
      associateRate: 20,
      schedulerRate: 40,
      seniorRate: 50,
      supervisorRate: 60,
      defaultRate: 20
    });
  };

  return (
    <aside className="w-80 shrink-0 bg-white border-r border-slate-200 h-[calc(100vh-57px)] sticky top-[57px] overflow-y-auto p-5 flex flex-col gap-5">
      {/* Filter Status Badge */}
      <div className="flex items-center justify-between pb-3 border-b border-slate-200">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
          <Filter className="w-4 h-4 text-sky-700" />
          <span>Bid Line Filters</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-mono text-slate-500 font-tabular">
            {filteredCount}/{totalCount}
          </span>
          <button
            onClick={handleResetFilters}
            className="text-[11px] font-medium text-slate-500 hover:text-slate-800 hover:underline flex items-center gap-1 cursor-pointer"
            title="Reset all filters"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Weekend (Sat & Sun) Date View Toggle Card */}
      <div className="p-3 bg-sky-50/80 border border-sky-200 rounded-xl">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-xs font-semibold text-sky-950 flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-sky-700" />
            <span>Only Show Weekends</span>
          </span>
          <button
            type="button"
            onClick={() => onFiltersChange({ ...filters, weekendsOnly: !filters.weekendsOnly })}
            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
              filters.weekendsOnly ? 'bg-sky-600' : 'bg-slate-300'
            }`}
            title="Toggle between showing all dates and showing only Saturdays & Sundays"
          >
            <span
              className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                filters.weekendsOnly ? 'translate-x-4' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
        <p className="text-[11px] text-sky-900/80 leading-tight">
          {filters.weekendsOnly
            ? 'Active: Showing Saturday & Sunday columns only.'
            : 'Displaying all days of the week (Monday - Sunday).'}
        </p>
      </div>

      {/* Shift Type Filter */}
      <div>
        <label className="block text-xs font-medium text-slate-700 mb-1.5 flex items-center justify-between">
          <span>Shift Type Filter</span>
          {filters.shiftTypeFilter !== 'ALL' && (
            <span className="text-[10px] text-sky-700 font-semibold">Active</span>
          )}
        </label>
        <select
          value={filters.shiftTypeFilter}
          onChange={(e) =>
            onFiltersChange({
              ...filters,
              shiftTypeFilter: e.target.value as ShiftTypeFilter
            })
          }
          className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-1 focus:ring-sky-500 cursor-pointer font-medium"
        >
          <option value="ALL">All Shift Types (AM, PM, MID)</option>
          <option value="AM">Includes Morning (AM) Shifts</option>
          <option value="PM">Includes Afternoon (PM) Shifts</option>
          <option value="MID">Includes Overnight (MID) Shifts</option>
          <option value="AM_ONLY">Pure Morning Only (No PM / MID)</option>
          <option value="PM_ONLY">Pure Afternoon Only (No AM / MID)</option>
          <option value="MID_ONLY">Pure Overnight Only (No AM / PM)</option>
          <option value="NO_MID">No Overnight Shifts (Day Shifts Only)</option>
        </select>
      </div>

      {/* Weekend Shift Filter (Saturday & Sunday Assignments) */}
      <div>
        <label className="block text-xs font-medium text-slate-700 mb-1.5 flex items-center justify-between">
          <span>Weekend Shifts (Sat/Sun)</span>
          {filters.weekendShiftFilter !== 'ALL' && (
            <span className="text-[10px] text-sky-700 font-semibold">Active</span>
          )}
        </label>
        <select
          value={filters.weekendShiftFilter}
          onChange={(e) =>
            onFiltersChange({
              ...filters,
              weekendShiftFilter: e.target.value as WeekendShiftFilter
            })
          }
          className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-1 focus:ring-sky-500 cursor-pointer font-medium"
        >
          <option value="ALL">All Weekend Schedules</option>
          <option value="OFF_WEEKENDS">Off on Weekends (Sat & Sun Both Off)</option>
          <option value="WORKS_WEEKENDS">Works on Weekends (Sat or Sun)</option>
          <option value="AM_WEEKENDS">Works AM on Weekends</option>
          <option value="PM_WEEKENDS">Works PM on Weekends</option>
          <option value="MID_WEEKENDS">Works MID on Weekends</option>
        </select>
      </div>

      {/* Search Input */}
      <div>
        <label className="block text-xs font-medium text-slate-700 mb-1.5">
          Search Bid Line / Role
        </label>
        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="e.g. M1, Line 005, Senior..."
            value={filters.searchQuery}
            onChange={(e) => onFiltersChange({ ...filters, searchQuery: e.target.value })}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-sky-500 focus:bg-white text-slate-900"
          />
        </div>
      </div>

      {/* Role Filter */}
      <div>
        <label className="block text-xs font-medium text-slate-700 mb-1.5">
          Role Filter
        </label>
        <select
          value={filters.roleFilter}
          onChange={(e) => onFiltersChange({ ...filters, roleFilter: e.target.value })}
          className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-1 focus:ring-sky-500 cursor-pointer"
        >
          <option value="ALL">All Roles ({totalCount})</option>
          <option value="Associate">Associate Only</option>
          <option value="Scheduler">Scheduler / Floor Only</option>
          <option value="Senior">Senior Scheduler Only</option>
          <option value="Supervisor">Supervisor Only</option>
        </select>
      </div>

      {/* Work Group Filter (Displayed when multiple work groups exist in the dataset) */}
      {availableWorkGroups.length > 1 && (
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5 flex items-center justify-between">
            <span>Work Group Filter</span>
            {filters.workGroupFilter !== 'ALL' && (
              <span className="text-[10px] text-sky-700 font-semibold">Active</span>
            )}
          </label>
          <select
            value={filters.workGroupFilter}
            onChange={(e) => onFiltersChange({ ...filters, workGroupFilter: e.target.value })}
            className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-1 focus:ring-sky-500 cursor-pointer font-medium"
          >
            <option value="ALL">All Work Groups ({totalCount})</option>
            {availableWorkGroups.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Sliders */}
      <div className="space-y-4">
        {/* Min Full Weekends Off */}
        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="font-medium text-slate-700" title="Both Saturday AND Sunday are consecutive days off in the same weekend pair">
              Min Full Weekends Off
            </span>
            <span className="font-mono font-semibold text-sky-800 font-tabular">
              ≥ {filters.minFullWeekendsOff}
            </span>
          </div>
          <div className="text-[10px] text-slate-400 mb-1">
            Sat & Sun both OFF together
          </div>
          <input
            type="range"
            min={0}
            max={Math.max(1, maxPossibleWeekends)}
            value={filters.minFullWeekendsOff}
            onChange={(e) =>
              onFiltersChange({ ...filters, minFullWeekendsOff: parseInt(e.target.value, 10) })
            }
            className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-sky-700"
          />
          <div className="flex justify-between text-[10px] text-slate-400 font-mono font-tabular mt-0.5">
            <span>0</span>
            <span>{maxPossibleWeekends} max</span>
          </div>
        </div>

        {/* Min Total Days Off */}
        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="font-medium text-slate-700" title="Total regular days off (weekdays + weekends)">
              Min Total Days Off
            </span>
            <span className="font-mono font-semibold text-emerald-800 font-tabular">
              ≥ {filters.minTotalDaysOff}
            </span>
          </div>
          <div className="text-[10px] text-slate-400 mb-1">
            All days off across the schedule
          </div>
          <input
            type="range"
            min={0}
            max={Math.max(1, maxPossibleDaysOff)}
            value={filters.minTotalDaysOff}
            onChange={(e) =>
              onFiltersChange({ ...filters, minTotalDaysOff: parseInt(e.target.value, 10) })
            }
            className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-emerald-700"
          />
          <div className="flex justify-between text-[10px] text-slate-400 font-mono font-tabular mt-0.5">
            <span>0</span>
            <span>{maxPossibleDaysOff} max</span>
          </div>
        </div>

        {/* Max MID Shifts (with 0 MID quick toggle) */}
        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="font-medium text-slate-700">Max MID (Night) Shifts</span>
            <span className="font-mono font-semibold text-indigo-900 font-tabular">
              {filters.requireZeroMID ? '0 (No Nights)' : `≤ ${filters.maxMIDShifts}`}
            </span>
          </div>
          
          <div className="mb-2">
            <label className="flex items-center gap-2 cursor-pointer text-xs text-indigo-950 font-medium">
              <input
                type="checkbox"
                checked={filters.requireZeroMID}
                onChange={(e) =>
                  onFiltersChange({ ...filters, requireZeroMID: e.target.checked })
                }
                className="rounded border-slate-300 text-indigo-900 focus:ring-indigo-800 cursor-pointer"
              />
              <Moon className="w-3.5 h-3.5 text-indigo-700" />
              <span>Show lines with 0 MID shifts only</span>
            </label>
          </div>

          {!filters.requireZeroMID && (
            <>
              <input
                type="range"
                min={0}
                max={Math.max(1, maxPossibleMID)}
                value={filters.maxMIDShifts}
                onChange={(e) =>
                  onFiltersChange({ ...filters, maxMIDShifts: parseInt(e.target.value, 10) })
                }
                className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-900"
              />
              <div className="flex justify-between text-[10px] text-slate-400 font-mono font-tabular mt-0.5">
                <span>0</span>
                <span>{maxPossibleMID} max</span>
              </div>
            </>
          )}
        </div>

        {/* Min Total Hours Worked */}
        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="font-medium text-slate-700">Min Total Hours Worked</span>
            <span className="font-mono font-semibold text-slate-900 font-tabular">
              ≥ {filters.minTotalHoursWorked} hrs
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={Math.max(1, maxPossibleHours)}
            step={8}
            value={filters.minTotalHoursWorked}
            onChange={(e) =>
              onFiltersChange({ ...filters, minTotalHoursWorked: parseInt(e.target.value, 10) })
            }
            className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-slate-800"
          />
          <div className="flex justify-between text-[10px] text-slate-400 font-mono font-tabular mt-0.5">
            <span>0</span>
            <span>{maxPossibleHours} max hrs</span>
          </div>
        </div>

        {/* Sort By */}
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            Sort Bid Lines By
          </label>
          <select
            value={filters.sortBy}
            onChange={(e) =>
              onFiltersChange({ ...filters, sortBy: e.target.value as FilterState['sortBy'] })
            }
            className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-1 focus:ring-sky-500 cursor-pointer"
          >
            <option value="lineAsc">Line Number (Ascending)</option>
            <option value="diffDesc">Highest Differential Pay ($)</option>
            <option value="hoursDesc">Most Total Hours Worked</option>
            <option value="hoursAsc">Fewest Total Hours Worked</option>
            <option value="fullWeekendsDesc">Most Full Weekends Off</option>
            <option value="totalOffDesc">Most Total Days Off</option>
            <option value="midAsc">Fewest MID (Night) Shifts</option>
            <option value="amDesc">Most AM Shifts</option>
            <option value="pmDesc">Most PM Shifts</option>
          </select>
        </div>
      </div>

      {/* Differential Settings Panel */}
      <div className="pt-4 border-t border-slate-200 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
            <DollarSign className="w-4 h-4 text-emerald-600" />
            <span>Shift Differential Settings</span>
          </div>
          <button
            onClick={handleResetRates}
            className="text-[10px] text-slate-400 hover:text-slate-700 underline"
            title="Reset to default ($20 / $40)"
          >
            Default
          </button>
        </div>
        <p className="text-[11px] text-slate-500 leading-normal">
          Extra pay applied per midnight (MID) shift worked based on role rate. Adjust rates to dynamically update the Midnight Shift Differential column.
        </p>

        <div className="grid grid-cols-2 gap-2.5">
          {/* Associate Rate */}
          <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Associate Extra
            </label>
            <div className="flex items-center">
              <span className="text-xs text-slate-400 font-mono mr-1">$</span>
              <input
                type="number"
                min={0}
                step={5}
                value={rates.associateRate}
                onChange={(e) =>
                  onRatesChange({
                    ...rates,
                    associateRate: Math.max(0, parseFloat(e.target.value) || 0)
                  })
                }
                className="w-full text-xs font-mono font-semibold text-slate-900 bg-white border border-slate-200 rounded px-1.5 py-1 focus:outline-none focus:ring-1 focus:ring-sky-500 font-tabular"
              />
            </div>
            <span className="text-[10px] text-slate-400 mt-1 block font-mono">/ MID shift</span>
          </div>

          {/* Scheduler / Floor Rate */}
          <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Scheduler Extra
            </label>
            <div className="flex items-center">
              <span className="text-xs text-slate-400 font-mono mr-1">$</span>
              <input
                type="number"
                min={0}
                step={5}
                value={rates.schedulerRate}
                onChange={(e) =>
                  onRatesChange({
                    ...rates,
                    schedulerRate: Math.max(0, parseFloat(e.target.value) || 0)
                  })
                }
                className="w-full text-xs font-mono font-semibold text-slate-900 bg-white border border-slate-200 rounded px-1.5 py-1 focus:outline-none focus:ring-1 focus:ring-sky-500 font-tabular"
              />
            </div>
            <span className="text-[10px] text-slate-400 mt-1 block font-mono">/ MID shift</span>
          </div>

          {/* Senior Scheduler Rate */}
          <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Senior Extra
            </label>
            <div className="flex items-center">
              <span className="text-xs text-slate-400 font-mono mr-1">$</span>
              <input
                type="number"
                min={0}
                step={5}
                value={rates.seniorRate}
                onChange={(e) =>
                  onRatesChange({
                    ...rates,
                    seniorRate: Math.max(0, parseFloat(e.target.value) || 0)
                  })
                }
                className="w-full text-xs font-mono font-semibold text-slate-900 bg-white border border-slate-200 rounded px-1.5 py-1 focus:outline-none focus:ring-1 focus:ring-sky-500 font-tabular"
              />
            </div>
            <span className="text-[10px] text-slate-400 mt-1 block font-mono">/ MID shift</span>
          </div>

          {/* Supervisor Rate */}
          <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Supervisor (Sup)
            </label>
            <div className="flex items-center">
              <span className="text-xs text-slate-400 font-mono mr-1">$</span>
              <input
                type="number"
                min={0}
                step={5}
                value={rates.supervisorRate}
                onChange={(e) =>
                  onRatesChange({
                    ...rates,
                    supervisorRate: Math.max(0, parseFloat(e.target.value) || 0)
                  })
                }
                className="w-full text-xs font-mono font-semibold text-slate-900 bg-white border border-slate-200 rounded px-1.5 py-1 focus:outline-none focus:ring-1 focus:ring-sky-500 font-tabular"
              />
            </div>
            <span className="text-[10px] text-slate-400 mt-1 block font-mono">/ MID shift</span>
          </div>
        </div>
      </div>

      {/* Visual Shift Categorization Legend */}
      <div className="pt-4 border-t border-slate-200 space-y-2 mt-auto">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-900">Shift Categorization</span>
          <span className="text-[10px] text-slate-500 font-medium">Sups start 1 hr early</span>
        </div>
        
        <div className="space-y-1.5 text-xs">
          <div className="flex items-center justify-between p-1.5 rounded-md bg-amber-100/90 border border-amber-200/80 text-amber-950">
            <div className="flex items-center gap-1.5 font-medium">
              <Sunrise className="w-3.5 h-3.5 text-amber-800" />
              <span>AM Shift</span>
            </div>
            <div className="text-right">
              <span className="font-mono text-[11px] font-tabular text-amber-900">0600 - 1400</span>
              <span className="block text-[9px] text-amber-800 font-mono">Sup: 0500 - 1300</span>
            </div>
          </div>

          <div className="flex items-center justify-between p-1.5 rounded-md bg-orange-100/90 border border-orange-200/80 text-orange-950">
            <div className="flex items-center gap-1.5 font-medium">
              <Sun className="w-3.5 h-3.5 text-orange-800" />
              <span>PM Shift</span>
            </div>
            <div className="text-right">
              <span className="font-mono text-[11px] font-tabular text-orange-900">1400 - 2200</span>
              <span className="block text-[9px] text-orange-800 font-mono">Sup: 1300 - 2100</span>
            </div>
          </div>

          <div className="flex items-center justify-between p-1.5 rounded-md bg-indigo-950 border border-indigo-900 text-white shadow-xs">
            <div className="flex items-center gap-1.5 font-medium">
              <Moon className="w-3.5 h-3.5 text-indigo-300" />
              <span>MID Shift</span>
            </div>
            <div className="text-right">
              <span className="font-mono text-[11px] font-tabular text-indigo-200">2200 - 0600</span>
              <span className="block text-[9px] text-indigo-300 font-mono">Sup: 2100 - 0500</span>
            </div>
          </div>

          <div className="flex items-center justify-between p-1.5 rounded-md bg-emerald-50/70 border border-emerald-100/60 text-emerald-800">
            <div className="flex items-center gap-1.5 font-medium">
              <Coffee className="w-3.5 h-3.5 text-emerald-600" />
              <span>OFF / No Shift</span>
            </div>
            <span className="font-mono text-[11px] font-tabular text-emerald-700">Rest Day</span>
          </div>
        </div>
      </div>
    </aside>
  );
};
