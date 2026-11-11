import { NextResponse } from 'next/server';
import {
  getGoogleSheets,
  SPREADSHEET_ID,
  getCachedSpreadsheetMeta,
  cachedValuesBatchGet,
} from '@/lib/sheets';

export interface UserActivityItem {
  id: string;
  module: 'TELEMETRY' | 'RELAY' | 'BREAKER' | 'TRANSFORMER' | 'TRANSFORMER_TESTING';
  moduleLabel: string;
  type: 'ENTRY_CREATED' | 'REMARK_GIVEN';
  date: string;
  time?: string;
  substation: string;
  feederOrEquipment?: string;
  details: string;
  statusOrTicket?: string;
  remarkContent?: string;
  targetEntry?: string;
  rawRecord?: any;
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const username = (searchParams.get('username') || '').trim().toLowerCase();
    const fullName = (searchParams.get('fullName') || '').trim().toLowerCase();
    const role = (searchParams.get('role') || '').trim().toUpperCase();

    if (!username && !fullName) {
      return NextResponse.json(
        { success: false, error: 'User identity (username or fullName) is required.' },
        { status: 400 }
      );
    }

    const sheets = getGoogleSheets(true);
    const meta = await getCachedSpreadsheetMeta(sheets, SPREADSHEET_ID);
    const allSheets = meta.data.sheets || [];

    // Identify sheet titles
    const dateSheetRegex = /^\d{2}-\d{2}-\d{4}$/;
    const dateSheets = allSheets
      .map((s: any) => s.properties?.title || '')
      .filter((t: string) => dateSheetRegex.test(t));

    const relaySheetTitle = allSheets.find((s: any) => {
      const t = (s.properties?.title || '').toLowerCase();
      return t.includes('relay') || t.includes('realy');
    })?.properties?.title;

    const breakerSheetTitle = allSheets.find((s: any) => {
      const t = (s.properties?.title || '').toLowerCase();
      return t.includes('breaker') && t.includes('maint');
    })?.properties?.title;

    const xformerSheetTitle = allSheets.find((s: any) => {
      const t = (s.properties?.title || '').toLowerCase();
      return t.includes('transformer') && t.includes('maint');
    })?.properties?.title;

    const xformerTestSheetTitle = allSheets.find((s: any) => {
      const t = (s.properties?.title || '').toLowerCase();
      return t.includes('transformer') && t.includes('test');
    })?.properties?.title;

    // Collect ALL required ranges and execute a SINGLE batchGet call (counts as 1 API read request)
    const targetDateSheets = dateSheets.slice(-7);
    const batchRanges: string[] = [
      ...targetDateSheets.map((t: string) => `'${t}'!A1:Z300`),
    ];
    if (relaySheetTitle) batchRanges.push(`'${relaySheetTitle}'!A1:Z400`);
    if (breakerSheetTitle) batchRanges.push(`'${breakerSheetTitle}'!A1:Z500`);
    if (xformerSheetTitle) batchRanges.push(`'${xformerSheetTitle}'!A1:Z500`);
    if (xformerTestSheetTitle) batchRanges.push(`'${xformerTestSheetTitle}'!A1:U500`);

    const batchData = batchRanges.length > 0
      ? await cachedValuesBatchGet(sheets, SPREADSHEET_ID, batchRanges)
      : new Map<string, any[][]>();

    // Helper matcher to see if a cell text belongs to or mentions this user
    const matchesUser = (text?: string): boolean => {
      if (!text) return false;
      const t = text.toString().toLowerCase().trim();
      if (!t) return false;
      if (username && (t === username || t.includes(username))) return true;
      if (fullName && (t === fullName || t.includes(fullName))) return true;
      return false;
    };

    const activities: UserActivityItem[] = [];

