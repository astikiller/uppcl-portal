import { NextResponse } from 'next/server';
import { getGoogleSheets, SPREADSHEET_ID } from '@/lib/sheets';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const inputUsername = (body.username || '').toString().trim();
    const inputPassword = (body.password || '').toString().trim();
    const requestedRole = (body.role || '').toString().trim().toLowerCase();

    if (!inputUsername || !inputPassword) {
      return NextResponse.json(
        { success: false, error: 'Please enter both username and password.' },
        { status: 400 }
      );
    }

    const sheets = getGoogleSheets();
    const meta = await sheets.spreadsheets.get({ spreadsheetId: SPREADSHEET_ID });
    const allSheets = meta.data.sheets || [];

    // Locate Users sheet (case-insensitive)
    let usersSheet = allSheets.find(s => 
      (s.properties?.title || '').toLowerCase() === 'users'
    );

    // If Users tab doesn't exist, create and seed it
    if (!usersSheet) {
      const sheetId = Math.floor(Math.random() * 10000000) + 1;
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId: SPREADSHEET_ID,
        requestBody: {
          requests: [
            {
              addSheet: {
                properties: {
                  sheetId,
                  title: 'Users',
                  gridProperties: { rowCount: 100, columnCount: 10 }
                }
              }
            }
          ]
        }
      });

      const headers = ['Username', 'Password', 'Role', 'Full Name', 'Status'];
      const defaultUsers = [
        ['admin', 'admin123', 'admin', 'System Administrator', 'Active'],
        ['Astikiller', 'clerk123', 'clerk', 'Astikiller', 'Active'],
        ['ASTIKILLERR', 'clerk123', 'clerk', 'Astikillerr', 'Active']
      ];

      await sheets.spreadsheets.values.update({
        spreadsheetId: SPREADSHEET_ID,
        range: 'Users!A1:E4',
        valueInputOption: 'USER_ENTERED',
        requestBody: { values: [headers, ...defaultUsers] }
      });
    }

    // Read users from the Users sheet
    const usersRes = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: 'Users!A2:E50',
    });

    const userRows = usersRes.data.values || [];
    
    // Find matching user (case-insensitive for username convenience)
    const userRow = userRows.find(row => 
      (row[0] || '').toString().trim().toLowerCase() === inputUsername.toLowerCase()
    );

    if (!userRow) {
      return NextResponse.json(
        { 
          success: false, 
          error: `Username "${inputUsername}" not found. Please contact the administrator or check the Users sheet.` 
        },
        { status: 401 }
      );
    }

    const storedUsername = (userRow[0] || '').toString().trim();
    const storedPassword = (userRow[1] || '').toString().trim();
    const rawRole = (userRow[2] || '').toString().trim().toLowerCase();
    const fullName = (userRow[3] || storedUsername).toString().trim();
    const status = (userRow[4] || 'Active').toString().trim().toLowerCase();

    // Check if account is active
    if (status === 'inactive' || status === 'disabled' || status === 'blocked') {
      return NextResponse.json(
        { success: false, error: 'Your account is deactivated. Please contact the Administrator.' },
        { status: 403 }
      );
    }

    // Validate password
    if (inputPassword !== storedPassword) {
      return NextResponse.json(
        { success: false, error: 'Incorrect password. Please verify and try again.' },
        { status: 401 }
      );
    }

    // Normalize role: either 'admin' or 'clerk'
    const normalizedRole = rawRole.includes('admin') ? 'admin' : 'clerk';

    // Verify role constraint if user specifically clicked a role portal
    if (requestedRole) {
      if (requestedRole === 'admin' && normalizedRole !== 'admin') {
        return NextResponse.json(
          { 
            success: false, 
            error: `Access Denied: Account "${storedUsername}" is configured with Clerk privileges, not Administrator privileges.` 
          },
          { status: 403 }
        );
      }
    }

    return NextResponse.json({
      success: true,
      message: 'Authentication successful',
      user: {
        username: storedUsername,
        role: normalizedRole,
        fullName: fullName || storedUsername,
      }
    });

  } catch (error: any) {
    console.error('Authentication error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Authentication server error' },
      { status: 500 }
    );
  }
}

export async function GET() {
  return NextResponse.json({
    status: 'ok',
    service: 'UPPCL Sheet Authentication Service',
    database: 'Google Sheets (Users Tab)',
  });
}
