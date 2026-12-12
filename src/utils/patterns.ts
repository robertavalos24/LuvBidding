/**
 * Pattern builder for the proposed bid.
 *
 * A proposed pattern is made of one or more line groups. Every line in a
 * group keeps the same shift length (8, 10 or 12 hours) and the same rhythm:
 * work N days, then 4 / 5 / 6 (or any number of) days off. Because the cycle
 * is rarely a whole number of weeks, the days off rotate through the week
 * instead of sitting on fixed weekdays. Shift types can stay the same or
 * rotate. Lines are staggered so coverage stays even, and can be balanced so
 * every line keeps the same hours as today.
 */

import { DateColumnInfo, DifferentialRates, ScheduleLine, ShiftDetail, ShiftType } from '../types/schedule';
import { calculateLineMetrics } from './shiftParser';

export type WorkShift = Exclude<ShiftType, 'OFF'>;
export const SHIFT_TYPES: WorkShift[] = ['AM', 'PM', 'MID'];

export interface PatternBlock {
  on: number;
  off: number;
}

export interface ShiftDef {
  enabled: boolean;
  start: string; // "HH:MM"
}

export type Rotation = 'fixed' | 'block' | 'twoBlocks' | 'cycle';

/**
 * Split AM/PM rotation with a night block, e.g.
 *   AM×3 PM×3 off×3 · AM×3 PM×3 off×2 · MID×6 off×4 · (repeat)
 */
export interface SplitRule {
  am: number;
  pm: number;
  /** Days off after each split stretch… */
  offAfterSplit: number;
  /** …except the last one, right before the night block. */
  offBeforeNights: number;
  /** Split stretches before each night block. */
  splitRepeats: number;
  nights: number;
  offAfterNights: number;
}

export const DEFAULT_SPLIT: SplitRule = {
  am: 3,
  pm: 3,
  offAfterSplit: 3,
  offBeforeNights: 2,
  splitRepeats: 2,
  nights: 6,
  offAfterNights: 4
};

/** Day-by-day cycle for a split rule. */
export function splitSequence(r: SplitRule): ShiftType[] {
  const seq: ShiftType[] = [];
  const push = (t: ShiftType, n: number) => {
    for (let i = 0; i < Math.max(0, n); i++) seq.push(t);
  };
  const reps = Math.max(1, r.splitRepeats);
  for (let k = 0; k < reps; k++) {
    push('AM', r.am);
    push('PM', r.pm);
    push('OFF', k < reps - 1 ? r.offAfterSplit : r.offBeforeNights);
  }
  push('MID', r.nights);
  push('OFF', r.offAfterNights);
  return seq;
}

export interface PatternGroup {
  id: string; // "A", "B", ...
  shiftHours: number;
  blocks: PatternBlock[];
  rotation: Rotation;
  shifts: Record<WorkShift, ShiftDef>;
  /** Lines per shift type when shift types are fixed. */
  mix: Record<WorkShift, number>;
  lineCount: number;
  /** When set, the group follows the split AM/PM + night-block rotation instead of blocks. */
  split?: SplitRule;
  /**
   * With a split rule: how many lines rotate (AM → PM → nights) and how many
   * work the same days on one shift type only.
   */
  splitMix?: SplitMix;
  /**
   * Start day in the cycle for each line, by kind (set by the auto-build).
   * Used only while the count still matches; otherwise lines are evenly staggered.
   */
  offsets?: Partial<Record<SplitLineKind, number[]>>;
}

export type SplitLineKind = 'ROT' | WorkShift;
export type SplitMix = Record<SplitLineKind, number>;
export const SPLIT_KINDS: SplitLineKind[] = ['ROT', 'AM', 'PM', 'MID'];

/** The split mix, defaulting to every line rotating. */
export const splitMixOf = (g: PatternGroup): SplitMix => {
  const m = g.splitMix;
  const total = m ? SPLIT_KINDS.reduce((a, k) => a + (m[k] || 0), 0) : 0;
  return m && total === g.lineCount ? m : { ROT: g.lineCount, AM: 0, PM: 0, MID: 0 };
};

