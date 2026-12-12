/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Pattern builder for the proposed bid: generate a whole new set of lines
 * from a work/off rotation (e.g. 4×10, 3×12, 4 on / 4 off, Pitman 2-2-3),
 * with fixed or rotating shift types, staggered so coverage stays even and,
 * optionally, balanced so every line keeps the same hours as today.
 */

import { DateColumnInfo, DifferentialRates, ScheduleLine, ShiftDetail, ShiftType } from '../types/schedule';
import { calculateLineMetrics } from './shiftParser';

export type WorkShift = Exclude<ShiftType, 'OFF'>;
const TYPES: WorkShift[] = ['AM', 'PM', 'MID'];

export interface PatternBlock {
  on: number;
  off: number;
}

export interface ShiftDef {
  enabled: boolean;
  start: string; // "HH:MM"
}

export type Rotation = 'fixed' | 'block' | 'twoBlocks' | 'cycle';

export interface PatternConfig {
  presetId: string;
  shiftHours: number;
  blocks: PatternBlock[];
  rotation: Rotation;
  shifts: Record<WorkShift, ShiftDef>;
  /** Lines per shift type when shift types are fixed. */
  mix: Record<WorkShift, number>;
  lineCount: number;
  matchHours: boolean;
}

export interface PatternPreset {
  id: string;
  name: string;
  shiftHours: number;
  blocks: PatternBlock[];
  blurb: string;
}

