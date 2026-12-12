/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ShiftType, ShiftDetail, DateColumnInfo, ScheduleLine, DifferentialRates, DailyCoverage } from '../types/schedule';

/**
 * Smartly parse cell text into ShiftType (AM, PM, MID, OFF)
 */
/**
 * Parses all 12-hour and 24-hour time ranges in a cell text:
 * Supports ranges like "0500-1300", "12-16", "1200-1600", "1300-2100", "2100-0500", "08:00-12:00", "05-13", "12-4", "5-1"
 */
export function parseAllTimeRanges(text: string): Array<{ start: number; end: number }> {
  const upper = text.toUpperCase();
  const ranges: Array<{ start: number; end: number }> = [];

  // 1. Match 12-hour notations e.g. 5a-1p, 12p-4p, 1pm-9pm, 9pm-5am
  const regex12 = /(\d{1,2})(?::(\d{2}))?\s*([AP])(?:M)?\s*[-/–—to\s]+\s*(\d{1,2})(?::(\d{2}))?\s*([AP])(?:M)?/gi;
  let match;
  while ((match = regex12.exec(upper)) !== null) {
    let sH = parseInt(match[1], 10);
    const sMin = match[2] ? parseInt(match[2], 10) : 0;
    const sMer = match[3].toUpperCase();
    if (sMer === 'P' && sH < 12) sH += 12;
    if (sMer === 'A' && sH === 12) sH = 0;

    let eH = parseInt(match[4], 10);
    const eMin = match[5] ? parseInt(match[5], 10) : 0;
    const eMer = match[6].toUpperCase();
    if (eMer === 'P' && eH < 12) eH += 12;
    if (eMer === 'A' && eH === 12) eH = 0;

    ranges.push({ start: sH + sMin / 60, end: eH + eMin / 60 });
  }

  // 2. Match 24-hour military ranges & operational shorthand:
  // "0500-1300", "12-16", "1200-1600", "1300-2100", "2100-0500", "08:00-12:00", "05-13", "12-4", "5-1", "8-12", "13-17"
  const regex24 = /(\d{1,4})(?::(\d{2}))?\s*[-/–—to]+\s*(\d{1,4})(?::(\d{2}))?/g;
  while ((match = regex24.exec(upper)) !== null) {
    const sStr = match[1];
    const eStr = match[3];
    let sMin = match[2] ? parseInt(match[2], 10) : 0;
    let eMin = match[4] ? parseInt(match[4], 10) : 0;

    let sH = parseInt(sStr, 10);
    let eH = parseInt(eStr, 10);

    // 4-digit military format (e.g. 0500 -> 5:00, 1600 -> 16:00, 0800 -> 8:00)
    if (sStr.length === 4) {
      sMin = sH % 100;
      sH = Math.floor(sH / 100);
    }
    if (eStr.length === 4) {
      eMin = eH % 100;
      eH = Math.floor(eH / 100);
    }

    // Shorthand conversions:
    // 12-4 -> 12:00 to 16:00 (Sup Meeting 4h)
    if (sH === 12 && eH >= 1 && eH <= 8) eH += 12;
    // 5-1 -> 05:00 to 13:00 (Sup AM)
    if (sH >= 4 && sH <= 8 && eH >= 1 && eH <= 5) eH += 12;
    // 1-9 -> 13:00 to 21:00 (Sup PM)
    if (sH >= 1 && sH <= 4 && eH >= 7 && eH <= 12) {
      sH += 12;
      eH += 12;
    }
    // 1-5 -> 13:00 to 17:00 (Office Afternoon 4h)
    if (sH >= 1 && sH <= 4 && eH >= 4 && eH <= 6) {
      sH += 12;
      eH += 12;
    }
    // 8-4 or 8-5 -> 08:00 to 16:00 / 17:00 (Full-day Office)
    if (sH >= 7 && sH <= 9 && eH >= 3 && eH <= 6) {
      eH += 12;
    }
    // 9-5 -> 21:00 to 05:00 (Sup MID)
    if (sH >= 8 && sH <= 11 && eH >= 4 && eH <= 8) {
      sH += 12;
    }

    if (sH >= 0 && sH <= 24 && eH >= 0 && eH <= 24) {
      const start = sH + sMin / 60;
      const end = eH + eMin / 60;
      if (!ranges.some((r) => Math.abs(r.start - start) < 0.01 && Math.abs(r.end - end) < 0.01)) {
        ranges.push({ start, end });
      }
    }
  }

  return ranges;
}