/** Resize a split mix to `total` lines, keeping its proportions. */
export function resizeSplitMix(mix: SplitMix, total: number): SplitMix {
  const cur = SPLIT_KINDS.reduce((a, k) => a + mix[k], 0);
  if (!cur) return { ROT: total, AM: 0, PM: 0, MID: 0 };
  const raw = SPLIT_KINDS.map((k) => (mix[k] / cur) * total);
  const out = raw.map(Math.floor);
  let left = total - out.reduce((a, b) => a + b, 0);
  raw
    .map((r, i) => [r - out[i], i] as const)
    .sort((a, b) => b[0] - a[0])
    .forEach(([, i]) => {
      if (left > 0) (out[i]++, left--);
    });
  return Object.fromEntries(SPLIT_KINDS.map((k, i) => [k, out[i]])) as SplitMix;
}

export interface PatternConfig {
  version: 2;
  groups: PatternGroup[];
  matchHours: boolean;
}

export interface PatternPreset {
  id: string;
  name: string;
  shiftHours: number;
  blocks: PatternBlock[];
}

/** Quick starts for a group's rhythm (advanced). */
export const PATTERN_PRESETS: PatternPreset[] = [
  { id: '4x10', name: '4 × 10s, 3 off', shiftHours: 10, blocks: [{ on: 4, off: 3 }] },
  { id: '4x12-4', name: '4 × 12s, 4 off', shiftHours: 12, blocks: [{ on: 4, off: 4 }] },
  { id: '3x12-4', name: '3 × 12s, 4 off', shiftHours: 12, blocks: [{ on: 3, off: 4 }] },
  {
    id: 'pitman',
    name: 'Pitman 2-2-3 (12s)',
    shiftHours: 12,
    blocks: [
      { on: 2, off: 2 },
      { on: 3, off: 2 },
      { on: 2, off: 3 }
    ]
  },
  { id: '5x8', name: '5 × 8s, 2 off', shiftHours: 8, blocks: [{ on: 5, off: 2 }] }
];

