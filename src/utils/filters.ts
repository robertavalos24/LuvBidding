/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { FilterState } from '../types/schedule';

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

export interface QuickPick {
  id: string;
  label: string;
  hint: string;
  apply: (f: FilterState) => FilterState;
  isActive: (f: FilterState) => boolean;
}

/** One-tap presets for the most common bidding goals. */
export const QUICK_PICKS: QuickPick[] = [
  {
    id: 'weekends',
    label: 'Most weekends off',
    hint: 'Sort by full Sat + Sun off',
    apply: (f) => ({ ...f, sortBy: 'fullWeekendsDesc' }),
    isActive: (f) => f.sortBy === 'fullWeekendsDesc'
  },
  {
    id: 'nonights',
    label: 'No nights',
    hint: 'Hide lines with MID shifts',
    apply: (f) => ({ ...f, shiftTypeFilter: 'NO_MID' }),
    isActive: (f) => f.shiftTypeFilter === 'NO_MID'
  },
  {
    id: 'pay',
    label: 'Best night pay',
    hint: 'Sort by MID differential',
    apply: (f) => ({ ...f, sortBy: 'diffDesc' }),
    isActive: (f) => f.sortBy === 'diffDesc'
  },
  {
    id: 'daysoff',
    label: 'Most days off',
    hint: 'Sort by total days off',
    apply: (f) => ({ ...f, sortBy: 'totalOffDesc' }),
    isActive: (f) => f.sortBy === 'totalOffDesc'
  },
  {
    id: 'mornings',
    label: 'Mornings only',
    hint: 'Pure AM lines',
    apply: (f) => ({ ...f, shiftTypeFilter: 'AM_ONLY' }),
    isActive: (f) => f.shiftTypeFilter === 'AM_ONLY'
  },
  {
    id: 'wkndfree',
    label: 'Never work weekends',
    hint: 'Sat & Sun always off',
    apply: (f) => ({ ...f, weekendShiftFilter: 'OFF_WEEKENDS' }),
    isActive: (f) => f.weekendShiftFilter === 'OFF_WEEKENDS'
  }
];
