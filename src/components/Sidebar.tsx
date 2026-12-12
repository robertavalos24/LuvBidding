/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Search, RotateCcw, Moon, Sun, Sunrise, Coffee, DollarSign, ChevronDown, X, Sparkles, SlidersHorizontal } from 'lucide-react';
import { FilterState, DifferentialRates, ScheduleDataset, ShiftTypeFilter, WeekendShiftFilter } from '../types/schedule';
import { DEFAULT_RATES, QUICK_PICKS, defaultFilters } from '../utils/filters';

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
  /** When shown as a drawer on small screens. */
  onClose?: () => void;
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
  totalCount,
  onClose
}) => {
  const set = (patch: Partial<FilterState>) => onFiltersChange({ ...filters, ...patch });

  const availableWorkGroups = React.useMemo(() => {
    const groups = new Set<string>();
    dataset.lines.forEach((l) => {
      if (l.workGroup) groups.add(l.workGroup);
      else if (l.skill) groups.add(l.skill);
    });
    return Array.from(groups).filter(Boolean).sort();
  }, [dataset]);

  return (
    <div className="flex flex-col gap-4 p-4 sm:p-5">
      {/* Title row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-swa-blue-light text-swa-blue flex items-center justify-center">
            <SlidersHorizontal className="w-4 h-4" />
          </div>
          <div className="leading-tight">
            <div className="text-[15px] font-extrabold text-slate-900">Find your line</div>
            <div className="text-[11px] text-slate-500">
              <span className="font-bold text-swa-blue">{filteredCount}</span> of {totalCount} lines match
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => onFiltersChange(defaultFilters(maxPossibleMID))}
            className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-[12px] font-semibold text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
            title="Clear every filter"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
          {onClose && (
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100"
              aria-label="Close filters"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          )}
        </div>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
        <input
          type="search"
          placeholder="Search line # or role…"
          value={filters.searchQuery}
          onChange={(e) => set({ searchQuery: e.target.value })}
          className="field pl-9"
          aria-label="Search lines"
        />
      </div>

      {/* Quick picks */}
      <div>
        <SectionLabel icon={<Sparkles className="w-3.5 h-3.5 text-swa-yellow" />}>Quick picks</SectionLabel>
        <div className="grid grid-cols-2 gap-1.5">
          {QUICK_PICKS.map((p) => {
            const active = p.isActive(filters);
            return (
              <button
                key={p.id}
                onClick={() =>
                  active
                    ? onFiltersChange(
                        // Toggle off: undo just the part of the filter this pick set
                        p.id === 'nonights' || p.id === 'mornings'
                          ? { ...filters, shiftTypeFilter: 'ALL' }
                          : p.id === 'wkndfree'
                          ? { ...filters, weekendShiftFilter: 'ALL' }
                          : { ...filters, sortBy: 'lineAsc' }
                      )
                    : onFiltersChange(p.apply(filters))
                }
                aria-pressed={active}
                title={p.hint}
                className={`text-left rounded-xl px-2.5 py-2 text-[12px] font-semibold border transition-all ${
                  active
                    ? 'bg-swa-blue text-white border-swa-blue shadow-[0_6px_14px_-8px_rgb(48_76_178/0.8)]'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-swa-blue/40 hover:bg-swa-blue-light/60'
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Shifts */}
      <div className="control-group space-y-3">
        <SectionLabel>Shifts & roles</SectionLabel>
        <Field label="Shift pattern">
          <select
            value={filters.shiftTypeFilter}
            onChange={(e) => set({ shiftTypeFilter: e.target.value as ShiftTypeFilter })}
            className="field"
          >
            <option value="ALL">Any shifts</option>
            <option value="MOSTLY_AM">Mostly mornings (AM)</option>
            <option value="MOSTLY_PM">Mostly afternoons (PM)</option>
            <option value="MOSTLY_MID">Mostly overnights (MID)</option>
            <option value="AM">Has morning (AM) shifts</option>
            <option value="PM">Has afternoon (PM) shifts</option>
            <option value="MID">Has overnight (MID) shifts</option>
            <option value="AM_ONLY">Mornings only</option>
            <option value="PM_ONLY">Afternoons only</option>
            <option value="MID_ONLY">Overnights only</option>
            <option value="NO_MID">No overnights</option>
          </select>
        </Field>
        <Field label="Weekends">
          <select
            value={filters.weekendShiftFilter}
            onChange={(e) => set({ weekendShiftFilter: e.target.value as WeekendShiftFilter })}
            className="field"
          >
            <option value="ALL">Any weekend schedule</option>
            <option value="OFF_WEEKENDS">Always off Sat & Sun</option>
            <option value="WORKS_WEEKENDS">Works some weekends</option>
            <option value="AM_WEEKENDS">AM on weekends</option>
            <option value="PM_WEEKENDS">PM on weekends</option>
            <option value="MID_WEEKENDS">MID on weekends</option>
          </select>
        </Field>
        <Field label="Role">
          <select value={filters.roleFilter} onChange={(e) => set({ roleFilter: e.target.value })} className="field">
            <option value="ALL">All roles</option>
            <option value="Associate">Associate</option>
            <option value="Scheduler">Scheduler / Floor</option>
            <option value="Senior">Senior Scheduler</option>
            <option value="Supervisor">Supervisor</option>
          </select>
        </Field>
        {availableWorkGroups.length > 1 && (
          <Field label="Work group">
            <select
              value={filters.workGroupFilter}
              onChange={(e) => set({ workGroupFilter: e.target.value })}
              className="field"
            >
              <option value="ALL">All work groups</option>
              {availableWorkGroups.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </Field>
        )}
      </div>

      {/* Minimums */}
      <div className="control-group space-y-4">
        <SectionLabel>Time off & hours</SectionLabel>
        <RangeField
          label="Full weekends off"
          hint="Sat + Sun both off"
          prefix="at least"
          value={filters.minFullWeekendsOff}
          max={Math.max(1, maxPossibleWeekends)}
          accent="#304cb2"
          onChange={(v) => set({ minFullWeekendsOff: v })}
        />
        <RangeField
          label="Total days off"
          prefix="at least"
          value={filters.minTotalDaysOff}
          max={Math.max(1, maxPossibleDaysOff)}
          accent="#059669"
          onChange={(v) => set({ minTotalDaysOff: v })}
        />
        <RangeField
          label="Hours worked"
          prefix="at least"
          suffix="h"
          step={8}
          value={filters.minTotalHoursWorked}
          max={Math.max(1, maxPossibleHours)}
          accent="#475569"
          onChange={(v) => set({ minTotalHoursWorked: v })}
        />

        <div className="pt-1">
          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <span className="flex items-center gap-2 text-[13px] font-semibold text-slate-800">
              <Moon className="w-4 h-4 text-indigo-600" />
              No overnight (MID) shifts
            </span>
            <Toggle checked={filters.requireZeroMID} onChange={(v) => set({ requireZeroMID: v })} />
          </label>
          {!filters.requireZeroMID && (
            <div className="mt-3">
              <RangeField
                label="Most MID shifts"
                prefix="at most"
                value={filters.maxMIDShifts}
                max={Math.max(1, maxPossibleMID)}
                accent="#4338ca"
                onChange={(v) => set({ maxMIDShifts: v })}
              />
            </div>
          )}
        </div>
      </div>

      {/* Sort */}
      <Field label="Sort lines by">
        <select
          value={filters.sortBy}
          onChange={(e) => set({ sortBy: e.target.value as FilterState['sortBy'] })}
          className="field"
        >
          <option value="lineAsc">Line number</option>
          <option value="fullWeekendsDesc">Most full weekends off</option>
          <option value="totalOffDesc">Most days off</option>
          <option value="diffDesc">Highest night differential</option>
          <option value="midAsc">Fewest overnight shifts</option>
          <option value="hoursDesc">Most hours</option>
          <option value="hoursAsc">Fewest hours</option>
          <option value="amDesc">Most AM shifts</option>
          <option value="pmDesc">Most PM shifts</option>
        </select>
      </Field>

      {/* Pay rates */}
      <details className="control-group group">
        <summary className="flex items-center justify-between cursor-pointer select-none">
          <span className="flex items-center gap-2 text-[13px] font-bold text-slate-900">
            <DollarSign className="w-4 h-4 text-emerald-600" />
            Night differential rates
          </span>
          <ChevronDown className="chev w-4 h-4 text-slate-400 transition-transform" />
        </summary>
        <p className="mt-2 text-[12px] text-slate-500 leading-relaxed">
          Extra pay per overnight (MID) shift. Change a rate and the <b>MID $</b> column updates instantly.
        </p>
        <div className="grid grid-cols-2 gap-2 mt-3">
          <RateInput label="Associate" value={rates.associateRate} onChange={(v) => onRatesChange({ ...rates, associateRate: v })} />
          <RateInput label="Scheduler" value={rates.schedulerRate} onChange={(v) => onRatesChange({ ...rates, schedulerRate: v })} />
          <RateInput label="Senior" value={rates.seniorRate} onChange={(v) => onRatesChange({ ...rates, seniorRate: v })} />
          <RateInput label="Supervisor" value={rates.supervisorRate} onChange={(v) => onRatesChange({ ...rates, supervisorRate: v })} />
        </div>
        <button
          onClick={() => onRatesChange({ ...DEFAULT_RATES })}
          className="mt-2 text-[12px] font-semibold text-swa-blue hover:underline"
        >
          Restore default rates
        </button>
      </details>

      {/* Legend */}
      <details className="control-group" open>
        <summary className="flex items-center justify-between cursor-pointer select-none">
          <span className="text-[13px] font-bold text-slate-900">Shift colors</span>
          <ChevronDown className="chev w-4 h-4 text-slate-400 transition-transform" />
        </summary>
        <ul className="mt-3 space-y-1.5 text-[12px]">
          <LegendRow cls="bg-amber-100 text-amber-950 border-amber-200" icon={<Sunrise className="w-3.5 h-3.5 text-amber-700" />} name="AM" time="0600–1400" sup="0500–1300" />
          <LegendRow cls="bg-orange-100 text-orange-950 border-orange-200" icon={<Sun className="w-3.5 h-3.5 text-orange-700" />} name="PM" time="1400–2200" sup="1300–2100" />
          <LegendRow cls="bg-indigo-950 text-white border-indigo-900" icon={<Moon className="w-3.5 h-3.5 text-indigo-300" />} name="MID" time="2200–0600" sup="2100–0500" />
          <LegendRow cls="bg-emerald-50 text-emerald-800 border-emerald-100" icon={<Coffee className="w-3.5 h-3.5 text-emerald-600" />} name="OFF" time="Rest day" />
        </ul>
        <p className="mt-2 text-[11px] text-slate-400">Supervisors start one hour earlier.</p>
      </details>
    </div>
  );
};

/* ---------- small building blocks ---------- */

const SectionLabel: React.FC<{ icon?: React.ReactNode; children: React.ReactNode }> = ({ icon, children }) => (
  <div className="flex items-center gap-1.5 mb-2 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
    {icon}
    {children}
  </div>
);

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <label className="block">
    <span className="block text-[12px] font-semibold text-slate-700 mb-1">{label}</span>
    {children}
  </label>
);

const RangeField: React.FC<{
  label: string;
  hint?: string;
  prefix: string;
  suffix?: string;
  value: number;
  max: number;
  step?: number;
  accent: string;
  onChange: (v: number) => void;
}> = ({ label, hint, prefix, suffix = '', value, max, step = 1, accent, onChange }) => {
  const pct = Math.min(100, Math.max(0, (value / max) * 100));
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 mb-1.5">
        <span className="text-[13px] font-semibold text-slate-800">
          {label}
          {hint && <span className="block text-[11px] font-normal text-slate-400">{hint}</span>}
        </span>
        <span className="text-[12px] text-slate-500 whitespace-nowrap">
          {value === 0 && prefix === 'at least' ? (
            <span className="text-slate-400">any</span>
          ) : (
            <>
              {prefix} <b className="font-tabular text-slate-900">{value}{suffix}</b>
            </>
          )}
        </span>
      </div>
      <input
        type="range"
        min={0}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseInt(e.target.value, 10))}
        className="luv-range"
        style={{ '--fill': `${pct}%`, '--accent': accent } as React.CSSProperties}
        aria-label={label}
      />
      <div className="flex justify-between text-[10px] text-slate-400 font-tabular mt-1">
        <span>0</span>
        <span>{max}{suffix}</span>
      </div>
    </div>
  );
};

const Toggle: React.FC<{ checked: boolean; onChange: (v: boolean) => void }> = ({ checked, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${
      checked ? 'bg-swa-blue' : 'bg-slate-300'
    }`}
  >
    <span
      className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
        checked ? 'translate-x-5' : ''
      }`}
    />
  </button>
);

const RateInput: React.FC<{ label: string; value: number; onChange: (v: number) => void }> = ({ label, value, onChange }) => (
  <label className="block rounded-xl bg-slate-50 border border-slate-200 p-2">
    <span className="block text-[11px] font-semibold text-slate-600 mb-1">{label}</span>
    <span className="flex items-center gap-1">
      <span className="text-[12px] text-slate-400">$</span>
      <input
        type="number"
        min={0}
        step={5}
        inputMode="decimal"
        value={value}
        onChange={(e) => onChange(Math.max(0, parseFloat(e.target.value) || 0))}
        className="w-full rounded-md border border-slate-200 bg-white px-1.5 py-1 text-[13px] font-tabular font-semibold text-slate-900 focus:outline-none focus:border-swa-blue"
      />
    </span>
  </label>
);

const LegendRow: React.FC<{ cls: string; icon: React.ReactNode; name: string; time: string; sup?: string }> = ({
  cls,
  icon,
  name,
  time,
  sup
}) => (
  <li className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 ${cls}`}>
    <span className="flex items-center gap-1.5 font-bold">
      {icon}
      {name}
    </span>
    <span className="text-right font-tabular text-[11px] leading-tight">
      {time}
      {sup && <span className="block text-[10px] opacity-70">Sup {sup}</span>}
    </span>
  </li>
);
