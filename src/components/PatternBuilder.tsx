import React from 'react';
import { Plus, Minus, X, Scale, Sunrise, Sun, Moon, Wand2, RotateCw, CalendarCheck2, ChevronDown, Layers } from 'lucide-react';
import { DateColumnInfo, ScheduleLine } from '../types/schedule';
import {
  PATTERN_PRESETS,
  PatternConfig,
  PatternGroup,
  Rotation,
  SHIFT_TYPES,
  WorkShift,
  cycleLength,
  daysOffRotate,
  defaultShiftDefs,
  enabledTypes,
  endTime,
  makeGroup,
  nextGroupId,
  proportionalMix,
  suggestedWorkDays,
  totalLines,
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
  AM: { label: 'Day / AM', icon: <Sunrise className="w-4 h-4 text-amber-600" />, tint: 'text-amber-700' },
  PM: { label: 'Swing / PM', icon: <Sun className="w-4 h-4 text-orange-600" />, tint: 'text-orange-700' },
  MID: { label: 'Night / MID', icon: <Moon className="w-4 h-4 text-indigo-600" />, tint: 'text-indigo-700' }
};

const ROTATIONS: { id: Rotation; label: string; hint: string }[] = [
  { id: 'fixed', label: 'Keep the same shift', hint: 'Each line always works one shift type' },
  { id: 'block', label: 'Rotate each stretch', hint: 'Next shift type after every days-off break' },
  { id: 'twoBlocks', label: 'Rotate every 2 stretches', hint: 'Next shift type after two breaks' }
];

