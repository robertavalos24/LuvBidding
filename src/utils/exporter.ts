/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import ExcelJS from 'exceljs';
import * as XLSX from 'xlsx';
import { ScheduleDataset, ScheduleLine, DateColumnInfo, BiddingMilestone } from '../types/schedule';

/**
 * Curated Color Palette for Professional Color-Coded Excel Export
 */
const COLORS = {
  // Header Colors
  headerNavy: 'FF0F2F57',
  headerNavyText: 'FFFFFFFF',
  headerGreen: 'FF065F46',
  headerSlate: 'FF1E293B',
  headerEmerald: 'FF047857',
  weekendHeaderBlue: 'FF1D4ED8',
  weekdayHeaderNavy: 'FF1E3A5F',

  // Shift Types (Daily Data Cells)
  amFill: 'FFE0F2FE',              // Sky blue 100
  amText: 'FF0369A1',              // Sky blue 700
  amBorder: 'FFBAE6FD',

  pmFill: 'FFFFEDD5',              // Orange 100
  pmText: 'FFC2410C',              // Orange 700
  pmBorder: 'FFFED7AA',

  midFill: 'FF1E1B4B',             // Indigo 950
  midText: 'FFFFFFFF',             // Crisp White
  midBorder: 'FF312E81',

  offFill: 'FFECFDF5',             // Emerald 50
  offText: 'FF065F46',             // Emerald 700
  offBorder: 'FFA7F3D0',

  // Summary Metrics Cell Fills
  metricOffFill: 'FFF0FDF4',
  metricOffText: 'FF15803D',
  metricWeekendFill: 'FFEFF6FF',
  metricWeekendText: 'FF1D4ED8',
  metricDiffFill: 'FFECFDF5',
  metricDiffText: 'FF047857',
  metricMidWarningFill: 'FFFAF5FF',
  metricMidWarningText: 'FF6B21A8',

  // Borders
  gridBorder: 'FFE2E8F0'
};

/**
 * Builds and color-codes an ExcelJS worksheet for a schedule tab
 */