    // 1. DATEWISE TELEMETRY SHEETS (V & I)
    for (const tabTitle of targetDateSheets) {
      try {
        const rows = batchData.get(`'${tabTitle}'!A1:Z300`) || [];
        if (rows.length <= 1) continue;

        const headers = (rows[0] || []).map((h) => (h || '').toString().trim().toLowerCase());
        const findCol = (name: string) => headers.findIndex((h) => h.includes(name.toLowerCase()));

        const dateCol = findCol('date');
        const timeCol = findCol('time');
        const clerkCol = headers.findIndex((h) => h.includes('clerk') || h.includes('user'));
        const subCol = headers.findIndex((h) => h.includes('substation') || h.includes('sub-station'));
        const incCol = findCol('incoming');
        const outCol = findCol('outgoing');
        const vrCol = headers.findIndex((h) => h === 'vr');
        const vyCol = headers.findIndex((h) => h === 'vy');
        const vbCol = headers.findIndex((h) => h === 'vb');
        const irCol = headers.findIndex((h) => h === 'ir');
        const iyCol = headers.findIndex((h) => h === 'iy');
        const ibCol = headers.findIndex((h) => h === 'ib');
        const sirCol = headers.findIndex((h) => h === 'sir');
        const remarkCol = headers.findIndex((h) => h.includes('supervisory') || (h.includes('remark') && h !== 'sir'));

        for (let i = 1; i < rows.length; i++) {
          const row = rows[i];
          if (!row || row.length === 0) continue;

          const rowDate = (dateCol >= 0 ? row[dateCol] : tabTitle) || tabTitle;
          const rowTime = timeCol >= 0 ? row[timeCol] || '' : '';
          const rowClerk = clerkCol >= 0 ? row[clerkCol] || '' : '';
          const rowSub = subCol >= 0 ? row[subCol] || '' : '';
          const rowInc = incCol >= 0 ? row[incCol] || '' : '';
          const rowOut = outCol >= 0 ? row[outCol] || '' : '';
          const feederInfo = [rowInc, rowOut].filter(Boolean).join(' → ') || 'Feeder';
          const vr = vrCol >= 0 ? row[vrCol] || '-' : '-';
          const ir = irCol >= 0 ? row[irCol] || '-' : '-';
          const sir = sirCol >= 0 ? row[sirCol] || '' : '';
          const remark = remarkCol >= 0 ? row[remarkCol] || '' : '';

          // Check if user created this entry
          if (matchesUser(rowClerk)) {
            activities.push({
              id: `telemetry-entry-${tabTitle}-${i}`,
              module: 'TELEMETRY',
              moduleLabel: 'Instantaneous (V & I)',
              type: 'ENTRY_CREATED',
              date: rowDate,
              time: rowTime,
              substation: rowSub,
              feederOrEquipment: feederInfo,
              details: `Telemetry Reading: Vr: ${vr} kV, Ir: ${ir} A (Logged by: ${rowClerk})`,
              statusOrTicket: sir ? `Officer SIR: ${sir}` : 'Logged',
            });
          }

          // Check if user gave a remark on this entry
          if (remark && matchesUser(remark)) {
            activities.push({
              id: `telemetry-remark-${tabTitle}-${i}`,
              module: 'TELEMETRY',
              moduleLabel: 'Instantaneous (V & I)',
              type: 'REMARK_GIVEN',
              date: rowDate,
              time: rowTime,
              substation: rowSub,
              feederOrEquipment: feederInfo,
              details: `Supervisory Remark given on entry by ${rowClerk || 'Staff'}`,
              remarkContent: remark,
              targetEntry: `Substation: ${rowSub}, ${feederInfo}`,
            });
          }
        }
      } catch (err) {
        console.warn(`Could not read telemetry sheet ${tabTitle}:`, err);
      }
    }

