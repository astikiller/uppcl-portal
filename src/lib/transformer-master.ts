import {
  SPREADSHEET_ID,
  cachedValuesGet,
  getCachedSpreadsheetMeta,
  getGoogleSheets,
  invalidateSheetCache,
  withSheetsRetry,
} from '@/lib/sheets';

export interface PowerTransformerAsset {
  id: number;
  division: string;
  subDivision: string;
  substation: string;
  transformerName: string;
  make: string;
  capacityRating: string;
  repairer: string;
  uniqueNo: string;
  transformerId?: string;
  purchaseOrderNo: string;
  totalTap: string;
  normalTap: string;
  maxTap: string;
  currentTap: string;
  status: string;
  addedBy: string;
  addedAt: string;
}

export const TRANSFORMER_MASTER_HEADERS = [
  'Division',
  'Sub-Division',
  'Substation',
  'Transformer Name',
  'Make',
  'Capacity (MVA)',
  'Repairer / OEM',
  'Unique No.',
  'Purchase Order No.',
  'Total Tap',
  'Normal Tap',
  'Max Tap',
  'Current Tap',
  'Status',
  'Added By',
  'Added Date & Time',
];

export const DEFAULT_SEED_TIMESTAMP = '10/11/2026, 09:00:00 AM';

const DEFAULT_SEED_ROWS: string[][] = [
  ['EDD 2', 'EDSD 2', 'FARIDPUR RUR', 'T-1', 'BHEL', '5 MVA', 'Bareilly Workshop', 'PT-FPR-01', '', '9', '5', '9', '5', 'Active', 'System Seed', DEFAULT_SEED_TIMESTAMP],
  ['EDD 2', 'EDSD 2', 'FARIDPUR RUR', 'T-2', 'CGL', '5 MVA', 'OEM', 'PT-FPR-02', '', '9', '5', '9', '5', 'Active', 'System Seed', DEFAULT_SEED_TIMESTAMP],
  ['EDD 2', 'EDSD 2', 'FATEHGANJ EAST', 'T-1', 'BHEL', '5 MVA', 'Bareilly Workshop', 'PT-FGE-01', '', '9', '5', '9', '5', 'Active', 'System Seed', DEFAULT_SEED_TIMESTAMP],
  ['EDD 2', 'EDSD 2', 'FATEHGANJ EAST', 'T-2', 'CGL', '5 MVA', 'OEM', 'PT-FGE-02', '', '9', '5', '9', '5', 'Active', 'System Seed', DEFAULT_SEED_TIMESTAMP],
];

/**
 * Formats an exact IST date-time string, e.g. "10/11/2026, 11:32:55 AM"
 */
export function getFormattedIstTimestamp(date = new Date()): string {
  return date
    .toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    })
    .toUpperCase();
}

/**
 * Formats Added By identity consistently, e.g. "Astitva (JE - TEST)" or fallback.
 */
export function formatAddedByLabel(name?: string, role?: string, authority?: string): string {
  const cleanName = (name || '').trim();
  const cleanRole = (role || '').trim();
  const cleanAuth = (authority || '').trim();

  if (!cleanName && !cleanRole) return 'System';
  if (cleanName && cleanRole) {
    // Avoid duplicating role if already inside parentheses
    if (cleanName.includes('(') && cleanName.includes(')')) return cleanName;
    const roleTag = cleanAuth && !cleanRole.toUpperCase().includes(cleanAuth.toUpperCase())
      ? `${cleanRole} - ${cleanAuth}`
      : cleanRole;
    return `${cleanName} (${roleTag})`;
  }
  return cleanName || cleanRole;
}

/**
 * Resolves capacity string (supports OTHER + capacityOther)
 */
export function resolveCapacityValue(capacity?: string, capacityOther?: string): string {
  const cap = (capacity || '').trim();
  const other = (capacityOther || '').trim();
  if (cap.toUpperCase() === 'OTHER') {
    return other ? other : 'OTHER';
  }
  return cap || other || '';
}

function getWritableSheets(maybeWritable: any) {
  // Always obtain a write-capable client for sheet creation or migration writes
  return getGoogleSheets(false);
}

