/**
 * Auto-build: find the fewest lines that give every day at least the minimum
 * staff on each shift.
 *
 * Lines come from the shift types you allow:
 *  - rotating split lines (AM → PM → nights, per the split rule), and
 *  - straight AM, PM or MID lines, which fill whatever gaps are left.
 * When the split rotation is on, straight lines work the same days as it;
 * otherwise they work 5 days on, 2 off.
 *
 * Method: greedy cover. Each round adds the line (kind + start day) that lands
 * on the shortest days. Rotating lines go first while they stay useful, then
 * straight lines close the gaps. Lines that end up adding nothing are dropped.
 * A few "how long to keep adding rotating lines" settings are tried and the
 * one with the fewest lines wins. Optionally, spare lines up to the limit go
 * to the days closest to their minimum.
 */

import { DateColumnInfo, ShiftType } from '../types/schedule';
import {
  DEFAULT_SPLIT,
  PatternConfig,
  PatternGroup,
  SHIFT_TYPES,
  SplitLineKind,
  SplitRule,
  WorkShift,
  defaultShiftDefs,
  splitSequence
} from './patterns';

export type ShiftCounts = Record<WorkShift, number>;

export interface OptimizerSettings {
  allowRotation: boolean;
  /**
   * Let rotating lines skip the night block (AM → PM → off only) when other
   * lines already cover the MID minimum.
   */
  allowNoNights: boolean;
  /** Fill gaps with straight lines of these shift types. */
  allowStraight: boolean;
  straight: Record<WorkShift, boolean>;
  /** Minimum staff per shift on every day… */
  mins: ShiftCounts;
  /** …unless a day has its own number. */
  dayMins: Record<string, Partial<ShiftCounts>>;
  lineLimit: number;
  /** Give lines left under the limit to the thinnest days. */
  useAllLines: boolean;
}

export function defaultOptimizerSettings(todayMins: ShiftCounts, todayLineCount: number): OptimizerSettings {
  return {
    allowRotation: true,
    allowNoNights: true,
    allowStraight: true,
    straight: { AM: true, PM: true, MID: true },
    mins: { ...todayMins },
    dayMins: {},
    lineLimit: Math.max(todayLineCount, 1),
    useAllLines: false
  };
}

export function normalizeOptimizer(raw: any): OptimizerSettings | undefined {
  if (!raw || typeof raw !== 'object' || !raw.mins) return undefined;
  const num = (v: any) => Math.max(0, Number(v) || 0);
  return {
    allowRotation: raw.allowRotation !== false,
    allowNoNights: raw.allowNoNights !== false,
    allowStraight: raw.allowStraight !== false,
    straight: { AM: raw.straight?.AM !== false, PM: raw.straight?.PM !== false, MID: raw.straight?.MID !== false },
    mins: { AM: num(raw.mins.AM), PM: num(raw.mins.PM), MID: num(raw.mins.MID) },
    dayMins: raw.dayMins && typeof raw.dayMins === 'object' ? raw.dayMins : {},
    lineLimit: Math.max(1, num(raw.lineLimit) || 1),
    useAllLines: !!raw.useAllLines
  };
}

export const minFor = (s: OptimizerSettings, dateKey: string, t: WorkShift) => s.dayMins[dateKey]?.[t] ?? s.mins[t];

export interface OptimizeResult {
  config: PatternConfig;
  lines: number;
  byKind: Record<LineKind, number>;
  /** Shifts still short of the minimum, summed over every day. */
  shortShifts: number;
  shortDays: number;
  hitLimit: boolean;
}

/** Auto-build line kinds: the split kinds plus AM/PM rotation without nights. */
export type LineKind = SplitLineKind | 'AMPM';

/** The same split rule with the night block taken out: e.g. 3 AM, 3 PM, 3 off. */
export function noNightsRule(r: SplitRule): SplitRule {
  return { ...r, splitRepeats: 1, offBeforeNights: r.offAfterSplit, nights: 0, offAfterNights: 0 };
}

const FIVE_TWO: ShiftType[] = ['AM', 'AM', 'AM', 'AM', 'AM', 'OFF', 'OFF'];

