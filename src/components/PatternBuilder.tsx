/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo } from 'react';
import { Repeat, Clock, Plus, Minus, X, Scale, Users, Sunrise, Sun, Moon, Wand2 } from 'lucide-react';
import { DateColumnInfo, ScheduleLine } from '../types/schedule';
import {
  PATTERN_PRESETS,
  PatternConfig,
  Rotation,
  WorkShift,
  cycleLength,
  defaultShiftDefs,
  enabledTypes,
  endTime,
  proportionalMix,
  weeklyHours
} from '../utils/patterns';
import { DayCoverage } from '../utils/proposedBid';

interface PatternBuilderProps {
  config: PatternConfig;
  onChange: (cfg: PatternConfig) => void;
  role: string;
  dateColumns: DateColumnInfo[];
  todayLines: ScheduleLine[];
  newLines: ScheduleLine[];
  todayCoverage: Record<string, DayCoverage>;
  newCoverage: Record<string, DayCoverage>;
  targetHours: number;
  weights: Record<WorkShift, number>;
}

const TYPE_META: Record<WorkShift, { label: string; icon: React.ReactNode; tint: string }> = {
  AM: { label: 'AM / Day', icon: <Sunrise className="w-4 h-4 text-amber-600" />, tint: 'text-amber-700' },
  PM: { label: 'PM / Swing', icon: <Sun className="w-4 h-4 text-orange-600" />, tint: 'text-orange-700' },
  MID: { label: 'MID / Night', icon: <Moon className="w-4 h-4 text-indigo-600" />, tint: 'text-indigo-700' }
};

const ROTATIONS: { id: Rotation; label: string; hint: string }[] = [
  { id: 'fixed', label: 'Same shift', hint: 'Each line keeps one shift type' },
  { id: 'block', label: 'Rotate every block', hint: 'Switch shift after each stretch of work days' },
  { id: 'twoBlocks', label: 'Every 2 blocks', hint: 'Switch shift after two work stretches' },
  { id: 'cycle', label: 'Every full cycle', hint: 'Switch shift once the whole pattern repeats' }
];

const range = (nums: number[]) => (nums.length ? `${Math.min(...nums)}–${Math.max(...nums)}` : '–');
const avg = (nums: number[]) => (nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0);

