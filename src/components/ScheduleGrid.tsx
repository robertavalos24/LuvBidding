/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import { Star, Calendar, Sunrise, Sunset, Moon, SlidersHorizontal, X, Columns3, Lock, Unlock, SearchX, Info } from 'lucide-react';
import { ScheduleDataset, ScheduleLine, DateColumnInfo, FilterState } from '../types/schedule';
import { getShiftStyles } from '../utils/shiftParser';
import { ActiveFilterChip } from '../utils/filters';

interface ScheduleGridProps {
  dataset: ScheduleDataset;
  lines: ScheduleLine[];
  filters: FilterState;
  onFiltersChange: (newFilters: FilterState) => void;
  onTogglePinLine: (lineId: string) => void;
  activeChips: ActiveFilterChip[];
  onResetFilters: () => void;
  onOpenFilters: () => void;
}

interface StatColumn {
  key: string;
  label: string;
  title: string;
  width: number;
  compact: boolean;
  headCls: string;
  render: (l: ScheduleLine) => React.ReactNode;
}

const STAT_COLUMNS: StatColumn[] = [
  {
    key: 'off',
    label: 'Days off',
    title: 'Total days off in the schedule',
    width: 78,
    compact: true,
    headCls: 'text-emerald-800',
    render: (l) => <span className="font-semibold text-emerald-700">{l.totalDaysOff}</span>
  },
  {
    key: 'fw',
    label: 'Full wknds',
    title: 'Weekends where Saturday AND Sunday are both off',
    width: 88,
    compact: true,
    headCls: 'text-swa-blue',
    render: (l) => (
      <span
        className={`inline-block min-w-[2rem] text-center px-1.5 py-0.5 rounded-md font-bold ${
          l.fullWeekendsOff > 0 ? 'bg-swa-blue-light text-swa-blue-dark' : 'text-slate-400'
        }`}
      >
        {l.fullWeekendsOff}
      </span>
    )
  },
  {
    key: 'sw',
    label: 'Split wknd',
    title: 'Weekends with only Saturday OR only Sunday off',
    width: 84,
    compact: false,
    headCls: 'text-slate-600',
    render: (l) => <span className="text-slate-600">{l.singleWeekendDaysOff}</span>
  },
  {
    key: 'tw',
    label: 'Wknd days',
    title: 'Total Saturday + Sunday days off',
    width: 84,
    compact: false,
    headCls: 'text-slate-600',
    render: (l) => <span className="text-slate-700">{l.totalWeekendDaysOff}</span>
  },
  {
    key: 'am',
    label: 'AM',
    title: 'Morning shifts (0600–1400)',
    width: 56,
    compact: false,
    headCls: 'text-amber-700',
    render: (l) => <span className="text-amber-800">{l.totalAMShifts}</span>
  },
  {
    key: 'pm',
    label: 'PM',
    title: 'Afternoon shifts (1400–2200)',
    width: 56,
    compact: false,
    headCls: 'text-orange-700',
    render: (l) => <span className="text-orange-800">{l.totalPMShifts}</span>
  },
  {
    key: 'mid',
    label: 'MID',
    title: 'Overnight shifts (2200–0600)',
    width: 60,
    compact: true,
    headCls: 'text-indigo-700',
    render: (l) =>
      l.totalMIDShifts > 0 ? (
        <span className="inline-block px-1.5 rounded-md bg-indigo-100 text-indigo-900 font-semibold">
          {l.totalMIDShifts}
        </span>
      ) : (
        <span className="text-slate-300">0</span>
      )
  },
  {
    key: 'hrs',
    label: 'Hours',
    title: 'Total scheduled hours',
    width: 70,
    compact: true,
    headCls: 'text-slate-700',
    render: (l) => <span className="font-semibold text-slate-800">{l.totalHoursWorked}</span>
  },
  {
    key: 'diff',
    label: 'MID $',
    title: 'Night differential pay from overnight (MID) shifts',
    width: 84,
    compact: true,
    headCls: 'text-emerald-800',
    render: (l) => (
      <span className={`font-bold ${l.totalShiftDifferential > 0 ? 'text-emerald-700' : 'text-slate-300'}`}>
        ${l.totalShiftDifferential.toLocaleString()}
      </span>
    )
  }
];

const ID_COL_WIDTH = 176;

