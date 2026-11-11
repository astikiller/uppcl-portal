/**
 * UPPCL Power Transformer Testing Proforma Excel Generator (ExcelJS)
 * Uses official template "POWER_TF_TESTING_FORMATE.xlsx" with programmatic styling fallback
 * Reproduces the exact 92-row, 11-column (A to K) layout, Times New Roman typography,
 * solid thin black box borders, center alignments, and embedded UPPCL logo in A1:A3.
 */

import ExcelJS from 'exceljs';
import { TransformerProformaData } from './transformer-proforma-types';

const THIN_BLACK_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FF000000' } },
  left: { style: 'thin', color: { argb: 'FF000000' } },
  bottom: { style: 'thin', color: { argb: 'FF000000' } },
  right: { style: 'thin', color: { argb: 'FF000000' } },
};

function colIndexToLetter(colIdx: number): string {
  let letter = '';
  let n = colIdx;
  while (n > 0) {
    const rem = (n - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    n = Math.floor((n - 1) / 26);
  }
  return letter;
}

function safeMerge(ws: ExcelJS.Worksheet, range: string) {
  try {
    const existing = ws.model.merges || [];
    if (existing.includes(range)) return;
    const [start] = range.split(':');
    if (ws.getCell(start).isMerged) return;
    ws.mergeCells(range);
  } catch {
    // Ignore if already merged under overlapping template range
  }
}

function applyBoxRangeStyle(
  ws: ExcelJS.Worksheet,
  startCol: number,
  startRow: number,
  endCol: number,
  endRow: number,
  options?: {
    bold?: boolean;
    size?: number;
    horizontal?: ExcelJS.Alignment['horizontal'];
    vertical?: ExcelJS.Alignment['vertical'];
    wrapText?: boolean;
  }
) {
  for (let r = startRow; r <= endRow; r++) {
    for (let c = startCol; c <= endCol; c++) {
      const cell = ws.getRow(r).getCell(c);
      cell.border = THIN_BLACK_BORDER;
      cell.font = {
        name: 'Times New Roman',
        size: options?.size ?? 10,
        bold: options?.bold ?? false,
        color: { argb: 'FF000000' },
      };
      cell.alignment = {
        horizontal: options?.horizontal ?? 'center',
        vertical: options?.vertical ?? 'middle',
        wrapText: options?.wrapText ?? false,
      };
    }
  }
}

async function fetchImageAsDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function exportTransformerProformaExcel(
  data: TransformerProformaData,
  filename?: string
): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'UPPCL Sub-Station Operations & Maintenance Portal';
  workbook.created = new Date();

  let loadedFromTemplate = false;
  try {
    const tplRes = await fetch('/templates/POWER_TF_TESTING_FORMATE.xlsx');
    if (tplRes.ok) {
      const buffer = await tplRes.arrayBuffer();
      await workbook.xlsx.load(buffer);
      if (workbook.worksheets.length > 0) {
        loadedFromTemplate = true;
      }
    }
  } catch (err) {
    console.warn('Could not load official Excel template, building dynamically:', err);
  }

  const ws = loadedFromTemplate
    ? workbook.worksheets[0]
    : workbook.addWorksheet('Sheet1');

  // Helper: targeted Tap Active check
  const isTapActive = (tapNo: number): boolean => {
    if (data.typeOfTest === 'NEW_TF' || data.typeOfTest === 'REPLACE_TF') return true;
    if (data.typeOfTest === 'TAP_CHANGE') {
      if (data.tapChangeOption === 'YES') {
        const oldTap = parseInt(data.oldTapPosition || '4', 10);
        const newTap = parseInt(data.newTapPosition || '5', 10);
        return tapNo === oldTap || tapNo === newTap;
      } else {
        const curTap = parseInt(data.currentRoutineTap || data.tapDetails?.currentTap || '5', 10);
        return tapNo === curTap;
      }
    }
    return true;
  };

  // Helper to set cell value & Times New Roman font cleanly
  const setCell = (
    address: string,
    value: string | number | null,
    style?: {
      bold?: boolean;
      size?: number;
      horizontal?: ExcelJS.Alignment['horizontal'];
      vertical?: ExcelJS.Alignment['vertical'];
      wrapText?: boolean;
    }
  ) => {
    const cell = ws.getCell(address);
    cell.value = value !== undefined && value !== null ? value : '';
    cell.font = {
      name: 'Times New Roman',
      size: style?.size ?? 10,
      bold: style?.bold ?? false,
      color: { argb: 'FF000000' },
    };
    if (style?.horizontal || style?.vertical || style?.wrapText !== undefined) {
      cell.alignment = {
        horizontal: style?.horizontal ?? cell.alignment?.horizontal ?? 'left',
        vertical: style?.vertical ?? cell.alignment?.vertical ?? 'middle',
        wrapText: style?.wrapText ?? cell.alignment?.wrapText ?? false,
      };
    } else if (!cell.alignment) {
      cell.alignment = { vertical: 'middle' };
    }
  };

  // =========================================================================
  // 1. HEADER & LOGO BLOCK (ROWS 1-3)
  // =========================================================================
  safeMerge(ws, 'A1:A3');
  // Clear any legacy Excel #VALUE! formula error in A1:A3
  ['A1', 'A2', 'A3'].forEach((addr) => {
    ws.getCell(addr).value = null;
  });

  // Embed UPPCL Official Logo inside A1:A3 if worksheet has no embedded images yet
  if (ws.getImages().length === 0) {
    let logoDataUrl = await fetchImageAsDataUrl('/uppcl-logo.jpg');
    let ext: 'jpeg' | 'png' = 'jpeg';
    if (!logoDataUrl) {
      logoDataUrl = await fetchImageAsDataUrl('/mvvnl-logo.png');
      ext = 'png';
    }
    if (logoDataUrl) {
      const logoId = workbook.addImage({
        base64: logoDataUrl,
        extension: ext,
      });
      ws.addImage(logoId, {
        tl: { col: 0.14, row: 0.12 },
        ext: { width: 64, height: 60 },
        editAs: 'oneCell',
      });
    }
  }

  ws.getRow(1).height = 25;
  ws.getRow(2).height = 17;
  ws.getRow(3).height = 17;

  safeMerge(ws, 'B1:K1');
  setCell('B1', 'ELECTRICAL TEST DIVISION', {
    bold: true,
    size: 18,
    horizontal: 'center',
    vertical: 'middle',
  });

  safeMerge(ws, 'B2:K2');
  setCell('B2', 'KATJU MARG, OPPOSITE CIRCUIT HOUSE', {
    bold: true,
    size: 12,
    horizontal: 'center',
    vertical: 'middle',
  });

  safeMerge(ws, 'B3:K3');
  setCell('B3', 'BAREILLY', {
    bold: true,
    size: 12,
    horizontal: 'center',
    vertical: 'middle',
  });

  // Ensure Row 4 stays blank (do NOT shift subsequent rows down!)
  ws.getRow(4).height = 10;

  // =========================================================================
  // 2. LOCATION & TESTING DATE (ROWS 5-7)
  // =========================================================================
  setCell('A5', 'NAME OF DIVISION', { bold: false, size: 10, horizontal: 'left' });
  setCell('C5', data.division || '', { bold: true, size: 10, horizontal: 'left' });
  setCell('H5', 'TESTING DATE', { bold: false, size: 10, horizontal: 'left' });
  setCell('J5', data.testingDate || '', { bold: true, size: 10, horizontal: 'left' });

  setCell('A6', 'NAME OF SUB DIVISION', { bold: false, size: 10, horizontal: 'left' });
  setCell('C6', data.subDivision || '', { bold: true, size: 10, horizontal: 'left' });

  setCell('A7', 'NAME OF SUB STATION', { bold: false, size: 10, horizontal: 'left' });
  setCell('C7', data.substation || '', { bold: true, size: 10, horizontal: 'left' });

  // =========================================================================
  // 3. POWER TRANSFORMER DETAILS (ROWS 9-14)
  // =========================================================================
  setCell('A9', 'POWER TRANSFORMER DETAILS', { bold: true, size: 11, horizontal: 'left' });

  setCell('A10', 'MAKE', { bold: false, size: 10, horizontal: 'left' });
  setCell('C10', data.make || '', { bold: false, size: 10, horizontal: 'left' });

  setCell('A11', 'REPAIRER', { bold: false, size: 10, horizontal: 'left' });
  setCell('C11', data.repairer || '', { bold: false, size: 10, horizontal: 'left' });

  setCell('A12', 'CAPACITY (MVA)', { bold: false, size: 10, horizontal: 'left' });
  setCell('C12', '5 MVA', { bold: false, size: 10, horizontal: 'left' });
  setCell('D12', data.capacity === '5 MVA' ? '✔' : '', { bold: true, size: 11, horizontal: 'center' });
  setCell('E12', '8 MVA', { bold: false, size: 10, horizontal: 'left' });
  setCell('F12', data.capacity === '8 MVA' ? '✔' : '', { bold: true, size: 11, horizontal: 'center' });
  setCell('G12', '10 MVA', { bold: false, size: 10, horizontal: 'left' });
  setCell('H12', data.capacity === '10 MVA' ? '✔' : '', { bold: true, size: 11, horizontal: 'center' });
  if (data.capacity && data.capacity !== '5 MVA' && data.capacity !== '8 MVA' && data.capacity !== '10 MVA') {
    setCell('I12', 'OTHER:', { bold: false, size: 10, horizontal: 'left' });
    setCell('J12', data.capacityOther || data.capacity, { bold: true, size: 10, horizontal: 'left' });
  }

  setCell('A13', 'UNIQUE NO', { bold: false, size: 10, horizontal: 'left' });
  setCell('C13', data.uniqueNo || '', { bold: false, size: 10, horizontal: 'left' });

  setCell('A14', 'PURCHASE ORDER NO', { bold: false, size: 10, horizontal: 'left' });
  setCell('C14', data.purchaseOrderNo || '', { bold: false, size: 10, horizontal: 'left' });

  // =========================================================================
  // 4. TAP DETAILS, SILICA GEL, TEMPERATURE, EARTHING (ROWS 16-24)
  // =========================================================================
  setCell('A16', 'TAP DETAILS', { bold: true, size: 11, horizontal: 'left' });

  setCell('A17', 'TOTAL TAP', { bold: false, size: 10, horizontal: 'left' });
  setCell('C17', data.tapDetails?.totalTap || '', { bold: false, size: 10, horizontal: 'left' });
  setCell('E17', 'NORMAL TAP', { bold: false, size: 10, horizontal: 'left' });
  setCell('G17', data.tapDetails?.normalTap || '', { bold: false, size: 10, horizontal: 'left' });

  setCell('A18', 'MAX TAP', { bold: false, size: 10, horizontal: 'left' });
  setCell('C18', data.tapDetails?.maxTap || '', { bold: false, size: 10, horizontal: 'left' });
  setCell('E18', 'CURRENT TAP', { bold: false, size: 10, horizontal: 'left' });
  setCell('G18', data.tapDetails?.currentTap || '', { bold: false, size: 10, horizontal: 'left' });

  setCell('A20', 'SILICA GEL', { bold: true, size: 11, horizontal: 'left' });
  setCell('C20', 'BLUE', { bold: false, size: 10, horizontal: 'left' });
  setCell('D20', data.silicaGel === 'BLUE' ? '✔' : '', { bold: true, size: 11, horizontal: 'center' });
  setCell('E20', 'PINK', { bold: false, size: 10, horizontal: 'left' });
  setCell('F20', data.silicaGel === 'PINK' ? '✔' : '', { bold: true, size: 11, horizontal: 'center' });
  setCell('G20', 'MIX', { bold: false, size: 10, horizontal: 'left' });
  setCell('H20', data.silicaGel === 'MIX' ? '✔' : '', { bold: true, size: 11, horizontal: 'center' });

  setCell('A21', 'TEMPRATER', { bold: true, size: 11, horizontal: 'left' });
  setCell('E21', 'WTI', { bold: false, size: 10, horizontal: 'left' });
  setCell('F21', data.temperature?.wti ? `${data.temperature.wti} °C` : '', { bold: false, size: 10, horizontal: 'left' });
  setCell('G21', 'OTI', { bold: false, size: 10, horizontal: 'left' });
  setCell('H21', data.temperature?.oti ? `${data.temperature.oti} °C` : '', { bold: false, size: 10, horizontal: 'left' });

  setCell('A23', 'EARTHING RESISTANCE', { bold: true, size: 11, horizontal: 'left' });
  setCell('A24', 'BODY RESISTANCE', { bold: false, size: 10, horizontal: 'left' });
  setCell('C24', data.earthingResistance?.bodyResistance ? `${data.earthingResistance.bodyResistance} Ω` : '', { bold: false, size: 10, horizontal: 'left' });
  setCell('E24', 'NEUTRAL RESIOSTANCE', { bold: false, size: 10, horizontal: 'left' });
  setCell('G24', data.earthingResistance?.neutralResistance ? `${data.earthingResistance.neutralResistance} Ω` : '', { bold: false, size: 10, horizontal: 'left' });

  // =========================================================================
  // 5. MEGGAR RESULT (ROWS 26-29) -> A27:H29 Box Borders + Centered
  // =========================================================================
  setCell('A26', 'MEGGAR RESULT', { bold: true, size: 11, horizontal: 'left' });

  [27, 28, 29].forEach((r) => {
    safeMerge(ws, `A${r}:B${r}`);
    safeMerge(ws, `C${r}:D${r}`);
    safeMerge(ws, `E${r}:F${r}`);
    safeMerge(ws, `G${r}:H${r}`);
    ws.getRow(r).height = 16;
  });

  applyBoxRangeStyle(ws, 1, 27, 8, 29, { horizontal: 'center', vertical: 'middle', size: 10 });

  setCell('A27', 'HT TO EARTH', { horizontal: 'center', vertical: 'middle' });
  setCell('C27', data.meggerResult?.htToEarth?.r || data.meggerResult?.htToEarth?.cd || '', { horizontal: 'center', vertical: 'middle' });
  setCell('E27', data.meggerResult?.htToEarth?.y || data.meggerResult?.htToEarth?.ef || '', { horizontal: 'center', vertical: 'middle' });
  setCell('G27', data.meggerResult?.htToEarth?.b || data.meggerResult?.htToEarth?.gh || '', { horizontal: 'center', vertical: 'middle' });

  setCell('A28', 'LT TO EARTH', { horizontal: 'center', vertical: 'middle' });
  setCell('C28', data.meggerResult?.ltToEarth?.r || data.meggerResult?.ltToEarth?.cd || '', { horizontal: 'center', vertical: 'middle' });
  setCell('E28', data.meggerResult?.ltToEarth?.y || data.meggerResult?.ltToEarth?.ef || '', { horizontal: 'center', vertical: 'middle' });
  setCell('G28', data.meggerResult?.ltToEarth?.b || data.meggerResult?.ltToEarth?.gh || '', { horizontal: 'center', vertical: 'middle' });

  setCell('A29', 'HT TO LT', { horizontal: 'center', vertical: 'middle' });
  setCell('C29', data.meggerResult?.htToLt?.r || data.meggerResult?.htToLt?.cd || '', { horizontal: 'center', vertical: 'middle' });
  setCell('E29', data.meggerResult?.htToLt?.y || data.meggerResult?.htToLt?.ef || '', { horizontal: 'center', vertical: 'middle' });
  setCell('G29', data.meggerResult?.htToLt?.b || data.meggerResult?.htToLt?.gh || '', { horizontal: 'center', vertical: 'middle' });

  // =========================================================================
  // 6. CONTINUTY TEST (ROWS 31-33) -> A32:H33 Box Borders + Centered
  // =========================================================================
  setCell('A31', 'CONTINUTY TEST', { bold: true, size: 11, horizontal: 'left' });

  [32, 33].forEach((r) => {
    safeMerge(ws, `A${r}:B${r}`);
    safeMerge(ws, `C${r}:D${r}`);
    safeMerge(ws, `E${r}:F${r}`);
    safeMerge(ws, `G${r}:H${r}`);
    ws.getRow(r).height = 16;
  });

  applyBoxRangeStyle(ws, 1, 32, 8, 33, { horizontal: 'center', vertical: 'middle', size: 10 });

  setCell('A32', 'HT', { horizontal: 'center', vertical: 'middle' });
  setCell('C32', data.continuityTest?.ht?.r || data.continuityTest?.ht?.cd || '', { horizontal: 'center', vertical: 'middle' });
  setCell('E32', data.continuityTest?.ht?.y || data.continuityTest?.ht?.ef || '', { horizontal: 'center', vertical: 'middle' });
  setCell('G32', data.continuityTest?.ht?.b || data.continuityTest?.ht?.gh || '', { horizontal: 'center', vertical: 'middle' });

  setCell('A33', 'LT', { horizontal: 'center', vertical: 'middle' });
  setCell('C33', data.continuityTest?.lt?.r || data.continuityTest?.lt?.cd || '', { horizontal: 'center', vertical: 'middle' });
  setCell('E33', data.continuityTest?.lt?.y || data.continuityTest?.lt?.ef || '', { horizontal: 'center', vertical: 'middle' });
  setCell('G33', data.continuityTest?.lt?.b || data.continuityTest?.lt?.gh || '', { horizontal: 'center', vertical: 'middle' });

  // =========================================================================
  // 7. OPEN CIRCUIT TEST (ROWS 35-46) -> A36:J46 Box Borders + Centered (NO Column K!)
  // =========================================================================
  setCell('A35', 'OPEN CIRCUIT TEST', { bold: true, size: 11, horizontal: 'left' });

  safeMerge(ws, 'A36:A37');
  safeMerge(ws, 'B36:D36');
  safeMerge(ws, 'E36:G36');
  safeMerge(ws, 'H36:J36');
  ws.getRow(36).height = 19.2;
  ws.getRow(37).height = 16;

  applyBoxRangeStyle(ws, 1, 36, 10, 46, { horizontal: 'center', vertical: 'middle', size: 10 });

  setCell('A36', 'TAP NO', { horizontal: 'center', vertical: 'middle' });
  setCell('B36', 'H T VOLTAGE', { horizontal: 'center', vertical: 'middle' });
  setCell('E36', 'L T VOLTAGE ', { horizontal: 'center', vertical: 'middle' });
  setCell('H36', 'LT PHASE NUTRAL VOLTAGE', { horizontal: 'center', vertical: 'middle' });

  // Clear Column K in rows 36..46 (no REMARKS column in Open Circuit Test)
  for (let r = 36; r <= 46; r++) {
    const kCell = ws.getRow(r).getCell(11);
    kCell.value = null;
    kCell.border = {};
  }

  const ocSubHeaders = ['R - Y', 'Y - B', 'B - R', 'R - Y', 'Y - B', 'B - R', 'R - N', 'Y - N', 'B - N'];
  ocSubHeaders.forEach((lbl, idx) => {
    setCell(`${colIndexToLetter(2 + idx)}37`, lbl, { horizontal: 'center', vertical: 'middle' });
  });

  for (let i = 0; i < 9; i++) {
    const rowIdx = 38 + i;
    const tapNo = i + 1;
    const active = isTapActive(tapNo);
    const item = data.openCircuitTest?.[i];

    setCell(`A${rowIdx}`, tapNo, { horizontal: 'center', vertical: 'middle' });
    setCell(`B${rowIdx}`, active ? (item?.htVoltage?.ry || '') : '', { horizontal: 'center', vertical: 'middle' });
    setCell(`C${rowIdx}`, active ? (item?.htVoltage?.yb || '') : '', { horizontal: 'center', vertical: 'middle' });
    setCell(`D${rowIdx}`, active ? (item?.htVoltage?.br || '') : '', { horizontal: 'center', vertical: 'middle' });
    setCell(`E${rowIdx}`, active ? (item?.ltVoltage?.ry || '') : '', { horizontal: 'center', vertical: 'middle' });
    setCell(`F${rowIdx}`, active ? (item?.ltVoltage?.yb || '') : '', { horizontal: 'center', vertical: 'middle' });
    setCell(`G${rowIdx}`, active ? (item?.ltVoltage?.br || '') : '', { horizontal: 'center', vertical: 'middle' });
    setCell(`H${rowIdx}`, active ? (item?.ltPhaseNeutralVoltage?.rn || '') : '', { horizontal: 'center', vertical: 'middle' });
    setCell(`I${rowIdx}`, active ? (item?.ltPhaseNeutralVoltage?.yn || '') : '', { horizontal: 'center', vertical: 'middle' });
    setCell(`J${rowIdx}`, active ? (item?.ltPhaseNeutralVoltage?.bn || '') : '', { horizontal: 'center', vertical: 'middle' });
  }

  // =========================================================================
  // 8. MAGNETIZATION TEST (ROWS 48-57) -> A49:J52 & A54:J57 Box Borders + Centered
  // =========================================================================
  setCell('A48', 'MAGNETIZATION TEST', { bold: true, size: 11, horizontal: 'left' });
  ws.getRow(49).height = 19.2;
  [49, 50, 51, 52].forEach((r) => {
    safeMerge(ws, `A${r}:B${r}`);
    safeMerge(ws, `F${r}:G${r}`);
  });
  applyBoxRangeStyle(ws, 1, 49, 10, 52, { horizontal: 'center', vertical: 'middle', size: 10 });

  setCell('A49', 'TAP NO - 1', { horizontal: 'center', vertical: 'middle' });
  setCell('C49', 'R - Y', { horizontal: 'center', vertical: 'middle' });
  setCell('D49', 'Y - B', { horizontal: 'center', vertical: 'middle' });
  setCell('E49', 'B - R', { horizontal: 'center', vertical: 'middle' });
  setCell('F49', 'TAP NO - NORMAL', { horizontal: 'center', vertical: 'middle' });
  setCell('H49', 'R - Y', { horizontal: 'center', vertical: 'middle' });
  setCell('I49', 'Y - B', { horizontal: 'center', vertical: 'middle' });
  setCell('J49', 'B - R', { horizontal: 'center', vertical: 'middle' });

  const mag1 = data.magnetizationTest?.tap1;
  const magNorm = data.magnetizationTest?.tapNormal;

  setCell('A50', 'R - OPEN', { horizontal: 'center', vertical: 'middle' });
  setCell('C50', mag1?.rOpen?.ry || '', { horizontal: 'center', vertical: 'middle' });
  setCell('D50', mag1?.rOpen?.yb || '', { horizontal: 'center', vertical: 'middle' });
  setCell('E50', mag1?.rOpen?.br || '', { horizontal: 'center', vertical: 'middle' });
  setCell('F50', 'R - OPEN', { horizontal: 'center', vertical: 'middle' });
  setCell('H50', magNorm?.rOpen?.ry || '', { horizontal: 'center', vertical: 'middle' });
  setCell('I50', magNorm?.rOpen?.yb || '', { horizontal: 'center', vertical: 'middle' });
  setCell('J50', magNorm?.rOpen?.br || '', { horizontal: 'center', vertical: 'middle' });

  setCell('A51', 'Y - OPEN', { horizontal: 'center', vertical: 'middle' });
  setCell('C51', mag1?.yOpen?.ry || '', { horizontal: 'center', vertical: 'middle' });
  setCell('D51', mag1?.yOpen?.yb || '', { horizontal: 'center', vertical: 'middle' });
  setCell('E51', mag1?.yOpen?.br || '', { horizontal: 'center', vertical: 'middle' });
  setCell('F51', 'Y - OPEN', { horizontal: 'center', vertical: 'middle' });
  setCell('H51', magNorm?.yOpen?.ry || '', { horizontal: 'center', vertical: 'middle' });
  setCell('I51', magNorm?.yOpen?.yb || '', { horizontal: 'center', vertical: 'middle' });
  setCell('J51', magNorm?.yOpen?.br || '', { horizontal: 'center', vertical: 'middle' });

  setCell('A52', 'B - OPEN', { horizontal: 'center', vertical: 'middle' });
  setCell('C52', mag1?.bOpen?.ry || '', { horizontal: 'center', vertical: 'middle' });
  setCell('D52', mag1?.bOpen?.yb || '', { horizontal: 'center', vertical: 'middle' });
  setCell('E52', mag1?.bOpen?.br || '', { horizontal: 'center', vertical: 'middle' });
  setCell('F52', 'B - OPEN', { horizontal: 'center', vertical: 'middle' });
  setCell('H52', magNorm?.bOpen?.ry || '', { horizontal: 'center', vertical: 'middle' });
  setCell('I52', magNorm?.bOpen?.yb || '', { horizontal: 'center', vertical: 'middle' });
  setCell('J52', magNorm?.bOpen?.br || '', { horizontal: 'center', vertical: 'middle' });

  // Second block (Row 53 header, Rows 54-57 table)
  setCell('A53', 'MAGNETIZATION TEST', { bold: true, size: 11, horizontal: 'left' });
  ws.getRow(54).height = 19.2;
  [54, 55, 56, 57].forEach((r) => {
    safeMerge(ws, `A${r}:B${r}`);
    safeMerge(ws, `F${r}:G${r}`);
  });
  applyBoxRangeStyle(ws, 1, 54, 10, 57, { horizontal: 'center', vertical: 'middle', size: 10 });

  setCell('A54', 'TAP NO - 9', { horizontal: 'center', vertical: 'middle' });
  setCell('C54', 'R - Y', { horizontal: 'center', vertical: 'middle' });
  setCell('D54', 'Y - B', { horizontal: 'center', vertical: 'middle' });
  setCell('E54', 'B - R', { horizontal: 'center', vertical: 'middle' });
  setCell('F54', 'TAP NO - CURRENT', { horizontal: 'center', vertical: 'middle' });
  setCell('H54', 'R - Y', { horizontal: 'center', vertical: 'middle' });
  setCell('I54', 'Y - B', { horizontal: 'center', vertical: 'middle' });
  setCell('J54', 'B - R', { horizontal: 'center', vertical: 'middle' });

  const mag9 = data.magnetizationTest?.tap9;
  const magCur = data.magnetizationTest?.tapCurrent;

  setCell('A55', 'R - OPEN', { horizontal: 'center', vertical: 'middle' });
  setCell('C55', mag9?.rOpen?.ry || '', { horizontal: 'center', vertical: 'middle' });
  setCell('D55', mag9?.rOpen?.yb || '', { horizontal: 'center', vertical: 'middle' });
  setCell('E55', mag9?.rOpen?.br || '', { horizontal: 'center', vertical: 'middle' });
  setCell('F55', 'R - OPEN', { horizontal: 'center', vertical: 'middle' });
  setCell('H55', magCur?.rOpen?.ry || '', { horizontal: 'center', vertical: 'middle' });
  setCell('I55', magCur?.rOpen?.yb || '', { horizontal: 'center', vertical: 'middle' });
  setCell('J55', magCur?.rOpen?.br || '', { horizontal: 'center', vertical: 'middle' });

  setCell('A56', 'Y - OPEN', { horizontal: 'center', vertical: 'middle' });
  setCell('C56', mag9?.yOpen?.ry || '', { horizontal: 'center', vertical: 'middle' });
  setCell('D56', mag9?.yOpen?.yb || '', { horizontal: 'center', vertical: 'middle' });
  setCell('E56', mag9?.yOpen?.br || '', { horizontal: 'center', vertical: 'middle' });
  setCell('F56', 'Y - OPEN', { horizontal: 'center', vertical: 'middle' });
  setCell('H56', magCur?.yOpen?.ry || '', { horizontal: 'center', vertical: 'middle' });
  setCell('I56', magCur?.yOpen?.yb || '', { horizontal: 'center', vertical: 'middle' });
  setCell('J56', magCur?.yOpen?.br || '', { horizontal: 'center', vertical: 'middle' });

  setCell('A57', 'B - OPEN', { horizontal: 'center', vertical: 'middle' });
  setCell('C57', mag9?.bOpen?.ry || '', { horizontal: 'center', vertical: 'middle' });
  setCell('D57', mag9?.bOpen?.yb || '', { horizontal: 'center', vertical: 'middle' });
  setCell('E57', mag9?.bOpen?.br || '', { horizontal: 'center', vertical: 'middle' });
  setCell('F57', 'B - OPEN', { horizontal: 'center', vertical: 'middle' });
  setCell('H57', magCur?.bOpen?.ry || '', { horizontal: 'center', vertical: 'middle' });
  setCell('I57', magCur?.bOpen?.yb || '', { horizontal: 'center', vertical: 'middle' });
  setCell('J57', magCur?.bOpen?.br || '', { horizontal: 'center', vertical: 'middle' });

  // =========================================================================
  // 9. SHORT CIRCUIT TEST (ROWS 59-70) -> A60:K70 Box Borders + Centered
  // =========================================================================
  setCell('A59', 'SHORT CIRCUIT TEST', { bold: true, size: 11, horizontal: 'left' });

  safeMerge(ws, 'A60:A61');
  safeMerge(ws, 'B60:D60');
  safeMerge(ws, 'E60:G60');
  safeMerge(ws, 'H60:K60');
  ws.getRow(60).height = 19.2;
  ws.getRow(61).height = 16;

  applyBoxRangeStyle(ws, 1, 60, 11, 70, { horizontal: 'center', vertical: 'middle', size: 10 });

  setCell('A60', 'TAP NO', { horizontal: 'center', vertical: 'middle' });
  setCell('B60', 'H T VOLTAGE', { horizontal: 'center', vertical: 'middle' });
  setCell('E60', 'H T AMP', { horizontal: 'center', vertical: 'middle' });
  setCell('H60', 'LT AMP', { horizontal: 'center', vertical: 'middle' });

  const scSubHeaders = ['R - Y', 'Y - B', 'B - R', 'R', 'Y', 'B', 'R', 'Y', 'B', 'N'];
  scSubHeaders.forEach((lbl, idx) => {
    setCell(`${colIndexToLetter(2 + idx)}61`, lbl, { horizontal: 'center', vertical: 'middle' });
  });

  for (let i = 0; i < 9; i++) {
    const rowIdx = 62 + i;
    const tapNo = i + 1;
    const active = isTapActive(tapNo);
    const item = data.shortCircuitTest?.[i];

    setCell(`A${rowIdx}`, tapNo, { horizontal: 'center', vertical: 'middle' });
    setCell(`B${rowIdx}`, active ? (item?.htVoltage?.ry || '') : '', { horizontal: 'center', vertical: 'middle' });
    setCell(`C${rowIdx}`, active ? (item?.htVoltage?.yb || '') : '', { horizontal: 'center', vertical: 'middle' });
    setCell(`D${rowIdx}`, active ? (item?.htVoltage?.br || '') : '', { horizontal: 'center', vertical: 'middle' });
    setCell(`E${rowIdx}`, active ? (item?.htAmp?.r || '') : '', { horizontal: 'center', vertical: 'middle' });
    setCell(`F${rowIdx}`, active ? (item?.htAmp?.y || '') : '', { horizontal: 'center', vertical: 'middle' });
    setCell(`G${rowIdx}`, active ? (item?.htAmp?.b || '') : '', { horizontal: 'center', vertical: 'middle' });
    setCell(`H${rowIdx}`, active ? (item?.ltAmp?.r || '') : '', { horizontal: 'center', vertical: 'middle' });
    setCell(`I${rowIdx}`, active ? (item?.ltAmp?.y || '') : '', { horizontal: 'center', vertical: 'middle' });
    setCell(`J${rowIdx}`, active ? (item?.ltAmp?.b || '') : '', { horizontal: 'center', vertical: 'middle' });
    setCell(`K${rowIdx}`, active ? (item?.ltAmp?.n || '') : '', { horizontal: 'center', vertical: 'middle' });
  }

  // =========================================================================
  // 10. PROTECTION AND AUXILARY INTERLOCKS & 33 KV BREAKER (ROWS 72-83)
  // =========================================================================
  setCell('A72', 'PROTECTION AND AUXILARY INTERLOCKS', { bold: true, size: 11, horizontal: 'left' });

  safeMerge(ws, 'A73:D73');
  safeMerge(ws, 'A74:D74');
  safeMerge(ws, 'A75:D75');
  safeMerge(ws, 'A76:F76');
  safeMerge(ws, 'A77:D77');

  for (let r = 73; r <= 77; r++) {
    ws.getRow(r).height = 16.2;
  }
  applyBoxRangeStyle(ws, 1, 73, 8, 77, { horizontal: 'left', vertical: 'middle', size: 10 });

  setCell('A73', 'BUCHHOLZ RELAY', { horizontal: 'left' });
  setCell('E73', 'TRIP', { horizontal: 'left' });
  setCell('F73', data.protectionInterlocks?.buchholz?.trip || 'OK', { horizontal: 'center', bold: true });
  setCell('G73', 'ALARM', { horizontal: 'left' });
  setCell('H73', data.protectionInterlocks?.buchholz?.alarm || 'OK', { horizontal: 'center', bold: true });

  setCell('A74', 'WTI', { horizontal: 'left' });
  setCell('E74', 'TRIP', { horizontal: 'left' });
  setCell('F74', data.protectionInterlocks?.wti?.trip || 'OK', { horizontal: 'center', bold: true });
  setCell('G74', 'ALARM', { horizontal: 'left' });
  setCell('H74', data.protectionInterlocks?.wti?.alarm || 'OK', { horizontal: 'center', bold: true });

  setCell('A75', 'OTI', { horizontal: 'left' });
  setCell('E75', 'TRIP', { horizontal: 'left' });
  setCell('F75', data.protectionInterlocks?.oti?.trip || 'OK', { horizontal: 'center', bold: true });
  setCell('G75', 'ALARM', { horizontal: 'left' });
  setCell('H75', data.protectionInterlocks?.oti?.alarm || 'OK', { horizontal: 'center', bold: true });

  setCell('A76', 'MOG', { horizontal: 'left' });
  setCell('G76', 'ALARM', { horizontal: 'left' });
  setCell('H76', data.protectionInterlocks?.mog?.alarm || 'OK', { horizontal: 'center', bold: true });

  setCell('A77', 'PRV', { horizontal: 'left' });
  setCell('E77', 'TRIP', { horizontal: 'left' });
  setCell('F77', data.protectionInterlocks?.prv?.trip || 'OK', { horizontal: 'center', bold: true });

  setCell('A78', '33 KV BREAKER', { bold: true, size: 11, horizontal: 'left' });

  safeMerge(ws, 'B79:D79');
  safeMerge(ws, 'E79:G79');
  safeMerge(ws, 'A80:D81');
  safeMerge(ws, 'A82:D83');

  for (let r = 79; r <= 83; r++) {
    ws.getRow(r).height = 16.2;
  }
  applyBoxRangeStyle(ws, 1, 79, 8, 83, { horizontal: 'center', vertical: 'middle', size: 10 });

  setCell('A79', 'CTR', { horizontal: 'left' });
  setCell('B79', data.breaker33kv?.ctr || '', { horizontal: 'center' });
  setCell('E79', 'MAX PHASE CURRENT', { horizontal: 'center' });
  setCell('H79', data.breaker33kv?.maxPhaseCurrent || '', { horizontal: 'center' });

  setCell('A80', 'PHASE OVER CURRENT', { horizontal: 'left', vertical: 'middle' });
  setCell('E80', 'I>', { horizontal: 'center' });
  setCell('F80', 't>', { horizontal: 'center' });
  setCell('G80', 'I>>', { horizontal: 'center' });
  setCell('H80', 't>>', { horizontal: 'center' });

  setCell('E81', data.breaker33kv?.phaseOverCurrent?.i_gt || '', { horizontal: 'center' });
  setCell('F81', data.breaker33kv?.phaseOverCurrent?.t_gt || '', { horizontal: 'center' });
  setCell('G81', data.breaker33kv?.phaseOverCurrent?.i_gtgt || '', { horizontal: 'center' });
  setCell('H81', data.breaker33kv?.phaseOverCurrent?.t_gtgt || '', { horizontal: 'center' });

  setCell('A82', 'EARTH FAULT CURRENT', { horizontal: 'left', vertical: 'middle' });
  setCell('E82', 'Io>', { horizontal: 'center' });
  setCell('F82', 'to>', { horizontal: 'center' });
  setCell('G82', 'Io>>', { horizontal: 'center' });
  setCell('H82', 'to>>', { horizontal: 'center' });

  setCell('E83', data.breaker33kv?.earthFaultCurrent?.io_gt || '', { horizontal: 'center' });
  setCell('F83', data.breaker33kv?.earthFaultCurrent?.to_gt || '', { horizontal: 'center' });
  setCell('G83', data.breaker33kv?.earthFaultCurrent?.io_gtgt || '', { horizontal: 'center' });
  setCell('H83', data.breaker33kv?.earthFaultCurrent?.to_gtgt || '', { horizontal: 'center' });

  // =========================================================================
  // 11. REMARKS & SIGNATORIES (ROWS 85-92)
  // =========================================================================
  setCell('A85', 'REMARK', { bold: true, size: 11, horizontal: 'left' });

  let remarkStr = data.remark || '';
  if (data.typeOfTest === 'REPLACE_TF' && data.oldTransformer) {
    const old = data.oldTransformer;
    const replaceNote = `Replaced Old T/F: Make [${old.make || '—'}], Cap [${old.capacity || '—'}], Unique No [${old.uniqueNo || '—'}], PO [${old.purchaseOrderNo || '—'}], Last Tap [${old.currentTap || '—'}]`;
    remarkStr = remarkStr ? `${remarkStr} | ${replaceNote}` : replaceNote;
  }

  safeMerge(ws, 'A86:K86');
  ws.getRow(86).height = 75;
  applyBoxRangeStyle(ws, 1, 86, 11, 86, { horizontal: 'center', vertical: 'middle', wrapText: true, size: 10 });
  setCell('A86', remarkStr, { horizontal: 'center', vertical: 'middle', wrapText: true, size: 10 });

  // Signatory officer names (Row 88) & designations (Row 89) matching exact template cells (C, E, G, I, K)
  setCell('C88', data.signatories?.ssoOnDuty || '', { horizontal: 'center', size: 10 });
  setCell('E88', data.signatories?.jeD || '', { horizontal: 'center', size: 10 });
  setCell('G88', data.signatories?.sdo || '', { horizontal: 'center', size: 10 });
  setCell('I88', data.signatories?.jeM || '', { horizontal: 'center', size: 10 });
  setCell('K88', data.signatories?.aeM || '', { horizontal: 'center', size: 10 });

  setCell('C89', 'SSO ON DUTY', { bold: true, horizontal: 'center', size: 10 });
  setCell('E89', 'JE (D)', { bold: true, horizontal: 'center', size: 10 });
  setCell('G89', 'SDO', { bold: true, horizontal: 'center', size: 10 });
  setCell('I89', 'JE (M)', { bold: true, horizontal: 'center', size: 10 });
  setCell('K89', ' AE (M)', { bold: true, horizontal: 'center', size: 10 });

  // Senior signatory names (Row 91) & designations (Row 92) matching exact template cells (E, J)
  setCell('E91', data.signatories?.eeD || '', { horizontal: 'center', size: 10 });
  setCell('J91', data.signatories?.eeT || '', { horizontal: 'center', size: 10 });

  setCell('E92', 'EE (D)', { bold: true, horizontal: 'center', size: 10 });
  setCell('J92', 'EE (T)', { bold: true, horizontal: 'center', size: 10 });

  // =========================================================================
  // 12. ENFORCE GLOBAL FONT, COLUMN WIDTHS & PRINT PAGE SETUP
  // =========================================================================
  // Sweep rows 1..92 cols A..K to ensure every single cell uses Times New Roman
  for (let r = 1; r <= 92; r++) {
    for (let c = 1; c <= 11; c++) {
      const cell = ws.getRow(r).getCell(c);
      if (cell.font) {
        cell.font = { ...cell.font, name: 'Times New Roman' };
      } else {
        cell.font = { name: 'Times New Roman', size: 10 };
      }
    }
  }

  // Ensure crisp readable column widths matching A4 Proforma spacing
  const colWidths = [12.5, 10.5, 10.5, 10.5, 10.5, 10.5, 10.5, 10.5, 10.5, 10.5, 10.5];
  colWidths.forEach((w, idx) => {
    ws.getColumn(idx + 1).width = w;
  });

  ws.pageSetup = {
    ...ws.pageSetup,
    orientation: 'portrait',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    margins: {
      left: 0.5,
      right: 0.5,
      top: 0.4,
      bottom: 0.3,
      header: 0.25,
      footer: 0.2,
    },
  };

  // Write ExcelJS buffer and trigger download in browser
  const outBuffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([outBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const defaultFilename = `POWER_TF_TESTING_${(data.substation || 'SUBSTATION').replace(/[^a-zA-Z0-9]/g, '_')}_${(data.testingDate || '').replace(/[^a-zA-Z0-9]/g, '-')}.xlsx`;
  a.href = url;
  a.download = filename && filename.endsWith('.xlsx') ? filename : `${filename || defaultFilename.replace(/\.xlsx$/i, '')}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
