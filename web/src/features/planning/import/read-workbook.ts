import type { Grid } from '@two-cents/shared/domain';
import * as XLSX from 'xlsx';

/** Spreadsheet formats the import reads (clarification Q2 → .xlsx and .ods only). */
export const ACCEPTED_EXTENSIONS = ['xlsx', 'ods'] as const;

export interface Workbook {
  fileName: string;
  /** Sheet name → cell grid, in the workbook's order. */
  sheets: { name: string; grid: Grid }[];
}

export type ReadResult =
  | { kind: 'unsupported'; fileName: string }
  | { kind: 'unreadable'; fileName: string }
  | { kind: 'ok'; workbook: Workbook };

export function isAccepted(fileName: string): boolean {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  return (ACCEPTED_EXTENSIONS as readonly string[]).includes(ext);
}

/**
 * Parses workbook bytes in the browser (research R16): the raw file is never uploaded, only the
 * reviewed months are sent. Cells keep their raw values (numbers stay numbers, "12,5" stays text).
 */
export function parseWorkbook(fileName: string, bytes: Uint8Array): Workbook {
  const wb = XLSX.read(bytes, { type: 'array', cellDates: false });
  return {
    fileName,
    sheets: wb.SheetNames.map((name) => ({
      name,
      grid: XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: null, raw: true, blankrows: true }) as Grid,
    })),
  };
}

/** Reads a chosen or dropped file. */
export async function readWorkbook(file: File): Promise<ReadResult> {
  if (!isAccepted(file.name)) return { kind: 'unsupported', fileName: file.name };
  try {
    return { kind: 'ok', workbook: parseWorkbook(file.name, new Uint8Array(await file.arrayBuffer())) };
  } catch {
    return { kind: 'unreadable', fileName: file.name };
  }
}