const pad = (n: number) => String(n).padStart(2, '0');
const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};
const fromMin = (min: number) => {
  const m = ((min % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
};

export const endTime = (start: string, hours: number) => fromMin(toMin(start) + Math.round(hours * 60));

/** Usual start times for each shift length (supervisors one hour earlier). */
export function defaultShiftDefs(hours: number, role: string): Record<WorkShift, ShiftDef> {
  const shift = /sup/i.test(role) ? -60 : 0;
  const at = (hhmm: string) => fromMin(toMin(hhmm) + shift);
  if (hours >= 12) {
    return {
      AM: { enabled: true, start: at('06:00') },
      PM: { enabled: false, start: at('12:00') },
      MID: { enabled: true, start: at('18:00') }
    };
  }
  if (hours >= 10) {
    return {
      AM: { enabled: true, start: at('05:00') },
      PM: { enabled: true, start: at('13:00') },
      MID: { enabled: true, start: at('21:00') }
    };
  }
  return {
    AM: { enabled: true, start: at('06:00') },
    PM: { enabled: true, start: at('14:00') },
    MID: { enabled: true, start: at('22:00') }
  };
}

export const cycleLength = (blocks: PatternBlock[]) => blocks.reduce((a, b) => a + b.on + b.off, 0);
export const cycleWorkDays = (blocks: PatternBlock[]) => blocks.reduce((a, b) => a + b.on, 0);

type RhythmLike = Pick<PatternGroup, 'blocks' | 'shiftHours'> & { split?: SplitRule };

/** Days in one full cycle of a group's rhythm. */
export const groupCycleLength = (g: Pick<PatternGroup, 'blocks'> & { split?: SplitRule }) =>
  g.split ? splitSequence(g.split).length : cycleLength(g.blocks);

const groupWorkDays = (g: Pick<PatternGroup, 'blocks'> & { split?: SplitRule }) =>
  g.split ? splitSequence(g.split).filter((t) => t !== 'OFF').length : cycleWorkDays(g.blocks);

/** Average hours a week for a group's rhythm. */
export const weeklyHours = (g: RhythmLike) => {
  const len = groupCycleLength(g);
  return len ? (groupWorkDays(g) * g.shiftHours * 7) / len : 0;
};

/** True when the days off move through the week (cycle is not a whole number of weeks). */
export const daysOffRotate = (g: Pick<PatternGroup, 'blocks'> & { split?: SplitRule }) => groupCycleLength(g) % 7 !== 0;

/** Work days in a row that best keep `targetWeekly` hours with `off` days off. */
export function suggestedWorkDays(shiftHours: number, off: number, targetWeekly: number): number {
  const denom = 7 * shiftHours - targetWeekly;
  if (denom <= 0) return 7;
  return Math.max(1, Math.min(10, Math.round((targetWeekly * off) / denom)));
}

export const enabledTypes = (g: Pick<PatternGroup, 'shifts'>): WorkShift[] => SHIFT_TYPES.filter((t) => g.shifts[t].enabled);

/** Split `total` lines across the enabled types in the same ratio as today's staffing. */
export function proportionalMix(
  total: number,
  types: WorkShift[],
  weights: Record<WorkShift, number>
): Record<WorkShift, number> {
  const mix: Record<WorkShift, number> = { AM: 0, PM: 0, MID: 0 };
  if (!types.length || total <= 0) return mix;
  const w = types.map((t) => Math.max(weights[t], 0.0001));
  const sum = w.reduce((a, b) => a + b, 0);
  const raw = w.map((x) => (x / sum) * total);
  const floors = raw.map(Math.floor);
  let left = total - floors.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => [r - floors[i], i] as const).sort((a, b) => b[0] - a[0]);
  for (const [, i] of order) {
    if (left <= 0) break;
    floors[i]++;
    left--;
  }
  types.forEach((t, i) => (mix[t] = floors[i]));
  return mix;
}

export function makeGroup(
  id: string,
  shiftHours: number,
  off: number,
  lineCount: number,
  role: string,
  weights: Record<WorkShift, number>,
  targetWeekly: number
): PatternGroup {
  const shifts = defaultShiftDefs(shiftHours, role);
  const g: PatternGroup = {
    id,
    shiftHours,
    blocks: [{ on: suggestedWorkDays(shiftHours, off, targetWeekly), off }],
    rotation: 'fixed',
    shifts,
    mix: { AM: 0, PM: 0, MID: 0 },
    lineCount
  };
  g.mix = proportionalMix(lineCount, enabledTypes(g), weights);
  return g;
}

export function defaultPatternConfig(
  role: string,
  lineCount: number,
  weights: Record<WorkShift, number>,
  targetWeekly: number
): PatternConfig {
  return { version: 2, groups: [makeGroup('A', 12, 4, lineCount, role, weights, targetWeekly)], matchHours: true };
}

/** Accept a saved pattern from an older version (single pattern) or the current one. */
export function normalizePattern(raw: any): PatternConfig | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  if (Array.isArray(raw.groups) && raw.groups.length) {
    return { version: 2, groups: raw.groups, matchHours: raw.matchHours !== false };
  }
  if (Array.isArray(raw.blocks)) {
    const { presetId: _p, matchHours, ...rest } = raw;
    return { version: 2, groups: [{ id: 'A', ...rest }], matchHours: matchHours !== false };
  }
  return undefined;
}

export const nextGroupId = (cfg: PatternConfig) => {
  const used = new Set(cfg.groups.map((g) => g.id));
  for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') if (!used.has(c)) return c;
  return `G${cfg.groups.length + 1}`;
};

export const totalLines = (cfg: PatternConfig) => cfg.groups.reduce((a, g) => a + g.lineCount, 0);

