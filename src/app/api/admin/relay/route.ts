import { NextResponse } from 'next/server';
import { getGoogleSheets, SPREADSHEET_ID } from '@/lib/sheets';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const sheets = getGoogleSheets();
    const meta = await sheets.spreadsheets.get({ spreadsheetId: SPREADSHEET_ID });
    
    // Find relay sheet tab
    const relaySheet = meta.data.sheets?.find(s => 
      s.properties?.title?.toLowerCase().includes('realy') || 
      s.properties?.title?.toLowerCase().includes('relay')
    );

    const sheetTitle = relaySheet?.properties?.title || 'Realy protrection';

    const dateObj = new Date();
    const currentDateStr = `${dateObj.getDate().toString().padStart(2, '0')}/${(dateObj.getMonth() + 1).toString().padStart(2, '0')}/${dateObj.getFullYear()}`;
    const currentTimeStr = `${dateObj.getHours().toString().padStart(2, '0')}:${dateObj.getMinutes().toString().padStart(2, '0')}`;

    // Read header row from relay sheet to match columns dynamically
    const headerRes = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: `'${sheetTitle}'!1:1`,
    });
    const headers = headerRes.data.values?.[0] || [];

    const rowValues = headers.map((header) => {
      const h = (header || '').toString().trim().toLowerCase();
      if (h === 'date') return body.date || currentDateStr;
      if (h === 'time') return body.time || currentTimeStr;
      if (h.includes('admin sir') || h === 'admin sir') return body.adminSir || '';
      if (h.includes('admin') || h.includes('user')) return body.adminName || 'Admin';
      if (h.includes('clerk')) return body.clerkName || '';
      if (h.includes('division') && !h.includes('sub')) return body.division || '';
      if (h.includes('sub-division') || h.includes('sub division')) return body.subDivision || '';
      if (h.includes('substation') || h.includes('sub-station')) return body.substation || '';
      if (h.includes('incoming')) return body.incomingFeeder || '';
      if (h.includes('outgoing')) return body.outgoingFeeder || '';
      if (h === 'vr') return body.vr || '';
      if (h === 'vy') return body.vy || '';
      if (h === 'vb') return body.vb || '';
      if (h === 'ir') return body.ir || '';
      if (h === 'iy') return body.iy || '';
      if (h === 'ib') return body.ib || '';
      if (h === 'tg2 sir' || h === 'tg2 remark') return body.tg2Sir || '';
      if (h === 'ctr') return body.ctr || '';
      if (h === 'i>') return body.i_pickup || '';
      if (h === 't>') return body.t_delay || '';
      if (h === 'i>>') return body.i_highset || '';
      if (h === 't>>') return body.t_highset || '';
      if (h === 'io>') return body.io_pickup || '';
      if (h === 'to>') return body.to_delay || '';
      if (h === 'io>>') return body.io_highset || '';
      if (h === 'to>>') return body.to_highset || '';
      if (h.includes('relay remark') || h.includes('remark')) return body.relayRemark || '';
      if (h.includes('meter')) return body.meterNumber || '';
      return '';
    });

    // Append entry to Relay Protection sheet
    await sheets.spreadsheets.values.append({
      spreadsheetId: SPREADSHEET_ID,
      range: `'${sheetTitle}'!A:AA`,
      valueInputOption: 'USER_ENTERED',
      requestBody: {
        values: [rowValues],
      },
    });

    return NextResponse.json({ 
      success: true, 
      message: 'Relay Protection entry saved to Google Sheets successfully' 
    });
  } catch (error: any) {
    console.error('Failed to save relay protection entry:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