    // 2. RELAY PROTECTION SHEET
    if (relaySheetTitle) {
      try {
        const rows = batchData.get(`'${relaySheetTitle}'!A1:Z400`) || [];
        if (rows.length > 1) {
          const headers = (rows[0] || []).map((h: any) => (h || '').toString().trim().toLowerCase());
          const dateCol = headers.findIndex((h) => h.includes('date'));
          const timeCol = headers.findIndex((h) => h.includes('time'));
          const officerCol = headers.findIndex((h) => h.includes('officer') || h.includes('name'));
          const subCol = headers.findIndex((h) => h.includes('substation') || h.includes('sub-station'));
          const feederCol = headers.findIndex((h) => h.includes('outgoing') || h.includes('feeder'));
          const ctrCol = headers.findIndex((h) => h.includes('ctr'));
          const ocCol = headers.findIndex((h) => h === 'i>');
          const efCol = headers.findIndex((h) => h === 'io>');
          const relayRemarkCol = headers.findIndex((h) => h.includes('relay remark'));
          const adminSirCol = headers.findIndex((h) => h.includes('admin sir'));
          const supRemarksCol = headers.findIndex((h) => h.includes('supervisory'));

          for (let i = 1; i < rows.length; i++) {
            const row = rows[i];
            if (!row || row.length === 0) continue;

            const rowDate = (dateCol >= 0 ? row[dateCol] : '') || '';
            const rowTime = (timeCol >= 0 ? row[timeCol] : '') || '';
            const rowOfficer = (officerCol >= 0 ? row[officerCol] : '') || '';
            const rowSub = (subCol >= 0 ? row[subCol] : '') || '';
            const rowFeeder = (feederCol >= 0 ? row[feederCol] : '') || '';
            const ctr = ctrCol >= 0 ? row[ctrCol] || '' : '';
            const oc = ocCol >= 0 ? row[ocCol] || '' : '';
            const ef = efCol >= 0 ? row[efCol] || '' : '';
            const relayRemark = relayRemarkCol >= 0 ? row[relayRemarkCol] || '' : '';
            const adminSir = adminSirCol >= 0 ? row[adminSirCol] || '' : '';
            const supRemarks = supRemarksCol >= 0 ? row[supRemarksCol] || '' : '';

            // User created entry
            if (matchesUser(rowOfficer)) {
              activities.push({
                id: `relay-entry-${i}`,
                module: 'RELAY',
                moduleLabel: 'Relay Protection & SIR',
                type: 'ENTRY_CREATED',
                date: rowDate,
                time: rowTime,
                substation: rowSub,
                feederOrEquipment: rowFeeder,
                details: `CTR: ${ctr || '—'} | O/C: ${oc || '—'} | E/F: ${ef || '—'} ${relayRemark ? `(${relayRemark})` : ''}`,
                statusOrTicket: adminSir ? `Admin SIR: ${adminSir}` : 'Submitted',
              });
            }

            // User gave remark / SIR
            if (matchesUser(adminSir) || matchesUser(supRemarks)) {
              activities.push({
                id: `relay-remark-${i}`,
                module: 'RELAY',
                moduleLabel: 'Relay Protection & SIR',
                type: 'REMARK_GIVEN',
                date: rowDate,
                time: rowTime,
                substation: rowSub,
                feederOrEquipment: rowFeeder,
                details: `Supervisory Remark / SIR given on Relay record #${i}`,
                remarkContent: [adminSir, supRemarks].filter(Boolean).join(' | '),
                targetEntry: `Feeder: ${rowFeeder}, Substation: ${rowSub} (Logged by: ${rowOfficer})`,
              });
            }
          }
        }
      } catch (err) {
        console.warn('Could not read relay sheet for activity:', err);
      }
    }

