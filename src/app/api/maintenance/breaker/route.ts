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
  canFillBreakerProblem,
  canRemarkOnEntry,
  canResolveDefectTicket,
  canJeTestWorkOnTicket,
  canFinalCloseTicket,
  isDistributionDefectOnly,
  normalizeRoleAndAuthority,
  Authority,
  Role,
} from '@/lib/rbac';
import {
  generateMaintenanceTicketId,
  resolveRecordTicketId,
  formatSupervisionRemark,
} from '@/lib/ticketing';

const DEFAULT_BREAKER_HEADERS = [
  'Date',
  'Time',
  'Officer/Operator',
  'Role',
  'Authority',
  'Division',
  'Sub-Division',
  'Substation',
  'Voltage Level',
  'Incoming Feeder',
  'Outgoing Feeder',
  'Feeder Name',
  'Defect',
  'Material Req For Maintance',
  'Action Taken',
  'Supervisory Remarks',
  'Ticket ID',
  'Ticket Status',
  'Defect Reported By',
  'Action Taken By',
  'Remark Given By',
  'JE Remark',
  'Closed By',
];

function getColLetter(colIdx: number): string {
  let temp = '';
  let letter = '';
  let idx = colIdx;
  while (idx >= 0) {
    temp = String.fromCharCode((idx % 26) + 65);
    letter = temp + letter;
    idx = Math.floor(idx / 26) - 1;
  }
  return letter;
}

async function getOrInitBreakerSheet(sheets: any, checkHeaders = false) {
  const meta = await getCachedSpreadsheetMeta(sheets, SPREADSHEET_ID);
  const allSheets = meta.data.sheets || [];

  let breakerSheet = allSheets.find(
    (s: any) =>
      s.properties?.title?.toLowerCase().includes('breaker') &&
      s.properties?.title?.toLowerCase().includes('maint')
  );

  let sheetTitle = breakerSheet?.properties?.title;

  if (!breakerSheet) {
    sheetTitle = 'BREAKER MAINTENANCE SHEET';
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
        range: `'${sheetTitle}'!A1:U1`,
        valueInputOption: 'USER_ENTERED',
        requestBody: { values: [DEFAULT_BREAKER_HEADERS] },
      })
    );

    invalidateSheetCache(sheetTitle, SPREADSHEET_ID, true);
  } else if (checkHeaders) {
    // Check if new ticket/attribution headers exist on write operations; if not, append them
    try {
      const headerRes = await cachedValuesGet(sheets, SPREADSHEET_ID, `'${sheetTitle}'!1:1`);
      const currentHeaders: string[] = (headerRes.data.values?.[0] || []).map((h: any) => (h || '').toString().trim());
      const missingHeaders = DEFAULT_BREAKER_HEADERS.filter(
        (dh) => !currentHeaders.some((ch) => ch.toLowerCase() === dh.toLowerCase())
      );
      if (missingHeaders.length > 0) {
        const startIdx = currentHeaders.length;
        const endIdx = startIdx + missingHeaders.length - 1;
        const startLetter = getColLetter(startIdx);
        const endLetter = getColLetter(endIdx);
        await withSheetsRetry(() =>
          sheets.spreadsheets.values.update({
            spreadsheetId: SPREADSHEET_ID,
            range: `'${sheetTitle}'!${startLetter}1:${endLetter}1`,
            valueInputOption: 'USER_ENTERED',
            requestBody: { values: [missingHeaders] },
          })
        );
        invalidateSheetCache(sheetTitle);
      }
    } catch (e) {
      console.warn('Could not update breaker header columns:', e);
    }
  }

  return sheetTitle || 'BREAKER MAINTENANCE SHEET';
}

