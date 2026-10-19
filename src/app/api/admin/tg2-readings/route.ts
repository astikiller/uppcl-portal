import { NextResponse } from 'next/server';
import { getGoogleSheets, SPREADSHEET_ID } from '@/lib/sheets';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const action = searchParams.get('action');
    const targetDate = searchParams.get('date'); // e.g. 19-10-2026
    const substation = searchParams.get('substation');
    const incoming = searchParams.get('incoming');

    const sheets = getGoogleSheets(true);
    const meta = await sheets.spreadsheets.get({ spreadsheetId: SPREADSHEET_ID });
    const allSheets = meta.data.sheets || [];

    // 1. If requesting available dates
    if (action === 'dates') {
      const dateSheetRegex = /^\d{2}-\d{2}-\d{4}$/;
      const dates = allSheets
        .map(s => s.properties?.title || '')
        .filter(t => dateSheetRegex.test(t));
      return NextResponse.json({ success: true, dates });
    }

    if (!targetDate) {
      return NextResponse.json({ success: false, error: 'Date is required' }, { status: 400 });
    }

    // Clean date format for sheet title (DD-MM-YYYY)
    const cleanTabTitle = targetDate.replace(/\//g, '-');
    const sheetExists = allSheets.some(s => s.properties?.title === cleanTabTitle);

    if (!sheetExists) {
      return NextResponse.json({ 
        success: true, 
        readings: [], 
        message: `No entry sheet found for date ${cleanTabTitle}` 
      });
    }

    // Fetch entries from the target date sheet
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: `'${cleanTabTitle}'!A1:Z500`,
    });

    // Also fetch Master_Data to accurately populate meter number & meter make
    let masterRows: string[][] = [];
    try {
      const masterRes = await sheets.spreadsheets.values.get({
        spreadsheetId: SPREADSHEET_ID,
        range: 'Master_Data!A2:J',
      });
      masterRows = masterRes.data.values || [];
    } catch (e) {
      console.warn('Could not read Master_Data for meter numbers:', e);
    }

    const rows = res.data.values || [];
    if (rows.length <= 1) {
      return NextResponse.json({ success: true, readings: [] });
    }

    const headers = (rows[0] || []).map(h => (h || '').toString().trim().toLowerCase());

    const findCol = (name: string) => headers.findIndex(h => h.includes(name.toLowerCase()));
    
    const dateCol = findCol('date');
    const timeCol = findCol('time');
    const clerkCol = headers.findIndex(h => h.includes('clerk') || h.includes('user'));
    const subCol = headers.findIndex(h => h.includes('substation') || h.includes('sub-station'));
    const incCol = findCol('incoming');
    const outCol = findCol('outgoing');
    const meterCol = headers.findIndex(h => h.includes('meter make') || h.includes('meter type') || h.includes('meter'));
    const vrCol = headers.findIndex(h => h === 'vr');
    const vyCol = headers.findIndex(h => h === 'vy');
    const vbCol = headers.findIndex(h => h === 'vb');
    const irCol = headers.findIndex(h => h === 'ir');
    const iyCol = headers.findIndex(h => h === 'iy');
    const ibCol = headers.findIndex(h => h === 'ib');
    const sirCol = headers.findIndex(h => h === 'sir' || h.includes('remark'));

    const readings = [];

    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row || row.length === 0) continue;

      const rowSub = (row[subCol >= 0 ? subCol : 3] || '').toString().trim();
      const rowInc = (row[incCol >= 0 ? incCol : 4] || '').toString().trim();
      const rowOut = (row[outCol >= 0 ? outCol : 5] || '').toString().trim();

      // Check if matches substation and incoming feeder filter
      const subMatch = !substation || rowSub.toLowerCase().includes(substation.toLowerCase()) || substation.toLowerCase().includes(rowSub.toLowerCase());
      const incMatch = !incoming || rowInc.toLowerCase() === incoming.toLowerCase();

      if (subMatch && incMatch) {
        // Resolve Meter Number & Make
        let meterNumber = '';
        let meterMake = '';

        // 1. First check daily sheet meter column (often formatted as "MAKE (METER_NO)")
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

        // 2. If meterNumber not in sheet text, look up in Master_Data
        if (!meterNumber) {
          const matchedMaster = masterRows.find(m => {
            const mSub = (m[2] || '').trim().toLowerCase();
            const mInc = (m[3] || '').trim().toLowerCase();
            const mOut = (m[6] || '').trim().toLowerCase();

            const isSub = mSub === rowSub.toLowerCase() || 
              (mSub && rowSub && (mSub.includes(rowSub.toLowerCase()) || rowSub.toLowerCase().includes(mSub)));
            const isInc = mInc === rowInc.toLowerCase();
            
            let isOut = false;
            if (!rowOut || rowOut === '(Main Incomer)') {
              isOut = !mOut || mOut.includes('incom');
            } else if (mOut) {
              isOut = mOut === rowOut.toLowerCase() || 
                      mOut.includes(rowOut.toLowerCase()) || 
                      rowOut.toLowerCase().includes(mOut);
            }
            return isSub && isInc && isOut;
          });

          if (matchedMaster) {
            meterNumber = (matchedMaster[8] || '').trim();
            if (!meterMake) meterMake = (matchedMaster[9] || '').trim();
          }
        }

        readings.push({
          id: i,
          date: row[dateCol >= 0 ? dateCol : 0] || cleanTabTitle,
          time: row[timeCol >= 0 ? timeCol : 1] || '',
          clerkName: row[clerkCol >= 0 ? clerkCol : 2] || '',
          substation: rowSub,
          incomingFeeder: rowInc,
          outgoingFeeder: rowOut || '(Main Incomer)',
          meterNumber: meterNumber || '',
          meterMake: meterMake || '',
          vr: row[vrCol >= 0 ? vrCol : 12] || '',
          vy: row[vyCol >= 0 ? vyCol : 13] || '',
          vb: row[vbCol >= 0 ? vbCol : 14] || '',
          ir: row[irCol >= 0 ? irCol : 15] || '',
          iy: row[iyCol >= 0 ? iyCol : 16] || '',
          ib: row[ibCol >= 0 ? ibCol : 17] || '',
          sir: row[sirCol >= 0 ? sirCol : 18] || '',
        });
      }
    }

    return NextResponse.json({ success: true, readings });
  } catch (error: any) {
    console.error('Error fetching TG2 readings for admin:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
