/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef } from 'react';
import { Upload, FileSpreadsheet, Sparkles, FileText, Download, AlertCircle, Layers, ClipboardPaste, ArrowRight, Calendar } from 'lucide-react';
import * as XLSX from 'xlsx';
import { ScheduleDataset, DateColumnInfo, ScheduleLine, DifferentialRates, SheetTabInfo, BiddingMilestone } from '../types/schedule';
import { buildDateColumnInfos, parseShift, calculateLineMetrics, parseDateHeader, normalizeLineKey } from '../utils/shiftParser';
import { generateSampleDataset } from '../utils/sampleData';
import { exportAnalyzedDataset } from '../utils/exporter';

interface FileUploaderProps {
  onDatasetLoaded: (dataset: ScheduleDataset) => void;
  rates: DifferentialRates;
}

export const FileUploader: React.FC<FileUploaderProps> = ({ onDatasetLoaded, rates }) => {
  const [activeTab, setActiveTab] = useState<'upload' | 'paste'>('upload');
  const [isDragging, setIsDragging] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pastedText, setPastedText] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  /**
   * Universal tabular text parser (handles Tab-separated from Excel, CSV, Semicolon)
   */
  const parseRawTabularText = (text: string): any[][] => {
    const clean = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const lines = clean.split('\n').filter((l) => l.trim().length > 0);

    return lines.map((line) => {
      const result: string[] = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (char === '"') {
          inQuotes = !inQuotes;
        } else if ((char === ',' || char === '\t' || char === ';') && !inQuotes) {
          result.push(cur.trim());
          cur = '';
        } else {
          cur += char;
        }
      }
      result.push(cur.trim());
      return result;
    });
  };

  /**
   * Parses SWA "Bidding Dates" milestone calendar sheet (Date | Event)
   */
  const parseMilestonesSheet = (rows: any[][]): BiddingMilestone[] | null => {
    if (!rows || rows.length < 2) return null;

    let headerRowIdx = -1;
    let dateColIdx = -1;
    let eventColIdx = -1;

    for (let r = 0; r < Math.min(rows.length, 5); r++) {
      const row = rows[r] || [];
      for (let c = 0; c < row.length; c++) {
        const val = String(row[c] || '').trim().toLowerCase();
        if (val === 'date') dateColIdx = c;
        if (val === 'event') eventColIdx = c;
      }
      if (dateColIdx >= 0 && eventColIdx >= 0) {
        headerRowIdx = r;
        break;
      }
    }

    if (headerRowIdx >= 0 && dateColIdx >= 0 && eventColIdx >= 0) {
      const milestones: BiddingMilestone[] = [];
      for (let r = headerRowIdx + 1; r < rows.length; r++) {
        const d = String(rows[r][dateColIdx] || '').trim();
        const ev = String(rows[r][eventColIdx] || '').trim();
        if (d && ev) {
          milestones.push({ date: d, event: ev });
        }
      }
      return milestones.length > 0 ? milestones : null;
    }
    return null;
  };

  /**
   * Specialized parser for SWA 3-row line structure (Shift / Break / Skills)
   * Matches FA Floor, FA ASC, FA Senior, FA Sup
   */
  const parseSwaThreeRowSheet = (
    sheetName: string,
    rows: any[][]
  ): SheetTabInfo | null => {
    if (!rows || rows.length < 3) return null;

    // 1. Detect if this sheet matches SWA 3-row layout
    let isSwaFormat = false;
    let typeColIdx = -1;

    for (let r = 0; r < Math.min(rows.length, 15); r++) {
      for (let c = 0; c < Math.min(rows[r]?.length || 0, 10); c++) {
        const val = String(rows[r][c] || '').trim().toLowerCase();
        if (val === 'shift' || val === 'break' || val === 'skills') {
          isSwaFormat = true;
          if (val === 'shift') {
            typeColIdx = c;
            break;
          }
        }
      }
      if (typeColIdx >= 0) break;
    }

    // Secondary check: look for Label and Slots in header rows
    if (typeColIdx === -1) {
      for (let r = 0; r < Math.min(rows.length, 5); r++) {
        const h0 = String(rows[r]?.[0] || '').trim().toLowerCase();
        const h1 = String(rows[r]?.[1] || '').trim().toLowerCase();
        if (h0 === 'label' || h1 === 'slots') {
          isSwaFormat = true;
          typeColIdx = 2; // Column C
          break;
        }
      }
    }

    if (!isSwaFormat) return null;
    if (typeColIdx === -1) typeColIdx = 2;

    // 2. Extract Date columns: Scan first 5 rows for whichever row has the most date columns
    const dateStartCol = typeColIdx + 1;
    let dateHeaders: { col: number; dateStr: string }[] = [];

    for (let r = 0; r < Math.min(rows.length, 5); r++) {
      const candidateRow = rows[r] || [];
      const tempHeaders: { col: number; dateStr: string }[] = [];
      for (let c = dateStartCol; c < candidateRow.length; c++) {
        const val = String(candidateRow[c] || '').trim();
        if (val) {
          tempHeaders.push({ col: c, dateStr: val });
        }
      }
      if (tempHeaders.length > dateHeaders.length) {
        dateHeaders = tempHeaders;
      }
    }

    if (dateHeaders.length === 0) return null;

    const dateColumns: DateColumnInfo[] = buildDateColumnInfos(dateHeaders.map((d) => d.dateStr));
    const lines: ScheduleLine[] = [];

    let lastLabel = '';
    let lastSlots = 1;

    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      if (!row) continue;

      const typeVal = String(row[typeColIdx] || '').trim().toLowerCase();
      const labelInRow = String(row[0] || '').trim();
      if (labelInRow && labelInRow.toLowerCase() !== 'label') {
        lastLabel = labelInRow;
      }
      const slotsInRow = String(row[1] || '').trim();
      if (slotsInRow && !isNaN(Number(slotsInRow))) {
        lastSlots = Number(slotsInRow);
      }

      // Check if this row is a Shift row (or has a non-empty line label)
      const isShiftRow = typeVal === 'shift' || (typeVal === '' && labelInRow && labelInRow.toLowerCase() !== 'label');

      if (isShiftRow) {
        // Look ahead 2 rows for Skills row
        let skill = '';
        for (let look = 1; look <= 2; look++) {
          if (r + look < rows.length) {
            const lRow = rows[r + look] || [];
            const lType = String(lRow[typeColIdx] || '').trim().toLowerCase();
            if (lType === 'skills') {
              for (let c = dateStartCol; c < lRow.length; c++) {
                const s = String(lRow[c] || '').trim();
                if (s) {
                  skill = s;
                  break;
                }
              }
            }
          }
        }

        // Determine employee role and work group based on Skill / Sheet / Label
        let role: ScheduleLine['role'] = 'Scheduler';
        let workGroup = sheetName.replace(/^FA\s*/i, '').trim();
        const sUpper = `${skill} ${sheetName} ${lastLabel}`.toUpperCase();
        if (sUpper.includes('ASSOC') || sUpper.includes('ASC')) {
          role = 'Associate';
          workGroup = 'Associate';
        } else if (sUpper.includes('SUP') || sUpper.includes('SUPERVISOR')) {
          role = 'Supervisor';
          workGroup = 'Supervisor';
        } else if (sUpper.includes('SENIOR') || sUpper.includes('SR')) {
          role = 'Senior Scheduler';
          workGroup = 'Senior Scheduler';
        } else if (sUpper.includes('FLOOR') || sUpper.includes('FLR')) {
          role = 'Scheduler';
          workGroup = 'Floor';
        } else if (sUpper.includes('RAMP')) {
          role = 'Ramp Agent';
          workGroup = 'Ramp';
        } else if (sUpper.includes('OPS') || sUpper.includes('OPERATIONS')) {
          role = 'Operations';
          workGroup = 'Operations';
        } else if (sUpper.includes('PROV') || sUpper.includes('PROVISIONING')) {
          role = 'Provisioning Agent';
          workGroup = 'Provisioning';
        } else if (sUpper.includes('FREIGHT') || sUpper.includes('CARGO')) {
          role = 'Freight Agent';
          workGroup = 'Freight';
        } else if (sUpper.includes('CUSTOMER') || sUpper.includes('CS') || sUpper.includes('CSA')) {
          role = 'Customer Service';
          workGroup = 'Customer Service';
        }

        const shiftsByDate: Record<string, ReturnType<typeof parseShift>> = {};

        dateHeaders.forEach((dh, dIdx) => {
          const rawCell = row[dh.col];
          const colInfo = dateColumns[dIdx];
          if (colInfo) {
            shiftsByDate[colInfo.dateKey] = parseShift(rawCell, role);
          }
        });

        const lineNum = lastLabel || `Line ${lines.length + 1}`;
        const normalizedLineNum = lineNum.startsWith('Line') ? lineNum : `Line ${lineNum}`;

        const incomingKey = normalizeLineKey(normalizedLineNum);

        // Check if a companion line already exists (e.g. matching SUP 1 with SUP 1 MTG)
        const isCompanionLabel = (s: string) => /\b(MTG|MEETING|OFFICE|OFC|ADMIN)\b/i.test(s);
        const existingLine = lines.find((l) => normalizeLineKey(l.lineNumber) === incomingKey);
        const isCompanionMerge = Boolean(
          existingLine &&
          (isCompanionLabel(existingLine.lineNumber) || isCompanionLabel(normalizedLineNum))
        );

        if (existingLine && isCompanionMerge) {
          if (isCompanionLabel(existingLine.lineNumber) && !isCompanionLabel(normalizedLineNum)) {
            existingLine.lineNumber = normalizedLineNum;
          }
          if (role === 'Supervisor' && existingLine.role !== 'Supervisor') {
            existingLine.role = 'Supervisor';
          }
          if (workGroup && !existingLine.workGroup) {
            existingLine.workGroup = workGroup;
          }

          // Merge shifts from incoming block into the existing line
          dateColumns.forEach((col) => {
            const incomingShift = shiftsByDate[col.dateKey];
            const existingShift = existingLine.shiftsByDate[col.dateKey];

            // If incoming has a worked shift, integrate it
            if (incomingShift && incomingShift.type !== 'OFF') {
              if (!existingShift || existingShift.type === 'OFF') {
                existingLine.shiftsByDate[col.dateKey] = incomingShift;
              } else {
                // Both have shifts scheduled: combine notation with union hours
                const rawCombined = `${existingShift.raw} / ${incomingShift.raw}`;
                existingLine.shiftsByDate[col.dateKey] = parseShift(rawCombined, existingLine.role);
              }
            }
          });

          // Retain the primary line skill (e.g. "FA SUP" over "FA MTG - SUP")
          const isExistingMtgSkill =
            existingLine.skill?.toUpperCase().includes('MTG') ||
            existingLine.skill?.toUpperCase().includes('MEETING');
          const isIncomingMtgSkill =
            skill.toUpperCase().includes('MTG') ||
            skill.toUpperCase().includes('MEETING');

          if (isExistingMtgSkill && !isIncomingMtgSkill) {
            existingLine.skill = skill;
          }

          // Recalculate metrics for the unified line
          const updatedMetrics = calculateLineMetrics(
            existingLine.shiftsByDate,
            dateColumns,
            existingLine.role,
            rates
          );
          Object.assign(existingLine, updatedMetrics);
          continue;
        }

        // If line number already exists but is NOT a companion row, make line number unique to preserve all lines
        let finalLineNumber = normalizedLineNum;
        if (existingLine && !isCompanionMerge) {
          finalLineNumber = `${normalizedLineNum} (${workGroup || 'Group ' + (lines.length + 1)})`;
        }

        const metrics = calculateLineMetrics(shiftsByDate, dateColumns, role, rates);

        lines.push({
          id: `line-${sheetName}-${finalLineNumber}-${lines.length + 1}`,
          lineIndex: lines.length + 1,
          lineNumber: finalLineNumber,
          role,
          workGroup,
          skill,
          slots: lastSlots,
          shiftsByDate,
          ...metrics
        });
      }
    }

    if (lines.length === 0) return null;

    return {
      sheetName,
      dateColumns,
      lines,
      originalHeaders: ['Label', 'Slots', 'Shift', ...dateHeaders.map((d) => d.dateStr)],
      totalLinesCount: lines.length
    };
  };

  /**
   * Standard single-row schedule parser (for general CSVs / generic spreadsheets)
   */
  const parseStandardSheet = (
    sheetName: string,
    rawRows: any[][]
  ): SheetTabInfo | null => {
    const validRows = rawRows.filter(
      (r) => Array.isArray(r) && r.some((cell) => cell !== null && cell !== undefined && String(cell).trim() !== '')
    );

    if (validRows.length < 2) return null;

    // Detect if row 0 or 1 is a title banner
    let headerRowIndex = 0;
    for (let i = 0; i < Math.min(validRows.length - 1, 3); i++) {
      const curCols = validRows[i].filter((c) => String(c).trim() !== '').length;
      const nextCols = validRows[i + 1].filter((c) => String(c).trim() !== '').length;
      if (curCols <= 2 && nextCols >= 3 && nextCols > curCols) {
        headerRowIndex = i + 1;
      }
    }

    let headers = validRows[headerRowIndex].map((h: any) => String(h || '').trim());
    let dataStartIndex = headerRowIndex + 1;

    // Check if next row is day of week subheader
    if (validRows.length > headerRowIndex + 2) {
      const nextRow = validRows[headerRowIndex + 1];
      const dayNames = ['su', 'mo', 'tu', 'we', 'th', 'fr', 'sa', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat', 's', 'm', 't', 'w'];
      let subHeaderScore = 0;
      let shiftScore = 0;

      nextRow.forEach((c) => {
        const str = String(c).trim().toLowerCase();
        if (dayNames.includes(str) || /^\d{1,2}$/.test(str)) subHeaderScore++;
        if (str.includes('-') || str.includes('/') || str === 'off' || str === 'do' || str === 'am' || str === 'pm' || str === 'mid') {
          shiftScore++;
        }
      });

      if (subHeaderScore >= 3 && subHeaderScore > shiftScore) {
        headers = headers.map((h, idx) => {
          const sub = String(nextRow[idx] || '').trim();
          return sub ? `${h} (${sub})` : h;
        });
        dataStartIndex = headerRowIndex + 2;
      }
    }

    let dataRows = validRows.slice(dataStartIndex).filter((r) =>
      r.some((cell) => String(cell).trim() !== '')
    );

    if (dataRows.length === 0 && validRows.length >= 2) {
      headerRowIndex = 0;
      headers = validRows[0].map((h: any) => String(h || '').trim());
      dataRows = validRows.slice(1).filter((r) => r.some((cell) => String(cell).trim() !== ''));
    }

    if (dataRows.length === 0) return null;

    let lineColIdx = -1;
    let empIdColIdx = -1;
    let roleColIdx = -1;
    let workGroupColIdx = -1;
    let skillColIdx = -1;
    let slotsColIdx = -1;
    let daysOffColIdx = -1;
    let hoursColIdx = -1;
    let shiftTypeColIdx = -1;
    const dateColumnIndices: number[] = [];
    const dateHeaderStrings: string[] = [];

    headers.forEach((h, idx) => {
      const lower = h.trim().toLowerCase();

      if (
        lineColIdx === -1 &&
        /^(line|line\s*#|line\s*no|line\s*number|bid\s*line|label|line_no|line\s*num|bid\s*line\s*#|bid)$/i.test(lower)
      ) {
        lineColIdx = idx;
      } else if (
        workGroupColIdx === -1 &&
        /^(work\s*group|workgroup|dept|department|crew|group|area|station|base|work\s*area)$/i.test(lower)
      ) {
        workGroupColIdx = idx;
      } else if (
        empIdColIdx === -1 &&
        /^(emp|emp\s*id|emp_id|employee|employee\s*id|badge|id|crew\s*id|name)$/i.test(lower)
      ) {
        empIdColIdx = idx;
      } else if (
        roleColIdx === -1 &&
        /^(role|title|position|rank|status)$/i.test(lower)
      ) {
        roleColIdx = idx;
      } else if (
        skillColIdx === -1 &&
        /^(skill|skills|qualification|qual)$/i.test(lower)
      ) {
        skillColIdx = idx;
      } else if (
        slotsColIdx === -1 &&
        /^(slots|slot|count|qty|capacity)$/i.test(lower)
      ) {
        slotsColIdx = idx;
      } else if (
        daysOffColIdx === -1 &&
        /^(days\s*off|days_off|rdo|off\s*days|regular\s*days\s*off)$/i.test(lower)
      ) {
        daysOffColIdx = idx;
      } else if (
        hoursColIdx === -1 &&
        /^(total\s*hours|hours|scheduled\s*hours|hrs|tot\s*hrs|bid\s*hours|weekly\s*hours)$/i.test(lower)
      ) {
        hoursColIdx = idx;
      } else if (
        shiftTypeColIdx === -1 &&
        /^(shift\s*type|shift_type|bid\s*type|pattern|rotation)$/i.test(lower)
      ) {
        shiftTypeColIdx = idx;
      } else {
        // Do not add non-date metadata headers like notes or comments to date columns
        if (!/^(notes|comments|remarks|description|seniority)$/i.test(lower)) {
          dateColumnIndices.push(idx);
          dateHeaderStrings.push(h || `Day ${idx + 1}`);
        }
      }
    });

    if (lineColIdx === -1) {
      lineColIdx = 0;
      const zeroIdx = dateColumnIndices.indexOf(0);
      if (zeroIdx >= 0) {
        dateColumnIndices.splice(zeroIdx, 1);
        dateHeaderStrings.splice(zeroIdx, 1);
      }
    }

    if (empIdColIdx === -1 && headers.length > 2) {
      empIdColIdx = 1;
      const oneIdx = dateColumnIndices.indexOf(1);
      if (oneIdx >= 0) {
        dateColumnIndices.splice(oneIdx, 1);
        dateHeaderStrings.splice(oneIdx, 1);
      }
    }

    if (dateColumnIndices.length === 0) {
      const startIndex = Math.min(2, headers.length - 1);
      for (let idx = startIndex; idx < headers.length; idx++) {
        dateColumnIndices.push(idx);
        dateHeaderStrings.push(headers[idx] || `Day ${idx - startIndex + 1}`);
      }
    }

    const dateColumns: DateColumnInfo[] = buildDateColumnInfos(dateHeaderStrings);
    const lines: ScheduleLine[] = [];
    let currentSectionWorkGroup = '';

    dataRows.forEach((row, rowIdx) => {
      const rawLineVal = lineColIdx >= 0 ? String(row[lineColIdx] || '').trim() : '';

      // Check for section banner row (e.g. "Work Group: Ramp Services", "=== RAMP ===")
      const populatedCells = row.filter((c) => String(c || '').trim() !== '');
      if (
        populatedCells.length <= 2 &&
        (/^(work\s*group|department|dept|group|division|station)\s*[:\-]/i.test(rawLineVal) ||
          /^={2,}\s*.*\s*={2,}$/.test(rawLineVal))
      ) {
        currentSectionWorkGroup = rawLineVal
          .replace(/^[=\s\-:]+/, '')
          .replace(/[=\s\-:]+$/, '')
          .replace(/^(work\s*group|department|dept|group|division|station)\s*[:\-]\s*/i, '')
          .trim();
        return;
      }

      const lineVal = rawLineVal || `Line ${String(rowIdx + 1).padStart(3, '0')}`;
      const empVal = empIdColIdx >= 0 ? String(row[empIdColIdx] || '').trim() : '';
      const rawWorkGroup = workGroupColIdx >= 0 ? String(row[workGroupColIdx] || '').trim() : '';
      const lineWorkGroup =
        rawWorkGroup || currentSectionWorkGroup || sheetName.replace(/^FA\s*/i, '').trim();

      const skillVal = skillColIdx >= 0 ? String(row[skillColIdx] || '').trim() : undefined;
      const rawSlots = slotsColIdx >= 0 ? Number(row[slotsColIdx]) : 1;
      const slotsVal = !isNaN(rawSlots) && rawSlots > 0 ? rawSlots : 1;

      let roleVal: ScheduleLine['role'] = 'Associate';
      if (roleColIdx >= 0 && row[roleColIdx]) {
        roleVal = String(row[roleColIdx]).trim();
      } else {
        const checkStr = `${lineWorkGroup} ${sheetName} ${lineVal}`.toUpperCase();
        if (checkStr.includes('SUP') || checkStr.includes('SUPERVISOR')) roleVal = 'Supervisor';
        else if (checkStr.includes('SENIOR') || checkStr.includes('SR')) roleVal = 'Senior Scheduler';
        else if (checkStr.includes('RAMP')) roleVal = 'Ramp Agent';
        else if (checkStr.includes('OPS') || checkStr.includes('OPERATIONS')) roleVal = 'Operations';
        else if (checkStr.includes('PROV')) roleVal = 'Provisioning Agent';
        else if (checkStr.includes('CS') || checkStr.includes('CUSTOMER')) roleVal = 'Customer Service';
        else if (checkStr.includes('SCHED') || checkStr.includes('FLOOR')) roleVal = 'Scheduler';
        else roleVal = rowIdx % 3 === 0 ? 'Scheduler' : 'Associate';
      }

      const shiftsByDate: Record<string, ReturnType<typeof parseShift>> = {};

      dateColumnIndices.forEach((colIdx, dIdx) => {
        const rawCell = row[colIdx];
        const dateCol = dateColumns[dIdx];
        if (dateCol) {
          shiftsByDate[dateCol.dateKey] = parseShift(rawCell, roleVal);
        }
      });

      const normalizedLineVal = lineVal.startsWith('Line') ? lineVal : `Line ${lineVal}`;
      const incomingKey = normalizeLineKey(normalizedLineVal);

      const isCompanionLabel = (s: string) => /\b(MTG|MEETING|OFFICE|OFC|ADMIN)\b/i.test(s);
      const existingLine = lines.find((l) => normalizeLineKey(l.lineNumber) === incomingKey);
      const isCompanionMerge = Boolean(
        existingLine &&
        (isCompanionLabel(existingLine.lineNumber) || isCompanionLabel(normalizedLineVal))
      );

      if (existingLine && isCompanionMerge) {
        if (isCompanionLabel(existingLine.lineNumber) && !isCompanionLabel(normalizedLineVal)) {
          existingLine.lineNumber = normalizedLineVal;
        }
        if (roleVal === 'Supervisor' && existingLine.role !== 'Supervisor') {
          existingLine.role = 'Supervisor';
        }
        if (lineWorkGroup && !existingLine.workGroup) {
          existingLine.workGroup = lineWorkGroup;
        }
        dateColumnIndices.forEach((colIdx, dIdx) => {
          const dateCol = dateColumns[dIdx];
          if (!dateCol) return;
          const incomingShift = shiftsByDate[dateCol.dateKey];
          const existingShift = existingLine.shiftsByDate[dateCol.dateKey];

          if (incomingShift && incomingShift.type !== 'OFF') {
            if (!existingShift || existingShift.type === 'OFF') {
              existingLine.shiftsByDate[dateCol.dateKey] = incomingShift;
            } else {
              const rawCombined = `${existingShift.raw} / ${incomingShift.raw}`;
              existingLine.shiftsByDate[dateCol.dateKey] = parseShift(rawCombined, existingLine.role);
            }
          }
        });

        const updatedMetrics = calculateLineMetrics(
          existingLine.shiftsByDate,
          dateColumns,
          existingLine.role,
          rates
        );
        Object.assign(existingLine, updatedMetrics);
        return;
      }

      // If line number matches an existing line but it is NOT a companion row, preserve both lines!
      let finalLineNumber = normalizedLineVal;
      if (existingLine && !isCompanionMerge) {
        finalLineNumber = `${normalizedLineVal} (${lineWorkGroup || 'Group ' + (lines.length + 1)})`;
      }

      const metrics = calculateLineMetrics(shiftsByDate, dateColumns, roleVal, rates);

      lines.push({
        id: `sheet-${sheetName}-line-${lines.length + 1}`,
        lineIndex: lines.length + 1,
        lineNumber: finalLineNumber,
        role: roleVal,
        workGroup: lineWorkGroup,
        skill: skillVal,
        slots: slotsVal,
        employeeId: empVal || undefined,
        shiftsByDate,
        ...metrics
      });
    });

    return {
      sheetName,
      dateColumns,
      lines,
      originalHeaders: headers,
      totalLinesCount: lines.length
    };
  };

  /**
   * Generic Fail-Safe Grid Parser: Ensures any sheet with data can be rendered
   */
  const parseGenericGrid = (sheetName: string, rows: any[][]): SheetTabInfo | null => {
    if (!rows || rows.length < 2) return null;
    const populatedRows = rows.filter((r) => Array.isArray(r) && r.some((c) => String(c).trim() !== ''));
    if (populatedRows.length < 2) return null;

    const headers = populatedRows[0].map((c, i) => String(c || `Col ${i + 1}`).trim());
    const dataRows = populatedRows.slice(1);
    const dateHeaders = headers.slice(1);
    const dateColumns = buildDateColumnInfos(dateHeaders);

    const isSupSheet = sheetName.toUpperCase().includes('SUP');
    const defaultRole = isSupSheet ? 'Supervisor' : 'Scheduler';

    const lines: ScheduleLine[] = [];
    const workGroup = sheetName.replace(/^FA\s*/i, '').trim();

    dataRows.forEach((r, idx) => {
      const lineLabel = String(r[0] || `Line ${idx + 1}`).trim();
      const lineRole = lineLabel.toUpperCase().includes('SUP') ? 'Supervisor' : defaultRole;
      const normalizedLineVal = lineLabel.startsWith('Line') ? lineLabel : `Line ${lineLabel}`;
      const incomingKey = normalizeLineKey(normalizedLineVal);

      const shiftsByDate: Record<string, ReturnType<typeof parseShift>> = {};
      dateColumns.forEach((col, dIdx) => {
        shiftsByDate[col.dateKey] = parseShift(r[dIdx + 1], lineRole);
      });

      const isCompanionLabel = (s: string) => /\b(MTG|MEETING|OFFICE|OFC|ADMIN)\b/i.test(s);
      const existingLine = lines.find((l) => normalizeLineKey(l.lineNumber) === incomingKey);
      const isCompanionMerge = Boolean(
        existingLine &&
        (isCompanionLabel(existingLine.lineNumber) || isCompanionLabel(normalizedLineVal))
      );

      if (existingLine && isCompanionMerge) {
        if (isCompanionLabel(existingLine.lineNumber) && !isCompanionLabel(normalizedLineVal)) {
          existingLine.lineNumber = normalizedLineVal;
        }
        if (lineRole === 'Supervisor' && existingLine.role !== 'Supervisor') {
          existingLine.role = 'Supervisor';
        }
        if (workGroup && !existingLine.workGroup) {
          existingLine.workGroup = workGroup;
        }
        dateColumns.forEach((col) => {
          const incomingShift = shiftsByDate[col.dateKey];
          const existingShift = existingLine.shiftsByDate[col.dateKey];
          if (incomingShift && incomingShift.type !== 'OFF') {
            if (!existingShift || existingShift.type === 'OFF') {
              existingLine.shiftsByDate[col.dateKey] = incomingShift;
            } else {
              const rawCombined = `${existingShift.raw} / ${incomingShift.raw}`;
              existingLine.shiftsByDate[col.dateKey] = parseShift(rawCombined, existingLine.role);
            }
          }
        });

        const updatedMetrics = calculateLineMetrics(
          existingLine.shiftsByDate,
          dateColumns,
          existingLine.role,
          rates
        );
        Object.assign(existingLine, updatedMetrics);
        return;
      }

      // If line number matches an existing line but it is NOT a companion row, preserve both lines!
      let finalLineNumber = normalizedLineVal;
      if (existingLine && !isCompanionMerge) {
        finalLineNumber = `${normalizedLineVal} (${workGroup || 'Group ' + (lines.length + 1)})`;
      }

      const metrics = calculateLineMetrics(shiftsByDate, dateColumns, lineRole, rates);

      lines.push({
        id: `generic-${sheetName}-${lines.length + 1}`,
        lineIndex: lines.length + 1,
        lineNumber: finalLineNumber,
        role: lineRole,
        workGroup,
        shiftsByDate,
        ...metrics
      });
    });

    return {
      sheetName,
      dateColumns,
      lines,
      originalHeaders: headers,
      totalLinesCount: lines.length
    };
  };

  const processFile = async (file: File) => {
    setIsLoading(true);
    setErrorMsg(null);

    try {
      const isCsv = file.name.toLowerCase().endsWith('.csv');
      const availableSheets: SheetTabInfo[] = [];
      let biddingMilestones: BiddingMilestone[] | undefined = undefined;

      if (isCsv) {
        const text = await file.text();
        const cleanText = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');

        let rawRows: any[][] = [];
        try {
          const workbook = XLSX.read(cleanText, { type: 'string', raw: false, cellDates: true });
          const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
          rawRows = XLSX.utils.sheet_to_json(firstSheet, { header: 1, defval: '', raw: false }) as any[][];
        } catch {
          rawRows = [];
        }

        if (!rawRows || rawRows.length < 2) {
          rawRows = parseRawTabularText(cleanText);
        }

        const swaInfo = parseSwaThreeRowSheet('Schedule Bids', rawRows);
        const stdInfo = parseStandardSheet('Schedule Bids', rawRows);
        const genericInfo = parseGenericGrid('Schedule Bids', rawRows);
        const sheetInfo = swaInfo || stdInfo || genericInfo;

        if (sheetInfo && sheetInfo.lines.length > 0) {
          availableSheets.push(sheetInfo);
        }
      } else {
        const data = await file.arrayBuffer();
        let workbook = XLSX.read(data, { type: 'array', cellDates: true, raw: false });

        if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
          throw new Error('The Excel workbook contains no sheets.');
        }

        for (const sheetName of workbook.SheetNames) {
          const ws = workbook.Sheets[sheetName];
          if (!ws) continue;

          let candidateRows = XLSX.utils.sheet_to_json(ws, {
            header: 1,
            defval: '',
            raw: false
          }) as any[][];

          if (!candidateRows || candidateRows.length < 2) {
            candidateRows = XLSX.utils.sheet_to_json(ws, {
              header: 1,
              defval: '',
              raw: true
            }) as any[][];
          }

          // Check if this sheet is the Bidding Dates calendar
          const ms = parseMilestonesSheet(candidateRows);
          if (ms) {
            biddingMilestones = ms;
            continue;
          }

          // Try SWA 3-row layout first (FA Floor, FA ASC, FA Senior, FA Sup)
          const swaInfo = parseSwaThreeRowSheet(sheetName, candidateRows);
          if (swaInfo && swaInfo.lines.length > 0) {
            availableSheets.push(swaInfo);
            continue;
          }

          // Otherwise try standard layout
          const stdInfo = parseStandardSheet(sheetName, candidateRows);
          if (stdInfo && stdInfo.lines.length > 0) {
            availableSheets.push(stdInfo);
            continue;
          }

          // Otherwise try generic grid fallback
          const genericInfo = parseGenericGrid(sheetName, candidateRows);
          if (genericInfo && genericInfo.lines.length > 0) {
            availableSheets.push(genericInfo);
          }
        }

        // Retry with raw: true if nothing found
        if (availableSheets.length === 0) {
          workbook = XLSX.read(data, { type: 'array', cellDates: true, raw: true });
          for (const sheetName of workbook.SheetNames) {
            const ws = workbook.Sheets[sheetName];
            if (!ws) continue;
            const candidateRows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: true }) as any[][];

            const ms = parseMilestonesSheet(candidateRows);
            if (ms) {
              biddingMilestones = ms;
              continue;
            }

            const swaInfo = parseSwaThreeRowSheet(sheetName, candidateRows);
            if (swaInfo && swaInfo.lines.length > 0) {
              availableSheets.push(swaInfo);
              continue;
            }

            const stdInfo = parseStandardSheet(sheetName, candidateRows);
            if (stdInfo && stdInfo.lines.length > 0) {
              availableSheets.push(stdInfo);
              continue;
            }

            const genericInfo = parseGenericGrid(sheetName, candidateRows);
            if (genericInfo && genericInfo.lines.length > 0) {
              availableSheets.push(genericInfo);
            }
          }
        }
      }

      if (availableSheets.length === 0) {
        throw new Error(
          'Could not extract schedule lines from the workbook. Please verify that at least one tab contains schedule data, or try copying and pasting your schedule rows in the "Paste Roster Text" tab.'
        );
      }

      // Auto-merge any companion supervisor meeting and office sheets into the primary supervisor sheet (e.g. "FA MTG - SUP", "FA OFC - SUP" into "FA Sup")
      const supSheet = availableSheets.find((s) => {
        const n = s.sheetName.toUpperCase();
        return (
          (n.includes('SUP') || n.includes('SUPERVISOR')) &&
          !n.includes('MTG') &&
          !n.includes('MEETING') &&
          !n.includes('OFC') &&
          !n.includes('OFFICE') &&
          !n.includes('ADMIN')
        );
      });

      if (supSheet) {
        // Find ONLY companion sheets that explicitly belong to supervisor (e.g. "FA MTG - SUP", "FA OFC - SUP", "SUP MTG", "SUP OFC")
        const isSupervisorCompanion = (sheetTitle: string) => {
          const n = sheetTitle.toUpperCase();
          const hasSup = n.includes('SUP') || n.includes('SUPERVISOR');
          const hasMtgOrOfc =
            n.includes('MTG') ||
            n.includes('MEETING') ||
            n.includes('OFC') ||
            n.includes('OFFICE');

          if (hasSup && hasMtgOrOfc) return true;

          // Check if it shares supSheet prefix (e.g. "FA ") without belonging to any other known workgroup
          const supPrefix = supSheet.sheetName.replace(/\b(SUP|SUPERVISOR)\b/gi, '').trim().toUpperCase();
          const otherGroups = ['RAMP', 'OPS', 'PROV', 'CS', 'CSA', 'FLOOR', 'ASC', 'SENIOR', 'FREIGHT', 'CARGO'];
          const hasOtherGroup = otherGroups.some((g) => n.includes(g));

          if (supPrefix && n.startsWith(supPrefix) && hasMtgOrOfc && !hasOtherGroup) {
            return true;
          }
          return false;
        };

        const companionIndices: number[] = [];
        availableSheets.forEach((s, idx) => {
          if (s === supSheet) return;
          if (isSupervisorCompanion(s.sheetName)) {
            companionIndices.push(idx);
          }
        });

        companionIndices.forEach((cIdx) => {
          const compSheet = availableSheets[cIdx];
          compSheet.lines.forEach((compLine) => {
            const compKey = normalizeLineKey(compLine.lineNumber);
            const targetLine = supSheet.lines.find((sl) => normalizeLineKey(sl.lineNumber) === compKey);
            if (targetLine) {
              supSheet.dateColumns.forEach((col) => {
                const incomingShift = compLine.shiftsByDate[col.dateKey];
                const existingShift = targetLine.shiftsByDate[col.dateKey];
                if (incomingShift && incomingShift.type !== 'OFF') {
                  if (!existingShift || existingShift.type === 'OFF') {
                    targetLine.shiftsByDate[col.dateKey] = incomingShift;
                  } else {
                    const rawCombined = `${existingShift.raw} / ${incomingShift.raw}`;
                    targetLine.shiftsByDate[col.dateKey] = parseShift(rawCombined, targetLine.role);
                  }
                }
              });
              const updatedMetrics = calculateLineMetrics(
                targetLine.shiftsByDate,
                supSheet.dateColumns,
                targetLine.role,
                rates
              );
              Object.assign(targetLine, updatedMetrics);
            }
          });
        });

        // Remove the merged companion sheets in reverse order to preserve indexing
        for (let i = companionIndices.length - 1; i >= 0; i--) {
          availableSheets.splice(companionIndices[i], 1);
        }
      }

      // Default active tab to FA Floor, FA ASC, FA Senior, or the tab with the most lines
      const activeSheet =
        availableSheets.find((s) => s.sheetName.toLowerCase().includes('floor')) ||
        availableSheets.find((s) => s.sheetName.toLowerCase().includes('asc')) ||
        availableSheets.find((s) => s.sheetName.toLowerCase().includes('senior')) ||
        availableSheets[0];

      onDatasetLoaded({
        fileName: file.name,
        activeSheetName: activeSheet.sheetName,
        availableSheets,
        dateColumns: activeSheet.dateColumns,
        lines: activeSheet.lines,
        originalHeaders: activeSheet.originalHeaders,
        totalLinesCount: activeSheet.lines.length,
        biddingMilestones
      });
    } catch (err: any) {
      console.error(err);
      setErrorMsg(
        err.message ||
          'Failed to parse the spreadsheet. Please verify your file has a header row and schedule lines.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleProcessPastedText = () => {
    if (!pastedText.trim()) {
      setErrorMsg('Please paste your schedule bid data or table text first.');
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);

    try {
      const rows = parseRawTabularText(pastedText);

      // Try SWA 3-row layout first, then standard layout, then generic grid
      const swaInfo = parseSwaThreeRowSheet('Pasted Bid Roster', rows);
      const stdInfo = parseStandardSheet('Pasted Bid Roster', rows);
      const genericInfo = parseGenericGrid('Pasted Bid Roster', rows);
      const sheetInfo = swaInfo || stdInfo || genericInfo;

      if (!sheetInfo || sheetInfo.lines.length === 0) {
        throw new Error(
          'Could not detect schedule lines from pasted text. Please make sure the copied text includes a header row with dates and rows of schedule data.'
        );
      }

      onDatasetLoaded({
        fileName: 'Pasted_Schedule_Bid.csv',
        activeSheetName: sheetInfo.sheetName,
        availableSheets: [sheetInfo],
        dateColumns: sheetInfo.dateColumns,
        lines: sheetInfo.lines,
        originalHeaders: sheetInfo.originalHeaders,
        totalLinesCount: sheetInfo.lines.length
      });
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to parse pasted text.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = e.dataTransfer.files[0];
      processFile(file);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      processFile(e.target.files[0]);
    }
  };

  const handleLoadSample = () => {
    setIsLoading(true);
    setErrorMsg(null);
    setTimeout(() => {
      const sample = generateSampleDataset(rates);
      onDatasetLoaded(sample);
      setIsLoading(false);
    }, 200);
  };

  const handleDownloadSampleCsv = () => {
    const sample = generateSampleDataset(rates);
    exportAnalyzedDataset(sample, sample.lines, 'xlsx', true);
  };

  return (
    <div className="max-w-5xl mx-auto py-8 sm:py-12 px-4 sm:px-6">
      {/* Hero */}
      <div className="text-center mb-8 rise-in">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/80 border border-slate-200 shadow-[var(--shadow-1)] text-[12px] font-semibold text-swa-blue-dark mb-4">
          <Sparkles className="w-3.5 h-3.5 text-swa-yellow" />
          Part of the LUV family · Trader · Tracker · Bidder
        </div>
        <h2 className="hero-title text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
          Find your best bid line
        </h2>
        <p className="mt-3 text-[15px] sm:text-base text-slate-600 max-w-2xl mx-auto">
          Upload the bid workbook and instantly compare every line: weekends off, AM / PM / MID mix,
          hours and night pay. Then build a proposed bid with extra holiday coverage.
        </p>
      </div>

      {/* Input card */}
      <div className="surface-3d rounded-3xl overflow-hidden rise-in rise-in-2">
        <div role="tablist" className="flex border-b border-slate-100 bg-slate-50/70 p-1.5 gap-1">
          {([
            { id: 'upload', label: 'Upload file', icon: <Upload className="w-4 h-4" /> },
            { id: 'paste', label: 'Paste cells', icon: <ClipboardPaste className="w-4 h-4" /> }
          ] as const).map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={activeTab === t.id}
              onClick={() => {
                setActiveTab(t.id);
                setErrorMsg(null);
              }}
              className={`flex-1 flex items-center justify-center gap-2 rounded-xl py-2 text-[13px] font-bold transition-all ${
                activeTab === t.id ? 'bg-white text-swa-blue-dark shadow-sm' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        {activeTab === 'upload' ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`drop-zone m-3 sm:m-4 rounded-2xl border-2 border-dashed p-8 sm:p-12 text-center transition-all ${
              isDragging ? 'border-swa-blue bg-swa-blue-light scale-[1.01]' : 'border-slate-300'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
              onChange={handleFileChange}
              className="hidden"
            />
            <div className="float-slow w-16 h-16 rounded-2xl bg-gradient-to-b from-swa-blue to-swa-blue-dark text-white flex items-center justify-center mx-auto mb-4 shadow-[var(--shadow-3)]">
              <FileSpreadsheet className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-extrabold text-slate-900">
              {isDragging ? 'Drop it here' : 'Drag your bid workbook here'}
            </h3>
            <p className="text-[13px] text-slate-500 mt-1 mb-6">
              Excel (.xlsx) or CSV. Every tab and the Bidding Dates sheet are picked up automatically.
            </p>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
              <button
                type="button"
                disabled={isLoading}
                onClick={() => fileInputRef.current?.click()}
                className="btn-3d flex items-center justify-center gap-2 rounded-xl bg-swa-blue text-white px-5 py-3 text-[14px] font-bold"
              >
                <Upload className="w-4 h-4" />
                {isLoading ? 'Reading file…' : 'Choose a file'}
              </button>
              <button
                type="button"
                disabled={isLoading}
                onClick={handleLoadSample}
                className="btn-3d flex items-center justify-center gap-2 rounded-xl bg-swa-yellow text-swa-blue-dark px-5 py-3 text-[14px] font-bold"
              >
                <Sparkles className="w-4 h-4" />
                Try the sample
              </button>
            </div>
          </div>
        ) : (
          <div className="p-4 sm:p-6 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <p className="text-[13px] text-slate-600">
                Copy the schedule cells straight from Excel (including the Shift / Break / Skills rows) and paste them below.
              </p>
              <button
                onClick={() => {
                  setPastedText(
                    `Label\tSlots\t\t1/1/2027\t1/2/2027\t1/3/2027\t1/4/2027\t1/5/2027\t1/6/2027\t1/7/2027\n\t\t\tDay 1\tDay 2\tDay 3\tDay 4\tDay 5\tDay 6\tDay 7\nM1\t1\tShift\t22:00 - 06:00\t22:00 - 06:00\t22:00 - 06:00\tOff\tOff\tOff\t22:00 - 06:00\n\t\tBreak\t(no break)\t(no break)\t(no break)\t\t\t\t(no break)\n\t\tSkills\tFA FLR\tFA FLR\tFA FLR\t\t\t\tFA FLR\nA1\t1\tShift\t06:00 - 14:00\tOff\tOff\t22:00 - 06:00\t22:00 - 06:00\t22:00 - 06:00\t22:00 - 06:00\n\t\tBreak\t(no break)\t\t\t(no break)\t(no break)\t(no break)\t(no break)\n\t\tSkills\tFA FLR\t\t\tFA FLR\tFA FLR\tFA FLR\tFA FLR`
                  );
                }}
                className="shrink-0 text-[12px] font-semibold text-swa-blue hover:underline"
              >
                Paste an example
              </button>
            </div>
            <textarea
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder="Paste your schedule here…"
              rows={8}
              className="field font-tabular text-[12px] leading-relaxed"
            />
            <div className="flex items-center justify-between gap-3">
              <span className="text-[12px] text-slate-400">
                {pastedText.split('\n').filter((l) => l.trim()).length} rows
              </span>
              <button
                type="button"
                disabled={isLoading || !pastedText.trim()}
                onClick={handleProcessPastedText}
                className="btn-3d flex items-center gap-2 rounded-xl bg-swa-blue text-white px-5 py-2.5 text-[14px] font-bold"
              >
                Analyze
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="mx-3 sm:mx-4 mb-4 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-[13px] flex items-start gap-3">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
            <div className="flex-1">
              <div className="font-semibold">{errorMsg}</div>
              <button
                type="button"
                onClick={handleLoadSample}
                className="mt-1 text-[12px] font-semibold text-rose-800 underline"
              >
                Load the sample workbook instead
              </button>
            </div>
          </div>
        )}
      </div>

      {/* How it works */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4 mt-8">
        {[
          {
            icon: <Layers className="w-5 h-5" />,
            title: '1. Upload',
            body: 'Floor, Associate, Senior and Supervisor tabs are read together, including meetings and office hours.'
          },
          {
            icon: <Calendar className="w-5 h-5" />,
            title: '2. Compare',
            body: 'Filter by weekends off, shift type or night pay. Star the lines you like to keep them on top.'
          },
          {
            icon: <FileText className="w-5 h-5" />,
            title: '3. Propose',
            body: 'Pick holidays or busy days, add extra AM / PM / MID staff and export a proposed bid.'
          }
        ].map((c, i) => (
          <div key={c.title} className={`surface-3d rounded-2xl p-5 rise-in rise-in-${i + 2}`}>
            <div className="w-10 h-10 rounded-xl bg-swa-blue-light text-swa-blue flex items-center justify-center mb-3">
              {c.icon}
            </div>
            <div className="text-[15px] font-extrabold text-slate-900">{c.title}</div>
            <p className="text-[13px] text-slate-600 mt-1 leading-relaxed">{c.body}</p>
          </div>
        ))}
      </div>

      <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-2 text-[12px] text-slate-500">
        <span>Need a template?</span>
        <button
          onClick={handleDownloadSampleCsv}
          className="inline-flex items-center gap-1.5 font-semibold text-swa-blue hover:underline"
        >
          <Download className="w-3.5 h-3.5" />
          Download the sample workbook (.xlsx)
        </button>
      </div>
      <p className="mt-3 text-center text-[11px] text-slate-400">
        Your file is read in this browser only. Nothing is uploaded and no sign-in is needed.
      </p>
    </div>
  );
};
