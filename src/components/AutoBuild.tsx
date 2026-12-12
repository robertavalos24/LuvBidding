import React, { useMemo } from 'react';
import { Minus, Plus, Sparkles, Wand2, CheckCircle2, AlertTriangle, RotateCcw, Repeat, Sunrise, Sun, Moon } from 'lucide-react';
import { DateColumnInfo } from '../types/schedule';
import { NumberField } from './NumberField';
import { SHIFT_TYPES, WorkShift } from '../utils/patterns';
import { DayCoverage } from '../utils/proposedBid';
import { OptimizeResult, OptimizerSettings, ShiftCounts, minFor } from '../utils/optimizer';

const TINT: Record<WorkShift, string> = { AM: 'text-amber-700', PM: 'text-orange-700', MID: 'text-indigo-700' };
const ICON: Record<WorkShift, React.ReactNode> = {
  AM: <Sunrise className="w-3.5 h-3.5" />,
  PM: <Sun className="w-3.5 h-3.5" />,
  MID: <Moon className="w-3.5 h-3.5" />
};
const ID_COL = 120;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export const AutoBuild: React.FC<{
  settings: OptimizerSettings;
  onChange: (s: OptimizerSettings) => void;
  onBuild: () => void;
  /** Result of the last build, or an error. */
  result: OptimizeResult | { error: string } | null;
  /** Settings changed since the last build. */
  stale: boolean;
  dateColumns: DateColumnInfo[];
  coverage: Record<string, DayCoverage>;
  todayCoverage: Record<string, DayCoverage>;
  todayLineCount: number;
  holidayByDate: Record<string, string>;
}> = ({ settings: s, onChange, onBuild, result, stale, dateColumns, coverage, todayCoverage, todayLineCount, holidayByDate }) => {
  const set = (patch: Partial<OptimizerSettings>) => onChange({ ...s, ...patch });
  const todayRange = (t: WorkShift) => {
    const v = dateColumns.map((c) => todayCoverage[c.dateKey]?.[t] ?? 0);
    return v.length ? `${Math.min(...v)}–${Math.max(...v)}` : '–';
  };

  const setDayMin = (dateKey: string, t: WorkShift, v: number) => {
    const day = { ...(s.dayMins[dateKey] || {}) };
    if (v === s.mins[t]) delete day[t];
    else day[t] = v;
    const dayMins = { ...s.dayMins };
    if (Object.keys(day).length) dayMins[dateKey] = day;
    else delete dayMins[dateKey];
    set({ dayMins });
  };

  const changedDays = Object.keys(s.dayMins).filter((d) => dateColumns.some((c) => c.dateKey === d)).length;

  const shortNow = useMemo(() => {
    let days = 0;
    dateColumns.forEach((c) => {
      if (SHIFT_TYPES.some((t) => (coverage[c.dateKey]?.[t] ?? 0) < minFor(s, c.dateKey, t))) days++;
    });
    return days;
  }, [dateColumns, coverage, s]);

  const noKinds = !s.allowRotation && !(s.allowStraight && SHIFT_TYPES.some((t) => s.straight[t]));

  return (
    <div className="surface-3d rounded-2xl overflow-hidden shrink-0">
      <div className="px-4 sm:px-5 py-4 flex flex-col lg:flex-row lg:items-center gap-3 border-b border-slate-100">
        <div className="flex items-start gap-3 flex-1 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-swa-blue text-white flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-[15px] font-extrabold text-slate-900">Auto-build to your minimums</h3>
            <p className="text-[12px] text-slate-500">
              Pick the lines it can use and the fewest staff you need per shift. It builds the fewest lines that cover every
              day, then you can raise or lower single days below and build again.
            </p>
          </div>
        </div>
        <button
          onClick={onBuild}
          disabled={noKinds}
          className="btn-3d flex items-center justify-center gap-2 rounded-xl bg-swa-red text-white px-5 py-3 text-[14px] font-extrabold disabled:opacity-40 shrink-0"
        >
          <Wand2 className="w-4 h-4" />
          {result && !('error' in result) ? (stale ? 'Rebuild with changes' : 'Build again') : 'Build optimized bid'}
        </button>
      </div>

      <div className="p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-3 gap-3">
        {/* Allowed lines */}
        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <div className="text-[12px] font-bold text-slate-800 mb-2">Lines it can use</div>
          <Toggle
            on={s.allowRotation}
            onClick={() => set({ allowRotation: !s.allowRotation })}
            icon={<Repeat className="w-3.5 h-3.5" />}
            label="Split rotation (AM → PM → nights)"
            hint="3 AM, 3 PM, 3 off · 2 off before 6 nights, 4 off after"
          />
          <div className={`ml-7 ${s.allowRotation ? '' : 'opacity-40 pointer-events-none'}`}>
            <Toggle
              on={s.allowNoNights}
              onClick={() => set({ allowNoNights: !s.allowNoNights })}
              label="Drop nights when MID is covered"
              hint="If other lines already meet the MID minimum, some split lines can be AM/PM only (3 AM, 3 PM, 3 off)."
            />
          </div>
          <Toggle
            on={s.allowStraight}
            onClick={() => set({ allowStraight: !s.allowStraight })}
            label="Straight lines to fill gaps"
            hint={
              s.allowRotation
                ? 'Work the same days as the rotation, on one shift. How many of each comes from where the numbers are short.'
                : 'Work 5 days on, 2 off, on one shift. How many of each comes from where the numbers are short.'
            }
          />
          <div className={`mt-1.5 ml-7 flex gap-1.5 ${s.allowStraight ? '' : 'opacity-40 pointer-events-none'}`}>
            {SHIFT_TYPES.map((t) => (
              <button
                key={t}
                onClick={() => set({ straight: { ...s.straight, [t]: !s.straight[t] } })}
                aria-pressed={s.straight[t]}
                className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[12px] font-bold ${
                  s.straight[t] ? 'bg-swa-blue-light border-swa-blue/50 text-swa-blue-dark' : 'bg-white border-slate-200 text-slate-400'
                }`}
              >
                {ICON[t]}
                {t === 'MID' ? 'MID' : t}
              </button>
            ))}
          </div>
          {noKinds && <p className="mt-2 text-[11px] font-semibold text-swa-red">Turn on at least one kind of line.</p>}
        </div>

        {/* Minimums */}
        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <div className="text-[12px] font-bold text-slate-800">Minimum staff on every day</div>
          <p className="text-[11px] text-slate-500 mb-2">Starts at today's thinnest day. Type a number or use − / +.</p>
          <div className="space-y-1.5">
            {SHIFT_TYPES.map((t) => (
              <div key={t} className="flex items-center justify-between gap-2">
                <span className={`flex items-center gap-1.5 text-[12px] font-extrabold ${TINT[t]}`}>
                  {ICON[t]}
                  {t}
                </span>
                <span className="text-[11px] text-slate-400 font-tabular ml-auto mr-1">today {todayRange(t)}</span>
                <Counter
                  value={s.mins[t]}
                  label={`Minimum ${t}`}
                  max={200}
                  onChange={(v) => set({ mins: { ...s.mins, [t]: v } as ShiftCounts })}
                />
              </div>
            ))}
          </div>
        </div>

        {/* Limit */}
        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <div className="text-[12px] font-bold text-slate-800">Line limit</div>
          <p className="text-[11px] text-slate-500 mb-2">Today's bid has {todayLineCount} lines.</p>
          <div className="flex items-center gap-2">
            <Counter value={s.lineLimit} min={1} max={500} label="Line limit" onChange={(v) => set({ lineLimit: v })} />
            <span className="text-[12px] text-slate-500">lines at most</span>
          </div>
          <label className="mt-3 flex items-start gap-2 text-[12px] text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={s.useAllLines}
              onChange={() => set({ useAllLines: !s.useAllLines })}
              className="mt-0.5 w-4 h-4 accent-[#304CB2]"
            />
            <span>
              <span className="font-semibold">Use every line up to the limit</span>
              <span className="block text-[11px] text-slate-500">Spare lines go to the days closest to their minimum.</span>
            </span>
          </label>
        </div>
      </div>

      {result && (
        <div className="px-4 sm:px-5 pb-3">
          {'error' in result ? (
            <div className="rounded-xl bg-swa-red/10 border border-swa-red/30 px-3 py-2 text-[12px] font-semibold text-swa-red flex items-center gap-2">
              <AlertTriangle className="w-4 h-4" />
              {result.error}
            </div>
          ) : (
            <div
              className={`rounded-xl border px-3 py-2 text-[12px] flex flex-wrap items-center gap-x-3 gap-y-1 ${
                result.shortDays ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-emerald-50 border-emerald-200 text-emerald-900'
              }`}
            >
              {result.shortDays ? <AlertTriangle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
              <span className="font-extrabold">{result.lines} lines</span>
              <span>
                {[
                  result.byKind.ROT && `${result.byKind.ROT} rotating`,
                  result.byKind.AMPM && `${result.byKind.AMPM} AM/PM (no nights)`,
                  result.byKind.AM && `${result.byKind.AM} straight AM`,
                  result.byKind.PM && `${result.byKind.PM} straight PM`,
                  result.byKind.MID && `${result.byKind.MID} straight MID`
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
              <span className="font-semibold">
                {result.shortDays
                  ? `${plural(result.shortDays, 'day')} still short by ${plural(result.shortShifts, 'shift')}${result.hitLimit ? ' (hit the line limit, raise it to cover more)' : ''}`
                  : 'Every day meets its minimum'}
              </span>
              {stale && <span className="ml-auto font-semibold text-swa-blue-dark">Settings changed. Build again to update.</span>}
            </div>
          )}
        </div>
      )}

      {/* Per-day minimums */}
      <div className="border-t border-slate-100">
        <div className="px-4 sm:px-5 py-2.5 flex flex-wrap items-center gap-2">
          <div className="text-[12px] font-bold text-slate-800">Adjust single days</div>
          <span className="text-[11px] text-slate-500">
            Type a day's minimum to raise or lower it. Changed days turn blue. Under each box: staff now, red when short. A big
            jump on one day (like a holiday) costs whole lines here, so "Pick the days that need more staff" below is cheaper for
            those.
          </span>
          <span className={`ml-auto text-[11px] font-bold ${shortNow ? 'text-swa-red' : 'text-emerald-700'}`}>
            {shortNow ? `${plural(shortNow, 'day')} short now` : 'No day is short now'}
          </span>
          {changedDays > 0 && (
            <button
              onClick={() => set({ dayMins: {} })}
              className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
            >
              <RotateCcw className="w-3 h-3" />
              Clear {changedDays} changed {changedDays === 1 ? 'day' : 'days'}
            </button>
          )}
        </div>
        <div className="grid-scroll overflow-x-auto pb-2">
          <table className="border-separate border-spacing-0 text-xs w-max">
            <thead>
              <tr>
                <th
                  className="sticky left-0 z-10 bg-slate-50 border-y border-r border-slate-200 px-3 py-1.5 text-left text-[10px] font-bold uppercase tracking-wider text-slate-500"
                  style={{ width: ID_COL, minWidth: ID_COL }}
                >
                  Day
                </th>
                {dateColumns.map((c) => {
                  const changed = !!s.dayMins[c.dateKey];
                  return (
                    <th
                      key={c.dateKey}
                      title={holidayByDate[c.dateKey] || undefined}
                      className={`border-y border-r border-slate-200 px-1 py-1 text-center min-w-[52px] ${
                        changed ? 'bg-swa-blue text-white' : c.isWeekend ? 'bg-swa-blue-light text-swa-blue-dark' : 'bg-slate-50 text-slate-600'
                      }`}
                    >
                      <div className="text-[9px] uppercase tracking-wider font-bold">{c.dayOfWeek}</div>
                      <div className="font-tabular text-[10px] font-semibold whitespace-nowrap">{c.displayDate}</div>
                      {holidayByDate[c.dateKey] && <div className="mx-auto mt-0.5 w-1.5 h-1.5 rounded-full bg-swa-red" />}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {SHIFT_TYPES.map((t) => (
                <tr key={t}>
                  <th
                    className={`sticky left-0 z-10 bg-white border-b border-r border-slate-200 px-3 py-1 text-left text-[11px] font-extrabold ${TINT[t]}`}
                    style={{ width: ID_COL, minWidth: ID_COL }}
                  >
                    {t} min
                    <div className="text-[10px] font-semibold text-slate-400">staff now</div>
                  </th>
                  {dateColumns.map((c) => {
                    const min = minFor(s, c.dateKey, t);
                    const changed = s.dayMins[c.dateKey]?.[t] !== undefined;
                    const have = coverage[c.dateKey]?.[t] ?? 0;
                    return (
                      <td key={c.dateKey} className={`border-b border-r border-slate-200 px-0.5 py-1 text-center ${changed ? 'bg-swa-blue-light' : 'bg-white'}`}>
                        <NumberField
                          value={min}
                          max={200}
                          label={`${t} minimum on ${c.dayOfWeek} ${c.displayDate}`}
                          onChange={(v) => setDayMin(c.dateKey, t, v)}
                          className={changed ? '!text-swa-blue-dark !border-swa-blue/40 bg-white' : '!text-slate-600'}
                        />
                        <div className={`font-tabular text-[10px] font-bold ${have < min ? 'text-swa-red' : 'text-emerald-600'}`}>{have}</div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

const Toggle: React.FC<{ on: boolean; onClick: () => void; label: string; hint: string; icon?: React.ReactNode }> = ({
  on,
  onClick,
  label,
  hint,
  icon
}) => (
  <button onClick={onClick} role="switch" aria-checked={on} className="w-full flex items-start gap-2 text-left py-1">
    <span className={`mt-0.5 w-9 h-5 rounded-full p-0.5 transition-colors shrink-0 ${on ? 'bg-swa-blue' : 'bg-slate-300'}`}>
      <span className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-4' : ''}`} />
    </span>
    <span>
      <span className="flex items-center gap-1 text-[12px] font-bold text-slate-800">
        {icon}
        {label}
      </span>
      <span className="block text-[11px] text-slate-500 leading-snug">{hint}</span>
    </span>
  </button>
);

const Counter: React.FC<{ value: number; onChange: (v: number) => void; label: string; min?: number; max?: number }> = ({
  value,
  onChange,
  label,
  min = 0,
  max = 200
}) => (
  <span className="inline-flex items-center gap-0.5 rounded-xl border border-slate-200 bg-white px-1 py-0.5">
    <button
      onClick={() => onChange(Math.max(min, value - 1))}
      disabled={value <= min}
      className="w-6 h-6 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 disabled:opacity-30"
      aria-label={`Lower ${label}`}
    >
      <Minus className="w-3.5 h-3.5" />
    </button>
    <NumberField value={value} min={min} max={max} onChange={onChange} label={label} />
    <button
      onClick={() => onChange(Math.min(max, value + 1))}
      className="w-6 h-6 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100"
      aria-label={`Raise ${label}`}
    >
      <Plus className="w-3.5 h-3.5" />
    </button>
  </span>
);
