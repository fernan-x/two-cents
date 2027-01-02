import { decodeText, parseCsv } from '@two-cents/shared/domain';

/**
 * Reads a bank CSV in the browser (research R11): the file itself is never sent, only the rows the
 * person confirms. A spreadsheet or another binary file is refused rather than read as nonsense.
 */
export async function readCsv(file: File): Promise<{ encoding: 'utf-8' | 'windows-1252'; delimiter: ';' | ',' | '\t'; rows: string[][] }> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!bytes.length || bytes.includes(0)) throw new Error('Not a text file');
  const { text, encoding } = decodeText(bytes);
  const { delimiter, rows } = parseCsv(text);
  if (!rows.some((r) => r.length > 1)) throw new Error('No columns');
  return { encoding, delimiter, rows };
}
