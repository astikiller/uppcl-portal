import { NextResponse } from 'next/server';
import {
  getGoogleSheets,
  SPREADSHEET_ID,
  getIndianDateTime,
  getCachedSpreadsheetMeta,
  cachedValuesGet,
  withSheetsRetry,
  invalidateSheetCache,
} from '@/lib/sheets';
import { PLACEHOLDER_TRANSFORMER_TEST_COLUMNS } from '@/lib/transformer-testing-types';
import {
  canFillTransformerTesting,
  canFillTransformerProforma,
  normalizeRoleAndAuthority,
  canRemarkOnEntry,
} from '@/lib/rbac';
import { TransformerProformaData } from '@/lib/transformer-proforma-types';
import {
  addTransformerToMaster16,
  formatAddedByLabel,
  getFormattedIstTimestamp,
  replaceTransformerInMaster16,
  resolveCapacityValue,
  updateTransformerTapInMaster16,
} from '@/lib/transformer-master';

const DEFAULT_TESTING_HEADERS = [
  'Date',
  'Time',
  'Officer Name',
  'Role',
  'Authority',
  'Division',
  'Sub-Division',
  'Substation',
  'Name of Power Transformer',
  'Testing Type',
  'HV-LV (MΩ)',
  'HV-E (MΩ)',
  'LV-E (MΩ)',
  'Polarization Index',
  'Oil BDV (kV)',
  'Moisture (PPM)',
  'Winding Resistance (Ω)',
  'Protection Status',
  'Action Taken / Remarks',
  'Supervisory Remarks',
  'Proforma Data JSON',
];