/**
 * Computes non-overlapping union hours across multiple time ranges on a single day.
 * Accurately handles:
 * - Standalone supervisor meetings (12-16 = 4h)
 * - Supervisor meetings connected to AM shifts (0500-1300 + 12-16 = 11h)
 * - Supervisor meetings connected to PM shifts (1300-2100 + 12-16 = 9h)
 * - Supervisor meetings outside MID shifts (2100-0500 + 12-16 = 12h)
 * - Standalone office hours (OFFICE = 8h, 0800-1200 = 4h, OFC 4H = 4h)
 * - Connected office hours (0500-1300 / OFC = 12h, 1300-2100 / OFC = 12h)
 * - Office hours outside shift times (2100-0500 / OFC = 12h, 2100-0500 / 0800-1200 = 12h)
 */
export function calculateUnionHours(ranges: Array<{ start: number; end: number }>, rawText: string): number {
  let extraHours = 0;
  const plusMatch = rawText.match(/\+\s*(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hours)?/i);
  if (plusMatch) {
    extraHours = parseFloat(plusMatch[1]) || 0;
  }

  const upper = rawText.toUpperCase();
  const hasOffice = /\b(OFFICE|OFC|ADMIN|ADM)\b/i.test(upper);
  const hasMeeting = /\b(MTG|MEETING|MTGS)\b/i.test(upper) || upper.includes('12-16') || upper.includes('12-4');

  // Case 1: No explicit time ranges detected in cell text
  if (ranges.length === 0) {
    if (hasOffice) {
      const explicitH =
        upper.match(/(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hours)/i) ||
        upper.match(/\b(?:OFFICE|OFC|ADMIN|ADM)\s*(\d+(?:\.\d+)?)\b/i);
      return (explicitH ? parseFloat(explicitH[1]) : 8) + extraHours;
    }
    if (hasMeeting) {
      const explicitH =
        upper.match(/(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hours)/i) ||
        upper.match(/\b(?:MTG|MEETING)\s*(\d+(?:\.\d+)?)\b/i);
      // Supervisor meeting defaults to 4 hours (12-16)
      return (explicitH ? parseFloat(explicitH[1]) : 4) + extraHours;
    }
    return 0;
  }

  // Work with a mutable copy of ranges so companion duty (meeting/office) can be accounted for
  const activeRanges = [...ranges];

  // If cell specifies a meeting (MTG) but no 12-16 range was parsed, synthesize 12:00 - 16:00
  if (hasMeeting && !activeRanges.some((r) => r.start === 12 && r.end === 16)) {
    activeRanges.push({ start: 12, end: 16 });
  }

  // If cell specifies OFFICE/OFC alongside an 8-hour shift, but without a distinct office time range
  if (hasOffice && activeRanges.length === 1) {
    const single = activeRanges[0];
    const isStandardOpShift =
      (single.start >= 4 && single.start <= 7 && single.end >= 12 && single.end <= 15) || // AM
      (single.start >= 12 && single.start <= 15 && single.end >= 20 && single.end <= 23) || // PM
      single.end < single.start || single.start >= 20; // MID

    if (isStandardOpShift) {
      const explicitH =
        upper.match(/(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hours)/i) ||
        upper.match(/\b(?:OFFICE|OFC|ADMIN|ADM)\s*(\d+(?:\.\d+)?)\b/i);
      const officeDuration = explicitH ? parseFloat(explicitH[1]) : 4;
      return Math.round((8 + officeDuration + extraHours) * 10) / 10;
    }
  }

  // Split any overnight ranges (e.g. 21:00 to 05:00) into [21, 24] and [0, 5]
  const pieces: Array<{ start: number; end: number }> = [];
  for (const r of activeRanges) {
    if (r.end < r.start) {
      pieces.push({ start: r.start, end: 24 });
      pieces.push({ start: 0, end: r.end });
    } else {
      pieces.push({ start: r.start, end: r.end });
    }
  }

  pieces.sort((a, b) => a.start - b.start);

  const merged: Array<{ start: number; end: number }> = [];
  for (const p of pieces) {
    if (merged.length === 0) {
      merged.push({ ...p });
    } else {
      const last = merged[merged.length - 1];
      if (p.start <= last.end) {
        last.end = Math.max(last.end, p.end);
      } else {
        merged.push({ ...p });
      }
    }
  }

  let total = 0;
  for (const m of merged) {
    total += m.end - m.start;
  }
  return Math.round((total + extraHours) * 10) / 10;
}

/**
 * Smartly parse cell text into ShiftType (AM, PM, MID, OFF)
 * Natively supports:
 * - Standard Floor Shifts: AM (0600-1400), PM (1400-2200), MID (2200-0600)
 * - Supervisor Shifts: AM (0500-1300), PM (1300-2100), MID (2100-0500)
 * - Supervisor Meetings: 12-16 (4 hours) standalone or connected to shifts (e.g. 0500-1300 / 12-16 = 11h)
 * - Office Hours: "OFFICE", "OFFICE HRS", "0800-1200", standalone, outside shift times, or connected to shifts
 */