export const PATTERN_PRESETS: PatternPreset[] = [
  { id: '5x8', name: '5 × 8s', shiftHours: 8, blocks: [{ on: 5, off: 2 }], blurb: '5 on, 2 off' },
  { id: '4x10', name: '4 × 10s', shiftHours: 10, blocks: [{ on: 4, off: 3 }], blurb: '4 on, 3 off' },
  { id: '4x10-4', name: '4 × 10s, 4 off', shiftHours: 10, blocks: [{ on: 4, off: 4 }], blurb: '4 on, 4 off' },
  { id: '3x12', name: '3 × 12s', shiftHours: 12, blocks: [{ on: 3, off: 4 }], blurb: '3 on, 4 off' },
  { id: '4x12-4', name: '4 × 12s, 4 off', shiftHours: 12, blocks: [{ on: 4, off: 4 }], blurb: '4 on, 4 off' },
  { id: '4x12-5', name: '4 × 12s, 5 off', shiftHours: 12, blocks: [{ on: 4, off: 5 }], blurb: '4 on, 5 off' },
  {
    id: 'pitman',
    name: 'Pitman 2-2-3',
    shiftHours: 12,
    blocks: [
      { on: 2, off: 2 },
      { on: 3, off: 2 },
      { on: 2, off: 3 }
    ],
    blurb: 'Every other weekend off'
  }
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

/** Average hours a week for a pattern. */
export const weeklyHours = (cfg: Pick<PatternConfig, 'blocks' | 'shiftHours'>) => {
  const len = cycleLength(cfg.blocks);
  return len ? (cycleWorkDays(cfg.blocks) * cfg.shiftHours * 7) / len : 0;
};

export const enabledTypes = (cfg: PatternConfig): WorkShift[] => TYPES.filter((t) => cfg.shifts[t].enabled);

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

export function defaultPatternConfig(
  preset: PatternPreset,
  role: string,
  lineCount: number,
  weights: Record<WorkShift, number>
): PatternConfig {
  const shifts = defaultShiftDefs(preset.shiftHours, role);
  const base: PatternConfig = {
    presetId: preset.id,
    shiftHours: preset.shiftHours,
    blocks: preset.blocks.map((b) => ({ ...b })),
    rotation: 'fixed',
    shifts,
    mix: { AM: 0, PM: 0, MID: 0 },
    lineCount,
    matchHours: true
  };
  base.mix = proportionalMix(lineCount, enabledTypes(base), weights);
  return base;
}

/** Shift cell for a pattern line. */
export function makePatternShift(type: ShiftType, cfg: PatternConfig): ShiftDetail {
  if (type === 'OFF') return { raw: '', type: 'OFF', durationHours: 0 };
  const start = cfg.shifts[type].start;
  const end = endTime(start, cfg.shiftHours);
  return {
    raw: `${start} - ${end}`,
    type,
    startTime: start,
    endTime: end,
    durationHours: cfg.shiftHours,
    isMeeting: false,
    isOffice: false
  };
}

/**
 * Generate the pattern's lines. `targetHours` is today's average hours per
 * line; with matchHours on, each line adds or drops a few shifts (spread
 * through the bid) to land within one shift of it.
 */
export function generatePatternLines(
  cfg: PatternConfig,
  dateColumns: DateColumnInfo[],
  role: string,
  workGroup: string | undefined,
  rates: DifferentialRates,
  targetHours: number
): ScheduleLine[] {
  const types = enabledTypes(cfg);
  const L = cycleLength(cfg.blocks);
  if (!types.length || L === 0 || cfg.lineCount <= 0) return [];

  // Day-by-day cycle: is it a work day, and which block does it belong to
  const cycle: { work: boolean; block: number }[] = [];
  cfg.blocks.forEach((b, bi) => {
    for (let i = 0; i < b.on; i++) cycle.push({ work: true, block: bi });
    for (let i = 0; i < b.off; i++) cycle.push({ work: false, block: bi });
  });

  // Who works what: fixed types are grouped so each type is staggered on its own
  const plan: { type: WorkShift; offset: number; startIdx: number }[] = [];
  if (cfg.rotation === 'fixed') {
    let mix = cfg.mix;
    const mixTotal = types.reduce((a, t) => a + (mix[t] || 0), 0);
    if (mixTotal !== cfg.lineCount) mix = proportionalMix(cfg.lineCount, types, mixTotal ? mix : { AM: 1, PM: 1, MID: 1 });
    types.forEach((t) => {
      const k = mix[t] || 0;
      for (let j = 0; j < k; j++) plan.push({ type: t, offset: Math.floor((j * L) / k), startIdx: 0 });
    });
  } else {
    const T = types.length;
    for (let i = 0; i < cfg.lineCount; i++) {
      // Stagger start day and starting shift so each type is covered every day
      plan.push({ type: types[i % T], offset: Math.floor((i * L) / cfg.lineCount), startIdx: i % T });
    }
  }

  const blocksPerStep = cfg.rotation === 'twoBlocks' ? 2 : cfg.rotation === 'cycle' ? cfg.blocks.length : 1;

  // 1) Pure pattern for every line
  const all: ShiftType[][] = plan.map((p) =>
    dateColumns.map((_, d) => {
      const abs = d + p.offset;
      const c = cycle[abs % L];
      if (!c.work) return 'OFF';
      if (cfg.rotation === 'fixed') return p.type;
      const blockNo = Math.floor(abs / L) * cfg.blocks.length + c.block;
      return types[(Math.floor(blockNo / blocksPerStep) + p.startIdx) % types.length];
    })
  );

  // 2) Balance hours: drop shifts on the best-covered days, add them on the
  //    thinnest days, keeping each line's picks spread out.
  if (cfg.matchHours && targetHours > 0) {
    const cov = dateColumns.map(() => ({ AM: 0, PM: 0, MID: 0 } as Record<WorkShift, number>));
    all.forEach((row) => row.forEach((t, d) => t !== 'OFF' && cov[d][t]++));
    const spacing = (picked: number[], d: number) =>
      picked.length ? Math.min(...picked.map((x) => Math.abs(x - d))) : dateColumns.length;

    all.forEach((row) => {
      const worked = row.filter((t) => t !== 'OFF').length;
      let diff = Math.round((targetHours - worked * cfg.shiftHours) / cfg.shiftHours);
      const picked: number[] = [];
      while (diff < 0) {
        let best = -1, bestScore = -Infinity;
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
        let best = -1, bestScore = -Infinity, bestType: WorkShift = types[0];
        row.forEach((t, d) => {
          if (t !== 'OFF') return;
          // keep the line's nearby shift type so the day fits the rotation
          let k = d;
          while (k >= 0 && row[k] === 'OFF') k--;
          let f = d;
          while (f < row.length && row[f] === 'OFF') f++;
          const ty = ((k >= 0 ? row[k] : row[f]) as WorkShift) || types[0];
          if (!cfg.shifts[ty]?.enabled) return;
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

  return plan.map((p, i) => {
    const types_ = all[i];
    const shiftsByDate: Record<string, ShiftDetail> = {};
    dateColumns.forEach((c, d) => (shiftsByDate[c.dateKey] = makePatternShift(types_[d], cfg)));
    const label =
      cfg.rotation === 'fixed' ? `${p.type} ${String(i + 1).padStart(2, '0')}` : `Rot ${String(i + 1).padStart(2, '0')}`;
    return {
      id: `pattern-${i + 1}`,
      lineIndex: i,
      lineNumber: label,
      role,
      workGroup,
      slots: 1,
      shiftsByDate,
      ...calculateLineMetrics(shiftsByDate, dateColumns, role, rates)
    };
  });
}