/**
 * Normalizes a legacy 7-column, legacy 15-column, or canonical 16-column row into 16 cells (A:P).
 *
 * Legacy 7-col layout:
 * [0:Div, 1:SubDiv, 2:Substation, 3:Name, 4:Capacity, 5:UniqueId, 6:Status]
 * Legacy 15-col layout:
 * [0:Div, 1:SubDiv, 2:Substation, 3:Name, 4:Capacity, 5:UniqueId, 6:Status,
 *  7:Make, 8:Repairer, 9:UniqueNo, 10:PO, 11:CurrentTap, 12:TotalTap, 13:NormalTap, 14:MaxTap]
 * Canonical 16-col layout (A-P):
 * [0:Div, 1:SubDiv, 2:Substation, 3:Name, 4:Make, 5:Capacity(MVA), 6:Repairer/OEM,
 *  7:Unique No., 8:PO No., 9:TotalTap, 10:NormalTap, 11:MaxTap, 12:CurrentTap,
 *  13:Status, 14:AddedBy, 15:AddedDateTime]
 */
function normalizeRowTo16Cols(row: any[], isCanonicalSchema: boolean): string[] {
  const cell = (idx: number) => String(row[idx] ?? '').trim();

  if (isCanonicalSchema) {
    return [
      cell(0),
      cell(1),
      cell(2),
      cell(3),
      cell(4),
      cell(5),
      cell(6),
      cell(7),
      cell(8),
      cell(9) || '9',
      cell(10) || '5',
      cell(11) || '9',
      cell(12) || '5',
      cell(13),
      cell(14) || 'System Seed',
      cell(15) || DEFAULT_SEED_TIMESTAMP,
    ];
  }

  // Legacy 7-col or 15-col mapping
  const div = cell(0);
  const subDiv = cell(1);
  const substation = cell(2);
  const name = cell(3);
  const capacity = cell(4);
  const legacyId = cell(5);
  const status = cell(6) || 'Active';
  const make = cell(7);
  const repairer = cell(8);
  const uniqueNo = cell(9) || legacyId;
  const poNo = cell(10);
  const currentTap = cell(11) || '5';
  const totalTap = cell(12) || '9';
  const normalTap = cell(13) || '5';
  const maxTap = cell(14) || '9';

  return [
    div,
    subDiv,
    substation,
    name,
    make,
    capacity,
    repairer,
    uniqueNo,
    poNo,
    totalTap,
    normalTap,
    maxTap,
    currentTap,
    status,
    'System Seed',
    DEFAULT_SEED_TIMESTAMP,
  ];
}

function isCanonicalHeader(headerRow: any[]): boolean {
  if (!headerRow || headerRow.length < 16) return false;
  const col4 = String(headerRow[4] ?? '').trim().toLowerCase();
  const col13 = String(headerRow[13] ?? '').trim().toLowerCase();
  const col14 = String(headerRow[14] ?? '').trim().toLowerCase();
  const col15 = String(headerRow[15] ?? '').trim().toLowerCase();
  return (
    col4 === 'make' &&
    col13 === 'status' &&
    col14.includes('added by') &&
    col15.includes('added date')
  );
}

/**
 * Ensures the `Transformer_Master` tab exists and uses the canonical 16-column (A:P) schema.
 * Automatically migrates legacy 7-column or 15-column schemas without losing any row data.
 */
