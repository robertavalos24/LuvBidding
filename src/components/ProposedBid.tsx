/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarPlus, Download, RotateCcw, Minus, Plus, X, Sparkles, Users, PencilLine, Info, Eye, PartyPopper, Trash2, Wand2, ListChecks, Undo2 } from 'lucide-react';
import { DateColumnInfo, DifferentialRates, ScheduleDataset, ShiftType } from '../types/schedule';
import { getShiftStyles } from '../utils/shiftParser';
import { exportAnalyzedDataset } from '../utils/exporter';
import { PatternBuilder } from './PatternBuilder';
import { NumberField } from './NumberField';
import { AutoBuild } from './AutoBuild';
import { OptimizeResult, OptimizerSettings, defaultOptimizerSettings, optimizeBid } from '../utils/optimizer';
import { PatternConfig, defaultPatternConfig, generatePatternLines, groupForLine, makePatternShift } from '../utils/patterns';
import {
  EMPTY_PROPOSAL,
  NEXT_SHIFT,
  ProposedState,
  Surge,
  WORK_SHIFTS,
  WorkShift,
  buildProposedLines,
  coverageByDate,
  holidaysInSchedule,
  keepNonPatternRemoved,
  loadProposal,
  saveProposal,
  surgeTotal
} from '../utils/proposedBid';

interface ProposedBidProps {
  dataset: ScheduleDataset;
  rates: DifferentialRates;
}

const SHIFT_TINT: Record<WorkShift, string> = {
  AM: 'text-amber-700',
  PM: 'text-orange-700',
  MID: 'text-indigo-700'
};

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
const ID_COL = 168;

