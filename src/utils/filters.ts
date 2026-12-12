/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { DateColumnInfo, FilterState, ScheduleLine } from '../types/schedule';

export const DEFAULT_RATES = {
  associateRate: 20,
  schedulerRate: 40,
  seniorRate: 50,
  supervisorRate: 60,
  defaultRate: 20
};

export function defaultFilters(maxMID: number): FilterState {
  return {
    searchQuery: '',
    roleFilter: 'ALL',
    workGroupFilter: 'ALL',
    shiftTypeFilter: 'ALL',
    weekendShiftFilter: 'ALL',
    weekendsOnly: false,
    minFullWeekendsOff: 0,
    weekendEveryMonth: false,
    minTotalDaysOff: 0,
    minTotalHoursWorked: 0,
    maxMIDShifts: maxMID,
    requireZeroMID: false,
    minDifferential: 0,
    sortBy: 'lineAsc'
  };
}

export interface ActiveFilterChip {
  key: string;
  label: string;
  clear: (f: FilterState) => FilterState;
}

const SHIFT_LABELS: Record<string, string> = {
  AM: 'Has AM shifts',
  PM: 'Has PM shifts',
  MID: 'Has MID shifts',
  AM_ONLY: 'AM only',
  PM_ONLY: 'PM only',
  MID_ONLY: 'MID only',
  NO_MID: 'No nights',
  MOSTLY_AM: 'Mostly AM',
  MOSTLY_PM: 'Mostly PM',
  MOSTLY_MID: 'Mostly MID'
};

const WEEKEND_LABELS: Record<string, string> = {
  OFF_WEEKENDS: 'Weekends off',
  WORKS_WEEKENDS: 'Works weekends',
  AM_WEEKENDS: 'AM on weekends',
  PM_WEEKENDS: 'PM on weekends',
  MID_WEEKENDS: 'MID on weekends'
};

/** Human-readable list of the filters that currently narrow the results. */
export function getActiveFilterChips(f: FilterState, maxMID: number): ActiveFilterChip[] {
  const chips: ActiveFilterChip[] = [];
  if (f.searchQuery) {
    chips.push({ key: 'q', label: `“${f.searchQuery}”`, clear: (s) => ({ ...s, searchQuery: '' }) });
  }
  if (f.roleFilter !== 'ALL') {
    chips.push({ key: 'role', label: f.roleFilter, clear: (s) => ({ ...s, roleFilter: 'ALL' }) });
  }
  if (f.workGroupFilter && f.workGroupFilter !== 'ALL') {
    chips.push({ key: 'wg', label: f.workGroupFilter, clear: (s) => ({ ...s, workGroupFilter: 'ALL' }) });
  }
  if (f.shiftTypeFilter !== 'ALL') {
    chips.push({
      key: 'shift',
      label: SHIFT_LABELS[f.shiftTypeFilter] ?? f.shiftTypeFilter,
      clear: (s) => ({ ...s, shiftTypeFilter: 'ALL' })
    });
  }
  if (f.weekendShiftFilter !== 'ALL') {
    chips.push({
      key: 'wknd',
      label: WEEKEND_LABELS[f.weekendShiftFilter] ?? f.weekendShiftFilter,
      clear: (s) => ({ ...s, weekendShiftFilter: 'ALL' })
    });
  }
  if (f.minFullWeekendsOff > 0) {
    chips.push({
      key: 'fw',
      label: `≥ ${f.minFullWeekendsOff} full weekends`,
      clear: (s) => ({ ...s, minFullWeekendsOff: 0 })
    });
  }
  if (f.weekendEveryMonth) {
    chips.push({
      key: 'wkm',
      label: 'Weekend off every month',
      clear: (s) => ({ ...s, weekendEveryMonth: false })
    });
  }
  if (f.minTotalDaysOff > 0) {
    chips.push({
      key: 'do',
      label: `≥ ${f.minTotalDaysOff} days off`,
      clear: (s) => ({ ...s, minTotalDaysOff: 0 })
    });
  }
  if (f.minTotalHoursWorked > 0) {
    chips.push({
      key: 'hrs',
      label: `≥ ${f.minTotalHoursWorked} hrs`,
      clear: (s) => ({ ...s, minTotalHoursWorked: 0 })
    });
  }
  if (f.requireZeroMID) {
    chips.push({ key: 'zmid', label: '0 MID shifts', clear: (s) => ({ ...s, requireZeroMID: false }) });
  } else if (f.maxMIDShifts < maxMID) {
    chips.push({
      key: 'mid',
      label: `≤ ${f.maxMIDShifts} MID shifts`,
      clear: (s) => ({ ...s, maxMIDShifts: maxMID })
    });
  }
  return chips;
}