export function parseShift(
  rawInput: string | number | null | undefined,
  role?: string
): ShiftDetail {
  if (rawInput === null || rawInput === undefined) {
    return { raw: '', type: 'OFF', durationHours: 0 };
  }

  const raw = String(rawInput).trim();
  if (!raw) {
    return { raw: '', type: 'OFF', durationHours: 0 };
  }

  const upper = raw.toUpperCase();

  // Explicit Rest / Off indicators (Standard airline roster codes)
  // Note: OFFICE or OFC is NEVER treated as OFF!
  if (
    upper === 'OFF' ||
    upper === 'O' ||
    upper === 'DO' ||
    upper === 'D/O' ||
    upper === 'RDO' ||
    upper === 'GDO' ||
    upper === 'LDO' ||
    upper === 'X' ||
    upper === '-' ||
    upper === 'VAC' ||
    upper === 'V' ||
    upper === 'HOL' ||
    upper === 'HLDY' ||
    upper === 'SICK' ||
    upper === 'SK' ||
    upper === 'PTO' ||
    upper === 'LOA' ||
    upper === 'MED' ||
    upper === 'BER' ||
    upper === 'JURY' ||
    upper === 'MIL' ||
    upper === 'TRAIN' ||
    upper === 'NO SHIFT' ||
    upper === 'NONE'
  ) {
    return { raw, type: 'OFF', durationHours: 0 };
  }

  // Detect time ranges across the cell (e.g. "0500-1300 / 12-16", "12-16", "0800-1200", "2100-0500 / OFC")
  const ranges = parseAllTimeRanges(upper);
  const unionHours = calculateUnionHours(ranges, upper);

  const isMeeting =
    /\b(MTG|MEETING|MTGS)\b/i.test(upper) ||
    ranges.some((r) => r.start === 12 && r.end === 16);

  const isOffice =
    /\b(OFFICE|OFC|ADMIN|ADM)\b/i.test(upper) ||
    (ranges.some((r) => r.start === 8 && r.end === 12) && !upper.includes('FLOOR'));

  if (ranges.length > 0) {
    // Check if any range represents an overnight midnight shift (e.g. 2100-0500 or 2200-0600)
    const midRange = ranges.find(
      (r) => r.end < r.start || r.start >= 20 || (r.start < 4 && r.end <= 8)
    );
    const hasMidRange = !!midRange || /\b(MID|NIGHT|GRAVEYARD|RAP3|RSV MID|RED)\b/i.test(upper);

    // Check if primary shift is AM (starts between 04:00 and 11:00, e.g. 05:00-13:00 Sup AM, 06:00-14:00 Floor AM)
    const hasAmRange =
      !hasMidRange &&
      (ranges.some((r) => r.start >= 4 && r.start <= 11 && (r.end >= 12 || ranges.length === 1)) ||
        /\b(AM|MORNING|RAP1|RSV AM)\b/i.test(upper));

    // Check if primary shift is PM (e.g. 1300-2100 Sup PM, 1400-2200 Floor PM, or 12-16 Sup Meeting by itself)
    const hasPmRange =
      !hasMidRange &&
      !hasAmRange &&
      (ranges.some((r) => (r.start >= 12 && r.start < 20) || (r.end > 12 && r.end <= 22)) ||
        /\b(PM|AFTERNOON|RAP2|RSV PM)\b/i.test(upper));

    let type: ShiftType = 'AM';
    if (hasMidRange) {
      type = 'MID';
    } else if (hasPmRange) {
      type = 'PM';
    } else {
      type = 'AM';
    }

    // Determine clean operational start and end time representation
    let startTimeStr = '';
    let endTimeStr = '';

    if (hasMidRange && midRange) {
      // Retain the overnight shift window (e.g. 21:00 to 05:00) as the primary shift bounds
      const sH = Math.floor(midRange.start);
      const sM = Math.round((midRange.start - sH) * 60);
      const eH = Math.floor(midRange.end);
      const eM = Math.round((midRange.end - eH) * 60);
      startTimeStr = `${String(sH).padStart(2, '0')}:${String(sM).padStart(2, '0')}`;
      endTimeStr = `${String(eH).padStart(2, '0')}:${String(eM).padStart(2, '0')}`;
    } else {
      const minStart = Math.min(...ranges.map((r) => r.start));
      const maxEnd = Math.max(...ranges.map((r) => r.end));
      const sH = Math.floor(minStart);
      const sM = Math.round((minStart - sH) * 60);
      const eH = Math.floor(maxEnd);
      const eM = Math.round((maxEnd - eH) * 60);
      startTimeStr = `${String(sH).padStart(2, '0')}:${String(sM).padStart(2, '0')}`;
      endTimeStr = `${String(eH).padStart(2, '0')}:${String(eM).padStart(2, '0')}`;
    }

    return {
      raw,
      type,
      startTime: startTimeStr,
      endTime: endTimeStr,
      durationHours: unionHours > 0 ? unionHours : 8,
      isMeeting,
      isOffice
    };
  }

  // Standalone Office Duty without time range (e.g. "OFFICE", "OFFICE HRS", "OFC", "ADMIN")
  if (isOffice) {
    return {
      raw,
      type: 'AM',
      startTime: '08:00',
      endTime: '16:00',
      durationHours: unionHours > 0 ? unionHours : 8,
      isOffice: true,
      isMeeting: false
    };
  }

  // Standalone Meeting Duty without explicit time range (e.g. "SUP MTG", "FA MTG", "MTG")
  if (isMeeting) {
    if (upper.includes('MID') || upper.includes('NIGHT')) {
      return { raw, type: 'MID', startTime: '21:00', endTime: '05:00', durationHours: 8, isMeeting: true };
    }
    if (upper.includes('PM')) {
      return { raw, type: 'PM', startTime: '13:00', endTime: '21:00', durationHours: 8, isMeeting: true };
    }
    // Supervisor meeting defaults to 12-16 (4 hours)
    return {
      raw,
      type: 'PM',
      startTime: '12:00',
      endTime: '16:00',
      durationHours: 4,
      isMeeting: true
    };
  }

  // Single time formats e.g. "0500", "1300", "2100", "06:00"
  const singleMilitaryMatch = upper.match(/(\d{1,2}):?(\d{2})/);
  if (singleMilitaryMatch) {
    const hour = parseInt(singleMilitaryMatch[1], 10);
    const minute = parseInt(singleMilitaryMatch[2], 10);
    if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
      return {
        raw,
        type: categorizeShiftHours(hour, undefined, role),
        startTime: `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`,
        durationHours: 8
      };
    }
  }

  // Explicit Shift Codes
  if (
    upper === 'AM' ||
    upper === 'MORNING' ||
    upper === 'RAP1' ||
    upper === 'RSV AM' ||
    upper === 'AM RES' ||
    upper === 'SUP AM' ||
    upper === 'AM SUP' ||
    upper.startsWith('AM ') ||
    upper.endsWith(' AM')
  ) {
    return { raw, type: 'AM', durationHours: 8 };
  }
  if (
    upper === 'PM' ||
    upper === 'AFTERNOON' ||
    upper === 'RAP2' ||
    upper === 'RSV PM' ||
    upper === 'PM RES' ||
    upper === 'SUP PM' ||
    upper === 'PM SUP' ||
    upper.startsWith('PM ') ||
    upper.endsWith(' PM')
  ) {
    return { raw, type: 'PM', durationHours: 8 };
  }
  if (
    upper === 'MID' ||
    upper === 'NIGHT' ||
    upper === 'RAP3' ||
    upper === 'RSV MID' ||
    upper === 'NIGHT RES' ||
    upper === 'GRAVEYARD' ||
    upper === 'RED' ||
    upper === 'SUP MID' ||
    upper === 'MID SUP' ||
    upper === 'SUP NIGHT'
  ) {
    return { raw, type: 'MID', durationHours: 8 };
  }

  if (/\d/.test(raw)) {
    return { raw, type: 'AM', durationHours: 8 };
  }

  return { raw, type: 'OFF', durationHours: 0 };
}