/**
 * GET: Fetch Breaker Maintenance records & open defect tickets
 */
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const substation = searchParams.get('substation');
    const voltage = searchParams.get('voltage');

    const sheets = getGoogleSheets(true);
    const sheetTitle = await getOrInitBreakerSheet(sheets, false);

    const res = await cachedValuesGet(sheets, SPREADSHEET_ID, `'${sheetTitle}'!A1:Z500`);

    const rows = res.data.values || [];
    const rawRecords: any[] = [];

    if (rows.length > 1) {
      const headers = (rows[0] || []).map((h: any) => (h || '').toString().trim().toLowerCase());
      const findCol = (name: string) => headers.findIndex((h: string) => h.includes(name.toLowerCase()));

      const dateCol = findCol('date');
      const timeCol = findCol('time');
      const officerCol = headers.findIndex((h: string) => h.includes('officer') || h.includes('operator') || h.includes('name'));
      const roleCol = headers.findIndex((h: string) => h === 'role');
      const authCol = headers.findIndex((h: string) => h === 'authority');
      const divCol = headers.findIndex((h: string) => h.includes('division') && !h.includes('sub'));
      const subDivCol = headers.findIndex((h: string) => h.includes('sub-division') || h.includes('sub division'));
      const subCol = headers.findIndex((h: string) => h.includes('substation') || h.includes('sub-station'));
      const voltCol = findCol('voltage');
      const incCol = findCol('incoming');
      const outCol = findCol('outgoing');
      const feederNameCol = headers.findIndex((h: string) => h === 'feeder name' || h.includes('feeder name'));
      const defectCol = findCol('defect');
      const materialCol = headers.findIndex((h: string) => h.includes('material'));
      const actionCol = headers.findIndex((h: string) => h.includes('action') && !h.includes('action taken by'));
      const remarksCol = headers.findIndex((h: string) => h.includes('supervisory') || h.includes('supervision') || (h.includes('remark') && !h.includes('given by')));
      const ticketIdCol = headers.findIndex((h: string) => h.includes('ticket id') || h === 'ticket');
      const ticketStatusCol = headers.findIndex((h: string) => h.includes('ticket status'));
      const reportedByCol = headers.findIndex((h: string) => h.includes('reported by') || h.includes('defect reported'));
      const actionTakenByCol = headers.findIndex((h: string) => h.includes('action taken by') || h.includes('action by'));
      const remarkGivenByCol = headers.findIndex((h: string) => h.includes('remark given by') || h.includes('reviewer'));
      const jeRemarkCol = headers.findIndex((h: string) => h.includes('je remark') || h === 'je remark');
      const closedByCol = headers.findIndex((h: string) => h.includes('closed by') || h === 'closed by');

      for (let i = 1; i < rows.length; i++) {
        const row = rows[i];
        if (!row || row.length === 0) continue;

        const rowSub = (row[subCol >= 0 ? subCol : 7] || '').toString().trim();
        const rowVolt = (row[voltCol >= 0 ? voltCol : 8] || '').toString().trim();

        const rawRole = (row[roleCol >= 0 ? roleCol : 3] || '').toString().trim();
        const rawAuth = (row[authCol >= 0 ? authCol : 4] || '').toString().trim();
        const { role, authority } = normalizeRoleAndAuthority(rawRole, rawAuth);

        const rawTicketId = (row[ticketIdCol >= 0 ? ticketIdCol : 16] || '').toString().trim();
        const rawStatus = (row[ticketStatusCol >= 0 ? ticketStatusCol : 17] || '').toString().trim();
        const ticketStatus = rawStatus || (rawTicketId && rawTicketId !== '—' ? 'OPEN' : 'DIRECT ENTRY');
        const rowDateVal = row[dateCol >= 0 ? dateCol : 0] || '';
        const ticketId = resolveRecordTicketId(
          { ticketId: rawTicketId, ticketStatus, date: rowDateVal, substation: rowSub, id: i },
          i
        );

        rawRecords.push({
          rowIndex: i + 1,
          id: i,
          date: row[dateCol >= 0 ? dateCol : 0] || '',
          time: row[timeCol >= 0 ? timeCol : 1] || '',
          officerName: row[officerCol >= 0 ? officerCol : 2] || 'Officer',
          role,
          authority,
          division: row[divCol >= 0 ? divCol : 5] || '',
          subDivision: row[subDivCol >= 0 ? subDivCol : 6] || '',
          substation: rowSub,
          voltageLevel: rowVolt,
          incomingFeeder: row[incCol >= 0 ? incCol : 9] || '',
          outgoingFeeder: row[outCol >= 0 ? outCol : 10] || '',
          feederName: row[feederNameCol >= 0 ? feederNameCol : 11] || '',
          defect: row[defectCol >= 0 ? defectCol : 12] || '',
          materialRequired: row[materialCol >= 0 ? materialCol : 13] || '',
          actionTaken: row[actionCol >= 0 ? actionCol : 14] || '',
          supervisoryRemarks: row[remarksCol >= 0 ? remarksCol : 15] || '',
          ticketId: ticketId || '',
          ticketStatus,
          defectReportedBy: row[reportedByCol >= 0 ? reportedByCol : 18] || '',
          actionTakenBy: row[actionTakenByCol >= 0 ? actionTakenByCol : 19] || '',
          remarkGivenBy: row[remarkGivenByCol >= 0 ? remarkGivenByCol : 20] || '',
          jeRemark: jeRemarkCol >= 0 ? (row[jeRemarkCol] || '') : '',
          closedBy: closedByCol >= 0 ? (row[closedByCol] || '') : '',
        });
      }
    }

    const records = rawRecords.filter((rec) => {
      if (substation && !String(rec.substation || '').toLowerCase().includes(substation.toLowerCase())) {
        return false;
      }
      if (voltage && !String(rec.voltageLevel || '').toLowerCase().includes(voltage.toLowerCase())) {
        return false;
      }
      return true;
    });

    return NextResponse.json({ success: true, records });
  } catch (err: any) {
    console.error('Failed to get breaker maintenance records:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

/**
 * POST: Append a new record or raise a Defect Ticket to BREAKER MAINTENANCE SHEET
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const rawRole = (body.userRole || body.role || '').toString().trim();
    const rawAuth = (body.authority || '').toString().trim();
    const { role, authority } = normalizeRoleAndAuthority(rawRole, rawAuth);

    if (!canFillBreakerProblem(role)) {
      return NextResponse.json(
        {
          success: false,
          error: `Access Denied: Role "${role}" is not authorized to submit Breaker Maintenance entries.`,
        },
        { status: 403 }
      );
    }

    const voltageLevel = (body.voltageLevel || '11kV').toString().trim();
    const outgoingFeeder = voltageLevel === '33KV' ? '' : (body.outgoingFeeder || '').toString().trim();
    const feederName = (body.feederName || outgoingFeeder || body.incomingFeeder || '').toString().trim();

    const sheets = getGoogleSheets(false);
    const sheetTitle = await getOrInitBreakerSheet(sheets, true);
    const { dateStr, timeStr } = getIndianDateTime();

    // Fetch existing records to auto-increment ticket number if raising ticket (cached, read-only)
    let existingRows: any[][] = [];
    try {
      const existingRes = await cachedValuesGet(sheets, SPREADSHEET_ID, `'${sheetTitle}'!A1:Z500`);
      existingRows = existingRes.data.values || [];
    } catch {
      existingRows = [];
    }
    const headers: string[] = existingRows[0] || DEFAULT_BREAKER_HEADERS;
    const headerLower = headers.map((h: any) => (h || '').toString().trim().toLowerCase());
    const ticketIdCol = headerLower.findIndex((h) => h.includes('ticket id') || h === 'ticket');

    const existingTickets: string[] = [];
    if (ticketIdCol >= 0) {
      for (let i = 1; i < existingRows.length; i++) {
        const val = existingRows[i]?.[ticketIdCol];
        if (val) existingTickets.push(String(val).trim());
      }
    }

    const officerName = body.officerName || body.userName || body.username || 'Officer';
    const isDistDefectOnly = isDistributionDefectOnly(role, authority);

    let ticketId = body.ticketId || '';
    let ticketStatus = body.ticketStatus || 'OPEN';
    let defectReportedBy = body.defectReportedBy || '';
    let materialRequired = body.materialRequired || '';
    let actionTaken = body.actionTaken || '';
    let actionTakenBy = body.actionTakenBy || '';

    if (isDistDefectOnly) {
      // Automatic Ticket Generation for Distribution roles
      ticketId = generateMaintenanceTicketId(body.date || dateStr, body.substation, existingTickets);
      ticketStatus = 'OPEN';
      defectReportedBy = `${officerName} (${role}, ${authority})`;
      // Force blank out Material and Action Taken for Distribution
      materialRequired = '';
      actionTaken = '';
      actionTakenBy = '';
    } else {
      // Test Authority / Admin: Always generate a tracked Ticket ID
      ticketId =
        ticketId && ticketId !== '—'
          ? ticketId
          : generateMaintenanceTicketId(body.date || dateStr, body.substation, existingTickets);
      defectReportedBy = defectReportedBy || `${officerName} (${role}, ${authority})`;

      const cleanMat = String(materialRequired || '').trim();
      const cleanAct = String(actionTaken || '').trim();
      materialRequired = cleanMat;
      actionTaken = cleanAct;

      if (cleanAct) {
        // Action Taken filled -> TICKET ON HOLD awaiting AE/EE Final Close
        ticketStatus = 'TICKET ON HOLD';
        actionTakenBy = actionTakenBy || `${officerName} (${role}, ${authority}) on ${dateStr} ${timeStr}`;
      } else if (cleanMat) {
        // Material Required filled without Action Taken -> AWAITING MATERIAL
        ticketStatus = 'AWAITING MATERIAL';
        actionTakenBy = actionTakenBy || `${officerName} (${role}, ${authority}) [Material Saved]`;
      } else {
        // Only Defect Identified filled -> OPEN
        ticketStatus = 'OPEN';
        actionTakenBy = '';
      }
    }

    const rowValues = headers.map((header) => {
      const h = (header || '').toString().trim().toLowerCase();
      if (h === 'date') return body.date || dateStr;
      if (h === 'time') return body.time || timeStr;
      if (h.includes('officer') || h.includes('operator') || (h.includes('name') && !h.includes('feeder') && !h.includes('transformer'))) {
        return officerName;
      }
      if (h === 'role') return role;
      if (h === 'authority') return authority;
      if (h.includes('division') && !h.includes('sub')) return body.division || '';
      if (h.includes('sub-division') || h.includes('sub division')) return body.subDivision || '';
      if (h.includes('substation') || h.includes('sub-station')) return body.substation || '';
      if (h.includes('voltage')) return voltageLevel;
      if (h.includes('incoming')) return body.incomingFeeder || '';
      if (h.includes('outgoing')) return outgoingFeeder;
      if (h === 'feeder name' || (h.includes('feeder') && !h.includes('incoming') && !h.includes('outgoing'))) {
        return feederName;
      }
      if (h.includes('defect') && !h.includes('reported by')) return body.defect || '';
      if (h.includes('material')) return materialRequired;
      if (h.includes('action') && !h.includes('action taken by')) return actionTaken;
      if (h.includes('supervisory') || h.includes('supervision') || (h.includes('remark') && !h.includes('given by') && !h.includes('je'))) {
        return body.supervisoryRemarks || '';
      }
      if (h.includes('ticket id') || h === 'ticket') return ticketId;
      if (h.includes('ticket status')) return ticketStatus;
      if (h.includes('reported by') || h.includes('defect reported')) return defectReportedBy;
      if (h.includes('action taken by') || h.includes('action by')) return actionTakenBy;
      if (h.includes('remark given by') || h.includes('reviewer')) return body.remarkGivenBy || '';
      if (h.includes('je remark')) return body.jeRemark || '';
      if (h.includes('closed by')) return body.closedBy || '';
      return '';
    });

    await withSheetsRetry(() =>
      sheets.spreadsheets.values.append({
        spreadsheetId: SPREADSHEET_ID,
        range: `'${sheetTitle}'!A:Z`,
        valueInputOption: 'USER_ENTERED',
        requestBody: { values: [rowValues] },
      })
    );

    invalidateSheetCache(sheetTitle);

    return NextResponse.json({
      success: true,
      ticketId,
      ticketStatus,
      message: `Defect Ticket #${ticketId} raised successfully (${ticketStatus}).`,
    });
  } catch (err: any) {
    console.error('Failed to log breaker maintenance record:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

/**
 * PATCH: Handle Ticket Resolution by Test Authority OR Supervisory Remark by AE Test
 */
export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const {
      action,
      rowIndex,
      entryAuthority,
      remark,
      materialRequired,
      actionTaken,
      userRole,
      userAuthority,
      userName,
    } = body;

    if (!rowIndex) {
      return NextResponse.json(
        { success: false, error: 'Row index is required.' },
        { status: 400 }
      );
    }

    const { role: uRole, authority: uAuth } = normalizeRoleAndAuthority(userRole, userAuthority);
    const sheets = getGoogleSheets(false);
    const sheetTitle = await getOrInitBreakerSheet(sheets, true);
    const { dateStr, timeStr } = getIndianDateTime();

    // Fetch headers to find exact cell columns (cached)
    let rawHeaders: any[] = DEFAULT_BREAKER_HEADERS;
    try {
      const headerRes = await cachedValuesGet(sheets, SPREADSHEET_ID, `'${sheetTitle}'!1:1`);
      if (headerRes.data.values?.[0]?.length) {
        rawHeaders = headerRes.data.values[0];
      }
    } catch {}
    const headers = rawHeaders.map((h: any) => (h || '').toString().trim().toLowerCase());

    const materialCol = headers.findIndex((h: string) => h.includes('material'));
    const actionCol = headers.findIndex((h: string) => h.includes('action') && !h.includes('action taken by'));
    const remarksCol = headers.findIndex((h: string) => h.includes('supervisory') || h.includes('supervision') || (h.includes('remark') && !h.includes('given by') && !h.includes('je')));
    const ticketStatusCol = headers.findIndex((h: string) => h.includes('ticket status'));
    const actionTakenByCol = headers.findIndex((h: string) => h.includes('action taken by') || h.includes('action by'));
    const remarkGivenByCol = headers.findIndex((h: string) => h.includes('remark given by') || h.includes('reviewer'));
    const jeRemarkCol = headers.findIndex((h: string) => h.includes('je remark') || h === 'je remark');
    const closedByCol = headers.findIndex((h: string) => h.includes('closed by') || h === 'closed by');

    const batchUpdateCells = async (updates: { range: string; values: any[][] }[]) => {
      if (updates.length === 0) return;
      await withSheetsRetry(() =>
        sheets.spreadsheets.values.batchUpdate({
          spreadsheetId: SPREADSHEET_ID,
          requestBody: {
            valueInputOption: 'USER_ENTERED',
            data: updates,
          },
        })
      );
      invalidateSheetCache(sheetTitle);
    };

    // ==============================================================
    // ACTION 1A: SAVE MATERIAL REQUIREMENT (JE Test)
    // Status -> AWAITING MATERIAL (Ticket remains editable)
    // ==============================================================
    if (action === 'save_material') {
      if (!canJeTestWorkOnTicket(uRole, uAuth)) {
        return NextResponse.json(
          { success: false, error: `Access Denied: Role "${uRole}" (${uAuth}) is not authorized to update material requirements.` },
          { status: 403 }
        );
      }

      if (!materialRequired || !materialRequired.trim()) {
        return NextResponse.json(
          { success: false, error: 'Please enter the Material Required before saving.' },
          { status: 400 }
        );
      }

      const resolverName = `${userName || 'Officer'} (${uRole}, ${uAuth}) [Material Saved]`;
      const updates: { range: string; values: any[][] }[] = [];

      if (materialCol >= 0) {
        updates.push({
          range: `'${sheetTitle}'!${getColLetter(materialCol)}${rowIndex}`,
          values: [[materialRequired.trim()]],
        });
      }

      if (body.jeRemark !== undefined && jeRemarkCol >= 0) {
        updates.push({
          range: `'${sheetTitle}'!${getColLetter(jeRemarkCol)}${rowIndex}`,
          values: [[body.jeRemark.trim()]],
        });
      }

      if (actionTakenByCol >= 0) {
        updates.push({
          range: `'${sheetTitle}'!${getColLetter(actionTakenByCol)}${rowIndex}`,
          values: [[resolverName]],
        });
      }

      if (ticketStatusCol >= 0) {
        updates.push({
          range: `'${sheetTitle}'!${getColLetter(ticketStatusCol)}${rowIndex}`,
          values: [['AWAITING MATERIAL']],
        });
      }

      await batchUpdateCells(updates);

      return NextResponse.json({
        success: true,
        message: 'Material requirement saved. Ticket held in "AWAITING MATERIAL" status.',
        ticketStatus: 'AWAITING MATERIAL',
        actionTakenBy: resolverName,
      });
    }

    // ==============================================================
    // ACTION 1B: COMPLETE WORK BY JE TEST (Action Taken Submitted)
    // Status MUST AUTOMATICALLY change to: TICKET ON HOLD
    // JE (Test) CANNOT permanently close the ticket!
    // ==============================================================
    if (action === 'complete_work' || action === 'complete_je_work') {
      if (!canJeTestWorkOnTicket(uRole, uAuth)) {
        return NextResponse.json(
          { success: false, error: `Access Denied: Role "${uRole}" (${uAuth}) is not authorized to submit work completion.` },
          { status: 403 }
        );
      }

      if (!actionTaken || !actionTaken.trim()) {
        return NextResponse.json(
          { success: false, error: 'Action Taken description is required to mark work completed.' },
          { status: 400 }
        );
      }

      const resolverName = `${userName || 'Officer'} (${uRole}, ${uAuth}) on ${dateStr} ${timeStr}`;
      const updates: { range: string; values: any[][] }[] = [];

      if (materialRequired && materialCol >= 0) {
        updates.push({
          range: `'${sheetTitle}'!${getColLetter(materialCol)}${rowIndex}`,
          values: [[materialRequired.trim()]],
        });
      }

      if (actionCol >= 0) {
        updates.push({
          range: `'${sheetTitle}'!${getColLetter(actionCol)}${rowIndex}`,
          values: [[actionTaken.trim()]],
        });
      }

      if (body.jeRemark !== undefined && jeRemarkCol >= 0) {
        updates.push({
          range: `'${sheetTitle}'!${getColLetter(jeRemarkCol)}${rowIndex}`,
          values: [[body.jeRemark.trim()]],
        });
      }

      if (actionTakenByCol >= 0) {
        updates.push({
          range: `'${sheetTitle}'!${getColLetter(actionTakenByCol)}${rowIndex}`,
          values: [[resolverName]],
        });
      }

      if (ticketStatusCol >= 0) {
        updates.push({
          range: `'${sheetTitle}'!${getColLetter(ticketStatusCol)}${rowIndex}`,
          values: [['TICKET ON HOLD']],
        });
      }

      await batchUpdateCells(updates);

      return NextResponse.json({
        success: true,
        message: 'Work completed by JE (Test). Ticket placed in "TICKET ON HOLD" pending final approval.',
        ticketStatus: 'TICKET ON HOLD',
        actionTakenBy: resolverName,
      });
    }

    // ==============================================================
    // ACTION 1C: FINAL CLOSURE BY AE (Test / Meter) OR EE (Test)
    // Supervision remark is strictly OPTIONAL.
    // Closes ticket permanently.
    // ==============================================================
    if (action === 'final_close' || (action === 'resolve_ticket' && canFinalCloseTicket(uRole, uAuth))) {
      if (!canFinalCloseTicket(uRole, uAuth)) {
        return NextResponse.json(
          {
            success: false,
            error: `Access Denied: Only AE (Test/Meter) and EE (Test) can perform final closure of tickets. JE (Test) cannot close tickets.`,
          },
          { status: 403 }
        );
      }

      const closerName = `${userName || 'Officer'}, ${uRole} (${uAuth}) on ${dateStr} ${timeStr}`;
      const supervisionRemark = (body.supervisoryRemarks || body.remark || '').trim();
      const updates: { range: string; values: any[][] }[] = [];

      if (supervisionRemark && remarksCol >= 0) {
        const { formattedRemark } = formatSupervisionRemark(
          supervisionRemark,
          userName || 'Officer',
          uRole,
          uAuth,
          dateStr,
          timeStr
        );
        updates.push({
          range: `'${sheetTitle}'!${getColLetter(remarksCol)}${rowIndex}`,
          values: [[formattedRemark]],
        });
      }

      if (closedByCol >= 0) {
        updates.push({
          range: `'${sheetTitle}'!${getColLetter(closedByCol)}${rowIndex}`,
          values: [[closerName]],
        });
      }

      if (remarkGivenByCol >= 0) {
        updates.push({
          range: `'${sheetTitle}'!${getColLetter(remarkGivenByCol)}${rowIndex}`,
          values: [[closerName]],
        });
      }

      if (ticketStatusCol >= 0) {
        updates.push({
          range: `'${sheetTitle}'!${getColLetter(ticketStatusCol)}${rowIndex}`,
          values: [['CLOSED']],
        });
      }

      await batchUpdateCells(updates);

      return NextResponse.json({
        success: true,
        message: 'Ticket approved and permanently CLOSED by supervisory officer.',
        ticketStatus: 'CLOSED',
        closedBy: closerName,
      });
    }

    // ==============================================================
    // FALLBACK RESOLVE TICKET FOR JE TEST: Marks as TICKET ON HOLD
    // ==============================================================
    if (action === 'resolve_ticket') {
      if (!canResolveDefectTicket(uRole, uAuth)) {
        return NextResponse.json(
          {
            success: false,
            error: `Access Denied: Role "${uRole}" (${uAuth}) is not authorized to work on defect tickets.`,
          },
          { status: 403 }
        );
      }

      const resolverName = `${userName || 'Officer'} (${uRole}, ${uAuth}) on ${dateStr} ${timeStr}`;
      const updates: { range: string; values: any[][] }[] = [];

      if (materialRequired && materialCol >= 0) {
        updates.push({
          range: `'${sheetTitle}'!${getColLetter(materialCol)}${rowIndex}`,
          values: [[materialRequired.trim()]],
        });
      }

      if (actionTaken && actionCol >= 0) {
        updates.push({
          range: `'${sheetTitle}'!${getColLetter(actionCol)}${rowIndex}`,
          values: [[actionTaken.trim()]],
        });
      }

      if (actionTakenByCol >= 0) {
        updates.push({
          range: `'${sheetTitle}'!${getColLetter(actionTakenByCol)}${rowIndex}`,
          values: [[resolverName]],
        });
      }

      if (ticketStatusCol >= 0) {
        updates.push({
          range: `'${sheetTitle}'!${getColLetter(ticketStatusCol)}${rowIndex}`,
          values: [['TICKET ON HOLD']],
        });
      }

      await batchUpdateCells(updates);

      return NextResponse.json({
        success: true,
        message: 'Work completed. Ticket placed in "TICKET ON HOLD" pending supervisory approval.',
        ticketStatus: 'TICKET ON HOLD',
        actionTakenBy: resolverName,
      });
    }

    // ==============================================================
    // ACTION 2: SUPERVISORY REMARK & ATTRIBUTION (AE Test, EE, Admin)
    // ==============================================================
    const { authority: targetAuth } = normalizeRoleAndAuthority('', entryAuthority);
    const isAllowed = canRemarkOnEntry(uRole, uAuth, targetAuth);
    if (!isAllowed) {
      return NextResponse.json(
        {
          success: false,
          error: `Cross-Authority Violation: ${uAuth} Authority officers cannot remark on ${targetAuth} Authority records.`,
        },
        { status: 403 }
      );
    }

    if (!remark || !remark.trim()) {
      return NextResponse.json({ success: false, error: 'Remark text is required.' }, { status: 400 });
    }

    const { formattedRemark, remarkGivenBy } = formatSupervisionRemark(
      remark.trim(),
      userName || 'Officer',
      uRole,
      uAuth,
      dateStr,
      timeStr
    );

    let existingRemark = '';
    const remarkColLetter = getColLetter(remarksCol >= 0 ? remarksCol : 15);
    try {
      const cur = await withSheetsRetry(() =>
        sheets.spreadsheets.values.get({
          spreadsheetId: SPREADSHEET_ID,
          range: `'${sheetTitle}'!${remarkColLetter}${rowIndex}`,
        })
      );
      existingRemark = (cur.data.values?.[0]?.[0] || '').toString().trim();
    } catch {}

    const updatedRemark = existingRemark ? `${existingRemark}\n${formattedRemark}` : formattedRemark;
    const remarkUpdates: { range: string; values: any[][] }[] = [
      {
        range: `'${sheetTitle}'!${remarkColLetter}${rowIndex}`,
        values: [[updatedRemark]],
      },
    ];

    if (remarkGivenByCol >= 0) {
      remarkUpdates.push({
        range: `'${sheetTitle}'!${getColLetter(remarkGivenByCol)}${rowIndex}`,
        values: [[remarkGivenBy]],
      });
    }

    await batchUpdateCells(remarkUpdates);

    return NextResponse.json({
      success: true,
      message: 'Supervisory remark logged successfully with attribution.',
      updatedRemark,
      remarkGivenBy,
    });
  } catch (err: any) {
    console.error('Failed to update breaker record:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