export async function getOrInitAndMigrateTransformerMaster(sheets: any): Promise<string> {
  const meta = await getCachedSpreadsheetMeta(sheets, SPREADSHEET_ID);
  const allSheets = meta.data.sheets || [];
  const transMasterSheet = allSheets.find(
    (s: any) =>
      s.properties?.title?.toLowerCase().includes('transformer') &&
      s.properties?.title?.toLowerCase().includes('master')
  );

  const sheetTitle = transMasterSheet?.properties?.title || 'Transformer_Master';

  if (!transMasterSheet) {
    const writeSheets = getWritableSheets(sheets);
    await withSheetsRetry(() =>
      writeSheets.spreadsheets.batchUpdate({
        spreadsheetId: SPREADSHEET_ID,
        requestBody: {
          requests: [{ addSheet: { properties: { title: sheetTitle } } }],
        },
      })
    );

    await withSheetsRetry(() =>
      writeSheets.spreadsheets.values.update({
        spreadsheetId: SPREADSHEET_ID,
        range: `'${sheetTitle}'!A1:P${DEFAULT_SEED_ROWS.length + 1}`,
        valueInputOption: 'USER_ENTERED',
        requestBody: {
          values: [TRANSFORMER_MASTER_HEADERS, ...DEFAULT_SEED_ROWS],
        },
      })
    );

    invalidateSheetCache(sheetTitle, SPREADSHEET_ID, true);
    return sheetTitle;
  }

  // Check if header / rows need migration to canonical 16-column schema
  const readRes = await cachedValuesGet(sheets, SPREADSHEET_ID, `'${sheetTitle}'!A1:P250`);
  const allRows = readRes.data.values || [];

  if (allRows.length === 0) {
    const writeSheets = getWritableSheets(sheets);
    await withSheetsRetry(() =>
      writeSheets.spreadsheets.values.update({
        spreadsheetId: SPREADSHEET_ID,
        range: `'${sheetTitle}'!A1:P${DEFAULT_SEED_ROWS.length + 1}`,
        valueInputOption: 'USER_ENTERED',
        requestBody: {
          values: [TRANSFORMER_MASTER_HEADERS, ...DEFAULT_SEED_ROWS],
        },
      })
    );
    invalidateSheetCache(sheetTitle);
    return sheetTitle;
  }

  const headerRow = allRows[0] || [];
  const canonical = isCanonicalHeader(headerRow);

  if (!canonical) {
    const dataRows = allRows
      .slice(1)
      .filter((r: any[]) => r && r.some((cell) => String(cell ?? '').trim() !== ''));
    const migratedRows = dataRows.map((r: any[]) => normalizeRowTo16Cols(r, false));
    const finalValues = [TRANSFORMER_MASTER_HEADERS, ...migratedRows];

    const writeSheets = getWritableSheets(sheets);
    await withSheetsRetry(() =>
      writeSheets.spreadsheets.values.update({
        spreadsheetId: SPREADSHEET_ID,
        range: `'${sheetTitle}'!A1:P${finalValues.length}`,
        valueInputOption: 'USER_ENTERED',
        requestBody: {
          values: finalValues,
        },
      })
    );
    invalidateSheetCache(sheetTitle);
  }

  return sheetTitle;
}

/**
 * Parses a row from `Transformer_Master` (canonical A:P or fallback legacy layout) into `PowerTransformerAsset`.
 */
export function parseTransformerMasterRow(
  row: any[],
  sheetRowNumber: number,
  isCanonical = true
): PowerTransformerAsset {
  const cols = normalizeRowTo16Cols(row, isCanonical);
  return {
    id: sheetRowNumber,
    division: cols[0],
    subDivision: cols[1],
    substation: cols[2],
    transformerName: cols[3],
    make: cols[4],
    capacityRating: cols[5],
    repairer: cols[6],
    uniqueNo: cols[7],
    transformerId: cols[7],
    purchaseOrderNo: cols[8],
    totalTap: cols[9],
    normalTap: cols[10],
    maxTap: cols[11],
    currentTap: cols[12],
    status: cols[13],
    addedBy: cols[14],
    addedAt: cols[15],
  };
}

export function isAssetActive(status?: string): boolean {
  const s = (status || '').trim().toLowerCase();
  return s === 'active';
}

export interface AddTransformerInput {
  division: string;
  subDivision: string;
  substation: string;
  transformerName: string;
  make?: string;
  capacityRating: string;
  repairer?: string;
  uniqueNo?: string;
  purchaseOrderNo?: string;
  totalTap?: string;
  normalTap?: string;
  maxTap?: string;
  currentTap?: string;
  status?: string;
  addedBy?: string;
  addedAt?: string;
}