/** Shift cell for a pattern line. */
export function makePatternShift(type: ShiftType, g: PatternGroup): ShiftDetail {
  if (type === 'OFF') return { raw: '', type: 'OFF', durationHours: 0 };
  const start = g.shifts[type].start;
  const end = endTime(start, g.shiftHours);
  return { raw: `${start} - ${end}`, type, startTime: start, endTime: end, durationHours: g.shiftHours, isMeeting: false, isOffice: false };
}

/** A line's start day in its cycle: the auto-build's pick, or an even stagger. */
function offsetFor(g: PatternGroup, kind: SplitLineKind, j: number, n: number, L: number) {
  const set = g.offsets?.[kind];
  return set && set.length === n ? ((set[j] % L) + L) % L : Math.floor((j * L) / n);
}

export const patternLineId = (groupId: string, k: number) => `pattern-${groupId}-${k}`;

/** Which group a generated line belongs to. */
export function groupForLine(cfg: PatternConfig, lineId: string): PatternGroup {
  const m = /^pattern-([^-]+)-/.exec(lineId);
  return (m && cfg.groups.find((g) => g.id === m[1])) || cfg.groups[0];
}

/**
 * Generate every group's lines. `targetHours` is today's average hours per
 * line; with matchHours on, each line adds or drops a few shifts — on the
 * best- or worst-covered days across the whole bid — to land within one
 * shift of it.
 */