export const PatternBuilder: React.FC<PatternBuilderProps> = ({
  config,
  onChange,
  role,
  dateColumns,
  todayLines,
  newLines,
  todayCoverage,
  newCoverage,
  targetHours,
  weights
}) => {
  const weeks = dateColumns.length / 7 || 1;
  const todayWeekly = targetHours / weeks;
  const types = enabledTypes(config);
  const L = cycleLength(config.blocks);
  const patternWeekly = weeklyHours(config);
  const shiftsToAdjust = Math.round((patternWeekly * weeks - targetHours) / config.shiftHours);

  const closestPresetId = useMemo(() => {
    let best = PATTERN_PRESETS[0].id;
    let bestDiff = Infinity;
    PATTERN_PRESETS.forEach((p) => {
      const diff = Math.abs(weeklyHours(p) - todayWeekly);
      if (diff < bestDiff) (bestDiff = diff), (best = p.id);
    });
    return best;
  }, [todayWeekly]);

  const set = (patch: Partial<PatternConfig>) => onChange({ ...config, ...patch });

  const applyPreset = (id: string) => {
    const p = PATTERN_PRESETS.find((x) => x.id === id);
    if (!p) return;
    const shifts = p.shiftHours === config.shiftHours ? config.shifts : defaultShiftDefs(p.shiftHours, role);
    const next: PatternConfig = { ...config, presetId: p.id, shiftHours: p.shiftHours, blocks: p.blocks.map((b) => ({ ...b })), shifts };
    next.mix = proportionalMix(next.lineCount, enabledTypes(next), weights);
    onChange(next);
  };

  const setShiftHours = (h: number) => {
    const next: PatternConfig = { ...config, presetId: 'custom', shiftHours: h, shifts: defaultShiftDefs(h, role) };
    next.mix = proportionalMix(next.lineCount, enabledTypes(next), weights);
    onChange(next);
  };

  const setBlock = (i: number, patch: Partial<{ on: number; off: number }>) =>
    set({
      presetId: 'custom',
      blocks: config.blocks.map((b, bi) => (bi === i ? { on: Math.max(1, Math.min(14, patch.on ?? b.on)), off: Math.max(0, Math.min(14, patch.off ?? b.off)) } : b))
    });

  const toggleType = (t: WorkShift) => {
    const enabled = !config.shifts[t].enabled;
    if (!enabled && types.length === 1) return; // keep at least one shift type
    const next: PatternConfig = { ...config, shifts: { ...config.shifts, [t]: { ...config.shifts[t], enabled } } };
    next.mix = proportionalMix(next.lineCount, enabledTypes(next), weights);
    onChange(next);
  };

  const setLineCount = (n: number) => {
    const lineCount = Math.max(1, Math.min(200, n));
    const mixTotal = types.reduce((a, t) => a + config.mix[t], 0);
    onChange({ ...config, lineCount, mix: proportionalMix(lineCount, types, mixTotal ? config.mix : weights) });
  };

  const setMix = (t: WorkShift, v: number) => {
    const mix = { ...config.mix, [t]: Math.max(0, v) };
    const lineCount = types.reduce((a, x) => a + mix[x], 0) || 1;
    onChange({ ...config, mix, lineCount });
  };

  // Summary numbers
  const hoursToday = todayLines.map((l) => l.totalHoursWorked);
  const hoursNew = newLines.map((l) => l.totalHoursWorked);
  const covRange = (cov: Record<string, DayCoverage>, t: WorkShift) =>
    range(dateColumns.map((c) => cov[c.dateKey]?.[t] ?? 0));
  const dutyHours = (lines: ScheduleLine[]) => lines.reduce((a, l) => a + l.totalHoursWorked * (l.slots || 1), 0);

  // First line's first two cycles, as a preview strip
  const preview: boolean[] = [];
  config.blocks.forEach((b) => {
    for (let i = 0; i < b.on; i++) preview.push(true);
    for (let i = 0; i < b.off; i++) preview.push(false);
  });

  return (
    <div className="surface-3d rounded-2xl p-4 sm:p-5 space-y-5">
      <div className="flex flex-col md:flex-row md:items-end gap-2 justify-between">
        <div>
          <h3 className="text-[15px] font-extrabold text-slate-900 flex items-center gap-2">
            <Wand2 className="w-4.5 h-4.5 text-swa-blue" />
            Design a new way of bidding
          </h3>
          <p className="text-[13px] text-slate-600 mt-0.5">
            Today: <b>{todayLines.length} lines</b> averaging <b>{Math.round(targetHours)} h</b> each (about{' '}
            <b>{todayWeekly.toFixed(1)} h/week</b>). Pick a pattern and the new lines are built and staggered for you.
          </p>
        </div>
      </div>

      {/* Presets */}
      <div>
        <Label>1 · Pick a pattern</Label>
        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2">
          {PATTERN_PRESETS.map((p) => {
            const active = config.presetId === p.id;
            const wk = weeklyHours(p);
            return (
              <button
                key={p.id}
                onClick={() => applyPreset(p.id)}
                aria-pressed={active}
                className={`relative text-left rounded-xl border p-2.5 transition-all ${
                  active ? 'bg-swa-blue text-white border-swa-blue shadow-[0_8px_18px_-10px_rgb(48_76_178/0.9)]' : 'bg-white border-slate-200 hover:border-swa-blue/40'
                }`}
              >
                {p.id === closestPresetId && (
                  <span className="absolute -top-2 right-2 rounded-full bg-swa-yellow text-swa-blue-dark text-[9px] font-extrabold px-1.5 py-0.5">
                    CLOSEST
                  </span>
                )}
                <div className="text-[13px] font-extrabold leading-tight">{p.name}</div>
                <div className={`text-[11px] ${active ? 'text-white/80' : 'text-slate-500'}`}>{p.blurb}</div>
                <div className={`mt-1 text-[11px] font-bold font-tabular ${active ? 'text-swa-yellow' : 'text-swa-blue'}`}>{wk.toFixed(1)} h/wk</div>
              </button>
            );
          })}
          <div
            className={`text-left rounded-xl border p-2.5 ${config.presetId === 'custom' ? 'bg-swa-blue text-white border-swa-blue' : 'bg-slate-50 border-dashed border-slate-300 text-slate-600'}`}
          >
            <div className="text-[13px] font-extrabold leading-tight">Custom</div>
            <div className={`text-[11px] ${config.presetId === 'custom' ? 'text-white/80' : 'text-slate-500'}`}>Edit below</div>
            <div className={`mt-1 text-[11px] font-bold font-tabular ${config.presetId === 'custom' ? 'text-swa-yellow' : 'text-slate-500'}`}>
              {config.presetId === 'custom' ? `${patternWeekly.toFixed(1)} h/wk` : '—'}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Shift length + cycle */}
        <div className="control-group space-y-3">
          <Label icon={<Clock className="w-3.5 h-3.5" />}>2 · Shift length & days off</Label>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[12px] font-semibold text-slate-600 w-20">Shift length</span>
            <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200">
              {[8, 10, 12].map((h) => (
                <button
                  key={h}
                  onClick={() => setShiftHours(h)}
                  aria-pressed={config.shiftHours === h}
                  className={`rounded-lg px-3 py-1 text-[12px] font-bold ${config.shiftHours === h ? 'bg-white text-swa-blue-dark shadow-sm' : 'text-slate-600'}`}
                >
                  {h} hours
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            {config.blocks.map((b, i) => (
              <div key={i} className="flex items-center gap-2 flex-wrap">
                <span className="text-[12px] font-semibold text-slate-600 w-20">{config.blocks.length > 1 ? `Stretch ${i + 1}` : 'Repeat'}</span>
                <MiniStepper label="work" value={b.on} onChange={(v) => setBlock(i, { on: v })} />
                <MiniStepper label="off" value={b.off} onChange={(v) => setBlock(i, { off: v })} />
                {config.blocks.length > 1 && (
                  <button
                    onClick={() => set({ presetId: 'custom', blocks: config.blocks.filter((_, bi) => bi !== i) })}
                    className="p-1 rounded-md text-slate-400 hover:text-swa-red"
                    aria-label="Remove stretch"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
            {config.blocks.length < 4 && (
              <button
                onClick={() => set({ presetId: 'custom', blocks: [...config.blocks, { on: 2, off: 2 }] })}
                className="text-[12px] font-semibold text-swa-blue hover:underline"
              >
                + Add another stretch (for patterns like 2-2-3)
              </button>
            )}
          </div>

          <div>
            <div className="text-[11px] text-slate-500 mb-1">
              One cycle = {L} days · {patternWeekly.toFixed(1)} h/week on average
            </div>
            <div className="flex flex-wrap gap-0.5">
              {preview.map((w, i) => (
                <span
                  key={i}
                  className={`w-5 h-5 rounded text-[9px] font-bold flex items-center justify-center ${w ? 'bg-swa-blue text-white' : 'bg-emerald-50 text-emerald-700 border border-emerald-100'}`}
                  title={`Day ${i + 1}: ${w ? 'work' : 'off'}`}
                >
                  {w ? 'W' : '·'}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Shift types + rotation */}
        <div className="control-group space-y-3">
          <Label icon={<Repeat className="w-3.5 h-3.5" />}>3 · Shift types & rotation</Label>
          <div className="space-y-1.5">
            {(['AM', 'PM', 'MID'] as WorkShift[]).map((t) => {
              const def = config.shifts[t];
              return (
                <div key={t} className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 ${def.enabled ? 'bg-white border-slate-200' : 'bg-slate-50 border-slate-100 opacity-70'}`}>
                  <input
                    type="checkbox"
                    checked={def.enabled}
                    onChange={() => toggleType(t)}
                    className="w-4 h-4 accent-[#304CB2] cursor-pointer"
                    aria-label={`Use ${TYPE_META[t].label}`}
                  />
                  {TYPE_META[t].icon}
                  <span className={`text-[12px] font-bold w-24 ${TYPE_META[t].tint}`}>{TYPE_META[t].label}</span>
                  <input
                    type="time"
                    value={def.start}
                    disabled={!def.enabled}
                    onChange={(e) => set({ shifts: { ...config.shifts, [t]: { ...def, start: e.target.value || def.start } } })}
                    className="rounded-md border border-slate-200 px-1.5 py-0.5 text-[12px] font-tabular disabled:bg-transparent"
                    aria-label={`${TYPE_META[t].label} start time`}
                  />
                  <span className="text-[12px] text-slate-500 font-tabular">→ {endTime(def.start, config.shiftHours)}</span>
                </div>
              );
            })}
          </div>

          <div>
            <div className="grid grid-cols-2 gap-1.5">
              {ROTATIONS.map((r) => (
                <button
                  key={r.id}
                  onClick={() => set({ rotation: r.id })}
                  aria-pressed={config.rotation === r.id}
                  disabled={r.id !== 'fixed' && types.length < 2}
                  title={r.hint}
                  className={`text-left rounded-xl border px-2.5 py-1.5 transition-colors disabled:opacity-40 ${
                    config.rotation === r.id ? 'bg-swa-blue-light border-swa-blue/50 text-swa-blue-dark' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-[12px] font-bold">{r.label}</div>
                  <div className="text-[10px] text-slate-500 leading-tight">{r.hint}</div>
                </button>
              ))}
            </div>
            {config.rotation !== 'fixed' && (
              <p className="mt-1.5 text-[11px] text-slate-500">Rotates forward ({types.join(' → ')}), which is easiest on sleep.</p>
            )}
          </div>
        </div>
      </div>

      {/* Lines & hours */}
      <div className="control-group space-y-3">
        <Label icon={<Users className="w-3.5 h-3.5" />}>4 · Lines & hours</Label>
        <div className="flex flex-col lg:flex-row lg:items-start gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[12px] font-semibold text-slate-600 w-20">Lines</span>
              <MiniStepper label="lines" value={config.lineCount} onChange={setLineCount} />
              {config.lineCount !== todayLines.length && (
                <button onClick={() => setLineCount(todayLines.length)} className="text-[12px] font-semibold text-swa-blue hover:underline">
                  Same as today ({todayLines.length})
                </button>
              )}
            </div>
            {config.rotation === 'fixed' && (
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[12px] font-semibold text-slate-600 w-20">Lines per shift</span>
                {types.map((t) => (
                  <MiniStepper key={t} label={t} value={config.mix[t]} onChange={(v) => setMix(t, v)} />
                ))}
                <button
                  onClick={() => set({ mix: proportionalMix(config.lineCount, types, weights) })}
                  className="text-[12px] font-semibold text-swa-blue hover:underline"
                >
                  Match today's mix
                </button>
              </div>
            )}
          </div>

          <label className="flex items-start gap-3 rounded-xl bg-white border border-slate-200 p-3 cursor-pointer lg:ml-auto lg:max-w-md">
            <input
              type="checkbox"
              checked={config.matchHours}
              onChange={(e) => set({ matchHours: e.target.checked })}
              className="mt-0.5 w-4 h-4 accent-[#304CB2] cursor-pointer"
            />
            <span>
              <span className="flex items-center gap-1.5 text-[13px] font-bold text-slate-900">
                <Scale className="w-4 h-4 text-swa-blue" />
                Keep today's hours per line (~{Math.round(targetHours)} h)
              </span>
              <span className="block text-[12px] text-slate-500 mt-0.5">
                {shiftsToAdjust === 0
                  ? 'This pattern already matches today’s hours.'
                  : shiftsToAdjust > 0
                  ? `The pattern runs long, so about ${shiftsToAdjust} shift${shiftsToAdjust === 1 ? ' is' : 's are'} dropped per line, on the best-staffed days.`
                  : `The pattern runs short, so about ${-shiftsToAdjust} shift${shiftsToAdjust === -1 ? ' is' : 's are'} added per line, on the thinnest days.`}
              </span>
            </span>
          </label>
        </div>
      </div>

      {/* Today vs new */}
      <div>
        <Label>Today vs. new pattern</Label>
        <div className="overflow-x-auto">
          <table className="w-full max-w-2xl text-[12px]">
            <thead>
              <tr className="text-[10px] uppercase tracking-wider text-slate-400">
                <th className="text-left font-bold py-1.5"></th>
                <th className="text-right font-bold py-1.5 px-2">Today</th>
                <th className="text-right font-bold py-1.5 px-2">New</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <Row label="Lines" a={`${todayLines.length}`} b={`${newLines.length}`} />
              <Row label="Hours per line" a={range(hoursToday)} b={range(hoursNew)} />
              <Row label="Total staff hours" a={`${Math.round(dutyHours(todayLines)).toLocaleString()}`} b={`${Math.round(dutyHours(newLines)).toLocaleString()}`} />
              <Row label="Shift length" a="mostly 8 h" b={`${config.shiftHours} h`} />
              <Row label="Avg days off" a={avg(todayLines.map((l) => l.totalDaysOff)).toFixed(1)} b={avg(newLines.map((l) => l.totalDaysOff)).toFixed(1)} good />
              <Row label="Full weekends off (range)" a={range(todayLines.map((l) => l.fullWeekendsOff))} b={range(newLines.map((l) => l.fullWeekendsOff))} />
              {(['AM', 'PM', 'MID'] as WorkShift[]).map((t) => (
                <Row key={t} label={`${t} staff per day (min–max)`} a={covRange(todayCoverage, t)} b={covRange(newCoverage, t)} />
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[11px] text-slate-400">
          Longer shifts overlap more, so the staff count per shift type is a guide; check the hour-by-hour needs of the operation.
        </p>
      </div>
    </div>
  );
};

const Label: React.FC<{ icon?: React.ReactNode; children: React.ReactNode }> = ({ icon, children }) => (
  <div className="flex items-center gap-1.5 mb-2 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
    {icon}
    {children}
  </div>
);

const MiniStepper: React.FC<{ label: string; value: number; onChange: (v: number) => void }> = ({ label, value, onChange }) => (
  <span className="inline-flex items-center gap-0.5 rounded-xl border border-slate-200 bg-white pl-1 pr-2 py-0.5">
    <button onClick={() => onChange(value - 1)} className="w-6 h-6 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100" aria-label={`Fewer ${label}`}>
      <Minus className="w-3.5 h-3.5" />
    </button>
    <span className="w-6 text-center text-[13px] font-extrabold font-tabular text-slate-900">{value}</span>
    <button onClick={() => onChange(value + 1)} className="w-6 h-6 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100" aria-label={`More ${label}`}>
      <Plus className="w-3.5 h-3.5" />
    </button>
    <span className="text-[11px] font-semibold text-slate-500 ml-0.5">{label}</span>
  </span>
);

const Row: React.FC<{ label: string; a: string; b: string; good?: boolean }> = ({ label, a, b, good }) => {
  const changed = a !== b;
  const better = good && parseFloat(b) > parseFloat(a);
  return (
    <tr>
      <td className="py-1.5 text-slate-600 font-medium">{label}</td>
      <td className="py-1.5 px-2 text-right font-tabular text-slate-500">{a}</td>
      <td className={`py-1.5 px-2 text-right font-tabular font-bold ${better ? 'text-emerald-700' : changed ? 'text-swa-blue-dark' : 'text-slate-700'}`}>{b}</td>
    </tr>
  );
};
