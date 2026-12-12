/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type ShiftType = 'AM' | 'PM' | 'MID' | 'OFF';

export interface ShiftDetail {
  raw: string;
  type: ShiftType;
  startTime?: string;
  endTime?: string;
  durationHours?: number;
  isMeeting?: boolean;
  isOffice?: boolean;
}

export interface DateColumnInfo {
  dateKey: string;          // ISO string YYYY-MM-DD or raw column header
  displayDate: string;      // e.g. "Jan 01", "01/01/27"
  dayOfWeek: string;        // "SAT", "SUN", "MON", etc.
  dayIndex: number;         // 0 = Sun, 6 = Sat
  isSaturday: boolean;
  isSunday: boolean;
  isWeekend: boolean;
  weekendPairIndex?: number; // Integer grouping a specific Saturday with Sunday
}

export interface ScheduleLine {
  id: string;
  lineIndex: number;
  lineNumber: string;
  role: 'Associate' | 'Scheduler' | 'Senior Scheduler' | 'Supervisor' | string;
  workGroup?: string;       // e.g. "Floor", "Ramp", "Provisioning", "Operations", "CS", "Supervisor"
  skill?: string;           // e.g. "Floor", "Associate", "Senior", "Supervisor"
  slots?: number;           // e.g. 1
  employeeId?: string;      // Internal/optional only
  shiftsByDate: Record<string, ShiftDetail>;
  
  // Calculated Counters & Metrics per row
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
  
  isPinned?: boolean;
}

export interface DailyCoverage {
  dateKey: string;
  displayDate: string;
  dayOfWeek: string;
  isWeekend: boolean;
  amCount: number;
  pmCount: number;
  midCount: number;
  offCount: number;
  totalWorking: number;
}

export interface DifferentialRates {
  associateRate: number;   // default $20/shift
  schedulerRate: number;   // default $40/shift
  seniorRate: number;      // default $50/shift
  supervisorRate: number;  // default $60/shift
  defaultRate: number;     // fallback
}

export type ShiftTypeFilter =
  | 'ALL'
  | 'AM'
  | 'PM'
  | 'MID'
  | 'AM_ONLY'
  | 'PM_ONLY'
  | 'MID_ONLY'
  | 'NO_MID'
  /** The line works this shift type more than any other. */
  | 'MOSTLY_AM'
  | 'MOSTLY_PM'
  | 'MOSTLY_MID';

export type WeekendShiftFilter =
  | 'ALL'
  | 'OFF_WEEKENDS'
  | 'WORKS_WEEKENDS'
  | 'AM_WEEKENDS'
  | 'PM_WEEKENDS'
  | 'MID_WEEKENDS';

export interface FilterState {
  searchQuery: string;
  roleFilter: string; // 'ALL' | 'Associate' | 'Scheduler' | 'Supervisor' | 'Senior Scheduler'
  workGroupFilter: string; // 'ALL' or specific work group
  shiftTypeFilter: ShiftTypeFilter;
  weekendShiftFilter: WeekendShiftFilter;
  weekendsOnly: boolean; // Toggle to only show weekends (Saturday & Sunday)
  minFullWeekendsOff: number;
  weekendEveryMonth: boolean; // At least one full Sat + Sun off in every month of the bid
  minTotalDaysOff: number;
  minTotalHoursWorked: number;
  maxMIDShifts: number;
  requireZeroMID: boolean;
  minDifferential: number;
  sortBy: 'lineAsc' | 'diffDesc' | 'fullWeekendsDesc' | 'totalOffDesc' | 'midAsc' | 'amDesc' | 'pmDesc' | 'midDesc' | 'hoursDesc' | 'hoursAsc';
}

export interface BiddingMilestone {
  date: string;
  event: string;
}

export interface SheetTabInfo {
  sheetName: string;
  dateColumns: DateColumnInfo[];
  lines: ScheduleLine[];
  originalHeaders: string[];
  totalLinesCount: number;
}

export interface ScheduleDataset {
  fileName: string;
  activeSheetName: string;
  availableSheets: SheetTabInfo[];
  dateColumns: DateColumnInfo[];
  lines: ScheduleLine[];
  originalHeaders: string[];
  totalLinesCount: number;
  biddingMilestones?: BiddingMilestone[];
}