export function optimizeBid(
  s: OptimizerSettings,
  dateColumns: DateColumnInfo[],
  role: string,
  /** Keep this split rule (e.g. one the user tuned in the pattern builder). */
  splitRule: SplitRule = DEFAULT_SPLIT,
  shiftHours = 8
): OptimizeResult | { error: string } {
  const days = dateColumns.map((c) => c.dateKey);
  const D = days.length;
  const straightKinds = s.allowStraight ? SHIFT_TYPES.filter((t) => s.straight[t]) : [];
  if (!s.allowRotation && !straightKinds.length) return { error: 'Turn on at least one kind of line.' };
  if (!D) return { error: 'This bid has no days.' };

  const useSplit = s.allowRotation;
  // A no-nights group saved from an earlier build is not the rule to start from
  if (!splitRule.nights) splitRule = DEFAULT_SPLIT;
  const seq = useSplit ? splitSequence(splitRule) : FIVE_TWO;
  const dayRule = noNightsRule(splitRule);
  const daySeq = splitSequence(dayRule);
  const L = seq.length;
  if (!L || seq.every((t) => t === 'OFF')) return { error: 'The split rotation has no work days.' };

  const need = days.map((d) => SHIFT_TYPES.map((t) => minFor(s, d, t)));
  const cov = days.map(() => [0, 0, 0]);
  const TI: Record<WorkShift, number> = { AM: 0, PM: 1, MID: 2 };

  interface Cand {
    kind: LineKind;
    offset: number;
    row: number[]; // shift index per day, -1 = off
    work: number;
  }
  const build = (kind: LineKind, offset: number): Cand => {
    const q = kind === 'AMPM' ? daySeq : seq;
    const row = days.map((_, d) => {
      const t = q[(d + offset) % q.length];
      if (t === 'OFF') return -1;
      return kind === 'ROT' || kind === 'AMPM' ? TI[t as WorkShift] : TI[kind];
    });
    return { kind, offset, row, work: row.filter((x) => x >= 0).length };
  };
  const rotCands = s.allowRotation ? Array.from({ length: L }, (_, o) => build('ROT', o)) : [];
  // AM/PM-only rotating lines: they only help once the MID minimum is met by other lines,
  // because they add no MID, so the greedy picks them exactly when MID is already covered
  if (s.allowRotation && s.allowNoNights && daySeq.some((t) => t !== 'OFF')) {
    for (let o = 0; o < daySeq.length; o++) rotCands.push(build('AMPM', o));
  }
  const straightCands = straightKinds.flatMap((k) => Array.from({ length: L }, (_, o) => build(k, o)));

  const gain = (c: Cand) => c.row.reduce((a, t, d) => (t >= 0 && cov[d][t] < need[d][t] ? a + 1 : a), 0);
  const add = (c: Cand, sign = 1) => c.row.forEach((t, d) => t >= 0 && (cov[d][t] += sign));
  const short = () => cov.reduce((a, c, d) => a + c.reduce((b, v, t) => b + Math.max(0, need[d][t] - v), 0), 0);

  const limit = Math.max(1, Math.min(500, s.lineLimit));
  const withoutDay = rotCands.filter((c) => c.kind !== 'AMPM');

  // Score = how short the days it covers are, so lines spread to the thinnest days first
  const weight = (c: Cand) => c.row.reduce((a, t, d) => (t >= 0 ? a + Math.max(0, need[d][t] - cov[d][t]) : a), 0);
  const best = (cands: Cand[]) => {
    let pick: Cand | null = null;
    let pickScore = 0;
    let pickGain = 0;
    let pickWaste = Infinity;
    cands.forEach((c) => {
      const g = gain(c);
      if (!g) return;
      const sc = weight(c);
      const waste = c.work - g;
      if (sc > pickScore || (sc === pickScore && waste < pickWaste)) (pick = c), (pickScore = sc), (pickGain = g), (pickWaste = waste);
    });
    return { pick: pick as Cand | null, gain: pickGain };
  };

  /**
   * One greedy pass. Rotating lines go first while at least `share` of each
   * new line's shifts are still needed; then any allowed line closes the gaps.
   */
  const attempt = (share: number, rots: Cand[]) => {
    const all = [...rots, ...straightCands];
    cov.forEach((c) => c.fill(0));
    const picked: Cand[] = [];
    if (rots.length) {
      while (picked.length < limit) {
        const { pick, gain: g } = best(rots);
        if (!pick || (straightCands.length ? g < pick.work * share : g === 0)) break;
        picked.push(pick);
        add(pick);
      }
    }
    while (picked.length < limit && short() > 0) {
      const { pick } = best(all);
      if (!pick) break;
      picked.push(pick);
      add(pick);
    }
    const atLimit = picked.length >= limit && short() > 0;
    // Drop lines that no longer add anything (newest first)
    for (let i = picked.length - 1; i >= 0; i--) {
      const c = picked[i];
      const before = short();
      add(c, -1);
      if (short() > before) add(c);
      else picked.splice(i, 1);
    }
    return { picked, atLimit, short: short(), rot: picked.filter((c) => c.kind === 'ROT' || c.kind === 'AMPM').length };
  };

  // Greedy is a heuristic, so try a few rotation shares (with and without the
  // no-nights lines) and keep the best: least shortfall, then fewest lines,
  // then the most rotating lines
  const shares = rotCands.length && straightCands.length ? [0.5, 0.7, 0.85, 1] : [1];
  const rotSets = withoutDay.length < rotCands.length ? [rotCands, withoutDay] : [rotCands];
  let win: ReturnType<typeof attempt> | null = null;
  let winArgs: [number, Cand[]] = [shares[0], rotCands];
  rotSets.forEach((rots) =>
    shares.forEach((sh) => {
      const r = attempt(sh, rots);
      if (
        !win ||
        r.short < win.short ||
        (r.short === win.short && (r.picked.length < win.picked.length || (r.picked.length === win.picked.length && r.rot > win.rot)))
      )
        (win = r), (winArgs = [sh, rots]);
    })
  );
  win = attempt(...winArgs); // leave cov matching the winner
  const all = [...winArgs[1], ...straightCands];
  const chosen = win.picked;
  const hitLimit = win.atLimit && win.short > 0;

  // 4) Optional: spare lines go where staff is thinnest compared with the minimum
  if (s.useAllLines) {
    while (chosen.length < limit) {
      let pick: Cand | null = null;
      let score = -Infinity;
      all.forEach((c) => {
        const sc = c.row.reduce((a, t, d) => (t >= 0 ? a + 1 / (1 + Math.max(0, cov[d][t] - need[d][t])) : a), 0);
        if (sc > score) (score = sc), (pick = c);
      });
      if (!pick) break;
      chosen.push(pick);
      add(pick);
    }
  }

  if (!chosen.length) return { error: 'Every minimum is 0, so no lines are needed. Raise a minimum and try again.' };

  const byKind: Record<LineKind, number> = { ROT: 0, AM: 0, PM: 0, MID: 0, AMPM: 0 };
  const offsets: Record<LineKind, number[]> = { ROT: [], AM: [], PM: [], MID: [], AMPM: [] };
  chosen
    .slice()
    .sort((a, b) => a.offset - b.offset)
    .forEach((c) => {
      byKind[c.kind]++;
      offsets[c.kind].push(c.offset);
    });

  const defs = defaultShiftDefs(shiftHours, role);
  const shifts = Object.fromEntries(
    SHIFT_TYPES.map((t) => [t, { ...defs[t], enabled: useSplit ? true : byKind[t] > 0 || straightKinds.includes(t) }])
  ) as PatternGroup['shifts'];

  const group: PatternGroup = useSplit
    ? {
        id: 'A',
        shiftHours,
        blocks: [{ on: 5, off: 2 }],
        rotation: 'fixed',
        shifts,
        mix: { AM: 0, PM: 0, MID: 0 },
        lineCount: chosen.length - byKind.AMPM,
        split: { ...splitRule },
        splitMix: { ROT: byKind.ROT, AM: byKind.AM, PM: byKind.PM, MID: byKind.MID },
        offsets: { ROT: offsets.ROT, AM: offsets.AM, PM: offsets.PM, MID: offsets.MID }
      }
    : {
        id: 'A',
        shiftHours,
        blocks: [{ on: 5, off: 2 }],
        rotation: 'fixed',
        shifts,
        mix: { AM: byKind.AM, PM: byKind.PM, MID: byKind.MID },
        lineCount: chosen.length,
        offsets: { AM: offsets.AM, PM: offsets.PM, MID: offsets.MID }
      };
  // AM/PM lines without nights get their own group (B) with the night block taken out
  const dayGroup: PatternGroup | null = byKind.AMPM
    ? {
        ...group,
        id: 'B',
        lineCount: byKind.AMPM,
        split: dayRule,
        splitMix: { ROT: byKind.AMPM, AM: 0, PM: 0, MID: 0 },
        offsets: { ROT: offsets.AMPM }
      }
    : null;
  const groups = [group, dayGroup].filter((g): g is PatternGroup => !!g && g.lineCount > 0);

  const shortShifts = short();
  const shortDays = cov.filter((c, d) => c.some((v, t) => v < need[d][t])).length;
  return {
    config: { version: 2, groups, matchHours: false },
    lines: chosen.length,
    byKind,
    shortShifts,
    shortDays,
    hitLimit
  };
}