    // 3. BREAKER MAINTENANCE SHEET
    if (breakerSheetTitle) {
      try {
        const rows = batchData.get(`'${breakerSheetTitle}'!A1:Z500`) || [];
        if (rows.length > 1) {
          const headers = (rows[0] || []).map((h: any) => (h || '').toString().trim().toLowerCase());
          const dateCol = headers.findIndex((h) => h.includes('date'));
          const timeCol = headers.findIndex((h) => h.includes('time'));
          const officerCol = headers.findIndex((h) => h.includes('officer') || h.includes('operator'));
          const subCol = headers.findIndex((h) => h.includes('substation') || h.includes('sub-station'));
          const feederCol = headers.findIndex((h) => h.includes('feeder name') || h.includes('outgoing'));
          const defectCol = headers.findIndex((h) => h.includes('defect') && !h.includes('reported by'));
          const ticketIdCol = headers.findIndex((h) => h.includes('ticket id') || h === 'ticket');
          const ticketStatusCol = headers.findIndex((h) => h.includes('ticket status'));
          const reportedByCol = headers.findIndex((h) => h.includes('reported by') || h.includes('defect reported'));
          const actionCol = headers.findIndex((h) => h.includes('action taken') && !h.includes('action taken by'));
          const actionByCol = headers.findIndex((h) => h.includes('action taken by') || h.includes('action by'));
          const remarkCol = headers.findIndex((h) => h.includes('supervisory') || h.includes('supervision') || (h.includes('remark') && !h.includes('given by')));
          const remarkByCol = headers.findIndex((h) => h.includes('remark given by') || h.includes('reviewer'));

          for (let i = 1; i < rows.length; i++) {
            const row = rows[i];
            if (!row || row.length === 0) continue;

            const rowDate = (dateCol >= 0 ? row[dateCol] : '') || '';
            const rowTime = (timeCol >= 0 ? row[timeCol] : '') || '';
            const rowOfficer = (officerCol >= 0 ? row[officerCol] : '') || '';
            const rowSub = (subCol >= 0 ? row[subCol] : '') || '';
            const rowFeeder = (feederCol >= 0 ? row[feederCol] : '') || '';
            const defect = (defectCol >= 0 ? row[defectCol] : '') || '';
            const ticketId = (ticketIdCol >= 0 ? row[ticketIdCol] : '') || '';
            const ticketStatus = (ticketStatusCol >= 0 ? row[ticketStatusCol] : '') || '';
            const reportedBy = (reportedByCol >= 0 ? row[reportedByCol] : '') || '';
            const actionTaken = (actionCol >= 0 ? row[actionCol] : '') || '';
            const actionBy = (actionByCol >= 0 ? row[actionByCol] : '') || '';
            const remark = (remarkCol >= 0 ? row[remarkCol] : '') || '';
            const remarkBy = (remarkByCol >= 0 ? row[remarkByCol] : '') || '';

            // User created entry or reported defect
            if (matchesUser(rowOfficer) || matchesUser(reportedBy)) {
              activities.push({
                id: `breaker-entry-${i}`,
                module: 'BREAKER',
                moduleLabel: 'Breaker Maintenance',
                type: 'ENTRY_CREATED',
                date: rowDate,
                time: rowTime,
                substation: rowSub,
                feederOrEquipment: rowFeeder,
                details: `Defect: ${defect || 'Maintenance Entry'}`,
                statusOrTicket: ticketId ? `${ticketId} (${ticketStatus || 'OPEN'})` : 'Direct Entry',
              });
            }

            // User resolved ticket
            if (matchesUser(actionBy)) {
              activities.push({
                id: `breaker-action-${i}`,
                module: 'BREAKER',
                moduleLabel: 'Breaker Maintenance',
                type: 'REMARK_GIVEN',
                date: rowDate,
                time: rowTime,
                substation: rowSub,
                feederOrEquipment: rowFeeder,
                details: `Resolved Defect Ticket: ${actionTaken}`,
                remarkContent: `Action Taken: ${actionTaken} (Ticket: ${ticketId})`,
                targetEntry: `Defect: ${defect} at ${rowSub} - ${rowFeeder}`,
              });
            }

            // User gave supervisory remark
            if (matchesUser(remarkBy) || (remark && matchesUser(remark))) {
              activities.push({
                id: `breaker-remark-${i}`,
                module: 'BREAKER',
                moduleLabel: 'Breaker Maintenance',
                type: 'REMARK_GIVEN',
                date: rowDate,
                time: rowTime,
                substation: rowSub,
                feederOrEquipment: rowFeeder,
                details: `Supervision Remark on Breaker Maintenance`,
                remarkContent: remark,
                targetEntry: `${ticketId ? `Ticket ${ticketId} - ` : ''}${rowSub} / ${rowFeeder}`,
              });
            }
          }
        }
      } catch (err) {
        console.warn('Could not read breaker sheet for activity:', err);
      }
    }