/**
 * Categorize shift by start and optional end hour, with supervisor role awareness:
 * Standard Floor Shifts:
 *   AM: 0600 - 1400 (starts 06:00, ends 14:00)
 *   PM: 1400 - 2200 (starts 14:00, ends 22:00)
 *   MID: 2200 - 0600 (starts 22:00, ends 06:00)
 * 
 * Supervisor Shifts (start 1 hr early):
 *   AM: 0500 - 1300 (starts 05:00, ends 13:00)
 *   PM: 1300 - 2100 (starts 13:00, ends 21:00)
 *   MID: 2100 - 0500 (starts 21:00, ends 05:00)
 */
export function categorizeShiftHours(
  startHour: number,
  endHour?: number,
  role?: string
): ShiftType {
  // If end hour is present:
  if (endHour !== undefined) {
    // Shifts wrapping across midnight into morning
    // e.g. 2100-0500 (Sup MID), 2200-0600 (Floor MID), 2000-0400, 2300-0700
    if (startHour >= 18 && (endHour <= 9 || startHour > endHour)) {
      return 'MID';
    }
    // Overnight shifts starting in early morning before 4am
    if (startHour < 4) {
      return 'MID';
    }
    // Afternoon / Evening shifts
    // Supervisor PM: 1300-2100; Floor PM: 1400-2200
    if (startHour >= 12 && startHour < 21) {
      return 'PM';
    }
    // Morning shifts
    // Supervisor AM: 0500-1300; Floor AM: 0600-1400
    if (startHour >= 4 && startHour < 12) {
      return 'AM';
    }
  }

  // When only start hour is available:
  // Starts 21:00 or later, or before 05:00 -> MID (covers 2100 Sup MID & 2200 Floor MID)
  if (startHour >= 21 || startHour < 5) {
    return 'MID';
  }
  // Starts 13:00 to 20:59 -> PM (covers 1300 Sup PM & 1400 Floor PM)
  else if (startHour >= 13 && startHour < 21) {
    return 'PM';
  }
  // Starts 05:00 to 12:59 -> AM (covers 0500 Sup AM & 0600 Floor AM)
  else {
    return 'AM';
  }
}