async function getOrInitTestingSheet(sheets: any, checkHeaders = false) {
  const meta = await getCachedSpreadsheetMeta(sheets, SPREADSHEET_ID);
  const allSheets = meta.data.sheets || [];

  let testingSheet = allSheets.find((s: any) =>
    (s.properties?.title || '').toLowerCase().includes('transformer') &&
    (s.properties?.title || '').toLowerCase().includes('test')
  );

  let sheetTitle = testingSheet?.properties?.title;

  if (!testingSheet) {
    sheetTitle = 'POWER TRANSFORMER TESTING SHEET';
    await withSheetsRetry(() =>
      sheets.spreadsheets.batchUpdate({
        spreadsheetId: SPREADSHEET_ID,
        requestBody: {
          requests: [
            {
              addSheet: {
                properties: {
                  title: sheetTitle,
                  gridProperties: { rowCount: 500, columnCount: 25 },
                },
              },
            },
          ],
        },
      })
    );

    await withSheetsRetry(() =>
      sheets.spreadsheets.values.update({
        spreadsheetId: SPREADSHEET_ID,
        range: `'${sheetTitle}'!A1`,
        valueInputOption: 'USER_ENTERED',
        requestBody: { values: [DEFAULT_TESTING_HEADERS] },
      })
    );

    invalidateSheetCache(sheetTitle, SPREADSHEET_ID, true);
  } else if (checkHeaders) {
    // Check if column U (Proforma Data JSON) header exists; if not, add it
    try {
      const headerRes = await cachedValuesGet(sheets, SPREADSHEET_ID, `'${sheetTitle}'!A1:U1`);
      const headerValues = headerRes.data.values?.[0] || [];
      if (headerValues.length < 21) {
        await withSheetsRetry(() =>
          sheets.spreadsheets.values.update({
            spreadsheetId: SPREADSHEET_ID,
            range: `'${sheetTitle}'!U1`,
            valueInputOption: 'USER_ENTERED',
            requestBody: { values: [['Proforma Data JSON']] },
          })
        );
        invalidateSheetCache(sheetTitle);
      }
    } catch {}
  }

  return sheetTitle || 'POWER TRANSFORMER TESTING SHEET';
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const substation = searchParams.get('substation');

    const sheets = getGoogleSheets(true);
    const sheetTitle = await getOrInitTestingSheet(sheets, false);

    const res = await cachedValuesGet(sheets, SPREADSHEET_ID, `'${sheetTitle}'!A1:U500`);

    const rows = res.data.values || [];
    const rawRecords =
      rows.length <= 1
        ? []
        : rows.slice(1).map((row: any[], idx: number) => {
            let proformaData: TransformerProformaData | null = null;
            if (row[20]) {
              try {
                proformaData = JSON.parse(row[20]);
              } catch {}
            }

            const normalizedIdentity = normalizeRoleAndAuthority(
              row[3] || '',
              row[4] || '',
              row[2] || ''
            );

            return {
              rowIndex: idx + 2,
              id: idx + 1,
              date: row[0] || '',
              time: row[1] || '',
              officerName: row[2] || '',
              role: normalizedIdentity.role,
              authority: normalizedIdentity.authority,
              division: row[5] || '',
              subDivision: row[6] || '',
              substation: row[7] || '',
              transformerName: row[8] || '',
              testingType: row[9] || '',
              hvLvMegger: row[10] || '',
              hvEMegger: row[11] || '',
              lvEMegger: row[12] || '',
              polarizationIndex: row[13] || '',
              oilBdv: row[14] || '',
              moisturePpm: row[15] || '',
              windingResistance: row[16] || '',
              protectionStatus: row[17] || '',
              remarks: row[18] || '',
              supervisoryRemarks: row[19] || '',
              proformaData,
            };
          });

    const records = rawRecords.filter((r: any) => {
      if (!substation) return true;
      return (r.substation || '').toLowerCase().includes(substation.toLowerCase());
    });

    return NextResponse.json({
      success: true,
      status: 'ready',
      schemaColumns: PLACEHOLDER_TRANSFORMER_TEST_COLUMNS,
      records,
    });
  } catch (err: any) {
    console.error('Failed to get transformer testing records:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const rawRole = (body.userRole || body.role || '').toString().trim();
    const rawAuth = (body.authority || '').toString().trim();
    const { role, authority } = normalizeRoleAndAuthority(rawRole, rawAuth);

    if (authority === 'DISTRIBUTION') {
      return NextResponse.json(
        {
          success: false,
          error: `Access Denied: Distribution Authority (${role}) is strictly prohibited from submitting Power Transformer Testing Proforma entries. This module is reserved solely for Test Authority officers.`,
        },
        { status: 403 }
      );
    }

    const isProforma = !!body.proformaData;
    const isAuthorized = isProforma
      ? canFillTransformerProforma(role, authority)
      : canFillTransformerTesting(role);

    if (!isAuthorized) {
      return NextResponse.json(
        {
          success: false,
          error: `Access Denied: Role "${role}" (${authority} Authority) is not authorized for ${
            isProforma ? 'Power Transformer Testing Proforma' : 'Transformer Testing'
          }.`,
        },
        { status: 403 }
      );
    }

    const sheets = getGoogleSheets(false);
    const sheetTitle = await getOrInitTestingSheet(sheets, true);
    const { dateStr, timeStr } = getIndianDateTime();

    let rowValues: any[] = [];
    let proformaToSync: TransformerProformaData | null = null;

    if (isProforma) {
      const pData: TransformerProformaData = {
        ...body.proformaData,
        submittedBy: body.userName || body.officerName || 'Testing Officer',
        submittedRole: role,
        submittedAuthority: authority,
        createdAt: `${dateStr} ${timeStr}`,
      };
      proformaToSync = pData;

      let testTypeLabel = `Proforma Test (${pData.capacity || '5 MVA'})`;
      if (pData.typeOfTest === 'NEW_TF') {
        testTypeLabel = `New T/F Commissioning (${pData.capacity || '5 MVA'})`;
      } else if (pData.typeOfTest === 'REPLACE_TF') {
        testTypeLabel = `T/F Replacement (${pData.oldTransformer?.transformerName || 'Old'} -> ${pData.transformerName})`;
      } else if (pData.typeOfTest === 'TAP_CHANGE') {
        testTypeLabel = pData.tapChangeOption === 'YES'
          ? `Tap Change (Tap ${pData.oldTapPosition || ''} -> ${pData.newTapPosition || ''})`
          : `Routine Test (Tap ${pData.currentRoutineTap || pData.tapDetails?.currentTap || '5'})`;
      }

      rowValues = [
        pData.testingDate || dateStr,
        body.time || timeStr,
        body.officerName || body.userName || 'Testing Officer',
        role,
        authority,
        pData.division || '',
        pData.subDivision || '',
        pData.substation || '',
        pData.transformerName || '',
        testTypeLabel,
        pData.meggerResult?.htToLt?.r || pData.meggerResult?.htToLt?.cd || '',
        pData.meggerResult?.htToEarth?.r || pData.meggerResult?.htToEarth?.cd || '',
        pData.meggerResult?.ltToEarth?.r || pData.meggerResult?.ltToEarth?.cd || '',
        pData.silicaGel || '',
        pData.temperature ? `WTI: ${pData.temperature.wti}°C, OTI: ${pData.temperature.oti}°C` : '',
        pData.earthingResistance ? `Body: ${pData.earthingResistance.bodyResistance}Ω, Neutral: ${pData.earthingResistance.neutralResistance}Ω` : '',
        pData.breaker33kv?.ctr || '',
        pData.protectionInterlocks?.buchholz?.trip || 'OK',
        pData.remark || '',
        '', // Supervisory remarks initially blank
        JSON.stringify(pData),
      ];
    } else {
      rowValues = [
        body.date || dateStr,
        body.time || timeStr,
        body.officerName || body.userName || 'Testing Officer',
        role,
        authority,
        body.division || '',
        body.subDivision || '',
        body.substation || '',
        body.transformerName || '',
        body.testingType || 'Routine Diagnostic Testing',
        body.hvLvMegger || '',
        body.hvEMegger || '',
        body.lvEMegger || '',
        body.polarizationIndex || '',
        body.oilBdv || '',
        body.moisturePpm || '',
        body.windingResistance || '',
        body.protectionStatus || 'Normal',
        body.actionTaken || body.remarks || '',
        '', // Supervisory remarks initially blank
        '', // No proforma JSON
      ];
    }

    await withSheetsRetry(() =>
      sheets.spreadsheets.values.append({
        spreadsheetId: SPREADSHEET_ID,
        range: `'${sheetTitle}'!A:U`,
        valueInputOption: 'USER_ENTERED',
        requestBody: { values: [rowValues] },
      })
    );

    invalidateSheetCache(sheetTitle);

    // Auto-sync Transformer Master Data based on Type of Test
    if (isProforma && proformaToSync) {
      await syncMasterDataForProforma(sheets, proformaToSync);
    }

    return NextResponse.json({
      success: true,
      message: isProforma
        ? `Power Transformer Testing Proforma for ${body.proformaData?.transformerName || 'Transformer'} saved to "${sheetTitle}" successfully!`
        : `Power Transformer Testing record appended to "${sheetTitle}" successfully!`,
      transformerName: isProforma ? body.proformaData?.transformerName : body.transformerName,
      substation: isProforma ? body.proformaData?.substation : body.substation,
    });
  } catch (err: any) {
    console.error('Failed to post transformer testing record:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const { rowIndex, entryAuthority, remark, userRole, userAuthority, userName } = body;

    if (!rowIndex || !remark) {
      return NextResponse.json({ success: false, error: 'Row index and remark are required.' }, { status: 400 });
    }

    const { role: uRole, authority: uAuth } = normalizeRoleAndAuthority(userRole, userAuthority);
    const { authority: targetAuth } = normalizeRoleAndAuthority('', entryAuthority);

    if (uAuth === 'DISTRIBUTION') {
      return NextResponse.json(
        {
          success: false,
          error: `Access Denied: Distribution Authority (${uRole}) is strictly prohibited from adding remarks to Power Transformer Testing records.`,
        },
        { status: 403 }
      );
    }

    if (!canRemarkOnEntry(uRole, uAuth, targetAuth)) {
      return NextResponse.json(
        {
          success: false,
          error: `Cross-Authority Violation: ${uAuth} Authority officers cannot remark on ${targetAuth} Authority records.`,
        },
        { status: 403 }
      );
    }

    const sheets = getGoogleSheets(false);
    const sheetTitle = await getOrInitTestingSheet(sheets, true);
    const { dateStr, timeStr } = getIndianDateTime();

    const remarkCellRange = `'${sheetTitle}'!T${rowIndex}`;
    let existingRemark = '';

    try {
      const currentRes = await withSheetsRetry(() =>
        sheets.spreadsheets.values.get({
          spreadsheetId: SPREADSHEET_ID,
          range: remarkCellRange,
        })
      );
      existingRemark = (currentRes.data.values?.[0]?.[0] || '').toString().trim();
    } catch {}

    const formattedStamp = `[${dateStr} ${timeStr} - ${userName || 'Officer'} (${uRole}, ${uAuth})]: ${remark.trim()}`;
    const updatedRemark = existingRemark ? `${existingRemark}\n${formattedStamp}` : formattedStamp;

    await withSheetsRetry(() =>
      sheets.spreadsheets.values.update({
        spreadsheetId: SPREADSHEET_ID,
        range: remarkCellRange,
        valueInputOption: 'USER_ENTERED',
        requestBody: { values: [[updatedRemark]] },
      })
    );

    // If there is proforma JSON in U, update its supervisoryRemarks field as well
    try {
      const jsonRes = await withSheetsRetry(() =>
        sheets.spreadsheets.values.get({
          spreadsheetId: SPREADSHEET_ID,
          range: `'${sheetTitle}'!U${rowIndex}`,
        })
      );
      const rawJson = jsonRes.data.values?.[0]?.[0];
      if (rawJson) {
        const parsed = JSON.parse(rawJson);
        parsed.supervisoryRemarks = updatedRemark;
        await withSheetsRetry(() =>
          sheets.spreadsheets.values.update({
            spreadsheetId: SPREADSHEET_ID,
            range: `'${sheetTitle}'!U${rowIndex}`,
            valueInputOption: 'USER_ENTERED',
            requestBody: { values: [[JSON.stringify(parsed)]] },
          })
        );
      }
    } catch {}

    invalidateSheetCache(sheetTitle);

    return NextResponse.json({
      success: true,
      message: 'Supervisory remark logged successfully on testing sheet.',
      updatedRemark,
    });
  } catch (err: any) {
    console.error('Failed to update transformer testing remark:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

function formatProformaDateForStatus(dateVal?: string): string {
  const raw = (dateVal || '').trim();
  const isoMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }
  if (raw) return raw;
  return new Date().toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

async function syncMasterDataForProforma(sheets: any, pData: TransformerProformaData) {
  try {
    const addedBy = formatAddedByLabel(
      pData.submittedBy,
      pData.submittedRole,
      pData.submittedAuthority
    );
    const addedAt = getFormattedIstTimestamp();
    const resolvedCapacity = resolveCapacityValue(pData.capacity, pData.capacityOther) || '5 MVA';

    const assetPayload = {
      division: pData.division || '',
      subDivision: pData.subDivision || '',
      substation: pData.substation || '',
      transformerName: pData.transformerName || '',
      make: pData.make || '',
      capacityRating: resolvedCapacity,
      repairer: pData.repairer || '',
      uniqueNo: pData.uniqueNo || `PTR-${Date.now().toString().slice(-4)}`,
      purchaseOrderNo: pData.purchaseOrderNo || '',
      totalTap: pData.tapDetails?.totalTap || '9',
      normalTap: pData.tapDetails?.normalTap || '5',
      maxTap: pData.tapDetails?.maxTap || '9',
      currentTap: pData.tapDetails?.currentTap || '5',
      status: 'Active',
      addedBy,
      addedAt,
    };

    if (pData.typeOfTest === 'NEW_TF') {
      await addTransformerToMaster16(sheets, assetPayload);
    } else if (pData.typeOfTest === 'REPLACE_TF') {
      await replaceTransformerInMaster16(sheets, {
        substation: pData.substation || '',
        oldTransformerName: pData.oldTransformer?.transformerName || '',
        oldUniqueNo: pData.oldTransformer?.uniqueNo || '',
        replacedDate: formatProformaDateForStatus(pData.testingDate),
        newAsset: assetPayload,
      });
    } else if (
      pData.typeOfTest === 'TAP_CHANGE' &&
      pData.tapChangeOption === 'YES' &&
      pData.newTapPosition
    ) {
      await updateTransformerTapInMaster16(sheets, {
        substation: pData.substation || '',
        transformerName: pData.transformerName || '',
        uniqueNo: pData.uniqueNo || '',
        newTapPosition: pData.newTapPosition,
      });
    }
  } catch (err) {
    console.warn('Non-blocking master data sync error:', err);
  }
}
