/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ScheduleDataset, DateColumnInfo, ScheduleLine, DifferentialRates, SheetTabInfo, BiddingMilestone } from '../types/schedule';
import { buildDateColumnInfos, parseShift, calculateLineMetrics } from './shiftParser';

export const SAMPLE_BIDDING_MILESTONES: BiddingMilestone[] = [
  { date: 'August 26', event: 'PM MID/MID Commitments due at 1200c' },
  { date: 'September 29', event: 'Bid opens at 10AM' },
  { date: 'October 6', event: 'Bid closes at 10AM' },
  { date: 'October 7', event: 'PTO Block Week opens at 10AM' },
  { date: 'October 13', event: 'PTO Block Week closes at 10AM · Overlap Options close at 10AM' },
  { date: 'October 13', event: 'Trading enabled by close of business' },
  { date: 'October 14', event: 'PTO DAT/Crew Scheduling Holiday bid opens by close of business' },
  { date: 'October 20', event: 'PTO DAT/CS HOL bid closes at 10AM · Router and Employee Scheduling awarded starting at 10AM' },
  { date: 'October 21', event: 'CHAT/Pilot Scheduling PTO DAT/CS HOL award starting at 10AM' },
  { date: 'October 21', event: 'First Come First Served Time Off enabled by close of business' },
  { date: 'October 28', event: 'Shift Leveling opens at 10AM' }
];

function generateSwaLines(
  labels: string[],
  role: 'Associate' | 'Scheduler' | 'Senior Scheduler' | 'Supervisor',
  skill: string,
  dateColumns: DateColumnInfo[],
  rates: DifferentialRates
): ScheduleLine[] {
  const lines: ScheduleLine[] = [];

  labels.forEach((label, idx) => {
    const shiftsByDate: Record<string, ReturnType<typeof parseShift>> = {};
    let streak = 0;

    const isMidHeavy = label.startsWith('M') || label.includes('MID');
    const isAmHeavy = label.startsWith('A') || label.startsWith('AM');
    const isPmHeavy = label.startsWith('P') || label.startsWith('PM');

    dateColumns.forEach((col, dIdx) => {
      let shiftText = 'Off';

      const cycle = (dIdx + idx * 2) % 7;
      if (cycle < 4 && streak < 6) {
        if (role === 'Supervisor') {
          // Account for supervisor meetings (12-16 connected or standalone) and office hours (connected or outside shift times)
          if (dIdx === 11) {
            shiftText = '0500-1300 / 12-16'; // AM Shift + Connected 12-16 Sup Meeting (11 hrs total)
          } else if (dIdx === 25) {
            shiftText = '12-16'; // Standalone Supervisor Meeting (4 hrs)
          } else if (dIdx === 39) {
            shiftText = '0500-1300 / OFC'; // AM Shift + Connected Office Hours (12 hrs total)
          } else if (dIdx === 53) {
            shiftText = 'OFFICE (0800-1200)'; // Standalone Office Hours (4 hrs)
          } else if (dIdx === 67) {
            shiftText = '1300-2100 / 12-16'; // PM Shift + Connected 12-16 Sup Meeting (9 hrs total)
          } else if (dIdx === 75) {
            shiftText = '2100-0500 / 12-16'; // MID Shift + Sup Meeting outside shift times (12 hrs total, retains MID differential)
          } else if (dIdx === 82) {
            shiftText = '2100-0500 / 0800-1200 OFC'; // MID Shift + Office outside shift times (12 hrs total, retains MID differential)
          } else if (isMidHeavy) {
            shiftText = '21:00 - 05:00';
          } else if (isAmHeavy) {
            shiftText = '05:00 - 13:00';
          } else if (isPmHeavy) {
            shiftText = '13:00 - 21:00';
          } else {
            const rot = (dIdx + idx) % 3;
            shiftText = rot === 0 ? '05:00 - 13:00' : rot === 1 ? '13:00 - 21:00' : '21:00 - 05:00';
          }
        } else {
          if (isMidHeavy) {
            shiftText = '22:00 - 06:00';
          } else if (isAmHeavy) {
            shiftText = '06:00 - 14:00';
          } else if (isPmHeavy) {
            shiftText = '14:00 - 22:00';
          } else {
            const rot = (dIdx + idx) % 3;
            shiftText = rot === 0 ? '06:00 - 14:00' : rot === 1 ? '14:00 - 22:00' : '22:00 - 06:00';
          }
        }
        streak++;
      } else {
        shiftText = 'Off';
        streak = 0;
      }

      shiftsByDate[col.dateKey] = parseShift(shiftText, role);
    });

    const metrics = calculateLineMetrics(shiftsByDate, dateColumns, role, rates);

    lines.push({
      id: `line-${skill}-${label}-${idx + 1}`,
      lineIndex: idx + 1,
      lineNumber: `Line ${label}`,
      role,
      workGroup: skill,
      skill,
      slots: 1,
      shiftsByDate,
      ...metrics
    });
  });

  return lines;
}