/**
 * Returns Tailwind CSS styles for shifts according to user specification:
 * - AM Shift: 0600 - 1400 (Highlight in light yellow)
 * - PM Shift: 1400 - 2200 (Highlight in light orange)
 * - MID Shift: 2200 - 0600 (Highlight in dark blue/purple with white text)
 * - OFF / No Shift: (Highlight in light gray or green)
 */
export function getShiftStyles(type: ShiftType): {
  bg: string;
  text: string;
  badge: string;
  label: string;
  desc: string;
} {
  switch (type) {
    case 'AM':
      return {
        bg: 'bg-amber-100/90 text-amber-950 border border-amber-200/80',
        text: 'text-amber-950',
        badge: 'bg-amber-200 text-amber-900',
        label: 'AM',
        desc: '0600-1400 (Sup: 0500-1300)'
      };
    case 'PM':
      return {
        bg: 'bg-orange-100/90 text-orange-950 border border-orange-200/80',
        text: 'text-orange-950',
        badge: 'bg-orange-200 text-orange-900',
        label: 'PM',
        desc: '1400-2200 (Sup: 1300-2100)'
      };
    case 'MID':
      return {
        bg: 'bg-indigo-950 text-white font-medium shadow-xs border border-indigo-900',
        text: 'text-white',
        badge: 'bg-indigo-900 text-indigo-100',
        label: 'MID',
        desc: '2200-0600 (Sup: 2100-0500)'
      };
    case 'OFF':
    default:
      return {
        bg: 'bg-emerald-50/70 text-emerald-800 border border-emerald-100/50',
        text: 'text-emerald-800',
        badge: 'bg-emerald-100 text-emerald-800',
        label: 'OFF',
        desc: 'Off / Rest Day'
      };
  }
}

/**
 * Parse headers to identify date columns and day of week
 */