    // 4. POWER TRANSFORMER MAINTENANCE SHEET
    if (xformerSheetTitle) {
      try {
        const rows = batchData.get(`'${xformerSheetTitle}'!A1:Z500`) || [];
        if (rows.length > 1) {
          const headers = (rows[0] || []).map((h: any) => (h || '').toString().trim().toLowerCase());
          const dateCol = headers.findIndex((h) => h.includes('date'));
          const timeCol = headers.findIndex((h) => h.includes('time'));
          const officerCol = headers.findIndex((h) => h.includes('officer') || h.includes('operator'));
          const subCol = headers.findIndex((h) => h.includes('substation') || h.includes('sub-station'));
          const xformerCol = headers.findIndex((h) => h.includes('transformer') && !h.includes('power transformer maintenance'));
          const defectCol = headers.findIndex((h) => h.includes('defect') && !h.includes('reported by'));
          const ticketIdCol = headers.findIndex((h) => h.includes('ticket id') || h === 'ticket');
          const ticketStatusCol = headers.findIndex((h) => h.includes('ticket status'));
          const reportedByCol = headers.findIndex((h) => h.includes('reported by') || h.includes('defect reported'));
          const actionCol = headers.findIndex((h) => h.includes('action taken') && !h.includes('action taken by'));
          const actionByCol = headers.findIndex((h) => h.includes('action taken by') || h.includes('action by'));
          const remarkCol = headers.findIndex((h) => h.includes('supervisory') || h.includes('supervision') || (h.includes('remark') && !h.includes('given by')));
          const remarkByCol = headers.findIndex((h) => h.includes('remark given by') || h.includes('reviewer'));

          for (let i = 1; i < rows.length; i++) {
            const row = rows[i];
            if (!row || row.length === 0) continue;

            const rowDate = (dateCol >= 0 ? row[dateCol] : '') || '';
            const rowTime = (timeCol >= 0 ? row[timeCol] : '') || '';
            const rowOfficer = (officerCol >= 0 ? row[officerCol] : '') || '';
            const rowSub = (subCol >= 0 ? row[subCol] : '') || '';
            const xformerName = (xformerCol >= 0 ? row[xformerCol] : '') || 'Transformer';
            const defect = (defectCol >= 0 ? row[defectCol] : '') || '';
            const ticketId = (ticketIdCol >= 0 ? row[ticketIdCol] : '') || '';
            const ticketStatus = (ticketStatusCol >= 0 ? row[ticketStatusCol] : '') || '';
            const reportedBy = (reportedByCol >= 0 ? row[reportedByCol] : '') || '';
            const actionTaken = (actionCol >= 0 ? row[actionCol] : '') || '';
            const actionBy = (actionByCol >= 0 ? row[actionByCol] : '') || '';
            const remark = (remarkCol >= 0 ? row[remarkCol] : '') || '';
            const remarkBy = (remarkByCol >= 0 ? row[remarkByCol] : '') || '';

            if (matchesUser(rowOfficer) || matchesUser(reportedBy)) {
              activities.push({
                id: `transformer-entry-${i}`,
                module: 'TRANSFORMER',
                moduleLabel: 'Transformer Maintenance',
                type: 'ENTRY_CREATED',
                date: rowDate,
                time: rowTime,
                substation: rowSub,
                feederOrEquipment: xformerName,
                details: `Defect: ${defect || 'Transformer Maintenance Entry'}`,
                statusOrTicket: ticketId ? `${ticketId} (${ticketStatus || 'OPEN'})` : 'Direct Entry',
              });
            }

            if (matchesUser(actionBy)) {
              activities.push({
                id: `transformer-action-${i}`,
                module: 'TRANSFORMER',
                moduleLabel: 'Transformer Maintenance',
                type: 'REMARK_GIVEN',
                date: rowDate,
                time: rowTime,
                substation: rowSub,
                feederOrEquipment: xformerName,
                details: `Resolved Defect Ticket: ${actionTaken}`,
                remarkContent: `Action Taken: ${actionTaken} (Ticket: ${ticketId})`,
                targetEntry: `Defect: ${defect} at ${rowSub} - ${xformerName}`,
              });
            }

            if (matchesUser(remarkBy) || (remark && matchesUser(remark))) {
              activities.push({
                id: `transformer-remark-${i}`,
                module: 'TRANSFORMER',
                moduleLabel: 'Transformer Maintenance',
                type: 'REMARK_GIVEN',
                date: rowDate,
                time: rowTime,
                substation: rowSub,
                feederOrEquipment: xformerName,
                details: `Supervision Remark on Transformer Maintenance`,
                remarkContent: remark,
                targetEntry: `${ticketId ? `Ticket ${ticketId} - ` : ''}${rowSub} / ${xformerName}`,
              });
            }
          }
        }
      } catch (err) {
        console.warn('Could not read transformer sheet for activity:', err);
      }
    }