function build16ColRow(input: AddTransformerInput): string[] {
  return [
    (input.division || '').trim(),
    (input.subDivision || '').trim(),
    (input.substation || '').trim(),
    (input.transformerName || '').trim(),
    (input.make || '').trim(),
    (input.capacityRating || '').trim(),
    (input.repairer || '').trim(),
    (input.uniqueNo || '').trim(),
    (input.purchaseOrderNo || '').trim(),
    (input.totalTap || '9').trim(),
    (input.normalTap || '5').trim(),
    (input.maxTap || '9').trim(),
    (input.currentTap || '5').trim(),
    (input.status || 'Active').trim(),
    (input.addedBy || 'System').trim(),
    (input.addedAt || getFormattedIstTimestamp()).trim(),
  ];
}

/**
 * Appends a new transformer record (Cols A-P) to `Transformer_Master`.
 * Avoids duplicating an already-Active asset with the same Substation + (Name or Unique No).
 */
export async function addTransformerToMaster16(
  sheets: any,
  input: AddTransformerInput
): Promise<{ added: boolean; duplicate?: boolean; sheetTitle: string; rowValues: string[] }> {
  const sheetTitle = await getOrInitAndMigrateTransformerMaster(sheets);
  const res = await cachedValuesGet(sheets, SPREADSHEET_ID, `'${sheetTitle}'!A2:P250`);
  const rows = res.data.values || [];

  const normSub = (input.substation || '').trim().toLowerCase();
  const normName = (input.transformerName || '').trim().toLowerCase();
  const normUnique = (input.uniqueNo || '').trim().toLowerCase();

  const exists = rows.some((r: any[]) => {
    const rSub = String(r[2] ?? '').trim().toLowerCase();
    const rName = String(r[3] ?? '').trim().toLowerCase();
    const rUnique = String(r[7] ?? '').trim().toLowerCase();
    const rStatus = String(r[13] ?? 'Active');
    if (!isAssetActive(rStatus)) return false;
    if (normUnique && rUnique && rUnique === normUnique) return true;
    return rSub === normSub && rName === normName && normName !== '';
  });

  const rowValues = build16ColRow({ ...input, status: input.status || 'Active' });

  if (exists) {
    return { added: false, duplicate: true, sheetTitle, rowValues };
  }

  const writeSheets = getWritableSheets(sheets);
  await withSheetsRetry(() =>
    writeSheets.spreadsheets.values.append({
      spreadsheetId: SPREADSHEET_ID,
      range: `'${sheetTitle}'!A:P`,
      valueInputOption: 'USER_ENTERED',
      requestBody: { values: [rowValues] },
    })
  );

  invalidateSheetCache(sheetTitle);
  return { added: true, sheetTitle, rowValues };
}

export interface ReplaceTransformerInput {
  substation: string;
  oldTransformerName?: string;
  oldUniqueNo?: string;
  oldRowId?: number;
  newAsset: AddTransformerInput;
  replacedDate?: string;
}

/**
 * Marks the selected existing transformer's Status (Col N) as
 * "Replaced (by <newUniqueNo || newName> on <date>)"
 * and appends the incoming replacement transformer (Cols A-P) as Active.
 */