export function parseDateHeader(headerStr: string): {
  isDate: boolean;
  dateKey: string;
  displayDate: string;
  dayOfWeek: string;
  dayIndex: number;
} {
  const clean = headerStr.trim();
  if (!clean) {
    return { isDate: false, dateKey: '', displayDate: '', dayOfWeek: '', dayIndex: -1 };
  }

  const dayNames = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  // 1. Check for Excel serial number date (e.g. 46388 -> 2027-01-01)
  const serialNum = Number(clean);
  if (!isNaN(serialNum) && serialNum >= 30000 && serialNum <= 65000) {
    // Excel base date 1899-12-30
    const d = new Date(Math.round((serialNum - 25569) * 86400 * 1000));
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(d.getUTCDate()).padStart(2, '0');
    const iso = `${yyyy}-${mm}-${dd}`;

    return {
      isDate: true,
      dateKey: iso,
      displayDate: `${monthNames[d.getUTCMonth()]} ${dd}`,
      dayOfWeek: dayNames[d.getUTCDay()],
      dayIndex: d.getUTCDay()
    };
  }

  // 2. Handle patterns like "01/15/2027", "2027-01-15", "Jan 15", "1/15", "01/15"
  const mdyMatch = clean.match(/^(\d{1,2})[\/-](\d{1,2})(?:[\/-](\d{2,4}))?$/);
  if (mdyMatch) {
    const month = parseInt(mdyMatch[1], 10) - 1;
    const day = parseInt(mdyMatch[2], 10);
    let year = mdyMatch[3] ? parseInt(mdyMatch[3], 10) : 2027;
    if (year < 100) year += 2000;
    
    const d = new Date(Date.UTC(year, month, day));
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(d.getUTCDate()).padStart(2, '0');
    const iso = `${yyyy}-${mm}-${dd}`;
    
    return {
      isDate: true,
      dateKey: iso,
      displayDate: `${monthNames[month]} ${dd}`,
      dayOfWeek: dayNames[d.getUTCDay()],
      dayIndex: d.getUTCDay()
    };
  }

  // 3. Handle single day numbers e.g. "1", "02", "15", "31" or "Day 1", "Day 02"
  const dayPatternMatch = clean.match(/^(?:Day\s*)?(\d{1,3})$/i);
  if (dayPatternMatch) {
    const dayNum = parseInt(dayPatternMatch[1], 10);
    if (dayNum >= 1 && dayNum <= 180) {
      // Base on 2027-01-01 (Day 1 of SWA bidding calendar)
      const d = new Date(Date.UTC(2027, 0, dayNum));
      const yyyy = d.getUTCFullYear();
      const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
      const dd = String(d.getUTCDate()).padStart(2, '0');
      const iso = `${yyyy}-${mm}-${dd}`;
      return {
        isDate: true,
        dateKey: iso,
        displayDate: `Day ${dayNum}`,
        dayOfWeek: dayNames[d.getUTCDay()],
        dayIndex: d.getUTCDay()
      };
    }
  }

  // 4. Handle "1-Jan", "Jan-1", "01-Jan-2027", "1Jan"
  const dayMonthMatch = clean.match(/^(\d{1,2})[-/\s]?([A-Za-z]{3})(?:[-/\s]?(\d{2,4}))?$/);
  if (dayMonthMatch) {
    const day = parseInt(dayMonthMatch[1], 10);
    const monStr = dayMonthMatch[2].toLowerCase();
    const mIdx = monthNames.findIndex(m => m.toLowerCase() === monStr);
    if (mIdx >= 0) {
      let year = dayMonthMatch[3] ? parseInt(dayMonthMatch[3], 10) : 2027;
      if (year < 100) year += 2000;
      const d = new Date(Date.UTC(year, mIdx, day));
      const yyyy = d.getUTCFullYear();
      const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
      const dd = String(d.getUTCDate()).padStart(2, '0');
      const iso = `${yyyy}-${mm}-${dd}`;
      return {
        isDate: true,
        dateKey: iso,
        displayDate: `${monthNames[mIdx]} ${dd}`,
        dayOfWeek: dayNames[d.getUTCDay()],
        dayIndex: d.getUTCDay()
      };
    }
  }

  // 5. Handle standard date formats like "2027-01-15" or "Jan 15 2027" (prevent 5-digit year bug)
  if (!/^\d+$/.test(clean)) {
    const parsedTime = Date.parse(clean);
    if (!isNaN(parsedTime)) {
      const d = new Date(parsedTime);
      const year = d.getUTCFullYear();
      if (year >= 2020 && year <= 2040) {
        const yyyy = d.getUTCFullYear();
        const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
        const dd = String(d.getUTCDate()).padStart(2, '0');
        const iso = `${yyyy}-${mm}-${dd}`;
        
        return {
          isDate: true,
          dateKey: iso,
          displayDate: `${monthNames[d.getUTCMonth()]} ${dd}`,
          dayOfWeek: dayNames[d.getUTCDay()],
          dayIndex: d.getUTCDay()
        };
      }
    }
  }

  // 6. Handle headers that contain embedded day of week like "Sat Jan 02", "1/2 (Sat)", "SA 1", "F 1"
  const upperClean = clean.toUpperCase();
  const dayPatterns = [
    { name: 'SAT', index: 6, regex: /\b(SAT|SATURDAY|SA)\b/i },
    { name: 'SUN', index: 0, regex: /\b(SUN|SUNDAY|SU)\b/i },
    { name: 'FRI', index: 5, regex: /\b(FRI|FRIDAY|FR)\b/i },
    { name: 'THU', index: 4, regex: /\b(THU|THURSDAY|TH)\b/i },
    { name: 'WED', index: 3, regex: /\b(WED|WEDNESDAY|WE)\b/i },
    { name: 'TUE', index: 2, regex: /\b(TUE|TUESDAY|TU)\b/i },
    { name: 'MON', index: 1, regex: /\b(MON|MONDAY|MO)\b/i },
  ];

  for (const dp of dayPatterns) {
    if (dp.regex.test(upperClean) || upperClean.includes(dp.name)) {
      return {
        isDate: true,
        dateKey: clean,
        displayDate: clean,
        dayOfWeek: dp.name,
        dayIndex: dp.index
      };
    }
  }

  return {
    isDate: false,
    dateKey: clean,
    displayDate: clean,
    dayOfWeek: '',
    dayIndex: -1
  };
}

/**
 * Builds DateColumnInfo list with paired weekends
 */