export function generateSampleDataset(rates: DifferentialRates): ScheduleDataset {
  const fileName = '2027 Schedule Bidding.xlsx';

  // Dates matching spreadsheet: starts 1/1/2027 (Day 1) to 3/31/2027 (90 days)
  const dateHeaders: string[] = [];
  const start = new Date(Date.UTC(2027, 0, 1));
  for (let i = 0; i < 90; i++) {
    const d = new Date(start);
    d.setUTCDate(start.getUTCDate() + i);
    const mm = d.getUTCMonth() + 1;
    const dd = d.getUTCDate();
    const yyyy = d.getUTCFullYear();
    dateHeaders.push(`${mm}/${dd}/${yyyy}`);
  }

  const dateColumns = buildDateColumnInfos(dateHeaders);

  // Tab 2: Floor Schedulers
  const floorLabels = [
    'M1', 'M2', 'PMMID1', 'A1', 'P1', '6', '7', '8', '9', '10',
    '11', '12', '13', '14', '15', '16', '17', '18', '19', '20',
    '21', '22', '23', '24', '25'
  ];
  const floorLines = generateSwaLines(floorLabels, 'Scheduler', 'Floor', dateColumns, rates);

  // Tab 3: Associate Schedulers ($20 differential)
  const ascLabels = [
    '1', '2', '3', '4', '5', '6', '7', '8', '9', '10',
    '11', '12', '13', '14', '15', '16', '17', '18', '19', '20'
  ];
  const ascLines = generateSwaLines(ascLabels, 'Associate', 'Associate', dateColumns, rates);

  // Tab 4: Senior Schedulers ($50 differential)
  const seniorLabels = [
    'M1', 'AM1', '3', '4', '5', 'M2', 'AM2', 'PM1', '9', '10',
    'M3', '12', 'PM2', '14', '15', '16', '17', '18', '19', '20'
  ];
  const seniorLines = generateSwaLines(seniorLabels, 'Senior Scheduler', 'Senior', dateColumns, rates);

  // Tab 5: Supervisors ($60 differential)
  const supLabels = ['SUP 1', 'SUP 2', 'SUP 3', 'SUP 4', 'SUP 5', 'SUP 6'];
  const supLines = generateSwaLines(supLabels, 'Supervisor', 'Supervisor', dateColumns, rates);

  const availableSheets: SheetTabInfo[] = [
    {
      sheetName: 'FA Floor',
      dateColumns,
      lines: floorLines,
      originalHeaders: ['Label', 'Slots', 'Shift', ...dateHeaders],
      totalLinesCount: floorLines.length
    },
    {
      sheetName: 'FA ASC',
      dateColumns,
      lines: ascLines,
      originalHeaders: ['Label', 'Slots', 'Shift', ...dateHeaders],
      totalLinesCount: ascLines.length
    },
    {
      sheetName: 'FA Senior',
      dateColumns,
      lines: seniorLines,
      originalHeaders: ['Label', 'Slots', 'Shift', ...dateHeaders],
      totalLinesCount: seniorLines.length
    },
    {
      sheetName: 'FA Sup',
      dateColumns,
      lines: supLines,
      originalHeaders: ['Label', 'Slots', 'Shift', ...dateHeaders],
      totalLinesCount: supLines.length
    }
  ];

  const active = availableSheets[0];

  return {
    fileName,
    activeSheetName: active.sheetName,
    availableSheets,
    dateColumns: active.dateColumns,
    lines: active.lines,
    originalHeaders: active.originalHeaders,
    totalLinesCount: active.totalLinesCount,
    biddingMilestones: SAMPLE_BIDDING_MILESTONES
  };
}