export function generatePatternLines(
  cfg: PatternConfig,
  dateColumns: DateColumnInfo[],
  role: string,
  workGroup: string | undefined,
  rates: DifferentialRates,
  targetHours: number
): ScheduleLine[] {
  interface Plan {
    g: PatternGroup;
    k: number;
    type: WorkShift;
    offset: number;
    startIdx: number;
    types: WorkShift[];
    /** Split-rule line that works one shift type only. */
    straight?: WorkShift;
  }
  const plans: Plan[] = [];

  cfg.groups.forEach((g) => {
    const types = g.split ? SHIFT_TYPES : enabledTypes(g);
    const L = groupCycleLength(g);
    if (!types.length || L === 0 || g.lineCount <= 0) return;
    let k = 0;
    if (g.split) {
      // Rotating and straight lines follow the same days; each kind is staggered on its own
      const mix = splitMixOf(g);
      SPLIT_KINDS.forEach((kind) => {
        const n = mix[kind] || 0;
        for (let j = 0; j < n; j++) {
          plans.push({
            g,
            k: ++k,
            type: kind === 'ROT' ? 'AM' : kind,
            offset: offsetFor(g, kind, j, n, L),
            startIdx: 0,
            types,
            straight: kind === 'ROT' ? undefined : kind
          });
        }
      });
    } else if (g.rotation === 'fixed') {
      let mix = g.mix;
      const mixTotal = types.reduce((a, t) => a + (mix[t] || 0), 0);
      if (mixTotal !== g.lineCount) mix = proportionalMix(g.lineCount, types, mixTotal ? mix : { AM: 1, PM: 1, MID: 1 });
      types.forEach((t) => {
        const n = mix[t] || 0;
        for (let j = 0; j < n; j++) plans.push({ g, k: ++k, type: t, offset: offsetFor(g, t, j, n, L), startIdx: 0, types });
      });
    } else {
      for (let i = 0; i < g.lineCount; i++) {
        plans.push({ g, k: ++k, type: types[i % types.length], offset: Math.floor((i * L) / g.lineCount), startIdx: i % types.length, types });
      }
    }
  });

  // 1) Pure rhythm for every line
  const rows: ShiftType[][] = plans.map((p) => {
    if (p.g.split) {
      const seq = splitSequence(p.g.split);
      return dateColumns.map((_, d) => {
        const t = seq[(d + p.offset) % seq.length];
        return p.straight && t !== 'OFF' ? p.straight : t;
      });
    }
    const cycle: { work: boolean; block: number }[] = [];
    p.g.blocks.forEach((b, bi) => {
      for (let i = 0; i < b.on; i++) cycle.push({ work: true, block: bi });
      for (let i = 0; i < b.off; i++) cycle.push({ work: false, block: bi });
    });
    const L = cycle.length;
    const perStep = p.g.rotation === 'twoBlocks' ? 2 : p.g.rotation === 'cycle' ? p.g.blocks.length : 1;
    return dateColumns.map((_, d) => {
      const abs = d + p.offset;
      const c = cycle[abs % L];
      if (!c.work) return 'OFF';
      if (p.g.rotation === 'fixed') return p.type;
      const blockNo = Math.floor(abs / L) * p.g.blocks.length + c.block;
      return p.types[(Math.floor(blockNo / perStep) + p.startIdx) % p.types.length];
    });
  });

  // 2) Balance hours against today, using coverage across all groups
  if (cfg.matchHours && targetHours > 0) {
    const cov = dateColumns.map(() => ({ AM: 0, PM: 0, MID: 0 } as Record<WorkShift, number>));
    rows.forEach((row) => row.forEach((t, d) => t !== 'OFF' && cov[d][t]++));
    const spacing = (picked: number[], d: number) =>
      picked.length ? Math.min(...picked.map((x) => Math.abs(x - d))) : dateColumns.length;

    rows.forEach((row, ri) => {
      const g = plans[ri].g;
      // A split rotation is a fixed rule (e.g. 2 off before nights, 4 off after), so leave it as built
      if (g.split) return;
      const worked = row.filter((t) => t !== 'OFF').length;
      let diff = Math.round((targetHours - worked * g.shiftHours) / g.shiftHours);
      const picked: number[] = [];
      while (diff < 0) {
        let best = -1;
        let bestScore = -Infinity;
        row.forEach((t, d) => {
          if (t === 'OFF') return;
          const score = cov[d][t] * 1000 + Math.min(spacing(picked, d), 60);
          if (score > bestScore) (bestScore = score), (best = d);
        });
        if (best < 0) break;
        cov[best][row[best] as WorkShift]--;
        row[best] = 'OFF';
        picked.push(best);
        diff++;
      }
      while (diff > 0) {
        let best = -1;
        let bestScore = -Infinity;
        let bestType: WorkShift = plans[ri].types[0];
        row.forEach((t, d) => {
          if (t !== 'OFF') return;
          let back = d;
          while (back >= 0 && row[back] === 'OFF') back--;
          let fwd = d;
          while (fwd < row.length && row[fwd] === 'OFF') fwd++;
          const ty = ((back >= 0 ? row[back] : row[fwd]) as WorkShift) || plans[ri].types[0];
          const score = -cov[d][ty] * 1000 + Math.min(spacing(picked, d), 60);
          if (score > bestScore) (bestScore = score), (best = d), (bestType = ty);
        });
        if (best < 0) break;
        row[best] = bestType;
        cov[best][bestType]++;
        picked.push(best);
        diff--;
      }
    });
  }

  return plans.map((p, i) => {
    const shiftsByDate: Record<string, ShiftDetail> = {};
    dateColumns.forEach((c, d) => (shiftsByDate[c.dateKey] = makePatternShift(rows[i][d], p.g)));
    const kind = p.g.split ? (p.straight ? `${p.straight} only` : p.g.split.nights ? 'Split' : 'AM/PM') : p.g.rotation === 'fixed' ? p.type : 'Rot';
    return {
      id: patternLineId(p.g.id, p.k),
      lineIndex: i,
      lineNumber: `${p.g.id}${pad(p.k)} · ${p.g.shiftHours}h ${kind}`,
      role,
      workGroup,
      skill: `${p.g.shiftHours}h`,
      slots: 1,
      shiftsByDate,
      ...calculateLineMetrics(shiftsByDate, dateColumns, role, rates)
    };
  });
}