export function buildDateColumnInfos(dateHeaders: string[]): DateColumnInfo[] {
  const result: DateColumnInfo[] = [];

  for (let i = 0; i < dateHeaders.length; i++) {
    const rawHeader = dateHeaders[i];
    const parsed = parseDateHeader(rawHeader);

    // If dayIndex is -1, fallback to sequential assumption if 2027
    let dayIndex = parsed.dayIndex;
    let dayOfWeek = parsed.dayOfWeek;
    if (dayIndex === -1) {
      dayIndex = (i + 5) % 7; // rough fallback
      const days = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
      dayOfWeek = days[dayIndex];
    }

    const isSaturday = dayOfWeek === 'SAT';
    const isSunday = dayOfWeek === 'SUN';
    const isWeekend = isSaturday || isSunday;

    result.push({
      dateKey: parsed.dateKey,
      displayDate: parsed.displayDate,
      dayOfWeek,
      dayIndex,
      isSaturday,
      isSunday,
      isWeekend
    });
  }

  // Pair Saturdays with their adjacent Sunday for weekend off calculations
  let currentWeekendIndex = 0;
  for (let i = 0; i < result.length; i++) {
    const col = result[i];
    if (col.isSaturday) {
      col.weekendPairIndex = currentWeekendIndex;
      // Check if next column is Sunday
      if (i + 1 < result.length && result[i + 1].isSunday) {
        result[i + 1].weekendPairIndex = currentWeekendIndex;
      }
      currentWeekendIndex++;
    } else if (col.isSunday && col.weekendPairIndex === undefined) {
      // Standalone Sunday (e.g. at start of month)
      col.weekendPairIndex = currentWeekendIndex;
      currentWeekendIndex++;
    }
  }

  return result;
}

/**
 * Normalizes line identifier keys to seamlessly merge companion rows such as MTG and OFFICE rows:
 * e.g. "SUP 1", "SUP 1 MTG", "SUP 1 OFC", "SUP 1 OFFICE", "FA OFC - SUP 1", "Line 1 MTG" -> "1"
 */
export function normalizeLineKey(raw: string): string {
  if (!raw) return '';
  return raw
    .toLowerCase()
    .replace(/^line\s*/i, '')                  // remove leading "line "
    .replace(/\b(mtg|meeting|meetings|office|ofc|admin|adm|hours|hrs|hr)\b/gi, '') // remove mtg / meeting / office words
    .replace(/\b(fa|sup|supervisor|sched|flr|floor|assoc|senior|sr)\b/gi, '') // remove role words
    .replace(/[^a-z0-9]/g, '')                 // strip spaces, hyphens, slashes, punctuation
    .trim();
}

/**
 * Calculates duration in hours for a shift
 * Evaluates exact start and end times if available (handling overnight shifts),
 * checks for explicit hour notations, or defaults to standard 8-hour operational shift length.
 */
export function getShiftDurationHours(shift: ShiftDetail): number {
  if (shift.type === 'OFF') return 0;

  if (shift.durationHours !== undefined && shift.durationHours > 0) {
    return shift.durationHours;
  }

  // Check if raw contains explicit hours indication e.g. "10H", "8.5 HRS", "4 HOURS"
  if (shift.raw) {
    const ranges = parseAllTimeRanges(shift.raw);
    const unionH = calculateUnionHours(ranges, shift.raw);
    if (unionH > 0) {
      return unionH;
    }

    const hoursMatch = shift.raw.match(/\b(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hours)\b/i);
    if (hoursMatch) {
      const parsedHours = parseFloat(hoursMatch[1]);
      if (!isNaN(parsedHours) && parsedHours > 0 && parsedHours <= 24) {
        return Math.round(parsedHours * 10) / 10;
      }
    }
  }

  if (shift.startTime && shift.endTime) {
    const sParts = shift.startTime.split(':');
    const eParts = shift.endTime.split(':');
    const sH = parseInt(sParts[0], 10);
    const sM = parseInt(sParts[1] || '0', 10);
    const eH = parseInt(eParts[0], 10);
    const eM = parseInt(eParts[1] || '0', 10);

    if (!isNaN(sH) && !isNaN(eH)) {
      const startDec = sH + sM / 60;
      const endDec = eH + eM / 60;
      let duration = 0;
      if (endDec >= startDec) {
        duration = endDec - startDec;
      } else {
        // Crosses midnight window (e.g. 21:00 to 05:00 = 8h, 22:00 to 06:00 = 8h)
        duration = 24 - startDec + endDec;
      }
      if (duration > 0 && duration <= 24) {
        return Math.round(duration * 10) / 10;
      }
    }
  }

  // Standard operational 8-hour shift default (All floor and supervisor shifts are 8 hours)
  return 8;
}

/**
 * Computes all metrics per row including weekend grouping, total hours, and dynamic role differentials
 */