function buildStyledWorksheet(
  workbook: ExcelJS.Workbook,
  sheetName: string,
  dateColumns: DateColumnInfo[],
  lines: ScheduleLine[]
): ExcelJS.Worksheet {
  const safeName = (sheetName || 'Analyzed Bids')
    .substring(0, 30)
    .replace(/[\\/?*[\]:]/g, '');

  const ws = workbook.addWorksheet(safeName, {
    views: [{ state: 'frozen', xSplit: 4, ySplit: 1 }]
  });

  // 1. Column Definitions & Header Labels (Line Number & Role, No Employee ID)
  const metadataHeaders = [
    { header: 'Line Number', key: 'lineNumber', width: 14 },
    { header: 'Role', key: 'role', width: 16 },
    { header: 'Skill', key: 'skill', width: 13 },
    { header: 'Slots', key: 'slots', width: 9 }
  ];

  const metricHeaders = [
    { header: 'Total Days Off', key: 'totalDaysOff', width: 15 },
    { header: 'Full Weekends Off', key: 'fullWeekendsOff', width: 18 },
    { header: 'Single Wknd Off', key: 'singleWeekendDaysOff', width: 17 },
    { header: 'Total Wknd Off', key: 'totalWeekendDaysOff', width: 17 },
    { header: 'Total AM Shifts', key: 'totalAMShifts', width: 15 },
    { header: 'Total PM Shifts', key: 'totalPMShifts', width: 15 },
    { header: 'Total MID Shifts', key: 'totalMIDShifts', width: 16 },
    { header: 'Total Worked Shifts', key: 'totalWorkedShifts', width: 18 },
    { header: 'Total Hours Worked', key: 'totalHoursWorked', width: 18 },
    { header: 'Midnight Shift Diff ($)', key: 'totalShiftDifferential', width: 22 }
  ];

  const dateHeaders = dateColumns.map((col, idx) => ({
    header: `${col.displayDate} (${col.dayOfWeek})`,
    key: `date_${idx}`,
    width: 15
  }));

  ws.columns = [...metadataHeaders, ...metricHeaders, ...dateHeaders];

  // 2. Style Header Row
  const headerRow = ws.getRow(1);
  headerRow.height = 28;

  headerRow.eachCell((cell, colNum) => {
    let bgColor = COLORS.headerNavy;

    if (colNum <= 4) {
      // Line, Role, Skill, Slots
      bgColor = COLORS.headerNavy;
    } else if (colNum >= 5 && colNum <= 8) {
      // Days Off & Weekend Metrics
      bgColor = COLORS.headerGreen;
    } else if (colNum >= 9 && colNum <= 13) {
      // Shift Totals & Hours Worked
      bgColor = COLORS.headerSlate;
    } else if (colNum === 14) {
      // Shift Differential
      bgColor = COLORS.headerEmerald;
    } else {
      // Date Columns (Col 15+)
      const dateIdx = colNum - 15;
      const colInfo = dateColumns[dateIdx];
      if (colInfo && colInfo.isWeekend) {
        bgColor = COLORS.weekendHeaderBlue;
      } else {
        bgColor = COLORS.weekdayHeaderNavy;
      }
    }

    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: bgColor }
    };

    cell.font = {
      name: 'Calibri',
      size: 10,
      bold: true,
      color: { argb: COLORS.headerNavyText }
    };

    cell.alignment = {
      vertical: 'middle',
      horizontal: 'center',
      wrapText: true
    };

    cell.border = {
      top: { style: 'thin', color: { argb: 'FF94A3B8' } },
      bottom: { style: 'medium', color: { argb: 'FF0F172A' } },
      left: { style: 'thin', color: { argb: 'FF475569' } },
      right: { style: 'thin', color: { argb: 'FF475569' } }
    };
  });

  // 3. Populate and Auto-Color-Code Each Schedule Line
  lines.forEach((line) => {
    const rowValues: (string | number)[] = [
      line.lineNumber,
      line.role,
      line.skill || line.workGroup || '',
      line.slots !== undefined ? line.slots : 1,
      line.totalDaysOff,
      line.fullWeekendsOff,
      line.singleWeekendDaysOff,
      line.totalWeekendDaysOff,
      line.totalAMShifts,
      line.totalPMShifts,
      line.totalMIDShifts,
      line.totalWorkedShifts,
      line.totalHoursWorked,
      line.totalShiftDifferential
    ];

    dateColumns.forEach((col) => {
      const shift = line.shiftsByDate[col.dateKey];
      rowValues.push(shift ? shift.raw || shift.type : 'Off');
    });

    const dataRow = ws.addRow(rowValues);
    dataRow.height = 22;

    // Apply color styling across all cells in this line
    dataRow.eachCell((cell, colNum) => {
      cell.border = {
        top: { style: 'thin', color: { argb: COLORS.gridBorder } },
        bottom: { style: 'thin', color: { argb: COLORS.gridBorder } },
        left: { style: 'thin', color: { argb: COLORS.gridBorder } },
        right: { style: 'thin', color: { argb: COLORS.gridBorder } }
      };

      cell.font = { name: 'Calibri', size: 10 };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };

      // Line Number (Col 1)
      if (colNum === 1) {
        cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
      }
      // Role & Skill (Cols 2 & 3)
      else if (colNum === 2 || colNum === 3) {
        cell.font = { name: 'Calibri', size: 9.5, color: { argb: 'FF334155' } };
      }
      // Total Days Off (Col 5)
      else if (colNum === 5) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.metricOffFill } };
        cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.metricOffText } };
      }
      // Full Weekends Off (Col 6)
      else if (colNum === 6) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.metricWeekendFill } };
        cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.metricWeekendText } };
      }
      // Total MID Shifts (Col 11)
      else if (colNum === 11) {
        if (Number(cell.value) > 0) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.metricMidWarningFill } };
          cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.metricMidWarningText } };
        } else {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.metricOffFill } };
          cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.metricOffText } };
        }
      }
      // Total Hours Worked (Col 13)
      else if (colNum === 13) {
        cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF1E293B' } };
      }
      // Shift Differential ($) (Col 14)
      else if (colNum === 14) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.metricDiffFill } };
        cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.metricDiffText } };
        cell.numFmt = '$#,##0';
      }
      // Daily Shift Cells (Col 15+) -> AUTO COLOR CODING
      else if (colNum >= 15) {
        const dateIdx = colNum - 15;
        const colInfo = dateColumns[dateIdx];
        const shift = colInfo ? line.shiftsByDate[colInfo.dateKey] : null;
        const shiftType = shift?.type || 'OFF';

        let fillArgb = COLORS.offFill;
        let fontArgb = COLORS.offText;
        let borderArgb = COLORS.offBorder;

        switch (shiftType) {
          case 'AM':
            fillArgb = COLORS.amFill;
            fontArgb = COLORS.amText;
            borderArgb = COLORS.amBorder;
            break;
          case 'PM':
            fillArgb = COLORS.pmFill;
            fontArgb = COLORS.pmText;
            borderArgb = COLORS.pmBorder;
            break;
          case 'MID':
            fillArgb = COLORS.midFill;
            fontArgb = COLORS.midText;
            borderArgb = COLORS.midBorder;
            break;
          case 'OFF':
          default:
            fillArgb = COLORS.offFill;
            fontArgb = COLORS.offText;
            borderArgb = COLORS.offBorder;
            break;
        }

        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: fillArgb }
        };

        cell.font = {
          name: 'Calibri',
          size: 9.5,
          bold: true,
          color: { argb: fontArgb }
        };

        cell.border = {
          top: { style: 'thin', color: { argb: borderArgb } },
          bottom: { style: 'thin', color: { argb: borderArgb } },
          left: { style: 'thin', color: { argb: borderArgb } },
          right: { style: 'thin', color: { argb: borderArgb } }
        };
      }
    });
  });

  return ws;
}

/**
 * Builds a styled Bidding Milestones sheet
 */
