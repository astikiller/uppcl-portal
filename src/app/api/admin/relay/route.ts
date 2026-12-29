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
import {
  canFillRelaySetting,
  canAccessSirRelay,
  canRemarkOnEntry,
  normalizeRoleAndAuthority,
  Authority,
  Role,
} from '@/lib/rbac';

const DEFAULT_RELAY_HEADERS = [
  'Date',
  'Time',
  'Officer Name',
  'Role',
  'Authority',
  'Division',
  'Sub-Division',
  'Substation',
  'Incoming Feeder',
  'Outgoing Feeder',
  'Meter Number',
  'Meter Make',
  'Vr',
  'Vy',
  'Vb',
  'Ir',
  'Iy',
  'Ib',
  'TG2 SIR',
  'CTR',
  'I>',
  't>',
  'I>>',
  't>>',
  'Io>',
  'to>',
  'Io>>',
  'to>>',
  'Relay Remark',
  'Admin SIR',
  'Supervisory Remarks',
];

async function getOrInitRelaySheet(sheets: any) {
  const meta = await getCachedSpreadsheetMeta(sheets, SPREADSHEET_ID);
  const allSheets = meta.data.sheets || [];

  // Prefer the clean canonical 'RELAY PROTECTION SHEET', fallback to any variant
  let relaySheet =
    allSheets.find((s: any) => s.properties?.title === 'RELAY PROTECTION SHEET') ||
    allSheets.find(
      (s: any) =>
        s.properties?.title?.toLowerCase().includes('relay') &&
        s.properties?.title?.toLowerCase().includes('protect')
    ) ||
    allSheets.find((s: any) => s.properties?.title?.toLowerCase().includes('realy'));

  let sheetTitle = relaySheet?.properties?.title;

  if (!relaySheet) {
    sheetTitle = 'Relay protection';
    const sheetId = Math.floor(Math.random() * 10000000) + 1;
    await withSheetsRetry(() =>
      sheets.spreadsheets.batchUpdate({
        spreadsheetId: SPREADSHEET_ID,
        requestBody: {
          requests: [
            {
              addSheet: {
                properties: {
                  sheetId,
                  title: sheetTitle,
                  gridProperties: { rowCount: 500, columnCount: 35 },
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
        range: `'${sheetTitle}'!A1:AE1`,
        valueInputOption: 'USER_ENTERED',
        requestBody: { values: [DEFAULT_RELAY_HEADERS] },
      })
    );

    invalidateSheetCache(sheetTitle, SPREADSHEET_ID, true);
  }

  return sheetTitle || 'Relay protection';
}

/**
 * GET: Fetch relay protection records for review, remarking, and audit
 */
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const substation = searchParams.get('substation');
    const incoming = searchParams.get('incoming');

    const sheets = getGoogleSheets(true);
    const sheetTitle = await getOrInitRelaySheet(sheets);

    const res = await cachedValuesGet(sheets, SPREADSHEET_ID, `'${sheetTitle}'!A1:AE500`);

    const rows = res.data.values || [];
    if (rows.length <= 1) {
      return NextResponse.json({ success: true, records: [] });
    }

    const headers = (rows[0] || []).map((h: any) => (h || '').toString().trim().toLowerCase());
    const headersCompact = headers.map((h: string) => h.replace(/\s+/g, ''));
    const findCol = (name: string) => headers.findIndex((h: string) => h.includes(name.toLowerCase()));
    const findExactCompact = (token: string) => headersCompact.findIndex((h: string) => h === token);

    const dateCol = findCol('date');
    const timeCol = findCol('time');
    const officerCol = headers.findIndex((h: string) => h.includes('officer') || h.includes('admin') || h.includes('user'));
    const roleCol = headers.findIndex((h: string) => h === 'role');
    const authCol = headers.findIndex((h: string) => h === 'authority');
    const divCol = headers.findIndex((h: string) => h.includes('division') && !h.includes('sub'));
    const subDivCol = headers.findIndex((h: string) => h.includes('sub-division') || h.includes('sub division'));
    const subCol = headers.findIndex((h: string) => h.includes('substation') || h.includes('sub-station'));
    const incCol = findCol('incoming');
    const outCol = findCol('outgoing');
    const meterCol = findCol('meter');
    const vrCol = headers.findIndex((h: string) => h === 'vr');
    const vyCol = headers.findIndex((h: string) => h === 'vy');
    const vbCol = headers.findIndex((h: string) => h === 'vb');
    const irCol = headers.findIndex((h: string) => h === 'ir');
    const iyCol = headers.findIndex((h: string) => h === 'iy');
    const ibCol = headers.findIndex((h: string) => h === 'ib');
    const ctrCol = findExactCompact('ctr');
    const iCol = findExactCompact('i>');
    const tCol = findExactCompact('t>');
    const iHighCol = findExactCompact('i>>');
    const tHighCol = findExactCompact('t>>');
    const ioCol = findExactCompact('io>');
    const toCol = findExactCompact('to>');
    const ioHighCol = findExactCompact('io>>');
    const toHighCol = findExactCompact('to>>');
    const isCompactQyLayout = headers.length > 0 && headers.length <= 28;
    const tg2SirCol = headers.findIndex((h: string) => h.includes('tg2 sir') || h.includes('tg2_sir') || (h.includes('tg2') && h.includes('sir')));
    const relayRemarkCol = headers.findIndex((h: string) => h.includes('relay remark') || (h.includes('remark') && !h.includes('supervisory')));
    const officerSirCol = headers.findIndex((h: string) => h.includes('admin sir') || h.includes('officer sir') || (h.includes('sir') && !h.includes('tg2')));
    const remarksCol = headers.findIndex((h: string) => h.includes('supervisory') || h.includes('review'));

    const records = [];

    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row || row.length === 0) continue;

      const rowSub = (row[subCol >= 0 ? subCol : 7] || '').toString().trim();
      const rowInc = (row[incCol >= 0 ? incCol : 8] || '').toString().trim();

      if (substation && !rowSub.toLowerCase().includes(substation.toLowerCase())) continue;
      if (incoming && rowInc.toLowerCase() !== incoming.toLowerCase()) continue;

      const rawRole = (row[roleCol >= 0 ? roleCol : 3] || '').toString().trim();
      const rawAuth = (row[authCol >= 0 ? authCol : 4] || '').toString().trim();
      const { role, authority } = normalizeRoleAndAuthority(rawRole, rawAuth);

      records.push({
        rowIndex: i + 1, // 1-based sheet row index for remark updates
        id: i,
        date: row[dateCol >= 0 ? dateCol : 0] || '',
        time: row[timeCol >= 0 ? timeCol : 1] || '',
        officerName: row[officerCol >= 0 ? officerCol : 2] || 'Officer',
        role,
        authority,
        division: row[divCol >= 0 ? divCol : 5] || '',
        subDivision: row[subDivCol >= 0 ? subDivCol : 6] || '',
        substation: rowSub,
        incomingFeeder: rowInc,
        outgoingFeeder: row[outCol >= 0 ? outCol : 9] || '',
        meterNumber: row[meterCol >= 0 ? meterCol : 10] || '',
        vr: row[vrCol >= 0 ? vrCol : 12] || '',
        vy: row[vyCol >= 0 ? vyCol : 13] || '',
        vb: row[vbCol >= 0 ? vbCol : 14] || '',
        ir: row[irCol >= 0 ? irCol : 15] || '',
        iy: row[iyCol >= 0 ? iyCol : 16] || '',
        ib: row[ibCol >= 0 ? ibCol : 17] || '',
        tg2Sir: row[tg2SirCol >= 0 ? tg2SirCol : 18] || '',
        ctr: row[ctrCol >= 0 ? ctrCol : isCompactQyLayout ? 16 : 19] || '',
        i_pickup: row[iCol >= 0 ? iCol : isCompactQyLayout ? 17 : 20] || '',
        t_delay: row[tCol >= 0 ? tCol : isCompactQyLayout ? 18 : 21] || '',
        i_highset: row[iHighCol >= 0 ? iHighCol : isCompactQyLayout ? 19 : 22] || '',
        t_highset: row[tHighCol >= 0 ? tHighCol : isCompactQyLayout ? 20 : 23] || '',
        io_pickup: row[ioCol >= 0 ? ioCol : isCompactQyLayout ? 21 : 24] || '',
        to_delay: row[toCol >= 0 ? toCol : isCompactQyLayout ? 22 : 25] || '',
        io_highset: row[ioHighCol >= 0 ? ioHighCol : isCompactQyLayout ? 23 : 26] || '',
        to_highset: row[toHighCol >= 0 ? toHighCol : isCompactQyLayout ? 24 : 27] || '',
        relayRemark: row[relayRemarkCol >= 0 ? relayRemarkCol : 28] || '',
        officerSir: row[officerSirCol >= 0 ? officerSirCol : 29] || '',
        supervisoryRemarks: row[remarksCol >= 0 ? remarksCol : 30] || '',
      });
    }

    return NextResponse.json({ success: true, records });
  } catch (err: any) {
    console.error('Failed to get relay records:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

/**
 * POST: Submit Decoupled Relay Protection or Standalone "SIR Relay"
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const isSirRelay = body.isSirRelay === true || body.type === 'sir_relay';

    const rawRole = (body.userRole || body.role || '').toString().trim();
    const rawAuth = (body.authority || '').toString().trim();
    const { role, authority } = normalizeRoleAndAuthority(rawRole, rawAuth);

    // Permission Enforcement
    if (authority === 'DISTRIBUTION') {
      return NextResponse.json(
        {
          success: false,
          error: `Access Denied: Distribution Authority (${role}) is strictly prohibited from submitting Relay Protection or "SIR Relay" entries. This module is designated solely for Test Authority officers.`,
        },
        { status: 403 }
      );
    }

    if (isSirRelay) {
      if (!canAccessSirRelay(role, authority)) {
        return NextResponse.json(
          {
            success: false,
            error: `Access Denied: Role "${role}" is not authorized for "SIR Relay" direct entry. (Allowed: Test Authority officers JE Test, AE Test, EE Test, and Admin).`,
          },
          { status: 403 }
        );
      }
    } else {
      if (!canFillRelaySetting(role, authority)) {
        return NextResponse.json(
          {
            success: false,
            error: `Access Denied: Role "${role}" is not authorized to submit Relay Setting Breaker forms. (Allowed: Test Authority roles and Admin).`,
          },
          { status: 403 }
        );
      }
    }

    const sheets = getGoogleSheets();
    const sheetTitle = await getOrInitRelaySheet(sheets);
    const { dateStr: currentDateStr, timeStr: currentTimeStr } = getIndianDateTime();

    // Fetch header row to match dynamic columns (cached)
    const headerRes = await cachedValuesGet(sheets, SPREADSHEET_ID, `'${sheetTitle}'!1:1`);
    const headers: string[] = headerRes.data.values?.[0] || DEFAULT_RELAY_HEADERS;

    // For "SIR Relay", V/I fields are explicitly left blank
    const vrVal = isSirRelay ? '' : body.vr || '';
    const vyVal = isSirRelay ? '' : body.vy || '';
    const vbVal = isSirRelay ? '' : body.vb || '';
    const irVal = isSirRelay ? '' : body.ir || '';
    const iyVal = isSirRelay ? '' : body.iy || '';
    const ibVal = isSirRelay ? '' : body.ib || '';
    const tg2SirVal = isSirRelay ? '' : body.tg2Sir || '';

    const officerName = body.officerName || body.adminName || body.username || 'Officer';

    const rowValues = headers.map((header) => {
      const h = (header || '').toString().trim().toLowerCase();
      if (h === 'date') return body.date || currentDateStr;
      if (h === 'time') return body.time || currentTimeStr;
      if (h.includes('officer') || h.includes('admin name') || h.includes('user')) return officerName;
      if (h === 'role') return role;
      if (h === 'authority') return authority;
      if (h.includes('clerk')) return isSirRelay ? '' : body.clerkName || '';
      if (h.includes('division') && !h.includes('sub')) return body.division || '';
      if (h.includes('sub-division') || h.includes('sub division')) return body.subDivision || '';
      if (h.includes('substation') || h.includes('sub-station')) return body.substation || '';
      if (h.includes('incoming')) return body.incomingFeeder || '';
      if (h.includes('outgoing')) return body.outgoingFeeder || '';
      if (h === 'vr' || h === 'v_r' || h === 'v (r)' || h === 'v(r)' || h === 'voltage r') return vrVal;
      if (h === 'vy' || h === 'v_y' || h === 'v (y)' || h === 'v(y)' || h === 'voltage y') return vyVal;
      if (h === 'vb' || h === 'v_b' || h === 'v (b)' || h === 'v(b)' || h === 'voltage b') return vbVal;
      if (h === 'ir' || h === 'i_r' || h === 'i (r)' || h === 'i(r)' || h === 'current r') return irVal;
      if (h === 'iy' || h === 'i_y' || h === 'i (y)' || h === 'i(y)' || h === 'current y') return iyVal;
      if (h === 'ib' || h === 'i_b' || h === 'i (b)' || h === 'i(b)' || h === 'current b') return ibVal;
      if (h.includes('tg2') && (h.includes('sir') || h.includes('remark'))) return tg2SirVal;
      if (h === 'ctr') return body.ctr || '';
      if (h === 'i>') return body.i_pickup || '';
      if (h === 't>') return body.t_delay || '';
      if (h === 'i>>') return body.i_highset || '';
      if (h === 't>>') return body.t_highset || '';
      if (h === 'io>') return body.io_pickup || '';
      if (h === 'to>') return body.to_delay || '';
      if (h === 'io>>') return body.io_highset || '';
      if (h === 'to>>') return body.to_highset || '';
      if (h.includes('relay remark')) return body.relayRemark || '';
      if (h.includes('admin sir') || h.includes('officer sir') || h === 'sir') return body.officerSir || body.adminSir || '';
      if (h.includes('meter')) return body.meterNumber || '';
      if (h.includes('supervisory') || h.includes('review')) return body.supervisoryRemark || '';
      return '';
    });

    // Append to Relay Protection sheet
    await withSheetsRetry(() =>
      sheets.spreadsheets.values.append({
        spreadsheetId: SPREADSHEET_ID,
        range: `'${sheetTitle}'!A:AE`,
        valueInputOption: 'USER_ENTERED',
        requestBody: {
          values: [rowValues],
        },
      })
    );

    invalidateSheetCache(sheetTitle);

    return NextResponse.json({
      success: true,
      message: isSirRelay
        ? '"SIR Relay" standalone entry successfully recorded to Relay Protection Sheet (V/I blank).'
        : 'Relay Setting Breaker entry synced to Google Sheets successfully.',
    });
  } catch (error: any) {
    console.error('Failed to save relay protection entry:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

/**
 * PATCH: Submit a Supervisory Remark or Officer SIR on an entry, strictly enforcing the Cross-Authority Rule
 */
export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const { rowIndex, entryAuthority, remark, officerSir, userRole, userAuthority, userName } = body;

    if (!rowIndex || (!remark && !officerSir)) {
      return NextResponse.json(
        { success: false, error: 'Row index and either remark or officerSir are required.' },
        { status: 400 }
      );
    }

    const { role: uRole, authority: uAuth } = normalizeRoleAndAuthority(userRole, userAuthority);
    const { authority: targetAuth } = normalizeRoleAndAuthority('', entryAuthority);

    if (uAuth === 'DISTRIBUTION') {
      return NextResponse.json(
        {
          success: false,
          error: `Access Denied: Distribution Authority (${uRole}) is strictly prohibited from adding remarks or SIR to Relay Protection records.`,
        },
        { status: 403 }
      );
    }

    // CROSS-AUTHORITY REMARK PERMISSION RULE:
    // - Distribution roles CANNOT remark on Test roles' entries.
    // - Test roles CAN remark on Distribution roles' entries.
    const isAllowed = canRemarkOnEntry(uRole, uAuth, targetAuth);

    if (!isAllowed) {
      return NextResponse.json(
        {
          success: false,
          error: `Cross-Authority Violation: Users with ${uAuth} Authority (${uRole}) are prohibited from remarking or submitting SIR on entries submitted under ${targetAuth} Authority.`,
        },
        { status: 403 }
      );
    }

    const sheets = getGoogleSheets();
    const sheetTitle = await getOrInitRelaySheet(sheets);
    const { dateStr, timeStr } = getIndianDateTime();

    let updatedRemark = '';
    let updatedSir = '';

    // 1. If Officer SIR is provided, update Column AD (Admin SIR / Officer SIR)
    if (officerSir && typeof officerSir === 'string' && officerSir.trim()) {
      const sirCellRange = `'${sheetTitle}'!AD${rowIndex}`;
      const sirStamp = `[${dateStr} ${timeStr} - ${userName || 'Officer'} (${uRole}, ${uAuth})]: ${officerSir.trim()}`;
      
      let existingSir = '';
      try {
        const currentSirRes = await withSheetsRetry(() =>
          sheets.spreadsheets.values.get({
            spreadsheetId: SPREADSHEET_ID,
            range: sirCellRange,
          })
        );
        existingSir = (currentSirRes.data.values?.[0]?.[0] || '').toString().trim();
      } catch {}

      updatedSir = existingSir ? `${existingSir}\n${sirStamp}` : sirStamp;

      await withSheetsRetry(() =>
        sheets.spreadsheets.values.update({
          spreadsheetId: SPREADSHEET_ID,
          range: sirCellRange,
          valueInputOption: 'USER_ENTERED',
          requestBody: {
            values: [[updatedSir]],
          },
        })
      );
    }

    // 2. If Supervisory Remark is provided, update Column AE (Supervisory Remarks)
    if (remark && typeof remark === 'string' && remark.trim()) {
      const remarkCellRange = `'${sheetTitle}'!AE${rowIndex}`;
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
      updatedRemark = existingRemark ? `${existingRemark}\n${formattedStamp}` : formattedStamp;

      await withSheetsRetry(() =>
        sheets.spreadsheets.values.update({
          spreadsheetId: SPREADSHEET_ID,
          range: remarkCellRange,
          valueInputOption: 'USER_ENTERED',
          requestBody: {
            values: [[updatedRemark]],
          },
        })
      );
    }

    invalidateSheetCache(sheetTitle);

    return NextResponse.json({
      success: true,
      message: officerSir
        ? 'Officer SIR and supervisory remarks recorded successfully.'
        : 'Supervisory remark recorded successfully.',
      updatedRemark,
      updatedSir,
    });
  } catch (err: any) {
    console.error('Error recording remark/SIR:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