export function calculateLineMetrics(
  shiftsByDate: Record<string, ShiftDetail>,
  dateColumns: DateColumnInfo[],
  role: string,
  rates: DifferentialRates
): {
  totalDaysOff: number;
  fullWeekendsOff: number;
  singleWeekendDaysOff: number;
  totalWeekendDaysOff: number;
  totalAMShifts: number;
  totalPMShifts: number;
  totalMIDShifts: number;
  totalWorkedShifts: number;
  totalHoursWorked: number;
  totalShiftDifferential: number;
} {
  let totalDaysOff = 0;
  let totalAMShifts = 0;
  let totalPMShifts = 0;
  let totalMIDShifts = 0;
  let totalWorkedShifts = 0;
  let totalHoursWorked = 0;
  let totalWeekendDaysOff = 0;

  // Count basic shifts and accumulate hours
  for (const col of dateColumns) {
    const shift = shiftsByDate[col.dateKey] || { raw: '', type: 'OFF' };
    if (shift.type === 'OFF') {
      totalDaysOff++;
      if (col.isWeekend) {
        totalWeekendDaysOff++;
      }
    } else {
      totalWorkedShifts++;
      totalHoursWorked += getShiftDurationHours(shift);
      if (shift.type === 'AM') totalAMShifts++;
      else if (shift.type === 'PM') totalPMShifts++;
      else if (shift.type === 'MID') totalMIDShifts++;
    }
  }

  // Group by weekendPairIndex to calculate Full vs Single Weekends Off
  // A weekend is full if both Saturday AND Sunday in that weekend pair are OFF
  // A weekend is single if only one is OFF and the other is worked
  const weekendMap = new Map<number, { satOff?: boolean; sunOff?: boolean; hasSat: boolean; hasSun: boolean }>();

  for (const col of dateColumns) {
    if (col.weekendPairIndex !== undefined) {
      let entry = weekendMap.get(col.weekendPairIndex);
      if (!entry) {
        entry = { hasSat: false, hasSun: false };
        weekendMap.set(col.weekendPairIndex, entry);
      }

      const shift = shiftsByDate[col.dateKey] || { raw: '', type: 'OFF' };
      const isOff = shift.type === 'OFF';

      if (col.isSaturday) {
        entry.hasSat = true;
        entry.satOff = isOff;
      } else if (col.isSunday) {
        entry.hasSun = true;
        entry.sunOff = isOff;
      }
    }
  }

  let fullWeekendsOff = 0;
  let singleWeekendDaysOff = 0;

  for (const [, weekend] of weekendMap.entries()) {
    if (weekend.hasSat && weekend.hasSun) {
      if (weekend.satOff && weekend.sunOff) {
        fullWeekendsOff++;
      } else if (weekend.satOff || weekend.sunOff) {
        singleWeekendDaysOff++;
      }
    } else if (weekend.hasSat) {
      // Only Saturday present
      if (weekend.satOff) singleWeekendDaysOff++;
    } else if (weekend.hasSun) {
      // Only Sunday present
      if (weekend.sunOff) singleWeekendDaysOff++;
    }
  }

  // Financial differential: Extra pay per midnight (MID) shift based on role rate
  // Only midnight shifts (2200 - 0600) qualify for shift differential pay
  // - Supervisor: rates.supervisorRate (default $60/MID shift)
  // - Senior Scheduler: rates.seniorRate (default $50/MID shift)
  // - Scheduler / Floor: rates.schedulerRate (default $40/MID shift)
  // - Associate: rates.associateRate (default $20/MID shift)
  const normRole = (role || '').trim().toLowerCase();
  let ratePerShift = rates.defaultRate;
  if (normRole.includes('sup')) {
    ratePerShift = rates.supervisorRate;
  } else if (normRole.includes('senior') || normRole.includes('sr')) {
    ratePerShift = rates.seniorRate;
  } else if (normRole.includes('assoc')) {
    ratePerShift = rates.associateRate;
  } else if (normRole.includes('sched') || normRole.includes('flr') || normRole.includes('floor')) {
    ratePerShift = rates.schedulerRate;
  }

  const totalShiftDifferential = totalMIDShifts * ratePerShift;

  return {
    totalDaysOff,
    fullWeekendsOff,
    singleWeekendDaysOff,
    totalWeekendDaysOff,
    totalAMShifts,
    totalPMShifts,
    totalMIDShifts,
    totalWorkedShifts,
    totalHoursWorked: Math.round(totalHoursWorked * 10) / 10,
    totalShiftDifferential
  };
}

/**
 * Computes daily coverage across all lines
 */
export function calculateDailyCoverage(
  lines: ScheduleLine[],
  dateColumns: DateColumnInfo[]
): DailyCoverage[] {
  return dateColumns.map((col) => {
    let amCount = 0;
    let pmCount = 0;
    let midCount = 0;
    let offCount = 0;

    for (const line of lines) {
      const shift = line.shiftsByDate[col.dateKey] || { raw: '', type: 'OFF' };
      if (shift.type === 'AM') amCount++;
      else if (shift.type === 'PM') pmCount++;
      else if (shift.type === 'MID') midCount++;
      else offCount++;
    }

    return {
      dateKey: col.dateKey,
      displayDate: col.displayDate,
      dayOfWeek: col.dayOfWeek,
      isWeekend: col.isWeekend,
      amCount,
      pmCount,
      midCount,
      offCount,
      totalWorking: amCount + pmCount + midCount
    };
  });
}