export async function replaceTransformerInMaster16(
  sheets: any,
  input: ReplaceTransformerInput
): Promise<{ archivedRowNumber: number | null; sheetTitle: string; newStatusLabel: string }> {
  const sheetTitle = await getOrInitAndMigrateTransformerMaster(sheets);
  const res = await cachedValuesGet(sheets, SPREADSHEET_ID, `'${sheetTitle}'!A2:P250`);
  const rows = res.data.values || [];

  const normSub = (input.substation || '').trim().toLowerCase();
  const normOldName = (input.oldTransformerName || '').trim().toLowerCase();
  const normOldUnique = (input.oldUniqueNo || '').trim().toLowerCase();

  let targetRowNumber: number | null =
    typeof input.oldRowId === 'number' && input.oldRowId >= 2 ? input.oldRowId : null;

  if (!targetRowNumber) {
    const idx = rows.findIndex((r: any[]) => {
      const rSub = String(r[2] ?? '').trim().toLowerCase();
      const rName = String(r[3] ?? '').trim().toLowerCase();
      const rUnique = String(r[7] ?? '').trim().toLowerCase();
      const rStatus = String(r[13] ?? 'Active');
      if (!isAssetActive(rStatus)) return false;
      if (normOldUnique && rUnique && rUnique === normOldUnique && rSub === normSub) return true;
      return rSub === normSub && rName === normOldName && normOldName !== '';
    });
    if (idx !== -1) {
      targetRowNumber = idx + 2;
    }
  }

  const replacementRef = (input.newAsset.uniqueNo || '').trim() || (input.newAsset.transformerName || '').trim() || 'New T/F';
  const dateLabel =
    (input.replacedDate || '').trim() ||
    new Date().toLocaleDateString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  const newStatusLabel = `Replaced (by ${replacementRef} on ${dateLabel})`;

  const writeSheets = getWritableSheets(sheets);

  if (targetRowNumber) {
    await withSheetsRetry(() =>
      writeSheets.spreadsheets.values.update({
        spreadsheetId: SPREADSHEET_ID,
        range: `'${sheetTitle}'!N${targetRowNumber}`,
        valueInputOption: 'USER_ENTERED',
        requestBody: { values: [[newStatusLabel]] },
      })
    );
  }

  const newRowValues = build16ColRow({
    ...input.newAsset,
    status: 'Active',
  });

  await withSheetsRetry(() =>
    writeSheets.spreadsheets.values.append({
      spreadsheetId: SPREADSHEET_ID,
      range: `'${sheetTitle}'!A:P`,
      valueInputOption: 'USER_ENTERED',
      requestBody: { values: [newRowValues] },
    })
  );

  invalidateSheetCache(sheetTitle);
  return { archivedRowNumber: targetRowNumber, sheetTitle, newStatusLabel };
}

export interface UpdateTapInput {
  substation: string;
  transformerName?: string;
  uniqueNo?: string;
  rowId?: number;
  newTapPosition: string;
}

/**
 * Updates Column M (`Current Tap`) for the matching active transformer row in `Transformer_Master`.
 */
export async function updateTransformerTapInMaster16(
  sheets: any,
  input: UpdateTapInput
): Promise<{ updatedRowNumber: number | null; sheetTitle: string }> {
  const sheetTitle = await getOrInitAndMigrateTransformerMaster(sheets);
  const res = await cachedValuesGet(sheets, SPREADSHEET_ID, `'${sheetTitle}'!A2:P250`);
  const rows = res.data.values || [];

  const normSub = (input.substation || '').trim().toLowerCase();
  const normName = (input.transformerName || '').trim().toLowerCase();
  const normUnique = (input.uniqueNo || '').trim().toLowerCase();

  let targetRowNumber: number | null =
    typeof input.rowId === 'number' && input.rowId >= 2 ? input.rowId : null;

  if (!targetRowNumber) {
    const idx = rows.findIndex((r: any[]) => {
      const rSub = String(r[2] ?? '').trim().toLowerCase();
      const rName = String(r[3] ?? '').trim().toLowerCase();
      const rUnique = String(r[7] ?? '').trim().toLowerCase();
      const rStatus = String(r[13] ?? 'Active');
      if (!isAssetActive(rStatus)) return false;
      if (normUnique && rUnique && rUnique === normUnique && rSub === normSub) return true;
      return rSub === normSub && rName === normName && normName !== '';
    });
    if (idx !== -1) {
      targetRowNumber = idx + 2;
    }
  }

  if (!targetRowNumber) {
    return { updatedRowNumber: null, sheetTitle };
  }

  const writeSheets = getWritableSheets(sheets);
  await withSheetsRetry(() =>
    writeSheets.spreadsheets.values.update({
      spreadsheetId: SPREADSHEET_ID,
      range: `'${sheetTitle}'!M${targetRowNumber}`,
      valueInputOption: 'USER_ENTERED',
      requestBody: { values: [[String(input.newTapPosition).trim()]] },
    })
  );

  invalidateSheetCache(sheetTitle);
  return { updatedRowNumber: targetRowNumber, sheetTitle };
}

