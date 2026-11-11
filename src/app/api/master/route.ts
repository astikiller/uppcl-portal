import { NextResponse } from 'next/server';
import {
  getGoogleSheets,
  SPREADSHEET_ID,
  cachedValuesGet,
  withSheetsRetry,
  invalidateSheetCache,
} from '@/lib/sheets';

export async function GET() {
  try {
    const sheets = getGoogleSheets(true);
    
    // Read the Master_Data tab (Columns A to J: Division, Sub-Division, Substation, Incoming Feeder, Power Transformer, Capacity, Outgoing Feeder, Feeder Nature, Meter Number, Meter Make)
    const response = await cachedValuesGet(sheets, SPREADSHEET_ID, 'Master_Data!A2:J');

    const rows = response.data.values || [];
    
    // Format into an array of objects for cascading dropdowns
    const data = rows.map((row, index) => ({
      id: index, // Row index in Master_Data array
      division: (row[0] || '').trim(),
      subDivision: (row[1] || '').trim(),
      substation: (row[2] || '').trim(),
      incomingFeeder: (row[3] || '').trim(),
      powerTransformer: (row[4] || '').trim(),
      capacity: (row[5] || '').trim(),
      outgoingFeeder: (row[6] || '').trim(),
      feederNature: (row[7] || '').trim(),
      meterNumber: (row[8] || '').trim(),
      meterMake: (row[9] || '').trim()
    })).filter(row => row.division !== '' || row.substation !== '');

    return NextResponse.json({ success: true, data });
  } catch (error: any) {
    console.error('Failed to fetch Master Data:', error);
    return NextResponse.json(
      { success: false, error: 'Master_Data tab not found or inaccessible. Please ensure you have created a tab named "Master_Data" in your Google Sheet.' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();

    const sheets = getGoogleSheets();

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
      (body.meter_make || '').toString().trim(),
    ];

    // Append to Master_Data tab (Columns A to J)
    const appendRes = await withSheetsRetry(() =>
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
      message: 'New feeder configuration added to Master_Data successfully',
      updatedRange: appendRes.data.updates?.updatedRange,
    });
  } catch (error: any) {
    console.error('Failed to append to Master_Data:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to save to Master_Data' },
      { status: 500 }
    );
  }
}
