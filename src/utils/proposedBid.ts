/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Proposed bid sandbox: pick busy days (usually holidays), add extra staff per
 * shift, and see the coverage change. Nothing here touches the uploaded file;
 * the sandbox is saved in localStorage per file + tab.
 */

import { DateColumnInfo, DifferentialRates, ScheduleLine, ShiftDetail, ShiftType } from '../types/schedule';
import { calculateLineMetrics, parseShift } from './shiftParser';
import { normalizePattern, type PatternConfig } from './patterns';
import { normalizeOptimizer, type OptimizerSettings } from './optimizer';

export type WorkShift = Exclude<ShiftType, 'OFF'>;
export const WORK_SHIFTS: WorkShift[] = ['AM', 'PM', 'MID'];

export interface Surge {
  AM: number;
  PM: number;
  MID: number;
}

export interface ProposedState {
  /** Extra staff wanted per date, by shift. */
  surges: Record<string, Surge>;
  /** Manual cell edits, by line id then date. */
  edits: Record<string, Record<string, ShiftType>>;
  /** Number of blank lines added by hand. */
  blankLines: number;
  /** A brand-new pattern (e.g. 4×10s, 3×12s) that replaces today's lines. */
  pattern?: PatternConfig;
  usePattern?: boolean;
  /** Auto-build settings (allowed lines, minimum staff per shift and per day). */
  optimizer?: OptimizerSettings;
  /** Show the auto-build panel above the pattern. */
  autoBuild?: boolean;
  /** Ids of lines deleted from the proposal (today's, pattern, extra-staff or blank lines). */
  removed?: string[];
}

export const EMPTY_PROPOSAL: ProposedState = { surges: {}, edits: {}, blankLines: 0 };

export const surgeTotal = (s?: Surge) => (s ? s.AM + s.PM + s.MID : 0);

/* ---------------- persistence ---------------- */

const storageKey = (fileName: string, sheet: string) => `luvbidder:proposal:${fileName}::${sheet}`;

export function loadProposal(fileName: string, sheet: string): ProposedState {
  try {
    const raw = localStorage.getItem(storageKey(fileName, sheet));
    if (!raw) return EMPTY_PROPOSAL;
    const parsed = JSON.parse(raw);
    return {
      surges: parsed.surges ?? {},
      edits: parsed.edits ?? {},
      blankLines: Number(parsed.blankLines) || 0,
      pattern: normalizePattern(parsed.pattern),
      usePattern: !!parsed.usePattern && !!normalizePattern(parsed.pattern),
      optimizer: normalizeOptimizer(parsed.optimizer),
      autoBuild: !!parsed.autoBuild,
      removed: Array.isArray(parsed.removed) ? parsed.removed.filter((x: unknown) => typeof x === 'string') : []
    };
  } catch {
    return EMPTY_PROPOSAL;
  }
}

export function saveProposal(fileName: string, sheet: string, state: ProposedState) {
  try {
    const empty =
      !Object.keys(state.surges).length && !Object.keys(state.edits).length && !state.blankLines && !state.pattern && !state.optimizer && !state.removed?.length;
    if (empty) localStorage.removeItem(storageKey(fileName, sheet));
    else localStorage.setItem(storageKey(fileName, sheet), JSON.stringify(state));
  } catch {
    /* storage full or blocked: the sandbox still works for this visit */
  }
}

/* ---------------- holidays ---------------- */

