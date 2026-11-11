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
import { normalizeRoleAndAuthority, canFillTelemetry } from '@/lib/rbac';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    
    // Authenticate with Google (Read/Write access required to create daily tabs and append rows)
    const sheets = getGoogleSheets();
    
    const rawRole = (body.userRole || body.role || '').toString().trim();
    const rawAuth = (body.authority || '').toString().trim();
    const { role, authority } = normalizeRoleAndAuthority(rawRole, rawAuth);

    // 1. If Admin is submitting new Master Data, append directly to Master_Data tab (or QA store)
    if (role === 'ADMIN' && (body.action === 'master' || body.type === 'master')) {
      const masterRow = [
        (body.division || '').toString().trim(),
        (body.sub_division || '').toString().trim(),
        (body.substation || '').toString().trim(),
        (body.incoming_feeder || '').toString().trim(),
        (body.power_transformer || '').toString().trim(),
        (body.capacity || '').toString().trim(),
        (body.outgoing_feeder || '').toString().trim(),
        (body.feeder_nature || '').toString().trim(),
        (body.meter_number || '').toString().trim(),
        (body.meter_make || '').toString().trim()
      ];

      await withSheetsRetry(() =>
        sheets.spreadsheets.values.append({
          spreadsheetId: SPREADSHEET_ID,
          range: 'Master_Data!A:J',
          valueInputOption: 'USER_ENTERED',
          insertDataOption: 'INSERT_ROWS',
          requestBody: {
            values: [masterRow],
          },
        })
      );

      invalidateSheetCache('Master_Data');

      return NextResponse.json({ 
        success: true, 
        message: 'New feeder configuration added to Master_Data successfully' 
      });
    }

    // Role verification for telemetry form filling
    if (!canFillTelemetry(role, authority)) {
      return NextResponse.json({
        success: false,
        error: `Access Denied: Role "${role}" (${authority} Authority) is not authorized to submit instantaneous telemetry readings. (Authorized: Distribution Authority officers, JMT, JE Test, and Admin).`
      }, { status: 403 });
    }

    // Get current Date & Time in Indian Standard Time (IST / Asia/Kolkata)
    // Ensures Vercel's UTC server writes accurate Indian substation time
    const { dateStr, timeStr, tabTitle } = getIndianDateTime();

    // 1. Check if a tab for today already exists (cached)
    const sheetMeta = await getCachedSpreadsheetMeta(sheets, SPREADSHEET_ID);
    const allSheets = sheetMeta.data.sheets || [];
    const sheetExists = allSheets.some(
      (s: any) => s.properties?.title === tabTitle
    );

    // 2. If it doesn't exist, create it and inherit headers & formulas from previous sheet
    if (!sheetExists) {
      const newSheetId = Math.floor(Math.random() * 10000000) + 1;

      await withSheetsRetry(() =>
        sheets.spreadsheets.batchUpdate({
          spreadsheetId: SPREADSHEET_ID,
          requestBody: {
            requests: [
              {
                addSheet: {
                  properties: { 
                    sheetId: newSheetId,
                    title: tabTitle 
                  }
                }
              }
            ]
          }
        })
      );

      // Find the most recent previous date sheet (format DD-MM-YYYY)
      const dateSheetRegex = /^\d{2}-\d{2}-\d{4}$/;
      const prevDateSheets = allSheets
        .map((s: any) => s.properties?.title || '')
        .filter((t: string) => dateSheetRegex.test(t) && t !== tabTitle);

      let headersToUse = [
        'Date', 'Time', 'Clerk Name', 'Substation', 'Incoming Feeder', 'Outgoing Feeder', 'Project Area', 
        'Meter Make Type', 'Energy Assessed', 'Total Energy Consumption', '%', 'TYPE',
        'Vr', 'Vy', 'Vb', 'Ir', 'Iy', 'Ib', 'SIR'
      ];
      let row2Formulas: (string | null)[] = [];

      if (prevDateSheets.length > 0) {
        const latestPrevTab = prevDateSheets[prevDateSheets.length - 1];
        try {
          const prevRes = await cachedValuesGet(sheets, SPREADSHEET_ID, `'${latestPrevTab}'!1:2`, {
            valueRenderOption: 'FORMULA',
          });
          if (prevRes.data.values && prevRes.data.values[0] && prevRes.data.values[0].length > 0) {
            headersToUse = prevRes.data.values[0];
          }
          if (prevRes.data.values && prevRes.data.values[1]) {
            row2Formulas = prevRes.data.values[1].map((cell: any) => 
              typeof cell === 'string' && cell.startsWith('=') ? cell : null
            );
          }
        } catch (e) {
          console.warn("Could not copy from previous sheet, using default headers:", e);
        }
      }

      // Add Headers to the new sheet
      await withSheetsRetry(() =>
        sheets.spreadsheets.values.update({
          spreadsheetId: SPREADSHEET_ID,
          range: `${tabTitle}!1:1`,
          valueInputOption: 'USER_ENTERED',
          requestBody: {
            values: [headersToUse]
          }
        })
      );

      // If previous sheet had formulas in row 2 (e.g. ARRAYFORMULA or custom calculation), copy them
      if (row2Formulas.some(f => f !== null)) {
        await withSheetsRetry(() =>
          sheets.spreadsheets.values.update({
            spreadsheetId: SPREADSHEET_ID,
            range: `${tabTitle}!2:2`,
            valueInputOption: 'USER_ENTERED',
            requestBody: {
              values: [row2Formulas.map(f => f || '')]
            }
          })
        );
      }

      const totalCols = Math.max(headersToUse.length, 19);

      // Add Dropdown Filters and Formatting to the Header Row
      await withSheetsRetry(() =>
        sheets.spreadsheets.batchUpdate({
          spreadsheetId: SPREADSHEET_ID,
          requestBody: {
            requests: [
              {
                setBasicFilter: {
                  filter: {
                    range: {
                      sheetId: newSheetId,
                      startRowIndex: 0,
                      endRowIndex: 1000,
                      startColumnIndex: 0,
                      endColumnIndex: totalCols
                    }
                  }
                }
              },
              {
                repeatCell: {
                  range: {
                    sheetId: newSheetId,
                    startRowIndex: 0,
                    endRowIndex: 1,
                    startColumnIndex: 0,
                    endColumnIndex: totalCols
                  },
                  cell: {
                    userEnteredFormat: {
                      textFormat: { bold: true }
                    }
                  },
                  fields: "userEnteredFormat(textFormat)"
                }
              }
            ]
          }
        })
      );

      invalidateSheetCache(tabTitle, SPREADSHEET_ID, true);
    }

    // 3. Prepare the row data to append
    const clerkName = body.username || 'System';
    let mRow: string[] = [];

    if (body.target_feeder !== undefined && body.target_feeder !== null && body.target_feeder !== '') {
      const masterResponse = await cachedValuesGet(sheets, SPREADSHEET_ID, 'Master_Data!A2:J');
      const masterRows = masterResponse.data.values || [];
      const selectedIndex = parseInt(body.target_feeder, 10);
      mRow = masterRows[selectedIndex] || [];
    }

    // 4. Fetch the target sheet's actual header row to map columns dynamically (cached)
    const headerRes = await cachedValuesGet(sheets, SPREADSHEET_ID, `'${tabTitle}'!1:1`);
    const headers: string[] = headerRes.data.values?.[0] || [];

    let rowValues: string[] = [];

    if (headers.length > 0) {
      rowValues = headers.map((header) => {
        const h = (header || '').toString().trim().toLowerCase();
        if (h === 'date') return dateStr;
        if (h === 'time') return timeStr;
        if (h.includes('clerk') || h.includes('user') || h.includes('name')) return clerkName;
        if (h.includes('division') && !h.includes('sub')) return mRow[0] || body.division || '';
        if (h.includes('sub-division') || h.includes('sub division')) return mRow[1] || body.sub_division || '';
        if (h.includes('substation') || h.includes('sub-station') || h.includes('sub station')) return mRow[2] || body.substation || '';
        if (h.includes('incoming')) return mRow[3] || body.incoming_feeder || '';
        if (h.includes('outgoing')) return mRow[6] || body.outgoing_feeder || '';
        if (h.includes('nature') || h.includes('area') || h.includes('project')) return mRow[7] || body.project_area || '';
        if (h.includes('meter number') || h.includes('meter no')) return mRow[8] || '';
        if (h.includes('meter make') || h.includes('meter type')) return mRow[9] ? `${mRow[9]}${mRow[8] ? ' (' + mRow[8] + ')' : ''}` : (body.meter_type || '');
        if (h.includes('transformer')) return mRow[4] || '';
        if (h.includes('capacity')) return mRow[5] || '';
        if (h.includes('assessed')) return body.energy_assessed || '0';
        if (h.includes('consumption') || h.includes('total energy')) return body.total_energy || '';
        if (h === '%') return body.percentage || '';
        if (h === 'type') return mRow[6] ? 'O/G' : (mRow[3] ? 'I/C' : (body.type || ''));
        if (h === 'vr') return body.vr || '';
        if (h === 'vy') return body.vy || '';
        if (h === 'vb') return body.vb || '';
        if (h === 'ir') return body.ir || '';
        if (h === 'iy') return body.iy || '';
        if (h === 'ib') return body.ib || '';
        if (h === 'sir' || h.includes('remark')) return body.sir || '';
        return '';
      });
    } else {
      // Fallback if headers are empty
      rowValues = [
        dateStr,
        timeStr,
        clerkName,
        mRow[2] || body.substation || '',
        mRow[3] || body.incoming_feeder || '',
        mRow[6] || body.outgoing_feeder || '',
        mRow[7] || body.project_area || '',
        mRow[9] ? `${mRow[9]} (${mRow[8] || ''})` : (body.meter_type || ''),
        body.energy_assessed || '0',
        body.total_energy || '',
        body.percentage || '',
        mRow[6] ? 'O/G' : 'I/C',
        body.vr || '',
        body.vy || '',
        body.vb || '',
        body.ir || '',
        body.iy || '',
        body.ib || '',
        body.sir || ''
      ];
    }

    // 5. Append the data to today's sheet
    await withSheetsRetry(() =>
      sheets.spreadsheets.values.append({
        spreadsheetId: SPREADSHEET_ID,
        range: `${tabTitle}!A:Z`,
        valueInputOption: 'USER_ENTERED',
        requestBody: {
          values: [rowValues],
        },
      })
    );

    invalidateSheetCache(tabTitle);

    return NextResponse.json({ success: true, message: 'Data synced to Google Sheets successfully' });
  } catch (error: any) {
    console.error('Failed to sync to Google Sheets:', error);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}