export const ProposedBid: React.FC<ProposedBidProps> = ({ dataset, rates }) => {
  const { fileName, activeSheetName, dateColumns } = dataset;
  const [state, setState] = useState<ProposedState>(() => loadProposal(fileName, activeSheetName));
  const [defaults, setDefaults] = useState<Surge>({ AM: 1, PM: 1, MID: 0 });
  const [onlyChanged, setOnlyChanged] = useState(false);
  // The last line deleted, for the Undo bar
  const [undo, setUndo] = useState<{ id: string; label: string } | null>(null);
  const undoTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(undoTimer.current), []);

  // Each file + work group has its own sandbox (the parent remounts this per tab)
  useEffect(() => {
    saveProposal(fileName, activeSheetName, state);
  }, [state, fileName, activeSheetName]);

  const holidays = useMemo(() => holidaysInSchedule(dateColumns), [dateColumns]);
  const holidayByDate = useMemo(() => Object.fromEntries(holidays.map((h) => [h.dateKey, h.name])), [holidays]);
  const colByKey = useMemo(() => Object.fromEntries(dateColumns.map((c) => [c.dateKey, c])), [dateColumns]);

  const role = dataset.lines[0]?.role || 'Scheduler';
  const targetHours = useMemo(
    () => (dataset.lines.length ? dataset.lines.reduce((a, l) => a + l.totalHoursWorked, 0) / dataset.lines.length : 0),
    [dataset.lines]
  );
  const todayCoverage = useMemo(() => coverageByDate(dataset.lines, dateColumns), [dataset.lines, dateColumns]);
  // Today's share of AM / PM / MID staff, used to split new lines the same way
  const weights = useMemo(() => {
    const w = { AM: 0, PM: 0, MID: 0 };
    Object.values(todayCoverage).forEach((c) => {
      w.AM += c.AM;
      w.PM += c.PM;
      w.MID += c.MID;
    });
    return w;
  }, [todayCoverage]);

  const patternOn = !!state.usePattern && !!state.pattern;
  const patternLines = useMemo(
    () =>
      patternOn && state.pattern
        ? generatePatternLines(state.pattern, dateColumns, role, dataset.lines[0]?.workGroup, rates, targetHours)
        : null,
    [patternOn, state.pattern, dateColumns, role, dataset.lines, rates, targetHours]
  );
  const baseLines = patternLines ?? dataset.lines;
  const removedSet = useMemo(() => new Set(state.removed ?? []), [state.removed]);
  const keptPatternLines = useMemo(
    () => (patternLines && removedSet.size ? patternLines.filter((l) => !removedSet.has(l.id)) : patternLines),
    [patternLines, removedSet]
  );
  const cellFactory =
    patternOn && state.pattern
      ? (t: ShiftType, _role: string, lineId: string) => makePatternShift(t, groupForLine(state.pattern as PatternConfig, lineId))
      : undefined;

  const lines = useMemo(
    () => buildProposedLines(baseLines, state, dateColumns, rates, cellFactory),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [baseLines, state, dateColumns, rates]
  );
  const baseCoverage = todayCoverage;
  const patternBaseCoverage = useMemo(
    () => (keptPatternLines ? coverageByDate(keptPatternLines, dateColumns) : todayCoverage),
    [keptPatternLines, dateColumns, todayCoverage]
  );
  const newCoverage = useMemo(() => coverageByDate(lines, dateColumns), [lines, dateColumns]);

  const selectedDays = Object.keys(state.surges)
    .filter((d) => colByKey[d])
    .sort((a, b) => colByKey[a].dateKey.localeCompare(colByKey[b].dateKey));
  const extraShifts = selectedDays.reduce((acc, d) => acc + surgeTotal(state.surges[d]), 0);
  const newLines = lines.filter((l) => l.proposedKind !== 'existing').length;
  const editedCells = Object.entries(state.edits).reduce(
    (acc, [id, e]) => (removedSet.has(id) ? acc : acc + Object.keys(e).length),
    0
  );
  // Only count deletions that still match a line (a surge line can disappear on its own when days change)
  const deletedCount = useMemo(() => {
    if (!removedSet.size) return 0;
    const all = buildProposedLines(baseLines, { ...state, removed: [] }, dateColumns, rates, cellFactory);
    return all.filter((l) => removedSet.has(l.id)).length;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [removedSet, baseLines, state.surges, state.blankLines, dateColumns]);

  /* ---------- actions ---------- */
  const toggleDay = (dateKey: string) =>
    setState((s) => {
      const surges = { ...s.surges };
      if (surges[dateKey]) delete surges[dateKey];
      else surges[dateKey] = surgeTotal(defaults) > 0 ? { ...defaults } : { AM: 1, PM: 0, MID: 0 };
      return { ...s, surges };
    });

  const addAllHolidays = () =>
    setState((s) => {
      const surges = { ...s.surges };
      holidays.forEach((h) => {
        if (!surges[h.dateKey]) surges[h.dateKey] = surgeTotal(defaults) > 0 ? { ...defaults } : { AM: 1, PM: 0, MID: 0 };
      });
      return { ...s, surges };
    });

  const setSurge = (dateKey: string, shift: WorkShift, value: number) =>
    setState((s) => {
      const next = { ...s.surges[dateKey], [shift]: Math.max(0, Math.min(20, value)) } as Surge;
      const surges = { ...s.surges };
      if (surgeTotal(next) === 0) delete surges[dateKey];
      else surges[dateKey] = next;
      return { ...s, surges };
    });

  const cycleCell = (lineId: string, dateKey: string, current: keyof typeof NEXT_SHIFT, original?: string) =>
    setState((s) => {
      const next = NEXT_SHIFT[current];
      const lineEdits = { ...(s.edits[lineId] || {}) };
      if (original !== undefined && next === original) delete lineEdits[dateKey];
      else lineEdits[dateKey] = next;
      const edits = { ...s.edits };
      if (Object.keys(lineEdits).length) edits[lineId] = lineEdits;
      else delete edits[lineId];
      return { ...s, edits };
    });

  const deleteLine = (id: string, label: string) => {
    setState((s) => ({ ...s, removed: [...(s.removed ?? []).filter((x) => x !== id), id] }));
    setUndo({ id, label });
    window.clearTimeout(undoTimer.current);
    undoTimer.current = window.setTimeout(() => setUndo(null), 8000);
  };

  const restoreLine = (id: string) => {
    setState((s) => ({ ...s, removed: (s.removed ?? []).filter((x) => x !== id) }));
    setUndo(null);
  };

  const restoreAll = () => {
    setState((s) => ({ ...s, removed: [] }));
    setUndo(null);
  };

  const resetAll = () => {
    if (window.confirm('Start over? This clears the days you picked, added lines and every edit for this work group.')) {
      setState(EMPTY_PROPOSAL);
    }
  };

  const handleExport = () => {
    const base = fileName.replace(/\.[^/.]+$/, '');
    exportAnalyzedDataset(
      { ...dataset, fileName: `${base}_${activeSheetName}_PROPOSED.xlsx`, lines, totalLinesCount: lines.length },
      lines,
      'xlsx',
      false,
      false
    );
  };

  /* ---------- calendar months ---------- */
  const months = useMemo(() => {
    const groups: { key: string; label: string; cols: DateColumnInfo[] }[] = [];
    dateColumns.forEach((c) => {
      const key = ISO_RE.test(c.dateKey) ? c.dateKey.slice(0, 7) : 'other';
      let g = groups.find((x) => x.key === key);
      if (!g) {
        const label =
          key === 'other' ? 'Schedule days' : `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;
        g = { key, label, cols: [] };
        groups.push(g);
      }
      g.cols.push(c);
    });
    return groups;
  }, [dateColumns]);

  const originalTypeOf = (lineId: string, dateKey: string) =>
    baseLines.find((l) => l.id === lineId)?.shiftsByDate[dateKey]?.type ?? 'OFF';

  const startPattern = () =>
    setState((s) => {
      const targetWeekly = targetHours / (dateColumns.length / 7 || 1);
      return { ...s, usePattern: true, autoBuild: false, pattern: s.pattern ?? defaultPatternConfig(role, dataset.lines.length, weights, targetWeekly) };
    });

  // Pattern changes rebuild every line, so edits on the old pattern lines no longer line up
  const changePattern = (cfg: PatternConfig) =>
    setState((s) => {
      const edits = Object.fromEntries(Object.entries(s.edits).filter(([id]) => !id.startsWith('pattern-')));
      return { ...s, pattern: cfg, edits, removed: keepNonPatternRemoved(s.removed) };
    });

  /* ---------- auto-build ---------- */
  // Today's thinnest day per shift is the starting minimum
  const todayMins = useMemo(() => {
    const m = { AM: 0, PM: 0, MID: 0 };
    WORK_SHIFTS.forEach((t) => {
      const v = dateColumns.map((c) => todayCoverage[c.dateKey]?.[t] ?? 0);
      m[t] = v.length ? Math.min(...v) : 0;
    });
    return m;
  }, [dateColumns, todayCoverage]);
  const optimizer: OptimizerSettings = state.optimizer ?? defaultOptimizerSettings(todayMins, dataset.lines.length);
  const [buildResult, setBuildResult] = useState<OptimizeResult | { error: string } | null>(null);
  const [builtWith, setBuiltWith] = useState<string | null>(null);
  const autoBuildOn = !!state.autoBuild;

  const startAutoBuild = () =>
    setState((s) => ({ ...s, autoBuild: true, optimizer: s.optimizer ?? defaultOptimizerSettings(todayMins, dataset.lines.length) }));

  const runAutoBuild = () => {
    const splitGroup = state.pattern?.groups.find((g) => g.split);
    const res = optimizeBid(optimizer, dateColumns, role, splitGroup?.split, splitGroup?.shiftHours ?? 8);
    setBuildResult(res);
    setBuiltWith(JSON.stringify(optimizer));
    if ('error' in res) return;
    setState((s) => {
      const edits = Object.fromEntries(Object.entries(s.edits).filter(([id]) => !id.startsWith('pattern-')));
      return { ...s, autoBuild: true, optimizer, usePattern: true, pattern: res.config, edits, removed: keepNonPatternRemoved(s.removed) };
    });
  };

  const step = (n: number) => (patternOn || autoBuildOn ? n + 1 : n);

  const visibleLines = onlyChanged
    ? lines.filter((l) => l.proposedKind !== 'existing' || l.editedDates.size > 0)
    : lines;

  return (
    <div className="flex flex-col gap-4">
      {/* Intro + summary */}
      <div className="surface-3d rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center gap-4 shrink-0">
        <div className="flex items-start gap-3 flex-1 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-b from-swa-yellow to-amber-500 text-swa-blue-dark flex items-center justify-center shrink-0 shadow-sm">
            <PencilLine className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">Proposed bid · {activeSheetName}</h2>
            <p className="text-[13px] text-slate-600">
              A sandbox to try ideas. Pick busy days, add extra staff and tap any shift to change it. Saved in this
              browser only and your original file is never changed.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-4 gap-2 shrink-0">
          <Stat label="Days" value={selectedDays.length} />
          <Stat label="Extra shifts" value={extraShifts} />
          <Stat label="New lines" value={newLines} />
          <Stat label="Edits" value={editedCells} />
        </div>
        <div className="flex gap-2 shrink-0">
          <button onClick={handleExport} className="btn-3d flex-1 flex items-center justify-center gap-2 rounded-xl bg-swa-blue text-white px-4 py-2.5 text-[13px] font-bold">
            <Download className="w-4 h-4" />
            Export
          </button>
          <button
            onClick={resetAll}
            className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-[13px] font-semibold text-slate-600 hover:bg-slate-50"
            title="Clear this sandbox"
          >
            <RotateCcw className="w-4 h-4" />
            <span className="hidden sm:inline">Start over</span>
          </button>
        </div>
      </div>

      {/* Start from */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 shrink-0" role="radiogroup" aria-label="Start from">
        <StartCard
          active={!patternOn && !autoBuildOn}
          icon={<ListChecks className="w-5 h-5" />}
          title="Adjust today's lines"
          body="Keep the current bid and add holiday staff or tweak shifts."
          onClick={() => setState((s) => ({ ...s, usePattern: false, autoBuild: false }))}
        />
        <StartCard
          active={autoBuildOn}
          icon={<Sparkles className="w-5 h-5" />}
          title="Auto-build to minimums"
          body="Pick allowed shift types and minimum staff per shift, then build the fewest lines that cover every day."
          onClick={startAutoBuild}
        />
        <StartCard
          active={patternOn && !autoBuildOn}
          icon={<Wand2 className="w-5 h-5" />}
          title="Design a new pattern"
          body="10 or 12 hour lines with 4, 5 or 6 days off in a row. Days off rotate and hours stay the same."
          onClick={startPattern}
        />
      </div>

      {autoBuildOn && (
        <AutoBuild
          settings={optimizer}
          onChange={(o) => setState((s) => ({ ...s, optimizer: o }))}
          onBuild={runAutoBuild}
          result={buildResult}
          stale={!!builtWith && builtWith !== JSON.stringify(optimizer)}
          dateColumns={dateColumns}
          coverage={newCoverage}
          todayCoverage={todayCoverage}
          todayLineCount={dataset.lines.length}
          holidayByDate={holidayByDate}
        />
      )}

      {patternOn && state.pattern && patternLines && (
        <PatternBuilder
          config={state.pattern}
          onChange={changePattern}
          role={role}
          dateColumns={dateColumns}
          todayLines={dataset.lines}
          newLines={keptPatternLines ?? patternLines}
          todayCoverage={todayCoverage}
          newCoverage={patternBaseCoverage}
          targetHours={targetHours}
          weights={weights}
        />
      )}

      {/* Step 1 + 2 */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] gap-4 shrink-0">
        {/* Pick days */}
        <div className="surface-3d rounded-2xl p-4 sm:p-5">
          <StepTitle n={step(1)} icon={<CalendarPlus className="w-4 h-4" />} title="Pick the days that need more staff" />

          <div className="mt-3 flex flex-col md:flex-row md:items-center gap-3">
            <span className="text-[12px] font-semibold text-slate-600">Each day I pick gets</span>
            <div className="flex flex-wrap gap-2">
              {WORK_SHIFTS.map((s) => (
                <Stepper
                  key={s}
                  label={s}
                  tint={SHIFT_TINT[s]}
                  value={defaults[s]}
                  onChange={(v) => setDefaults((d) => ({ ...d, [s]: Math.max(0, Math.min(20, v)) }))}
                />
              ))}
            </div>
          </div>

          {holidays.length > 0 && (
            <div className="mt-4">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                  <PartyPopper className="w-3.5 h-3.5 text-swa-red" />
                  Holidays in this bid
                </span>
                <button onClick={addAllHolidays} className="text-[12px] font-semibold text-swa-blue hover:underline">
                  Add all
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {holidays.map((h) => {
                  const on = !!state.surges[h.dateKey];
                  return (
                    <button
                      key={h.dateKey}
                      onClick={() => toggleDay(h.dateKey)}
                      aria-pressed={on}
                      className={`rounded-full border px-3 py-1 text-[12px] font-semibold transition-colors ${
                        on
                          ? 'bg-swa-red text-white border-swa-red'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-swa-red/50'
                      }`}
                    >
                      {h.name}
                      <span className={`ml-1.5 font-normal ${on ? 'text-white/80' : 'text-slate-400'}`}>
                        {colByKey[h.dateKey]?.displayDate}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 items-start">
            {months.map((m) => (
              <MonthCalendar
                key={m.key}
                label={m.label}
                cols={m.cols}
                isCalendar={m.key !== 'other'}
                surges={state.surges}
                holidayByDate={holidayByDate}
                onToggle={toggleDay}
              />
            ))}
          </div>
        </div>

        {/* Selected days */}
        <div className="surface-3d rounded-2xl p-4 sm:p-5 flex flex-col xl:max-h-[640px]">
          <StepTitle n={step(2)} icon={<Users className="w-4 h-4" />} title="Fine-tune extra staff" />
          {selectedDays.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-10">
              <Sparkles className="w-8 h-8 text-swa-yellow mb-2" />
              <p className="text-[13px] font-semibold text-slate-700">No days picked yet</p>
              <p className="text-[12px] text-slate-500 mt-1 max-w-[240px]">
                Tap a holiday or any day on the calendar. New lines are built for you automatically.
              </p>
            </div>
          ) : (
            <ul className="mt-3 space-y-2 overflow-y-auto pr-1 -mr-1">
              {selectedDays.map((d) => {
                const col = colByKey[d];
                const s = state.surges[d];
                return (
                  <li key={d} className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[13px] font-bold text-slate-900">
                          {col.dayOfWeek} {col.displayDate}
                        </div>
                        {holidayByDate[d] && (
                          <div className="text-[11px] font-semibold text-swa-red truncate">{holidayByDate[d]}</div>
                        )}
                      </div>
                      <button
                        onClick={() => toggleDay(d)}
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-swa-red hover:bg-white"
                        aria-label={`Remove ${col.displayDate}`}
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {WORK_SHIFTS.map((sh) => (
                        <Stepper
                          key={sh}
                          small
                          label={sh}
                          tint={SHIFT_TINT[sh]}
                          value={s[sh]}
                          sub={`${baseCoverage[d]?.[sh] ?? 0}→${newCoverage[d]?.[sh] ?? 0}`}
                          onChange={(v) => setSurge(d, sh, v)}
                        />
                      ))}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Step 3: lines */}
      <div className="surface-3d rounded-2xl flex flex-col overflow-hidden shrink-0 lg:min-h-[480px]">
        <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center gap-2">
          <StepTitle n={step(3)} icon={<PencilLine className="w-4 h-4" />} title="Review & edit lines" />
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <button
              onClick={() => setOnlyChanged((v) => !v)}
              aria-pressed={onlyChanged}
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[12px] font-semibold ${
                onlyChanged ? 'bg-swa-blue-light border-swa-blue/40 text-swa-blue-dark' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              {onlyChanged ? 'New & changed only' : 'All lines'}
            </button>
            {deletedCount > 0 && (
              <button
                onClick={restoreAll}
                className="flex items-center gap-1.5 rounded-xl border border-swa-red/30 bg-white px-3 py-1.5 text-[12px] font-semibold text-swa-red hover:bg-swa-red/5"
                title="Bring back every deleted line"
              >
                <Undo2 className="w-3.5 h-3.5" />
                Restore {deletedCount} deleted
              </button>
            )}
            <button
              onClick={() => setState((s) => ({ ...s, blankLines: s.blankLines + 1 }))}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[12px] font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Plus className="w-3.5 h-3.5" />
              Blank line
            </button>
          </div>
        </div>
        <div className="px-4 py-2 text-[12px] text-slate-500 flex items-center gap-1.5 border-b border-slate-100 bg-slate-50/60">
          <Info className="w-3.5 h-3.5 text-swa-blue shrink-0" />
          Tap a shift to cycle OFF → AM → PM → MID. Changed shifts get a yellow dot. Tap the trash can to delete a line. The
          top rows show staff per shift, with the change in green or red.
        </div>

        <div className="grid-scroll flex-1 overflow-auto max-h-[70dvh]">
          <table className="border-separate border-spacing-0 text-xs w-max min-w-full">
            <thead className="sticky top-0 z-30">
              <tr>
                <th className="sticky left-0 z-40 bg-slate-50 border-b border-r border-slate-200 px-3 py-2 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500 sticky-edge" style={{ width: ID_COL, minWidth: ID_COL }}>
                  Line
                </th>
                {dateColumns.map((col) => {
                  const picked = !!state.surges[col.dateKey];
                  return (
                    <th
                      key={col.dateKey}
                      className={`border-b border-r border-slate-200 px-1 py-1.5 text-center min-w-[64px] ${
                        picked ? 'bg-swa-red/10 text-swa-red' : col.isWeekend ? 'bg-swa-blue-light text-swa-blue-dark' : 'bg-slate-50 text-slate-600'
                      }`}
                      title={holidayByDate[col.dateKey] || undefined}
                    >
                      <div className="text-[10px] uppercase tracking-wider font-bold">{col.dayOfWeek}</div>
                      <div className="font-tabular text-[11px] font-semibold whitespace-nowrap">{col.displayDate}</div>
                      {holidayByDate[col.dateKey] && <div className="mx-auto mt-0.5 w-1.5 h-1.5 rounded-full bg-swa-red" />}
                    </th>
                  );
                })}
              </tr>
              {WORK_SHIFTS.map((sh) => (
                <tr key={sh}>
                  <th className={`sticky left-0 z-40 bg-white border-b border-r border-slate-200 px-3 py-1 text-left text-[11px] font-bold sticky-edge ${SHIFT_TINT[sh]}`} style={{ width: ID_COL, minWidth: ID_COL }}>
                    {sh} staff
                  </th>
                  {dateColumns.map((col) => {
                    const before = baseCoverage[col.dateKey]?.[sh] ?? 0;
                    const after = newCoverage[col.dateKey]?.[sh] ?? 0;
                    const diff = after - before;
                    return (
                      <th key={col.dateKey} className="bg-white border-b border-r border-slate-200 px-1 py-1 text-center font-tabular text-[11px]">
                        <span className="font-bold text-slate-800">{after}</span>
                        {diff !== 0 && (
                          <span className={`ml-1 text-[10px] font-bold ${diff > 0 ? 'text-emerald-600' : 'text-swa-red'}`}>
                            {diff > 0 ? `+${diff}` : diff}
                          </span>
                        )}
                      </th>
                    );
                  })}
                </tr>
              ))}
              <tr>
                <th className="sticky left-0 z-40 bg-white border-b border-r border-slate-200 px-3 py-1 text-left text-[11px] font-bold text-slate-600 sticky-edge" style={{ width: ID_COL, minWidth: ID_COL }}>
                  Staff hours
                </th>
                {dateColumns.map((col) => {
                  const before = dutyHoursOn(dataset.lines, col.dateKey);
                  const after = dutyHoursOn(lines, col.dateKey);
                  const diff = Math.round(after - before);
                  return (
                    <th key={col.dateKey} className="bg-white border-b border-r border-slate-200 px-1 py-1 text-center font-tabular text-[11px]">
                      <span className="font-bold text-slate-800">{Math.round(after)}</span>
                      {diff !== 0 && (
                        <span className={`ml-1 text-[10px] font-bold ${diff > 0 ? 'text-emerald-600' : 'text-swa-red'}`}>
                          {diff > 0 ? `+${diff}` : diff}
                        </span>
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {visibleLines.length === 0 && (
                <tr>
                  <td colSpan={dateColumns.length + 1} className="py-12 text-center text-[13px] text-slate-500">
                    Nothing changed yet. Pick a day above or tap a shift.
                  </td>
                </tr>
              )}
              {visibleLines.map((line, i) => {
                const isNew = line.proposedKind !== 'existing';
                const rowBg = isNew ? 'bg-amber-50' : i % 2 ? 'bg-slate-50' : 'bg-white';
                return (
                  <tr key={line.id} className={`${rowBg} hover:bg-swa-blue-light`}>
                    <td className="sticky left-0 z-20 bg-inherit border-b border-r border-slate-200 px-3 py-1.5 sticky-edge" style={{ width: ID_COL, minWidth: ID_COL }}>
                      <div className="flex items-center justify-between gap-1">
                        <div className="min-w-0">
                          <div className="font-tabular font-bold text-[12px] text-slate-900 truncate">{line.lineNumber}</div>
                          <div className="text-[10px] text-slate-500 truncate">
                            {isNew ? (
                              <span className="font-bold text-amber-700">NEW</span>
                            ) : line.editedDates.size ? (
                              <span className="font-bold text-amber-700">{line.editedDates.size} edited</span>
                            ) : (
                              line.role
                            )}
                            <span className="text-slate-400"> · {line.totalHoursWorked}h · {line.totalDaysOff} off · {line.fullWeekendsOff} wknds</span>
                          </div>
                        </div>
                        <button
                          onClick={() => deleteLine(line.id, line.lineNumber)}
                          className="w-7 h-7 -mr-1.5 shrink-0 rounded-lg flex items-center justify-center text-slate-400 hover:text-swa-red hover:bg-white"
                          title={`Delete ${line.lineNumber}`}
                          aria-label={`Delete ${line.lineNumber}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                    {dateColumns.map((col) => {
                      const shift = line.shiftsByDate[col.dateKey] || { raw: '', type: 'OFF' as const };
                      const style = getShiftStyles(shift.type);
                      const edited = line.editedDates.has(col.dateKey);
                      return (
                        <td key={col.dateKey} className="border-b border-r border-slate-200 p-1 text-center">
                          <button
                            onClick={() =>
                              cycleCell(
                                line.id,
                                col.dateKey,
                                shift.type,
                                line.proposedKind === 'existing' ? originalTypeOf(line.id, col.dateKey) : undefined
                              )
                            }
                            className={`shift-cell relative w-full rounded-md px-1 py-1 text-[11px] font-bold ${style.bg}`}
                            title={`${line.lineNumber} · ${col.dayOfWeek} ${col.displayDate}: ${shift.raw || 'OFF'} (tap to change)`}
                          >
                            {shift.type}
                            {edited && <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-swa-yellow ring-2 ring-white" />}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {undo && (
        <div className="pop-in fixed bottom-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-md" role="status">
          <div className="surface-3d rounded-2xl px-4 py-2.5 flex items-center gap-3">
            <Trash2 className="w-4 h-4 text-swa-red shrink-0" />
            <div className="flex-1 min-w-0 text-[13px] text-slate-700 truncate">
              Deleted <span className="font-bold text-slate-900">{undo.label}</span>
            </div>
            <button
              onClick={() => restoreLine(undo.id)}
              className="btn-3d flex items-center gap-1.5 rounded-xl bg-swa-blue text-white px-3 py-1.5 text-[12px] font-bold"
            >
              <Undo2 className="w-3.5 h-3.5" />
              Undo
            </button>
            <button
              onClick={() => setUndo(null)}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              aria-label="Dismiss"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

/* ---------- pieces ---------- */

const Stat: React.FC<{ label: string; value: number }> = ({ label, value }) => (
  <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-1.5 text-center min-w-[68px]">
    <div className="text-lg font-extrabold text-slate-900 font-tabular leading-tight">{value}</div>
    <div className="text-[10px] font-semibold text-slate-500 whitespace-nowrap">{label}</div>
  </div>
);

const StepTitle: React.FC<{ n: number; icon: React.ReactNode; title: string }> = ({ n, icon, title }) => (
  <div className="flex items-center gap-2">
    <span className="w-6 h-6 rounded-full bg-swa-blue text-white text-[11px] font-extrabold flex items-center justify-center">{n}</span>
    <span className="text-swa-blue">{icon}</span>
    <h3 className="text-[14px] font-extrabold text-slate-900">{title}</h3>
  </div>
);

const Stepper: React.FC<{
  label: string;
  tint: string;
  value: number;
  sub?: string;
  small?: boolean;
  onChange: (v: number) => void;
}> = ({ label, tint, value, sub, small, onChange }) => (
  <div className={`flex items-center gap-1 rounded-xl border border-slate-200 bg-white ${small ? 'pl-2 pr-1 py-0.5' : 'pl-2.5 pr-1 py-1'}`}>
    <span className={`text-[12px] font-extrabold ${tint} ${small ? 'w-8' : 'w-9'}`}>{label}</span>
    <button
      onClick={() => onChange(value - 1)}
      disabled={value <= 0}
      className="w-6 h-6 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 disabled:opacity-30"
      aria-label={`Fewer ${label}`}
    >
      <Minus className="w-3.5 h-3.5" />
    </button>
    <span className="text-[13px] font-extrabold text-slate-400">+</span>
    <NumberField value={value} min={0} max={20} onChange={onChange} label={`Extra ${label}`} className="!w-7 -ml-1" />
    <button
      onClick={() => onChange(value + 1)}
      className="w-6 h-6 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100"
      aria-label={`More ${label}`}
    >
      <Plus className="w-3.5 h-3.5" />
    </button>
    {sub && <span className="ml-0.5 mr-1 text-[10px] text-slate-400 font-tabular" title="Staff before → after">{sub}</span>}
  </div>
);

const MonthCalendar: React.FC<{
  label: string;
  cols: DateColumnInfo[];
  isCalendar: boolean;
  surges: Record<string, Surge>;
  holidayByDate: Record<string, string>;
  onToggle: (dateKey: string) => void;
}> = ({ label, cols, isCalendar, surges, holidayByDate, onToggle }) => {
  const lead = isCalendar ? cols[0].dayIndex : 0;
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3">
      <div className="text-[13px] font-extrabold text-slate-900 mb-2">{label}</div>
      {isCalendar && (
        <div className="grid grid-cols-7 gap-1 mb-1">
          {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
            <div key={i} className="text-center text-[10px] font-bold text-slate-400">
              {d}
            </div>
          ))}
        </div>
      )}
      <div className={isCalendar ? 'grid grid-cols-7 gap-1' : 'flex flex-wrap gap-1'}>
        {Array.from({ length: lead }).map((_, i) => (
          <div key={`lead-${i}`} />
        ))}
        {cols.map((c) => {
          const s = surges[c.dateKey];
          const total = surgeTotal(s);
          const holiday = holidayByDate[c.dateKey];
          const day = isCalendar ? Number(c.dateKey.slice(8, 10)) : c.displayDate;
          return (
            <button
              key={c.dateKey}
              onClick={() => onToggle(c.dateKey)}
              aria-pressed={!!s}
              title={`${c.dayOfWeek} ${c.displayDate}${holiday ? ` · ${holiday}` : ''}${s ? ` · +${s.AM} AM, +${s.PM} PM, +${s.MID} MID` : ''}`}
              className={`relative h-9 rounded-lg text-[12px] font-bold transition-all ${
                isCalendar ? '' : 'px-2'
              } ${
                s
                  ? 'bg-swa-blue text-white shadow-[0_6px_12px_-6px_rgb(48_76_178/0.8)]'
                  : holiday
                  ? 'bg-swa-red/10 text-swa-red hover:bg-swa-red/20'
                  : c.isWeekend
                  ? 'bg-swa-blue-light/70 text-swa-blue-dark hover:bg-swa-blue-light'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              {day}
              {s && (
                <span className="absolute -top-1.5 -right-1.5 min-w-4 h-4 px-0.5 rounded-full bg-swa-yellow text-swa-blue-dark text-[9px] font-extrabold flex items-center justify-center ring-2 ring-white">
                  +{total}
                </span>
              )}
              {!s && holiday && <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-swa-red" />}
            </button>
          );
        })}
      </div>
    </div>
  );
};

function dutyHoursOn(lines: { shiftsByDate: Record<string, { type: string; durationHours?: number }>; slots?: number }[], dateKey: string) {
  return lines.reduce((acc, l) => {
    const sh = l.shiftsByDate[dateKey];
    return sh && sh.type !== 'OFF' ? acc + (sh.durationHours || 8) * (l.slots && l.slots > 0 ? l.slots : 1) : acc;
  }, 0);
}

const StartCard: React.FC<{ active: boolean; icon: React.ReactNode; title: string; body: string; onClick: () => void }> = ({
  active,
  icon,
  title,
  body,
  onClick
}) => (
  <button
    role="radio"
    aria-checked={active}
    onClick={onClick}
    className={`text-left rounded-2xl border-2 p-4 flex items-start gap-3 transition-all ${
      active ? 'border-swa-blue bg-white shadow-[var(--shadow-2)]' : 'border-transparent bg-white/60 hover:bg-white hover:border-slate-200'
    }`}
  >
    <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${active ? 'bg-swa-blue text-white' : 'bg-slate-100 text-slate-500'}`}>
      {icon}
    </span>
    <span className="flex-1">
      <span className="flex items-center gap-2 text-[14px] font-extrabold text-slate-900">
        {title}
        {active && <span className="text-[10px] font-bold uppercase tracking-wider text-swa-blue">Selected</span>}
      </span>
      <span className="block text-[12px] text-slate-500 mt-0.5">{body}</span>
    </span>
  </button>
);