export const ScheduleGrid: React.FC<ScheduleGridProps> = ({
  dataset,
  lines,
  filters,
  onFiltersChange,
  onTogglePinLine,
  activeChips,
  onResetFilters,
  onOpenFilters
}) => {
  const [selectedCell, setSelectedCell] = useState<{ line: ScheduleLine; col: DateColumnInfo } | null>(null);
  const [showAllStats, setShowAllStats] = useState(false);
  const [lockStats, setLockStats] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1280 : true
  );

  useEffect(() => {
    if (!selectedCell) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setSelectedCell(null);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [selectedCell]);

  const displayDateColumns = filters.weekendsOnly
    ? dataset.dateColumns.filter((col) => col.isWeekend)
    : dataset.dateColumns;
  const weekendDatesCount = dataset.dateColumns.filter((col) => col.isWeekend).length;

  const statCols = useMemo(() => STAT_COLUMNS.filter((c) => showAllStats || c.compact), [showAllStats]);

  // Left offsets for the frozen columns
  const statLefts = useMemo(() => {
    let left = ID_COL_WIDTH;
    return statCols.map((c) => {
      const l = left;
      left += c.width;
      return l;
    });
  }, [statCols]);

  const avg = (pick: (l: ScheduleLine) => number) =>
    lines.length ? lines.reduce((acc, l) => acc + pick(l), 0) / lines.length : 0;

  const kpis = [
    { label: 'Matching lines', value: `${lines.length}`, sub: `of ${dataset.lines.length}`, accent: '#304cb2' },
    { label: 'Avg full weekends', value: avg((l) => l.fullWeekendsOff).toFixed(1), sub: 'Sat + Sun off', accent: '#3b5bd6' },
    { label: 'Avg days off', value: avg((l) => l.totalDaysOff).toFixed(1), sub: 'per line', accent: '#059669' },
    { label: 'Avg hours', value: avg((l) => l.totalHoursWorked).toFixed(0), sub: 'scheduled', accent: '#64748b' },
    {
      label: 'Avg night pay',
      value: `$${Math.round(avg((l) => l.totalShiftDifferential)).toLocaleString()}`,
      sub: 'MID differential',
      accent: '#ffbf27'
    }
  ];

  const shiftChips: { id: FilterState['shiftTypeFilter']; label: string; hint: string; icon?: React.ReactNode; on: string }[] = [
    { id: 'ALL', label: 'All', hint: 'Show every line', on: 'bg-white text-slate-900 shadow-sm' },
    { id: 'MOSTLY_AM', label: 'AM', hint: 'Lines that work AM more than any other shift', icon: <Sunrise className="w-3.5 h-3.5 text-amber-600" />, on: 'bg-amber-100 text-amber-950 shadow-sm' },
    { id: 'MOSTLY_PM', label: 'PM', hint: 'Lines that work PM more than any other shift', icon: <Sunset className="w-3.5 h-3.5 text-orange-600" />, on: 'bg-orange-100 text-orange-950 shadow-sm' },
    { id: 'MOSTLY_MID', label: 'MID', hint: 'Lines that work MID (nights) more than any other shift', icon: <Moon className="w-3.5 h-3.5 text-indigo-400" />, on: 'bg-indigo-900 text-white shadow-sm' },
    { id: 'NO_MID', label: 'No nights', hint: 'Lines with no MID shifts at all', on: 'bg-emerald-100 text-emerald-900 shadow-sm' }
  ];

  const stickyStat = lockStats;
  const lastStickyIdx = stickyStat ? statCols.length - 1 : -1;

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0 gap-3">
      {/* KPI tiles */}
      <div className="flex gap-2 sm:gap-3 overflow-x-auto pb-1 -mb-1 shrink-0">
        {kpis.map((k, i) => (
          <div
            key={k.label}
            className={`kpi-tile surface-3d rounded-2xl px-4 py-3 min-w-[140px] flex-1 rise-in rise-in-${Math.min(i + 1, 4)}`}
            style={{ '--kpi-accent': k.accent } as React.CSSProperties}
          >
            <div className="text-[10px] font-bold uppercase tracking-[0.1em] text-slate-400 whitespace-nowrap">
              {k.label}
            </div>
            <div className="mt-0.5 flex items-baseline gap-1.5">
              <span className="text-xl font-extrabold text-slate-900 font-tabular">{k.value}</span>
              <span className="text-[11px] text-slate-400 whitespace-nowrap">{k.sub}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Table card */}
      <div className="surface-3d rounded-2xl flex-1 min-h-[70dvh] lg:min-h-0 flex flex-col overflow-hidden">
        {/* Toolbar */}
        <div className="px-3 sm:px-4 py-2.5 border-b border-slate-100 flex flex-wrap items-center gap-2">
          <button
            onClick={onOpenFilters}
            className="lg:hidden btn-3d flex items-center gap-2 rounded-xl bg-swa-blue text-white px-3 py-1.5 text-[13px] font-bold"
          >
            <SlidersHorizontal className="w-4 h-4" />
            Filters
            {activeChips.length > 0 && (
              <span className="ml-0.5 min-w-5 h-5 px-1 rounded-full bg-swa-yellow text-swa-blue-dark text-[11px] font-extrabold flex items-center justify-center">
                {activeChips.length}
              </span>
            )}
          </button>

          <div role="group" aria-label="Shift type" className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200 overflow-x-auto max-w-full">
            {shiftChips.map((c) => {
              const active = filters.shiftTypeFilter === c.id;
              return (
                <button
                  key={c.id}
                  onClick={() => onFiltersChange({ ...filters, shiftTypeFilter: c.id })}
                  aria-pressed={active}
                  title={c.hint}
                  className={`shrink-0 flex items-center gap-1 rounded-lg px-2.5 py-1 text-[12px] font-semibold transition-colors ${
                    active ? c.on : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {c.icon}
                  {c.label}
                </button>
              );
            })}
          </div>

          <button
            onClick={() => onFiltersChange({ ...filters, weekendsOnly: !filters.weekendsOnly })}
            aria-pressed={filters.weekendsOnly}
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[12px] font-semibold transition-colors ${
              filters.weekendsOnly
                ? 'bg-swa-blue-light border-swa-blue/40 text-swa-blue-dark'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
            title="Show only Saturday and Sunday columns"
          >
            <Calendar className="w-3.5 h-3.5" />
            {filters.weekendsOnly ? `Weekends only · ${weekendDatesCount}` : 'Weekends only'}
          </button>

          <div className="ml-auto flex items-center gap-1.5">
            <button
              onClick={() => setShowAllStats((v) => !v)}
              aria-pressed={showAllStats}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[12px] font-semibold text-slate-700 hover:bg-slate-50"
              title="Show or hide the extra stat columns"
            >
              <Columns3 className="w-3.5 h-3.5" />
              {showAllStats ? 'Fewer stats' : 'More stats'}
            </button>
            <button
              onClick={() => setLockStats((v) => !v)}
              aria-pressed={lockStats}
              className={`hidden sm:flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[12px] font-semibold ${
                lockStats
                  ? 'bg-swa-blue-light border-swa-blue/40 text-swa-blue-dark'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
              title="Keep the stat columns in view while scrolling through dates"
            >
              {lockStats ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
              {lockStats ? 'Stats frozen' : 'Freeze stats'}
            </button>
          </div>
        </div>

        {/* Active filter chips */}
        {activeChips.length > 0 && (
          <div className="px-3 sm:px-4 py-2 border-b border-slate-100 flex flex-wrap items-center gap-1.5 bg-slate-50/60">
            <span className="text-[11px] font-semibold text-slate-500 mr-1">Filtered by</span>
            {activeChips.map((chip) => (
              <button
                key={chip.key}
                onClick={() => onFiltersChange(chip.clear(filters))}
                className="group flex items-center gap-1 rounded-full bg-white border border-slate-200 pl-2.5 pr-1.5 py-0.5 text-[12px] font-medium text-slate-700 hover:border-swa-red/40 hover:text-swa-red transition-colors"
                title="Remove this filter"
              >
                {chip.label}
                <X className="w-3 h-3 text-slate-400 group-hover:text-swa-red" />
              </button>
            ))}
            <button onClick={onResetFilters} className="ml-1 text-[12px] font-semibold text-swa-blue hover:underline">
              Clear all
            </button>
          </div>
        )}

        {/* Table */}
        <div className="grid-scroll flex-1 overflow-auto relative">
          {lines.length === 0 ? (
            <div className="h-full min-h-[320px] flex flex-col items-center justify-center text-center px-6 py-12">
              <div className="w-14 h-14 rounded-2xl bg-swa-blue-light text-swa-blue flex items-center justify-center mb-4">
                <SearchX className="w-7 h-7" />
              </div>
              <h3 className="text-base font-bold text-slate-900">No lines match those filters</h3>
              <p className="text-[13px] text-slate-500 mt-1 max-w-sm">
                Try removing a filter above, or loosen the weekend and days-off minimums.
              </p>
              <button
                onClick={onResetFilters}
                className="btn-3d mt-5 rounded-xl bg-swa-blue text-white px-4 py-2 text-[13px] font-bold"
              >
                Clear all filters
              </button>
            </div>
          ) : (
            <table className="border-separate border-spacing-0 text-left text-xs w-max min-w-full">
              <thead className="sticky top-0 z-30">
                <tr>
                  <th
                    className={`sticky left-0 z-40 bg-slate-50 border-b border-r border-slate-200 px-3 py-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 ${
                      lastStickyIdx === -1 ? 'sticky-edge' : ''
                    }`}
                    style={{ width: ID_COL_WIDTH, minWidth: ID_COL_WIDTH }}
                  >
                    Line
                  </th>
                  {statCols.map((c, i) => (
                    <th
                      key={c.key}
                      title={c.title}
                      className={`${stickyStat ? 'sticky z-40' : ''} bg-slate-50 border-b border-r border-slate-200 px-2.5 py-2.5 text-right text-[11px] font-bold uppercase tracking-wide whitespace-nowrap cursor-help ${c.headCls} ${
                        i === lastStickyIdx ? 'sticky-edge' : ''
                      }`}
                      style={{ width: c.width, minWidth: c.width, left: stickyStat ? statLefts[i] : undefined }}
                    >
                      {c.label}
                    </th>
                  ))}
                  {displayDateColumns.map((col) => (
                    <th
                      key={col.dateKey}
                      className={`border-b border-r border-slate-200 px-1.5 py-1.5 text-center min-w-[74px] select-none ${
                        col.isSaturday
                          ? 'bg-swa-blue-light text-swa-blue-dark border-l-2 border-l-swa-blue/30'
                          : col.isSunday
                          ? 'bg-swa-blue-light text-swa-blue-dark'
                          : 'bg-slate-50 text-slate-600'
                      }`}
                    >
                      <div className={`text-[10px] uppercase tracking-wider ${col.isWeekend ? 'font-extrabold' : 'font-semibold text-slate-400'}`}>
                        {col.dayOfWeek}
                      </div>
                      <div className="font-tabular text-[11px] font-semibold whitespace-nowrap">{col.displayDate}</div>
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {lines.map((line, rowIdx) => {
                  const rowBg = line.isPinned
                    ? 'bg-amber-50'
                    : rowIdx % 2 === 0
                    ? 'bg-white'
                    : 'bg-slate-50';
                  return (
                    <tr key={line.id} className={`${rowBg} hover:bg-swa-blue-light transition-colors`}>
                      {/* Identity cell: pin + line + role */}
                      <td
                        className={`sticky left-0 z-20 bg-inherit border-b border-r border-slate-200 px-2 py-1.5 ${
                          lastStickyIdx === -1 ? 'sticky-edge' : ''
                        }`}
                        style={{ width: ID_COL_WIDTH, minWidth: ID_COL_WIDTH }}
                      >
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => onTogglePinLine(line.id)}
                            className={`p-1 rounded-md transition-colors ${
                              line.isPinned ? 'text-swa-yellow' : 'text-slate-300 hover:text-slate-500 hover:bg-slate-200/60'
                            }`}
                            title={line.isPinned ? 'Unstar this line' : 'Star this line — keeps it at the top'}
                            aria-label={line.isPinned ? `Unstar ${line.lineNumber}` : `Star ${line.lineNumber}`}
                            aria-pressed={!!line.isPinned}
                          >
                            <Star className={`w-4 h-4 ${line.isPinned ? 'fill-swa-yellow' : ''}`} />
                          </button>
                          <div className="min-w-0">
                            <div className="font-tabular font-bold text-[12px] text-slate-900 truncate">{line.lineNumber}</div>
                            <div className="flex items-center gap-1 text-[10px] text-slate-500 truncate">
                              <span className="truncate">{line.role}</span>
                              {line.workGroup && line.workGroup !== line.role && (
                                <span className="px-1 rounded bg-slate-100 border border-slate-200 text-slate-600 shrink-0">
                                  {line.workGroup}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      {statCols.map((c, i) => (
                        <td
                          key={c.key}
                          className={`${stickyStat ? 'sticky z-20' : ''} bg-inherit border-b border-r border-slate-200 px-2.5 py-1.5 text-right font-tabular text-[12px] ${
                            i === lastStickyIdx ? 'sticky-edge' : ''
                          }`}
                          style={{ width: c.width, minWidth: c.width, left: stickyStat ? statLefts[i] : undefined }}
                        >
                          {c.render(line)}
                        </td>
                      ))}

                      {displayDateColumns.map((col) => {
                        const shift = line.shiftsByDate[col.dateKey] || { raw: '', type: 'OFF' as const };
                        const style = getShiftStyles(shift.type);
                        const isSelected =
                          selectedCell?.line.id === line.id && selectedCell.col.dateKey === col.dateKey;
                        return (
                          <td
                            key={col.dateKey}
                            className={`border-b border-r border-slate-200 p-1 text-center ${
                              col.isSaturday ? 'border-l-2 border-l-swa-blue/20' : ''
                            }`}
                          >
                            <button
                              onClick={() => setSelectedCell(isSelected ? null : { line, col })}
                              className={`shift-cell w-full rounded-md px-1.5 py-1 text-[11px] font-tabular truncate ${style.bg} ${
                                isSelected ? 'shift-cell-selected' : ''
                              }`}
                              title={`${line.lineNumber} · ${col.dayOfWeek} ${col.displayDate}\n${shift.raw || 'OFF'} — ${style.desc}${
                                shift.durationHours ? `\n${shift.durationHours} hrs` : ''
                              }${shift.isMeeting ? '\nSupervisor meeting' : ''}${shift.isOffice ? '\nOffice hours' : ''}`}
                            >
                              {shift.raw ? (
                                <span className="flex items-center justify-center gap-1">
                                  <span className="font-semibold truncate">{shift.raw}</span>
                                  {shift.durationHours !== undefined &&
                                    shift.durationHours > 0 &&
                                    shift.durationHours !== 8 && (
                                      <span
                                        className={`text-[9px] px-1 rounded font-bold shrink-0 ${
                                          shift.type === 'MID'
                                            ? 'bg-indigo-700 text-indigo-100'
                                            : shift.durationHours > 8
                                            ? 'bg-amber-300 text-amber-950'
                                            : 'bg-sky-200 text-sky-950'
                                        }`}
                                      >
                                        {shift.durationHours}h
                                      </span>
                                    )}
                                </span>
                              ) : (
                                <span className="opacity-70">OFF</span>
                              )}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Selected cell details */}
      {selectedCell && (() => {
        const shift = selectedCell.line.shiftsByDate[selectedCell.col.dateKey] || { raw: '', type: 'OFF' as const };
        const style = getShiftStyles(shift.type);
        return (
          <div className="pop-in fixed bottom-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-xl">
            <div className="surface-3d rounded-2xl px-4 py-3 flex items-center gap-3">
              <div className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[12px] font-bold font-tabular ${style.bg}`}>
                {style.label}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[13px] font-bold text-slate-900 truncate">
                  {selectedCell.line.lineNumber}
                  <span className="font-medium text-slate-500"> · {selectedCell.line.role}</span>
                </div>
                <div className="text-[12px] text-slate-600 flex items-center gap-1.5 flex-wrap">
                  <Info className="w-3.5 h-3.5 text-swa-blue" />
                  <span className="font-semibold">
                    {selectedCell.col.dayOfWeek} {selectedCell.col.displayDate}
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="font-tabular">{shift.raw || 'OFF'}</span>
                  {shift.durationHours ? <span className="text-slate-500">· {shift.durationHours} hrs</span> : null}
                  {shift.isMeeting && <span className="text-slate-500">· Meeting</span>}
                  {shift.isOffice && <span className="text-slate-500">· Office</span>}
                </div>
              </div>
              <button
                onClick={() => setSelectedCell(null)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                aria-label="Close details"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