/** Year-month ("2027-01") of a date column, or null when the header isn't a real date. */
function monthOf(col: DateColumnInfo): string | null {
  const m = /^(\d{4})-(\d{2})-\d{2}/.exec(col.dateKey);
  if (m) return `${m[1]}-${m[2]}`;
  const d = new Date(col.dateKey);
  if (isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Every Sat + Sun pair in the bid, grouped by the month its Saturday falls in.
 * Months with fewer than 2 full weekends inside the bid (a partial first or last
 * month) are left out, so a bid that starts on the last weekend of a month
 * doesn't force that one weekend to be off.
 */
export function weekendsByMonth(dateColumns: DateColumnInfo[]): Map<string, [string, string][]> {
  const byMonth = new Map<string, [string, string][]>();
  dateColumns.forEach((col, i) => {
    const next = dateColumns[i + 1];
    if (!col.isSaturday || !next?.isSunday) return;
    const month = monthOf(col);
    if (!month) return;
    if (!byMonth.has(month)) byMonth.set(month, []);
    byMonth.get(month)!.push([col.dateKey, next.dateKey]);
  });
  for (const [month, pairs] of byMonth) {
    if (pairs.length < 2) byMonth.delete(month);
  }
  return byMonth;
}

/** True when the line has at least one full Sat + Sun off in each month of the bid. */
export function hasWeekendOffEveryMonth(
  line: ScheduleLine,
  byMonth: Map<string, [string, string][]>
): boolean {
  if (byMonth.size === 0) return line.fullWeekendsOff > 0;
  const off = (key: string) => (line.shiftsByDate[key]?.type ?? 'OFF') === 'OFF';
  for (const pairs of byMonth.values()) {
    if (!pairs.some(([sat, sun]) => off(sat) && off(sun))) return false;
  }
  return true;
}

export interface QuickPick {
  id: string;
  label: string;
  hint: string;
  /** Spans both columns of the picks grid. */
  wide?: boolean;
  apply: (f: FilterState) => FilterState;
  clear: (f: FilterState) => FilterState;
  isActive: (f: FilterState) => boolean;
}

const sortPick = (
  id: string,
  label: string,
  hint: string,
  sortBy: FilterState['sortBy']
): QuickPick => ({
  id,
  label,
  hint,
  apply: (f) => ({ ...f, sortBy }),
  clear: (f) => ({ ...f, sortBy: 'lineAsc' }),
  isActive: (f) => f.sortBy === sortBy
});

/**
 * One-tap presets for the most common bidding goals.
 * Lines rotate (6 on, 3 off, AM/PM/MID mixes), so these rank lines rather than
 * demanding pure-AM lines or weekends that are never worked, which almost no
 * rotating line has.
 */
export const QUICK_PICKS: QuickPick[] = [
  {
    id: 'wkndmonth',
    label: 'Weekend off every month',
    hint: 'Only lines with a full Sat + Sun off in each month of the bid',
    wide: true,
    apply: (f) => ({ ...f, weekendEveryMonth: true }),
    clear: (f) => ({ ...f, weekendEveryMonth: false }),
    isActive: (f) => f.weekendEveryMonth
  },
  sortPick('mostam', 'Most AMs', 'Lines with the most morning shifts first', 'amDesc'),
  sortPick('mostpm', 'Most PMs', 'Lines with the most afternoon shifts first', 'pmDesc'),
  sortPick('mostmid', 'Most MIDs', 'Lines with the most overnight shifts (and night pay) first', 'midDesc'),
  sortPick('fewmid', 'Fewest MIDs', 'Lines with the fewest overnight shifts first', 'midAsc'),
  sortPick('weekends', 'Most weekends', 'Lines with the most full Sat + Sun off first', 'fullWeekendsDesc'),
  sortPick('daysoff', 'Most days off', 'Lines with the most total days off first', 'totalOffDesc')
];