function buildMilestonesWorksheet(
  workbook: ExcelJS.Workbook,
  milestones: BiddingMilestone[]
): ExcelJS.Worksheet {
  const ws = workbook.addWorksheet('Bidding Milestones', {
    views: [{ state: 'frozen', xSplit: 0, ySplit: 1 }]
  });

  ws.columns = [
    { header: 'Bidding Date / Deadline', key: 'date', width: 25 },
    { header: 'Event Description & Commitment Details', key: 'event', width: 65 }
  ];

  const headerRow = ws.getRow(1);
  headerRow.height = 28;
  headerRow.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.headerNavy } };
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  });

  milestones.forEach((m, idx) => {
    const r = ws.addRow([m.date, m.event]);
    r.height = 24;
    const isEven = idx % 2 === 0;
    const rowBg = isEven ? 'FFFFFFFF' : 'FFF8FAFC';

    r.eachCell((cell, colNum) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowBg } };
      cell.font = {
        name: 'Calibri',
        size: 10,
        bold: colNum === 1,
        color: { argb: colNum === 1 ? 'FF0F2F57' : 'FF1E293B' }
      };
      cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
      cell.border = {
        bottom: { style: 'thin', color: { argb: COLORS.gridBorder } }
      };
    });
  });

  return ws;
}

/**
 * Exports analyzed schedule dataset to auto-color-coded XLSX (with native cell fills & fonts)
 * or CSV format.
 */
export async function exportAnalyzedDataset(
  dataset: ScheduleDataset,
  filteredLines: ScheduleLine[],
  format: 'xlsx' | 'csv' = 'xlsx',
  exportAllTabs: boolean = false,
  weekendsOnly: boolean = false
) {
  const baseName = dataset.fileName.replace(/\.[^/.]+$/, '');
  const suffix = weekendsOnly ? '_WeekendsOnly_SatSun' : '';
  const outFileName = exportAllTabs
    ? `${baseName}_AllTabs_ColorCoded${suffix}.${format}`
    : `${baseName}_ColorCoded${suffix}.${format}`;

  // CSV Export fallback (No Employee ID)
  if (format === 'csv') {
    const activeDateCols = dataset.dateColumns.filter((col) =>
      weekendsOnly ? col.isWeekend : true
    );

    const headers = [
      'Line Number',
      'Role',
      'Skill',
      'Slots',
      'Total Days Off',
      'Full Weekends Off',
      'Single Weekend Days Off',
      'Total Weekend Days Off',
      'Total AM Shifts',
      'Total PM Shifts',
      'Total MID Shifts',
      'Total Worked Shifts',
      'Total Hours Worked',
      'Midnight Shift Differential ($)',
      ...activeDateCols.map((col) => `${col.displayDate} (${col.dayOfWeek})`)
    ];

    const rows = filteredLines.map((line) => {
      const shiftValues = activeDateCols.map((col) => {
        const shift = line.shiftsByDate[col.dateKey];
        return shift ? shift.raw || shift.type : 'OFF';
      });

      return [
        line.lineNumber,
        line.role,
        line.skill || line.workGroup || '',
        line.slots !== undefined ? line.slots : 1,
        line.totalDaysOff,
        line.fullWeekendsOff,
        line.singleWeekendDaysOff,
        line.totalWeekendDaysOff,
        line.totalAMShifts,
        line.totalPMShifts,
        line.totalMIDShifts,
        line.totalWorkedShifts,
        line.totalHoursWorked,
        line.totalShiftDifferential,
        ...shiftValues
      ];
    });

    const worksheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    const csvContent = XLSX.utils.sheet_to_csv(worksheet);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    triggerDownload(blob, outFileName);
    return;
  }

  // Native Auto Color-Coded XLSX Export via ExcelJS
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Schedule Bidding Assistant';
  workbook.lastModifiedBy = 'Schedule Bidding Assistant';
  workbook.created = new Date();
  workbook.modified = new Date();

  // 1. Add Bidding Milestones Calendar if available in original file
  if (dataset.biddingMilestones && dataset.biddingMilestones.length > 0) {
    buildMilestonesWorksheet(workbook, dataset.biddingMilestones);
  }

  // 2. Export All Tabs or Active Tab
  if (exportAllTabs && dataset.availableSheets && dataset.availableSheets.length > 0) {
    dataset.availableSheets.forEach((sheet) => {
      const sheetDateCols = sheet.dateColumns.filter((col) =>
        weekendsOnly ? col.isWeekend : true
      );
      buildStyledWorksheet(workbook, sheet.sheetName, sheetDateCols, sheet.lines);
    });
  } else {
    const activeDateCols = dataset.dateColumns.filter((col) =>
      weekendsOnly ? col.isWeekend : true
    );
    const titleSuffix = weekendsOnly ? ' (Weekends Only)' : '';
    buildStyledWorksheet(
      workbook,
      `${dataset.activeSheetName || 'Analyzed Bids'}${titleSuffix}`,
      activeDateCols,
      filteredLines
    );
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });

  triggerDownload(blob, outFileName);
}

/**
 * Triggers client-side browser download
 */
function triggerDownload(blob: Blob, fileName: string) {
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(url);
}