    // 5. POWER TRANSFORMER TESTING & PROFORMA SHEET
    if (xformerTestSheetTitle) {
      try {
        const rows = batchData.get(`'${xformerTestSheetTitle}'!A1:U500`) || [];
        if (rows.length > 1) {
          const headers = (rows[0] || []).map((h: any) => (h || '').toString().trim().toLowerCase());
          const dateCol = headers.findIndex((h) => h.includes('date'));
          const timeCol = headers.findIndex((h) => h.includes('time'));
          const officerCol = headers.findIndex((h) => h.includes('officer') || h.includes('name'));
          const subCol = headers.findIndex((h) => h.includes('substation') || h.includes('sub-station'));
          const xformerCol = headers.findIndex((h) => h.includes('transformer'));
          const typeCol = headers.findIndex((h) => h.includes('testing type'));
          const supRemCol = headers.findIndex((h) => h.includes('supervisory') || h.includes('sup.'));

          for (let i = 1; i < rows.length; i++) {
            const row = rows[i];
            if (!row || row.length === 0) continue;

            const rowDate = (dateCol >= 0 ? row[dateCol] : row[0]) || '';
            const rowTime = (timeCol >= 0 ? row[timeCol] : row[1]) || '';
            const rowOfficer = (officerCol >= 0 ? row[officerCol] : row[2]) || '';
            const rowSub = (subCol >= 0 ? row[subCol] : row[7]) || '';
            const xformerName = (xformerCol >= 0 ? row[xformerCol] : row[8]) || 'Transformer';
            const testingType = (typeCol >= 0 ? row[typeCol] : row[9]) || 'Proforma Testing';
            const supRemark = (supRemCol >= 0 ? row[supRemCol] : row[19]) || '';

            if (matchesUser(rowOfficer)) {
              activities.push({
                id: `xformer-test-entry-${i}`,
                module: 'TRANSFORMER_TESTING',
                moduleLabel: 'Power Transformer Testing',
                type: 'ENTRY_CREATED',
                date: rowDate,
                time: rowTime,
                substation: rowSub,
                feederOrEquipment: xformerName,
                details: `${testingType} (Logged by: ${rowOfficer})`,
                statusOrTicket: supRemark ? 'Reviewed' : 'Submitted',
              });
            }

            if (supRemark && matchesUser(supRemark)) {
              activities.push({
                id: `xformer-test-remark-${i}`,
                module: 'TRANSFORMER_TESTING',
                moduleLabel: 'Power Transformer Testing',
                type: 'REMARK_GIVEN',
                date: rowDate,
                time: rowTime,
                substation: rowSub,
                feederOrEquipment: xformerName,
                details: `Supervisory Remark on Transformer Testing Proforma`,
                remarkContent: supRemark,
                targetEntry: `${rowSub} / ${xformerName} (${testingType})`,
              });
            }
          }
        }
      } catch (err) {
        console.warn('Could not read transformer testing sheet for activity:', err);
      }
    }

    // Sort newest first by default
    const parseDateToMs = (dStr?: string) => {
      if (!dStr) return 0;
      const clean = dStr.trim().replace(/\//g, '-');
      const dmy = clean.match(/^(\d{1,2})-(\d{1,2})-(\d{4})/);
      if (dmy) {
        return new Date(`${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`).getTime();
      }
      const ymd = clean.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
      if (ymd) {
        return new Date(`${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`).getTime();
      }
      return 0;
    };

    activities.sort((a, b) => parseDateToMs(b.date) - parseDateToMs(a.date));

    const entriesCreated = activities.filter((a) => a.type === 'ENTRY_CREATED');
    const remarksGiven = activities.filter((a) => a.type === 'REMARK_GIVEN');

    return NextResponse.json({
      success: true,
      stats: {
        total: activities.length,
        entriesCreated: entriesCreated.length,
        remarksGiven: remarksGiven.length,
      },
      activities,
    });
  } catch (err: any) {
    console.error('Failed to get user activity:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

