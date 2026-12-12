import React, { useState } from 'react';
import { Star, ArrowUpDown, ChevronDown, Check, Info, Calendar, Filter, Sun, Sunrise, Sunset, Moon, Sparkles } from 'lucide-react';
import { ScheduleDataset, ScheduleLine, DateColumnInfo, FilterState, ShiftTypeFilter, WeekendShiftFilter } from '../types/schedule';
import { getShiftStyles } from '../utils/shiftParser';

interface ScheduleGridProps {
  dataset: ScheduleDataset;
  lines: ScheduleLine[];
  filters: FilterState;
  onFiltersChange: (newFilters: FilterState) => void;
  onTogglePinLine: (lineId: string) => void;
}

export const ScheduleGrid: React.FC<ScheduleGridProps> = ({
  dataset,
  lines,
  filters,
  onFiltersChange,
  onTogglePinLine
}) => {
  const [selectedCell, setSelectedCell] = useState<{
    line: ScheduleLine;
    col: DateColumnInfo;
  } | null>(null);

  // Filter columns to only weekends (Sat & Sun) if toggled
  const displayDateColumns = filters.weekendsOnly
    ? dataset.dateColumns.filter((col) => col.isWeekend)
    : dataset.dateColumns;

  const weekendDatesCount = dataset.dateColumns.filter((col) => col.isWeekend).length;

  // Compute column averages for KPI row
  const avgFullWeekends = lines.length
    ? (lines.reduce((acc, l) => acc + l.fullWeekendsOff, 0) / lines.length).toFixed(1)
    : '0';
  const avgDaysOff = lines.length
    ? (lines.reduce((acc, l) => acc + l.totalDaysOff, 0) / lines.length).toFixed(1)
    : '0';
  const avgHours = lines.length
    ? (lines.reduce((acc, l) => acc + l.totalHoursWorked, 0) / lines.length).toFixed(1)
    : '0';
  const avgDiff = lines.length
    ? Math.round(lines.reduce((acc, l) => acc + l.totalShiftDifferential, 0) / lines.length)
    : 0;

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-slate-50 overflow-hidden">
      {/* KPI Summary Bar */}
      <div className="bg-white border-b border-slate-200 px-6 py-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          <div>
            <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
              Showing Bids
            </div>
            <div className="text-base font-bold text-slate-900 font-mono font-tabular">
              {lines.length}{' '}
              <span className="text-xs text-slate-400 font-normal">
                of {dataset.lines.length} lines
              </span>
            </div>
          </div>

          <div className="h-7 w-px bg-slate-200" />

          <div>
            <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
              Avg Full Weekends Off
            </div>
            <div className="text-base font-bold text-sky-800 font-mono font-tabular">
              {avgFullWeekends}{' '}
              <span className="text-xs text-slate-400 font-normal">weekends</span>
            </div>
          </div>

          <div className="h-7 w-px bg-slate-200" />

          <div>
            <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
              Avg Days Off
            </div>
            <div className="text-base font-bold text-emerald-800 font-mono font-tabular">
              {avgDaysOff}{' '}
              <span className="text-xs text-slate-400 font-normal">days</span>
            </div>
          </div>

          <div className="h-7 w-px bg-slate-200" />

          <div>
            <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
              Avg Hours Worked
            </div>
            <div className="text-base font-bold text-indigo-900 font-mono font-tabular">
              {avgHours}{' '}
              <span className="text-xs text-slate-400 font-normal">hrs</span>
            </div>
          </div>

          <div className="h-7 w-px bg-slate-200" />

          <div>
            <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
              Avg Shift Differential
            </div>
            <div className="text-base font-bold text-emerald-700 font-mono font-tabular">
              ${avgDiff.toLocaleString()}
            </div>
          </div>
        </div>

        {/* Selected Cell Inspector Popover */}
        {selectedCell && (
          <div className="flex items-center gap-3 px-3 py-1.5 bg-sky-50 border border-sky-200 rounded-lg text-xs animate-in fade-in duration-150">
            <Info className="w-3.5 h-3.5 text-sky-700" />
            <span className="font-semibold text-slate-800">
              {selectedCell.line.lineNumber} · {selectedCell.line.role}
            </span>
            <span className="text-slate-400">·</span>
            <span className="font-medium text-slate-700">
              {selectedCell.col.displayDate} ({selectedCell.col.dayOfWeek})
            </span>
            <span className="text-slate-400">·</span>
            <span className="font-mono font-semibold px-1.5 py-0.5 rounded bg-white border border-sky-300">
              {selectedCell.line.shiftsByDate[selectedCell.col.dateKey]?.raw || 'OFF'} (
              {selectedCell.line.shiftsByDate[selectedCell.col.dateKey]?.type}
              {selectedCell.line.shiftsByDate[selectedCell.col.dateKey]?.durationHours
                ? ` · ${selectedCell.line.shiftsByDate[selectedCell.col.dateKey]?.durationHours}h`
                : ''}
              {selectedCell.line.shiftsByDate[selectedCell.col.dateKey]?.isMeeting ? ' · Mtg' : ''}
              {selectedCell.line.shiftsByDate[selectedCell.col.dateKey]?.isOffice ? ' · Office' : ''})
            </span>
            <button
              onClick={() => setSelectedCell(null)}
              className="text-slate-400 hover:text-slate-700 ml-1 text-xs cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}
      </div>

      {/* Roster View & Filter Toolbar: Weekend Toggle + Shift Types Filter */}
      <div className="bg-slate-100/95 border-b border-slate-200 px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
        {/* Left Side: Weekend Only Toggle & Date Scope Info */}
        <div className="flex items-center gap-3">
          {/* Prominent Weekend (Sat & Sun) Toggle Button */}
          <button
            onClick={() => onFiltersChange({ ...filters, weekendsOnly: !filters.weekendsOnly })}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-2 border shadow-xs cursor-pointer ${
              filters.weekendsOnly
                ? 'bg-sky-600 hover:bg-sky-700 text-white border-sky-700 ring-2 ring-sky-300 font-bold'
                : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300 hover:text-slate-900'
            }`}
            title={
              filters.weekendsOnly
                ? 'Click to show all days (Monday - Sunday)'
                : 'Click to only display Saturdays and Sundays in schedule'
            }
          >
            <Calendar className={`w-3.5 h-3.5 ${filters.weekendsOnly ? 'text-white' : 'text-sky-700'}`} />
            <span>Only Show Weekends (Sat & Sun)</span>
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono font-bold ${
                filters.weekendsOnly
                  ? 'bg-sky-800 text-sky-100'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {filters.weekendsOnly ? `ON (${weekendDatesCount} dates)` : 'OFF'}
            </span>
          </button>

          <div className="h-5 w-px bg-slate-300 hidden sm:block" />

          {/* Quick Info Badge */}
          <span className="text-[11px] text-slate-500 font-medium hidden sm:inline-flex items-center gap-1">
            <span>Displaying:</span>
            <span className="font-semibold text-slate-800">
              {filters.weekendsOnly
                ? `${displayDateColumns.length} Weekend Columns (Saturday & Sunday)`
                : `All ${displayDateColumns.length} Days (Mon - Sun)`}
            </span>
          </span>
        </div>

        {/* Right Side: Shift Type Filter Chips & Weekend Shift Select */}
        <div className="flex items-center gap-3">
          {/* Shift Type Filter Quick Chips */}
          <div className="flex items-center gap-1">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mr-1 hidden md:inline">
              Shift Types:
            </span>

            <div className="inline-flex items-center p-0.5 bg-slate-200/80 rounded-lg border border-slate-300/70 text-xs">
              <button
                onClick={() => onFiltersChange({ ...filters, shiftTypeFilter: 'ALL' })}
                className={`px-2 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  filters.shiftTypeFilter === 'ALL'
                    ? 'bg-white text-slate-900 font-bold shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Show all shifts"
              >
                All
              </button>
              <button
                onClick={() => onFiltersChange({ ...filters, shiftTypeFilter: 'AM' })}
                className={`px-2 py-1 rounded-md font-medium transition-colors cursor-pointer flex items-center gap-1 ${
                  filters.shiftTypeFilter === 'AM'
                    ? 'bg-amber-100 text-amber-950 font-bold shadow-xs border border-amber-300'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Lines containing morning AM shifts"
              >
                <Sunrise className="w-3 h-3 text-amber-600" />
                <span>AM</span>
              </button>
              <button
                onClick={() => onFiltersChange({ ...filters, shiftTypeFilter: 'PM' })}
                className={`px-2 py-1 rounded-md font-medium transition-colors cursor-pointer flex items-center gap-1 ${
                  filters.shiftTypeFilter === 'PM'
                    ? 'bg-orange-100 text-orange-950 font-bold shadow-xs border border-orange-300'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Lines containing afternoon PM shifts"
              >
                <Sunset className="w-3 h-3 text-orange-600" />
                <span>PM</span>
              </button>
              <button
                onClick={() => onFiltersChange({ ...filters, shiftTypeFilter: 'MID' })}
                className={`px-2 py-1 rounded-md font-medium transition-colors cursor-pointer flex items-center gap-1 ${
                  filters.shiftTypeFilter === 'MID'
                    ? 'bg-indigo-900 text-white font-bold shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Lines containing overnight MID shifts"
              >
                <Moon className="w-3 h-3 text-indigo-300" />
                <span>MID</span>
              </button>
              <button
                onClick={() => onFiltersChange({ ...filters, shiftTypeFilter: 'NO_MID' })}
                className={`px-2 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  filters.shiftTypeFilter === 'NO_MID'
                    ? 'bg-emerald-100 text-emerald-950 font-bold shadow-xs border border-emerald-300'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Day lines only (0 night MID shifts)"
              >
                No Nights
              </button>
            </div>
          </div>

          {/* Weekend Shift Select Dropdown */}
          <div className="flex items-center gap-1.5">
            <select
              value={filters.weekendShiftFilter}
              onChange={(e) =>
                onFiltersChange({
                  ...filters,
                  weekendShiftFilter: e.target.value as WeekendShiftFilter
                })
              }
              className={`px-2.5 py-1 text-xs border rounded-lg font-medium cursor-pointer focus:outline-none focus:ring-1 focus:ring-sky-500 ${
                filters.weekendShiftFilter !== 'ALL'
                  ? 'bg-sky-50 text-sky-950 border-sky-300 font-bold ring-1 ring-sky-200'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
              title="Filter by shift assignment on Saturdays and Sundays"
            >
              <option value="ALL">All Weekend Shifts</option>
              <option value="OFF_WEEKENDS">Off on Weekends (Sat & Sun Both Off)</option>
              <option value="WORKS_WEEKENDS">Works on Weekends (Sat or Sun)</option>
              <option value="AM_WEEKENDS">Works AM on Weekends</option>
              <option value="PM_WEEKENDS">Works PM on Weekends</option>
              <option value="MID_WEEKENDS">Works MID on Weekends</option>
            </select>
          </div>
        </div>
      </div>

      {/* Main Table Container with sticky header & left columns */}
      <div className="flex-1 overflow-auto relative">
        <table className="border-separate border-spacing-0 text-left w-full text-xs">
          {/* Header Row */}
          <thead className="sticky top-0 z-30 bg-slate-100 shadow-2xs">
            <tr className="border-b border-slate-300">
              {/* Sticky Columns */}
              <th className="sticky left-0 z-40 bg-slate-100 px-3 py-3 font-semibold text-slate-700 border-r border-b border-slate-200 w-12 text-center">
                Pin
              </th>
              <th className="sticky left-12 z-40 bg-slate-100 px-3.5 py-3 font-semibold text-slate-900 border-r border-b border-slate-200 min-w-[85px] whitespace-nowrap">
                Line #
              </th>
              <th className="sticky left-[133px] z-40 bg-slate-100 px-3.5 py-3 font-semibold text-slate-900 border-r border-b border-slate-200 min-w-[120px] whitespace-nowrap">
                Role
              </th>
              <th className="sticky left-[253px] z-40 bg-emerald-50/90 px-3 py-3 font-semibold text-emerald-950 border-r border-b border-slate-200 text-right min-w-[85px] whitespace-nowrap" title="Total empty or OFF days">
                Days Off
              </th>
              <th className="sticky left-[338px] z-40 bg-sky-50/90 px-3 py-3 font-semibold text-sky-950 border-r border-b border-slate-200 text-right min-w-[100px] whitespace-nowrap cursor-help" title="Full Weekends Off: Both Saturday AND Sunday are consecutive days off in the same weekend pair (uninterrupted weekend)">
                Full Wknds
              </th>
              <th className="sticky left-[438px] z-40 bg-slate-100 px-3 py-3 font-semibold text-slate-700 border-r border-b border-slate-200 text-right min-w-[95px] whitespace-nowrap cursor-help" title="Single Weekend Days Off (Split Weekends): Count of instances where only Saturday is OFF (and Sun worked) or only Sunday is OFF (and Sat worked)">
                Single Wknd
              </th>
              <th className="sticky left-[533px] z-40 bg-slate-100 px-3 py-3 font-semibold text-slate-700 border-r border-b border-slate-200 text-right min-w-[95px] whitespace-nowrap cursor-help" title="Total Weekend Days Off: Grand total of all Saturday and Sunday calendar days off combined = (Full Weekends × 2) + Single Weekend Days Off">
                Total Wknd
              </th>
              <th className="sticky left-[628px] z-40 bg-amber-50/90 px-2.5 py-3 font-semibold text-amber-950 border-r border-b border-slate-200 text-right min-w-[65px] whitespace-nowrap" title="0600 - 1400">
                AM
              </th>
              <th className="sticky left-[693px] z-40 bg-orange-50/90 px-2.5 py-3 font-semibold text-orange-950 border-r border-b border-slate-200 text-right min-w-[65px] whitespace-nowrap" title="1400 - 2200">
                PM
              </th>
              <th className="sticky left-[758px] z-40 bg-indigo-50/90 px-2.5 py-3 font-semibold text-indigo-950 border-r border-b border-slate-200 text-right min-w-[65px] whitespace-nowrap" title="2200 - 0600">
                MID
              </th>
              <th className="sticky left-[823px] z-40 bg-slate-100 px-3 py-3 font-semibold text-slate-800 border-r border-b border-slate-200 text-right min-w-[85px] whitespace-nowrap" title="Total hours worked across all scheduled shifts">
                Total Hours
              </th>
              <th className="sticky left-[908px] z-40 bg-emerald-100/90 px-3.5 py-3 font-semibold text-emerald-950 border-r-2 border-b border-emerald-300 text-right min-w-[110px] whitespace-nowrap shadow-md" title="Differential pay calculated exclusively from worked midnight (MID) shifts">
                MID Diff ($)
              </th>

              {/* Dynamic Date Columns */}
              {displayDateColumns.map((col) => {
                const isSat = col.isSaturday;
                const isSun = col.isSunday;
                const isWknd = isSat || isSun;

                return (
                  <th
                    key={col.dateKey}
                    className={`px-2 py-2 text-center border-r border-b border-slate-200 min-w-[70px] max-w-[80px] select-none ${
                      isWknd
                        ? isSat
                          ? 'bg-sky-100/90 text-sky-950 font-bold border-l-2 border-l-sky-300'
                          : 'bg-indigo-100/90 text-indigo-950 font-bold'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    <div className="flex flex-col items-center">
                      <span className={`text-[10px] uppercase tracking-wider ${isWknd ? 'font-black' : 'font-medium text-slate-500'}`}>
                        {col.dayOfWeek}
                      </span>
                      <span className="font-mono text-[11px] font-tabular whitespace-nowrap">
                        {col.displayDate}
                      </span>
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>

          {/* Table Body */}
          <tbody className="divide-y divide-slate-200 bg-white">
            {lines.length === 0 ? (
              <tr>
                <td
                  colSpan={14 + displayDateColumns.length}
                  className="text-center py-16 text-slate-500 text-sm"
                >
                  No schedule lines match the selected filters. Try lowering the Full Weekends Off or Days Off requirements in the sidebar.
                </td>
              </tr>
            ) : (
              lines.map((line, rowIdx) => {
                const isEven = rowIdx % 2 === 0;

                return (
                  <tr
                    key={line.id}
                    className={`hover:bg-slate-100/80 transition-colors ${
                      line.isPinned ? 'bg-amber-50/50' : isEven ? 'bg-white' : 'bg-slate-50/40'
                    }`}
                  >
                    {/* Column: Pin */}
                    <td className="sticky left-0 z-20 px-3 py-2 bg-inherit border-r border-slate-200 text-center">
                      <button
                        onClick={() => onTogglePinLine(line.id)}
                        className={`cursor-pointer transition-colors p-1 rounded hover:bg-slate-200 ${
                          line.isPinned ? 'text-amber-500 fill-amber-500' : 'text-slate-300 hover:text-slate-500'
                        }`}
                        title={line.isPinned ? 'Unpin Line' : 'Pin Line to top'}
                      >
                        <Star className={`w-3.5 h-3.5 ${line.isPinned ? 'fill-amber-500' : ''}`} />
                      </button>
                    </td>

                    {/* Column: Line # */}
                    <td className="sticky left-12 z-20 px-3.5 py-2 bg-inherit border-r border-slate-200 font-mono font-semibold text-slate-900 font-tabular whitespace-nowrap">
                      {line.lineNumber}
                    </td>

                    {/* Column: Role & Skill & Work Group */}
                    <td className="sticky left-[133px] z-20 px-3.5 py-2 bg-inherit border-r border-slate-200 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-slate-850 text-slate-800">{line.role}</span>
                        {line.slots !== undefined && (
                          <span className="text-[9px] px-1 py-0.2 rounded bg-slate-100 text-slate-500 font-normal">
                            {line.slots} slot
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 mt-0.5">
                        {line.workGroup && line.workGroup !== line.role && (
                          <span className="font-mono text-[9px] px-1 rounded bg-slate-100 text-slate-700 border border-slate-200 font-medium">
                            {line.workGroup}
                          </span>
                        )}
                        {line.skill && line.skill !== line.workGroup && (
                          <span className="font-mono text-[9px] px-1 rounded bg-sky-50 text-sky-800 border border-sky-100">
                            {line.skill}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Column: Total Days Off */}
                    <td className="sticky left-[253px] z-20 px-3 py-2 bg-inherit border-r border-slate-200 font-mono font-semibold text-emerald-800 text-right font-tabular">
                      {line.totalDaysOff}
                    </td>

                    {/* Column: Full Weekends Off */}
                    <td className="sticky left-[338px] z-20 px-3 py-2 bg-inherit border-r border-slate-200 font-mono font-bold text-sky-800 text-right font-tabular">
                      <span className="inline-block px-1.5 py-0.5 rounded bg-sky-100 text-sky-900">
                        {line.fullWeekendsOff}
                      </span>
                    </td>

                    {/* Column: Single Weekend Days Off */}
                    <td className="sticky left-[438px] z-20 px-3 py-2 bg-inherit border-r border-slate-200 font-mono text-slate-600 text-right font-tabular">
                      {line.singleWeekendDaysOff}
                    </td>

                    {/* Column: Total Weekend Days Off */}
                    <td className="sticky left-[533px] z-20 px-3 py-2 bg-inherit border-r border-slate-200 font-mono font-medium text-slate-800 text-right font-tabular">
                      {line.totalWeekendDaysOff}
                    </td>

                    {/* Column: Total AM */}
                    <td className="sticky left-[628px] z-20 px-2.5 py-2 bg-inherit border-r border-slate-200 font-mono text-amber-900 text-right font-tabular">
                      {line.totalAMShifts}
                    </td>

                    {/* Column: Total PM */}
                    <td className="sticky left-[693px] z-20 px-2.5 py-2 bg-inherit border-r border-slate-200 font-mono text-orange-900 text-right font-tabular">
                      {line.totalPMShifts}
                    </td>

                    {/* Column: Total MID */}
                    <td className="sticky left-[758px] z-20 px-2.5 py-2 bg-inherit border-r border-slate-200 font-mono text-indigo-950 font-medium text-right font-tabular">
                      {line.totalMIDShifts > 0 ? (
                        <span className="inline-block px-1 rounded bg-indigo-100 text-indigo-900">
                          {line.totalMIDShifts}
                        </span>
                      ) : (
                        <span className="text-slate-400">0</span>
                      )}
                    </td>

                    {/* Column: Total Hours Worked */}
                    <td className="sticky left-[823px] z-20 px-3 py-2 bg-inherit border-r border-slate-200 font-mono font-semibold text-slate-800 text-right font-tabular">
                      {line.totalHoursWorked}h
                    </td>

                    {/* Column: Total Shift Differential Pay ($) */}
                    <td className="sticky left-[908px] z-20 px-3.5 py-2 bg-emerald-50/60 border-r-2 border-emerald-300 font-mono font-bold text-emerald-900 text-right font-tabular shadow-md">
                      ${line.totalShiftDifferential.toLocaleString()}
                    </td>

                    {/* Date Shift Cells with Color Highlighting */}
                    {displayDateColumns.map((col) => {
                      const shift = line.shiftsByDate[col.dateKey] || { raw: '', type: 'OFF' };
                      const style = getShiftStyles(shift.type);

                      return (
                        <td
                          key={col.dateKey}
                          onClick={() => setSelectedCell({ line, col })}
                          className={`p-1 border-r border-slate-200 text-center cursor-pointer transition-all hover:scale-105 hover:z-10 relative ${
                            col.isSaturday ? 'border-l-2 border-l-sky-200' : ''
                          }`}
                        >
                          <div
                            className={`px-1.5 py-1 rounded text-[11px] font-mono font-tabular truncate ${style.bg}`}
                            title={`${line.lineNumber} · ${col.displayDate} (${col.dayOfWeek})\n${shift.raw || 'OFF'} [${style.label} - ${style.desc}]${shift.durationHours ? `\nScheduled: ${shift.durationHours} hrs` : ''}${shift.isMeeting ? ' (Supervisor Meeting)' : ''}${shift.isOffice ? ' (Office Hours)' : ''}`}
                          >
                            {shift.raw ? (
                              <div className="flex items-center justify-center gap-1">
                                <span className="font-semibold truncate">{shift.raw}</span>
                                {shift.durationHours !== undefined && shift.durationHours > 0 && shift.durationHours !== 8 && (
                                  <span
                                    className={`text-[9px] px-1 py-0 rounded font-bold shrink-0 ${
                                      shift.type === 'MID'
                                        ? 'bg-indigo-700 text-indigo-100 border border-indigo-500'
                                        : shift.durationHours > 8
                                        ? 'bg-amber-300 text-amber-950 font-extrabold'
                                        : 'bg-sky-200 text-sky-950 font-bold'
                                    }`}
                                    title={`${shift.durationHours} hrs scheduled`}
                                  >
                                    {shift.durationHours}h
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="opacity-70">OFF</span>
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