const iso = (y: number, m: number, d: number) =>
  `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/** nth weekday (0 = Sun) of a month; n = -1 for the last one. */
function nthWeekday(y: number, m: number, weekday: number, n: number): number {
  if (n > 0) {
    const first = new Date(Date.UTC(y, m, 1)).getUTCDay();
    return 1 + ((weekday - first + 7) % 7) + (n - 1) * 7;
  }
  const lastDate = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const lastDay = new Date(Date.UTC(y, m, lastDate)).getUTCDay();
  return lastDate - ((lastDay - weekday + 7) % 7);
}

function easter(y: number): [number, number] {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31) - 1;
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return [month, day];
}

/** US holidays and the busy travel days around them, for one year. */
export function holidaysForYear(y: number): { dateKey: string; name: string }[] {
  const thanksgiving = nthWeekday(y, 10, 4, 4);
  const [em, ed] = easter(y);
  const list = [
    { dateKey: iso(y, 0, 1), name: "New Year's Day" },
    { dateKey: iso(y, 0, nthWeekday(y, 0, 1, 3)), name: 'MLK Day' },
    { dateKey: iso(y, 1, nthWeekday(y, 1, 1, 3)), name: "Presidents' Day" },
    { dateKey: iso(y, em, ed), name: 'Easter' },
    { dateKey: iso(y, 4, nthWeekday(y, 4, 1, -1)), name: 'Memorial Day' },
    { dateKey: iso(y, 5, 19), name: 'Juneteenth' },
    { dateKey: iso(y, 6, 4), name: 'Independence Day' },
    { dateKey: iso(y, 8, nthWeekday(y, 8, 1, 1)), name: 'Labor Day' },
    { dateKey: iso(y, 10, 11), name: "Veterans' Day" },
    { dateKey: iso(y, 10, thanksgiving - 1), name: 'Day before Thanksgiving' },
    { dateKey: iso(y, 10, thanksgiving), name: 'Thanksgiving' },
    { dateKey: iso(y, 10, thanksgiving + 3), name: 'Sunday after Thanksgiving' },
    { dateKey: iso(y, 11, 24), name: 'Christmas Eve' },
    { dateKey: iso(y, 11, 25), name: 'Christmas Day' },
    { dateKey: iso(y, 11, 31), name: "New Year's Eve" }
  ];
  return list;
}

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Holidays that fall inside the schedule's date columns. */
export function holidaysInSchedule(dateColumns: DateColumnInfo[]): { dateKey: string; name: string }[] {
  const keys = new Set(dateColumns.map((c) => c.dateKey));
  const years = new Set(
    dateColumns.filter((c) => ISO_RE.test(c.dateKey)).map((c) => Number(c.dateKey.slice(0, 4)))
  );
  const out: { dateKey: string; name: string }[] = [];
  [...years].sort().forEach((y) => holidaysForYear(y).forEach((h) => keys.has(h.dateKey) && out.push(h)));
  return out.sort((a, b) => a.dateKey.localeCompare(b.dateKey));
}

/* ---------------- lines ---------------- */

export function shiftRaw(type: ShiftType, role: string): string {
  const sup = /sup/i.test(role);
  switch (type) {
    case 'AM':
      return sup ? '05:00 - 13:00' : '06:00 - 14:00';
    case 'PM':
      return sup ? '13:00 - 21:00' : '14:00 - 22:00';
    case 'MID':
      return sup ? '21:00 - 05:00' : '22:00 - 06:00';
    default:
      return '';
  }
}

function makeShift(type: ShiftType, role: string): ShiftDetail {
  return type === 'OFF' ? { raw: '', type: 'OFF', durationHours: 0 } : parseShift(shiftRaw(type, role), role);
}

export const NEXT_SHIFT: Record<ShiftType, ShiftType> = { OFF: 'AM', AM: 'PM', PM: 'MID', MID: 'OFF' };

export interface ProposedLine extends ScheduleLine {
  proposedKind: 'existing' | 'surge' | 'blank';
  editedDates: Set<string>;
}

/**
 * Turn the per-day extra staff into the fewest new lines: line "AM +2" works
 * every day that needs at least 2 extra AM people, and so on.
 */
function surgeLineTemplates(surges: Record<string, Surge>) {
  const templates: { id: string; label: string; shifts: Record<string, ShiftType> }[] = [];
  WORK_SHIFTS.forEach((s) => {
    const max = Math.max(0, ...Object.values(surges).map((v) => v[s] || 0));
    for (let k = 1; k <= max; k++) {
      const shifts: Record<string, ShiftType> = {};
      Object.entries(surges).forEach(([d, v]) => {
        if ((v[s] || 0) >= k) shifts[d] = s;
      });
      templates.push({ id: `proposed-${s}-${k}`, label: `Extra ${s} ${k}`, shifts });
    }
  });
  return templates;
}

export function buildProposedLines(
  baseLines: ScheduleLine[],
  state: ProposedState,
  dateColumns: DateColumnInfo[],
  rates: DifferentialRates,
  /** How a cell is filled when a shift is added or edited (pattern lines use their own times). */
  cellFactory: (type: ShiftType, role: string, lineId: string) => ShiftDetail = makeShift
): ProposedLine[] {
  const role = baseLines[0]?.role || 'Scheduler';
  const workGroup = baseLines[0]?.workGroup;

  const finish = (
    line: Omit<ScheduleLine, keyof ReturnType<typeof calculateLineMetrics>>,
    kind: ProposedLine['proposedKind']
  ): ProposedLine => {
    const edits = state.edits[line.id] || {};
    const shiftsByDate = { ...line.shiftsByDate };
    Object.entries(edits).forEach(([d, t]) => {
      shiftsByDate[d] = cellFactory(t, line.role, line.id);
    });
    return {
      ...line,
      shiftsByDate,
      ...calculateLineMetrics(shiftsByDate, dateColumns, line.role, rates),
      proposedKind: kind,
      editedDates: new Set(Object.keys(edits))
    };
  };

  const out: ProposedLine[] = [];
  let idx = baseLines.length;

  surgeLineTemplates(state.surges).forEach((t) => {
    const shiftsByDate: Record<string, ShiftDetail> = {};
    dateColumns.forEach((c) => {
      shiftsByDate[c.dateKey] = cellFactory(t.shifts[c.dateKey] || 'OFF', role, t.id);
    });
    out.push(
      finish({ id: t.id, lineIndex: idx++, lineNumber: t.label, role, workGroup, slots: 1, shiftsByDate }, 'surge')
    );
  });

  for (let i = 1; i <= state.blankLines; i++) {
    const shiftsByDate: Record<string, ShiftDetail> = {};
    dateColumns.forEach((c) => (shiftsByDate[c.dateKey] = cellFactory('OFF', role, `proposed-blank-${i}`)));
    out.push(
      finish(
        { id: `proposed-blank-${i}`, lineIndex: idx++, lineNumber: `New line ${i}`, role, workGroup, slots: 1, shiftsByDate },
        'blank'
      )
    );
  }

  baseLines.forEach((l) => out.push(finish(l, 'existing')));
  const removed = new Set(state.removed ?? []);
  return removed.size ? out.filter((l) => !removed.has(l.id)) : out;
}

/** Drop deleted ids that belong to pattern lines: a new pattern or rebuild makes new lines under the same ids. */
export function keepNonPatternRemoved(removed?: string[]): string[] {
  return (removed ?? []).filter((id) => !id.startsWith('pattern-'));
}

export interface DayCoverage {
  AM: number;
  PM: number;
  MID: number;
}

export function coverageByDate(lines: ScheduleLine[], dateColumns: DateColumnInfo[]): Record<string, DayCoverage> {
  const out: Record<string, DayCoverage> = {};
  dateColumns.forEach((c) => {
    const cov = { AM: 0, PM: 0, MID: 0 };
    lines.forEach((l) => {
      const t = l.shiftsByDate[c.dateKey]?.type;
      if (t && t !== 'OFF') cov[t] += l.slots && l.slots > 0 ? l.slots : 1;
    });
    out[c.dateKey] = cov;
  });
  return out;
}
