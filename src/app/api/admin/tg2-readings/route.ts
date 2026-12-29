import { NextResponse } from 'next/server';
import {
  getGoogleSheets,
  SPREADSHEET_ID,
  getIndianDateTime,
  getCachedSpreadsheetMeta,
  cachedValuesGet,
  cachedValuesBatchGet,
  withSheetsRetry,
  invalidateSheetCache,
} from '@/lib/sheets';
import { normalizeRoleAndAuthority, canRemarkOnEntry, Authority, Role } from '@/lib/rbac';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const action = searchParams.get('action');
    const targetDate = searchParams.get('date'); // e.g. 19-10-2026 or 2026-10-19
    const substation = searchParams.get('substation');
    const incoming = searchParams.get('incoming');
    const outgoing = searchParams.get('outgoing');
    const fetchAll = searchParams.get('all') === 'true';

    const sheets = getGoogleSheets(true);
    const meta = await getCachedSpreadsheetMeta(sheets, SPREADSHEET_ID);
    const allSheets = meta.data.sheets || [];

    // 1. Identify all date-formatted sheets (D-M-YYYY or DD-MM-YYYY), sorted chronologically (oldest -> newest)
    const dateSheetRegex = /^\d{1,2}-\d{1,2}-\d{4}$/;
    const parseSheetDateMs = (title: string): number => {
      const m = title.trim().match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
      if (!m) return 0;
      const day = parseInt(m[1], 10);
      const month = parseInt(m[2], 10) - 1;
      const year = parseInt(m[3], 10);
      return new Date(year, month, day).getTime();
    };
    const dates = allSheets
      .map((s: any) => (s.properties?.title || '').trim())
      .filter((t: string) => dateSheetRegex.test(t))
      .sort((a: string, b: string) => parseSheetDateMs(a) - parseSheetDateMs(b));

    if (action === 'dates') {
      return NextResponse.json({ success: true, dates });
    }

    // Determine target sheets to scan BEFORE issuing batchGet
    let targetTabTitles: string[] = [];
    if (fetchAll) {
      targetTabTitles = dates;
    } else if (targetDate) {
      let cleanTab = targetDate.trim().replace(/\//g, '-');
      if (/^\d{4}-\d{2}-\d{2}$/.test(cleanTab)) {
        const [yyyy, mm, dd] = cleanTab.split('-');
        cleanTab = `${dd}-${mm}-${yyyy}`;
      }
      const matched = allSheets.find(
        (s: any) => (s.properties?.title || '').trim().toLowerCase() === cleanTab.toLowerCase()
      );
      if (matched) {
        targetTabTitles = [matched.properties?.title || cleanTab];
      }
    } else if (dates.length > 0) {
      targetTabTitles = [dates[dates.length - 1]]; // Default to latest
    }

    if (targetTabTitles.length === 0) {
      return NextResponse.json({ success: true, readings: [], message: 'No date sheets found' });
    }

    // Check which support tabs exist so batchGet never errors on missing tabs
    const hasUsersTab = allSheets.some((s: any) => (s.properties?.title || '').toLowerCase() === 'users');
    const hasMasterTab = allSheets.some((s: any) => (s.properties?.title || '').toLowerCase() === 'master_data');

    const batchRanges: string[] = [];
    if (hasUsersTab) batchRanges.push('Users!A2:E');
    if (hasMasterTab) batchRanges.push('Master_Data!A2:J');
    const realTabsSet = new Set(allSheets.map((s: any) => (s.properties?.title || '').toLowerCase()));
    targetTabTitles.forEach((tabTitle) => {
      if (realTabsSet.has(tabTitle.toLowerCase())) {
        batchRanges.push(`'${tabTitle}'!A1:Z500`);
      }
    });

    // Fetch ALL required tabs in a SINGLE batchGet call (cached for 45s)
    const batchData =
      batchRanges.length > 0
        ? await cachedValuesBatchGet(sheets, SPREADSHEET_ID, batchRanges)
        : new Map<string, any[][]>();

    // 2. Map Users table
    const userRoleMap = new Map<string, { role: Role; authority: Authority }>();
    if (hasUsersTab) {
      const uRows = batchData.get('Users!A2:E') || [];
      uRows.forEach((u) => {
        const username = (u[0] || '').trim().toLowerCase();
        const rawRole = (u[2] || '').trim();
        const fullName = (u[3] || '').trim();
        const normalized = normalizeRoleAndAuthority(rawRole, '', fullName);
        if (username) userRoleMap.set(username, normalized);
        if (fullName) userRoleMap.set(fullName.toLowerCase(), normalized);
      });
    }

    // 3. Map Master_Data
    const masterRows: string[][] = hasMasterTab ? batchData.get('Master_Data!A2:J') || [] : [];

    const readings: any[] = [];

    // Scan the designated date sheet(s) from batchGet results
    for (const tabTitle of targetTabTitles) {
      try {
        const rows = batchData.get(`'${tabTitle}'!A1:Z500`) || [];
        if (rows.length <= 1) continue;

        const headers = (rows[0] || []).map((h) => (h || '').toString().trim().toLowerCase());
        const findCol = (name: string) => headers.findIndex((h) => h.includes(name.toLowerCase()));

        const dateCol = findCol('date');
        const timeCol = findCol('time');
        const clerkCol = headers.findIndex((h) => h.includes('clerk') || h.includes('user'));
        const subCol = headers.findIndex((h) => h.includes('substation') || h.includes('sub-station'));
        const incCol = findCol('incoming');
        const outCol = findCol('outgoing');
        const meterCol = headers.findIndex(
          (h) => h.includes('meter make') || h.includes('meter type') || h.includes('meter')
        );
        const vrCol = headers.findIndex((h) => h === 'vr');
        const vyCol = headers.findIndex((h) => h === 'vy');
        const vbCol = headers.findIndex((h) => h === 'vb');
        const irCol = headers.findIndex((h) => h === 'ir');
        const iyCol = headers.findIndex((h) => h === 'iy');
        const ibCol = headers.findIndex((h) => h === 'ib');
        const sirCol = headers.findIndex((h) => h === 'sir');
        const remarkCol = headers.findIndex(
          (h) => h.includes('supervisory') || (h.includes('remark') && h !== 'sir')
        );

        for (let i = 1; i < rows.length; i++) {
          const row = rows[i];
          if (!row || row.length === 0) continue;

          const rowSub = (row[subCol >= 0 ? subCol : 3] || '').toString().trim();
          const rowInc = (row[incCol >= 0 ? incCol : 4] || '').toString().trim();
          const rowOut = (row[outCol >= 0 ? outCol : 5] || '').toString().trim();

          const subMatch =
            !substation ||
            rowSub.toLowerCase().includes(substation.toLowerCase()) ||
            substation.toLowerCase().includes(rowSub.toLowerCase());
          const incMatch = !incoming || rowInc.toLowerCase() === incoming.toLowerCase();
          const outMatch =
            !outgoing ||
            rowOut.toLowerCase().includes(outgoing.toLowerCase()) ||
            outgoing.toLowerCase().includes(rowOut.toLowerCase());

          if (subMatch && incMatch && outMatch) {
            const matchedMaster = masterRows.find((m) => {
              const mSub = (m[2] || '').trim().toLowerCase();
              const mInc = (m[3] || '').trim().toLowerCase();
              const mOut = (m[6] || '').trim().toLowerCase();

              const isSub =
                mSub === rowSub.toLowerCase() ||
                (mSub && rowSub && (mSub.includes(rowSub.toLowerCase()) || rowSub.toLowerCase().includes(mSub)));
              const isInc = mInc === rowInc.toLowerCase();

              let isOut = false;
              if (!rowOut || rowOut === '(Main Incomer)') {
                isOut = !mOut || mOut.includes('incom');
              } else if (mOut) {
                isOut =
                  mOut === rowOut.toLowerCase() ||
                  mOut.includes(rowOut.toLowerCase()) ||
                  rowOut.toLowerCase().includes(mOut);
              }
              return isSub && isInc && isOut;
            });

            const fallbackSubMaster = !matchedMaster
              ? masterRows.find((m) => {
                  const mSub = (m[2] || '').trim().toLowerCase();
                  return (
                    mSub === rowSub.toLowerCase() ||
                    (mSub && rowSub && (mSub.includes(rowSub.toLowerCase()) || rowSub.toLowerCase().includes(mSub)))
                  );
                })
              : undefined;

            const resolvedDivision = ((matchedMaster?.[0] || fallbackSubMaster?.[0] || '') as string).trim();
            const resolvedSubDivision = ((matchedMaster?.[1] || fallbackSubMaster?.[1] || '') as string).trim();

            // Resolve Meter Number & Make
            let meterNumber = '';
            let meterMake = '';

            if (meterCol >= 0 && row[meterCol]) {
              const rawMeter = row[meterCol].toString().trim();
              const matchParen = rawMeter.match(/\(([^)]+)\)/);
              if (matchParen) {
                meterNumber = matchParen[1].trim();
                meterMake = rawMeter.replace(/\([^)]+\)/, '').trim();
              } else if (rawMeter) {
                meterMake = rawMeter;
              }
            }

            if (!meterNumber && matchedMaster) {
              meterNumber = (matchedMaster[8] || '').trim();
              if (!meterMake) meterMake = (matchedMaster[9] || '').trim();
            }

            const rawClerk = (row[clerkCol >= 0 ? clerkCol : 2] || '').toString().trim();
            const uInfo =
              userRoleMap.get(rawClerk.toLowerCase()) ||
              (rawClerk.toUpperCase().includes('JMT') || rawClerk.toUpperCase().includes('TEST')
                ? { role: 'JMT' as Role, authority: 'TEST' as Authority }
                : { role: 'SSO_TG2' as Role, authority: 'DISTRIBUTION' as Authority });

            const rowDate = (row[dateCol >= 0 ? dateCol : 0] || tabTitle).toString().trim();
            const rowTime = (row[timeCol >= 0 ? timeCol : 1] || '').toString().trim();

            readings.push({
              id: `${tabTitle}_${i}`,
              rowIndex: i + 1, // 1-based row index in this specific date sheet
              sheetTitle: tabTitle,
              date: rowDate,
              time: rowTime,
              clerkName: rawClerk,
              officerName: rawClerk,
              role: uInfo.role,
              authority: uInfo.authority,
              division: resolvedDivision,
              subDivision: resolvedSubDivision,
              substation: rowSub,
              incomingFeeder: rowInc,
              outgoingFeeder: rowOut || '(Main Incomer)',
              meterNumber: meterNumber || '—',
              meterMake: meterMake || '—',
              vr: (row[vrCol >= 0 ? vrCol : 12] || '').toString().trim(),
              vy: (row[vyCol >= 0 ? vyCol : 13] || '').toString().trim(),
              vb: (row[vbCol >= 0 ? vbCol : 14] || '').toString().trim(),
              ir: (row[irCol >= 0 ? irCol : 15] || '').toString().trim(),
              iy: (row[iyCol >= 0 ? iyCol : 16] || '').toString().trim(),
              ib: (row[ibCol >= 0 ? ibCol : 17] || '').toString().trim(),
              sir: (row[sirCol >= 0 ? sirCol : 18] || '').toString().trim(),
              supervisoryRemarks: (
                row[remarkCol >= 0 ? remarkCol : 19] ||
                row[sirCol >= 0 ? sirCol + 1 : 19] ||
                ''
              )
                .toString()
                .trim(),
            });
          }
        }
      } catch (err) {
        console.warn(`Could not read sheet ${tabTitle}:`, err);
      }
    }

    return NextResponse.json({ success: true, readings });
  } catch (error: any) {
    console.error('Error fetching TG2 readings for admin:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

/**
 * Helper to convert column index to Excel column letters (0 -> A, 19 -> T, etc.)
 */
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

/**
 * PATCH: Add a Supervisory Remark to an Instantaneous (V & I) telemetry entry
 */
export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const { sheetTitle, rowIndex, entryAuthority, remark, userRole, userAuthority, userName } = body;

    if (!sheetTitle || !rowIndex || !remark) {
      return NextResponse.json(
        { success: false, error: 'Sheet title, row index, and remark text are required.' },
        { status: 400 }
      );
    }

    const { role: uRole, authority: uAuth } = normalizeRoleAndAuthority(userRole, userAuthority);
    const { authority: targetAuth } = normalizeRoleAndAuthority('', entryAuthority);

    // Cross-Authority Governance: Distribution officers cannot remark on Test Authority entries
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

    const { dateStr, timeStr } = getIndianDateTime();
    const formattedStamp = `[${dateStr} ${timeStr} - ${userName || 'Officer'} (${uRole}, ${uAuth})]: ${remark.trim()}`;

    const sheets = getGoogleSheets();

    // 1. Fetch header row of the date sheet (cached)
    const headerRes = await cachedValuesGet(sheets, SPREADSHEET_ID, `'${sheetTitle}'!1:1`);
    const headers = (headerRes.data.values?.[0] || []).map((h: any) =>
      (h || '').toString().trim().toLowerCase()
    );

    let remarkColIdx = headers.findIndex(
      (h: string) => h.includes('supervisory') || (h.includes('remark') && h !== 'sir')
    );

    if (remarkColIdx < 0) {
      // Append header "Supervisory Remarks" at column T (or after existing headers)
      remarkColIdx = Math.max(headers.length, 19);
      const colLetter = getColLetter(remarkColIdx);
      await withSheetsRetry(() =>
        sheets.spreadsheets.values.update({
          spreadsheetId: SPREADSHEET_ID,
          range: `'${sheetTitle}'!${colLetter}1`,
          valueInputOption: 'USER_ENTERED',
          requestBody: { values: [['Supervisory Remarks']] },
        })
      );
    }

    const colLetter = getColLetter(remarkColIdx);
    const cellRange = `'${sheetTitle}'!${colLetter}${rowIndex}`;

    let existingRemark = '';
    try {
      const cur = await withSheetsRetry(() =>
        sheets.spreadsheets.values.get({
          spreadsheetId: SPREADSHEET_ID,
          range: cellRange,
        })
      );
      existingRemark = (cur.data.values?.[0]?.[0] || '').toString().trim();
    } catch {}

    const updatedRemark = existingRemark ? `${existingRemark}\n${formattedStamp}` : formattedStamp;

    await withSheetsRetry(() =>
      sheets.spreadsheets.values.update({
        spreadsheetId: SPREADSHEET_ID,
        range: cellRange,
        valueInputOption: 'USER_ENTERED',
        requestBody: { values: [[updatedRemark]] },
      })
    );

    invalidateSheetCache(sheetTitle);

    return NextResponse.json({
      success: true,
      message: 'Supervisory remark logged to datewise telemetry sheet successfully.',
      updatedRemark,
    });
  } catch (err: any) {
    console.error('Failed to update remark on telemetry reading:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