const GROUP_COLORS = ['bg-swa-blue', 'bg-swa-red', 'bg-amber-500', 'bg-emerald-600', 'bg-indigo-600', 'bg-slate-600'];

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
  const targetWeekly = targetHours / weeks;
  const lines = totalLines(config);

  const updateGroup = (id: string, next: PatternGroup) =>
    onChange({ ...config, groups: config.groups.map((g) => (g.id === id ? next : g)) });

  const addGroup = () => {
    const last = config.groups[config.groups.length - 1];
    // Split lines off the biggest group so the total stays the same
    const biggest = [...config.groups].sort((a, b) => b.lineCount - a.lineCount)[0];
    const take = Math.max(1, Math.floor(biggest.lineCount / 2));
    const hours = last.shiftHours === 12 ? 10 : 12;
    const fresh = makeGroup(nextGroupId(config), hours, 5, take, role, weights, targetWeekly);
    const groups = config.groups.map((g) => (g.id === biggest.id ? resizeGroup(g, g.lineCount - take, weights) : g));
    onChange({ ...config, groups: [...groups.filter((g) => g.lineCount > 0), fresh] });
  };

  const removeGroup = (id: string) => {
    const gone = config.groups.find((g) => g.id === id);
    const rest = config.groups.filter((g) => g.id !== id);
    if (!gone || !rest.length) return;
    rest[0] = resizeGroup(rest[0], rest[0].lineCount + gone.lineCount, weights);
    onChange({ ...config, groups: rest });
  };

  const hoursToday = todayLines.map((l) => l.totalHoursWorked);
  const hoursNew = newLines.map((l) => l.totalHoursWorked);
  const covRange = (cov: Record<string, DayCoverage>, t: WorkShift) => range(dateColumns.map((c) => cov[c.dateKey]?.[t] ?? 0));
  const dutyHours = (ls: ScheduleLine[]) => ls.reduce((a, l) => a + l.totalHoursWorked * (l.slots || 1), 0);

  return (
    <div className="surface-3d rounded-2xl p-4 sm:p-5 space-y-5">
      <div>
        <h3 className="text-[15px] font-extrabold text-slate-900 flex items-center gap-2">
          <Wand2 className="w-4.5 h-4.5 text-swa-blue" />
          Design a new way of bidding
        </h3>
        <p className="text-[13px] text-slate-600 mt-0.5">
          Today: <b>{todayLines.length} lines</b> averaging <b>{Math.round(targetHours)} h</b> each (about{' '}
          <b>{targetWeekly.toFixed(1)} h/week</b>). Every line keeps one shift length, works a stretch, then gets a block of
          days off that rotates through the week.
        </p>
      </div>

      {/* Groups */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
            <Layers className="w-3.5 h-3.5" />
            Line groups · {lines} lines
            {lines !== todayLines.length && <span className="normal-case tracking-normal text-swa-red font-semibold">(today {todayLines.length})</span>}
          </span>
          {config.groups.length < 6 && (
            <button
              onClick={addGroup}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[12px] font-bold text-swa-blue hover:bg-swa-blue-light"
            >
              <Plus className="w-3.5 h-3.5" />
              Add a group
            </button>
          )}
        </div>

        {config.groups.map((g, gi) => (
          <GroupCard
            key={g.id}
            group={g}
            color={GROUP_COLORS[gi % GROUP_COLORS.length]}
            role={role}
            weights={weights}
            targetWeekly={targetWeekly}
            weeks={weeks}
            matchHours={config.matchHours}
            canRemove={config.groups.length > 1}
            onChange={(next) => updateGroup(g.id, next)}
            onRemove={() => removeGroup(g.id)}
          />
        ))}
      </div>

      {/* Hours */}
      <label className="flex items-start gap-3 rounded-xl bg-white border border-slate-200 p-3 cursor-pointer">
        <input
          type="checkbox"
          checked={config.matchHours}
          onChange={(e) => onChange({ ...config, matchHours: e.target.checked })}
          className="mt-0.5 w-4 h-4 accent-[#304CB2] cursor-pointer"
        />
        <span>
          <span className="flex items-center gap-1.5 text-[13px] font-bold text-slate-900">
            <Scale className="w-4 h-4 text-swa-blue" />
            Keep today's hours on every line (~{Math.round(targetHours)} h)
          </span>
          <span className="block text-[12px] text-slate-500 mt-0.5">
            If a rhythm runs a little long or short, a few shifts are dropped on the best-staffed days or added on the thinnest
            days, so each line lands within one shift of today. Use the suggested work days to keep that to a minimum.
          </span>
        </span>
      </label>

      {/* Today vs new */}
      <div>
        <div className="mb-2 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">Today vs. new pattern</div>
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
            <Row label="Total staff hours" a={Math.round(dutyHours(todayLines)).toLocaleString()} b={Math.round(dutyHours(newLines)).toLocaleString()} />
            <Row label="Avg days off" a={avg(todayLines.map((l) => l.totalDaysOff)).toFixed(1)} b={avg(newLines.map((l) => l.totalDaysOff)).toFixed(1)} good />
            <Row label="Full weekends off (range)" a={range(todayLines.map((l) => l.fullWeekendsOff))} b={range(newLines.map((l) => l.fullWeekendsOff))} />
            {SHIFT_TYPES.map((t) => (
              <Row key={t} label={`${t} staff per day (min–max)`} a={covRange(todayCoverage, t)} b={covRange(newCoverage, t)} />
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-[11px] text-slate-400">
          Longer shifts overlap more, so staff per shift type is a guide. Total staff hours is the fairer comparison.
        </p>
      </div>
    </div>
  );
};

/** Change a group's line count, keeping its shift-type split. */
function resizeGroup(g: PatternGroup, lineCount: number, weights: Record<WorkShift, number>): PatternGroup {
  const types = enabledTypes(g);
  const mixTotal = types.reduce((a, t) => a + g.mix[t], 0);
  return { ...g, lineCount, mix: proportionalMix(lineCount, types, mixTotal ? g.mix : weights) };
}

const GroupCard: React.FC<{
  group: PatternGroup;
  color: string;
  role: string;
  weights: Record<WorkShift, number>;
  targetWeekly: number;
  weeks: number;
  matchHours: boolean;
  canRemove: boolean;
  onChange: (g: PatternGroup) => void;
  onRemove: () => void;
}> = ({ group: g, color, role, weights, targetWeekly, weeks, matchHours, canRemove, onChange, onRemove }) => {
  const types = enabledTypes(g);
  const simple = g.blocks.length === 1;
  const on = g.blocks[0].on;
  const off = g.blocks[0].off;
  const wk = weeklyHours(g);
  const suggested = suggestedWorkDays(g.shiftHours, off, targetWeekly);
  const adjust = Math.round((wk * weeks - targetWeekly * weeks) / g.shiftHours);
  const rotates = daysOffRotate(g);

  const setHours = (h: number) => {
    const shifts = defaultShiftDefs(h, role);
    const next: PatternGroup = {
      ...g,
      shiftHours: h,
      shifts,
      blocks: simple ? [{ on: suggestedWorkDays(h, off, targetWeekly), off }] : g.blocks
    };
    onChange({ ...next, mix: proportionalMix(g.lineCount, enabledTypes(next), weights) });
  };
  const setOff = (n: number) => onChange({ ...g, blocks: [{ on: suggestedWorkDays(g.shiftHours, n, targetWeekly), off: n }] });
  const setOn = (n: number) => onChange({ ...g, blocks: [{ on: Math.max(1, Math.min(10, n)), off }] });
  const setCount = (n: number) => onChange(resizeGroup(g, Math.max(1, Math.min(200, n)), weights));
  const setMix = (t: WorkShift, v: number) => {
    const mix = { ...g.mix, [t]: Math.max(0, v) };
    onChange({ ...g, mix, lineCount: Math.max(1, types.reduce((a, x) => a + mix[x], 0)) });
  };
  const toggleType = (t: WorkShift) => {
    const enabled = !g.shifts[t].enabled;
    if (!enabled && types.length === 1) return;
    const next = { ...g, shifts: { ...g.shifts, [t]: { ...g.shifts[t], enabled } } };
    onChange({ ...next, mix: proportionalMix(g.lineCount, enabledTypes(next), weights), rotation: enabledTypes(next).length < 2 ? 'fixed' : g.rotation });
  };

  // One cycle preview
  const preview: boolean[] = [];
  g.blocks.forEach((b) => {
    for (let i = 0; i < b.on; i++) preview.push(true);
    for (let i = 0; i < b.off; i++) preview.push(false);
  });

  return (
    <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-3 px-4 py-3 bg-slate-50/80 border-b border-slate-100">
        <span className={`w-8 h-8 rounded-lg ${color} text-white font-extrabold flex items-center justify-center`}>{g.id}</span>
        <div className="flex-1 min-w-[180px]">
          <div className="text-[14px] font-extrabold text-slate-900">
            {g.shiftHours}-hour lines · {simple ? `${on} on / ${off} off` : g.blocks.map((b) => `${b.on}-${b.off}`).join(', ')}
          </div>
          <div className="text-[11px] text-slate-500">
            {wk.toFixed(1)} h/week on average ·{' '}
            {g.rotation === 'fixed' ? 'same shift type' : `rotates ${types.join(' → ')}`}
          </div>
        </div>
        <Stepper label="lines" value={g.lineCount} onChange={setCount} />
        {canRemove && (
          <button onClick={onRemove} className="p-1.5 rounded-lg text-slate-400 hover:text-swa-red hover:bg-white" aria-label={`Remove group ${g.id}`}>
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="p-4 grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Rhythm */}
        <div className="space-y-3">
          <FieldRow label="Shift length">
            <Segment
              options={[8, 10, 12].map((h) => ({ value: h, label: `${h} h` }))}
              value={g.shiftHours}
              onChange={setHours}
            />
          </FieldRow>

          {simple ? (
            <>
              <FieldRow label="Days off in a row">
                <Segment options={[3, 4, 5, 6, 7].map((n) => ({ value: n, label: `${n}` }))} value={off} onChange={setOff} />
              </FieldRow>
              <FieldRow label="Work days in a row">
                <Stepper label="days" value={on} onChange={setOn} />
                {on !== suggested && (
                  <button onClick={() => setOn(suggested)} className="text-[12px] font-semibold text-swa-blue hover:underline">
                    Use {suggested} (closest to today's hours)
                  </button>
                )}
                {on === suggested && <span className="text-[11px] font-semibold text-emerald-700">Closest to today's hours</span>}
              </FieldRow>
            </>
          ) : (
            <FieldRow label="Rhythm">
              <span className="text-[12px] text-slate-600">{g.blocks.map((b) => `${b.on} on, ${b.off} off`).join(' → ')}</span>
              <button
                onClick={() => onChange({ ...g, blocks: [{ on: suggestedWorkDays(g.shiftHours, 4, targetWeekly), off: 4 }] })}
                className="text-[12px] font-semibold text-swa-blue hover:underline"
              >
                Back to simple
              </button>
            </FieldRow>
          )}

          <div>
            <div className="flex flex-wrap gap-0.5">
              {preview.map((w, i) => (
                <span
                  key={i}
                  className={`w-5 h-5 rounded text-[9px] font-bold flex items-center justify-center ${w ? 'bg-swa-blue text-white' : 'bg-emerald-50 text-emerald-700 border border-emerald-100'}`}
                  title={`Day ${i + 1}: ${w ? `work ${g.shiftHours} h` : 'off'}`}
                >
                  {w ? g.shiftHours : '·'}
                </span>
              ))}
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
              <span className="text-slate-500">Repeats every {cycleLength(g.blocks)} days</span>
              {rotates ? (
                <span className="flex items-center gap-1 font-semibold text-emerald-700">
                  <RotateCw className="w-3 h-3" />
                  Days off rotate through the week
                </span>
              ) : (
                <span className="flex items-center gap-1 font-semibold text-amber-700">
                  <CalendarCheck2 className="w-3 h-3" />
                  Days off land on the same weekdays
                </span>
              )}
              {matchHours && adjust !== 0 && (
                <span className="text-slate-500">
                  ~{Math.abs(adjust)} shift{Math.abs(adjust) === 1 ? '' : 's'} {adjust > 0 ? 'dropped' : 'added'} per line to match hours
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Shift types */}
        <div className="space-y-3">
          <div className="space-y-1.5">
            {SHIFT_TYPES.map((t) => {
              const def = g.shifts[t];
              return (
                <div key={t} className={`flex flex-wrap items-center gap-2 rounded-xl border px-2.5 py-1.5 ${def.enabled ? 'bg-white border-slate-200' : 'bg-slate-50 border-slate-100 opacity-70'}`}>
                  <input type="checkbox" checked={def.enabled} onChange={() => toggleType(t)} className="w-4 h-4 accent-[#304CB2] cursor-pointer" aria-label={`Use ${TYPE_META[t].label}`} />
                  {TYPE_META[t].icon}
                  <span className={`text-[12px] font-bold w-24 ${TYPE_META[t].tint}`}>{TYPE_META[t].label}</span>
                  <input
                    type="time"
                    value={def.start}
                    disabled={!def.enabled}
                    onChange={(e) => onChange({ ...g, shifts: { ...g.shifts, [t]: { ...def, start: e.target.value || def.start } } })}
                    className="rounded-md border border-slate-200 px-1.5 py-0.5 text-[12px] font-tabular disabled:bg-transparent"
                    aria-label={`${TYPE_META[t].label} start time`}
                  />
                  <span className="text-[12px] text-slate-500 font-tabular">→ {endTime(def.start, g.shiftHours)}</span>
                  {g.rotation === 'fixed' && def.enabled && (
                    <span className="ml-auto">
                      <Stepper label="lines" value={g.mix[t]} onChange={(v) => setMix(t, v)} small />
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
            {ROTATIONS.map((r) => (
              <button
                key={r.id}
                onClick={() => onChange({ ...g, rotation: r.id })}
                aria-pressed={g.rotation === r.id}
                disabled={r.id !== 'fixed' && types.length < 2}
                title={r.hint}
                className={`text-left rounded-xl border px-2.5 py-1.5 transition-colors disabled:opacity-40 ${
                  g.rotation === r.id ? 'bg-swa-blue-light border-swa-blue/50 text-swa-blue-dark' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <div className="text-[12px] font-bold">{r.label}</div>
                <div className="text-[10px] text-slate-500 leading-tight">{r.hint}</div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Advanced */}
      <details className="border-t border-slate-100">
        <summary className="flex items-center justify-between px-4 py-2 cursor-pointer select-none text-[12px] font-semibold text-slate-500 hover:text-slate-800">
          More rhythms (Pitman 2-2-3, 4 × 10s…)
          <ChevronDown className="chev w-4 h-4 transition-transform" />
        </summary>
        <div className="px-4 pb-3 flex flex-wrap gap-1.5">
          {PATTERN_PRESETS.map((p) => (
            <button
              key={p.id}
              onClick={() => {
                const next: PatternGroup = {
                  ...g,
                  shiftHours: p.shiftHours,
                  blocks: p.blocks.map((b) => ({ ...b })),
                  shifts: p.shiftHours === g.shiftHours ? g.shifts : defaultShiftDefs(p.shiftHours, role)
                };
                onChange({ ...next, mix: proportionalMix(g.lineCount, enabledTypes(next), weights) });
              }}
              className="rounded-full border border-slate-200 bg-white px-3 py-1 text-[12px] font-semibold text-slate-700 hover:border-swa-blue/50"
            >
              {p.name} <span className="text-slate-400 font-normal">{weeklyHours(p).toFixed(0)} h/wk</span>
            </button>
          ))}
        </div>
      </details>
    </div>
  );
};

const FieldRow: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="flex flex-wrap items-center gap-2">
    <span className="text-[12px] font-semibold text-slate-600 w-32">{label}</span>
    {children}
  </div>
);

function Segment<T extends number>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          aria-pressed={value === o.value}
          className={`min-w-9 rounded-lg px-2.5 py-1 text-[12px] font-bold ${value === o.value ? 'bg-white text-swa-blue-dark shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

const Stepper: React.FC<{ label: string; value: number; onChange: (v: number) => void; small?: boolean }> = ({ label, value, onChange, small }) => (
  <span className={`inline-flex items-center gap-0.5 rounded-xl border border-slate-200 bg-white pl-1 pr-2 ${small ? 'py-0' : 'py-0.5'}`}>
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
  const better = good && parseFloat(b) > parseFloat(a);
  return (
    <tr>
      <td className="py-1.5 text-slate-600 font-medium">{label}</td>
      <td className="py-1.5 px-2 text-right font-tabular text-slate-500">{a}</td>
      <td className={`py-1.5 px-2 text-right font-tabular font-bold ${better ? 'text-emerald-700' : a !== b ? 'text-swa-blue-dark' : 'text-slate-700'}`}>{b}</td>
    </tr>
  );
};
