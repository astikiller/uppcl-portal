import { NextResponse } from 'next/server';
import {
  getGoogleSheets,
  SPREADSHEET_ID,
  getCachedSpreadsheetMeta,
  cachedValuesGet,
  withSheetsRetry,
  invalidateSheetCache,
} from '@/lib/sheets';
import {
  normalizeRoleAndAuthority,
  ROLE_DEFINITIONS,
  canFillTelemetry,
  canFillRelaySetting,
  canFillBreakerProblem,
  canFillTransformerTesting,
  canAccessSirRelay,
  canReviewAndRemark,
  canManageMasterData,
  Authority,
  Role,
} from '@/lib/rbac';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const inputUsername = (body.username || '').toString().trim();
    const inputPassword = (body.password || '').toString().trim();
    const requestedAuthority = (body.authority || '').toString().trim().toUpperCase();
    const requestedRole = (body.role || '').toString().trim().toUpperCase();

    if (!inputUsername || !inputPassword) {
      return NextResponse.json(
        { success: false, error: 'Please enter both username and password.' },
        { status: 400 }
      );
    }

    const sheets = getGoogleSheets();
    const meta = await getCachedSpreadsheetMeta(sheets, SPREADSHEET_ID);
    const allSheets = meta.data.sheets || [];

    // Locate Users sheet (case-insensitive)
    let usersSheet = allSheets.find(
      (s: any) => (s.properties?.title || '').toLowerCase() === 'users'
    );

    // If Users tab doesn't exist, create and seed with complete dual-authority hierarchy
    if (!usersSheet) {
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
                    title: 'Users',
                    gridProperties: { rowCount: 100, columnCount: 10 },
                  },
                },
              },
            ],
          },
        })
      );

      const headers = ['Username', 'Password', 'Role', 'Full Name', 'Status', 'Authority'];
      const defaultUsers = [
        // Administrative
        ['admin', 'admin123', 'ADMIN', 'System Administrator', 'Active', 'ADMIN'],
        
        // Distribution Authority Hierarchy
        ['Astikiller', 'clerk123', 'SSO_TG2', 'Astikiller (SSO)', 'Active', 'DISTRIBUTION'],
        ['ASTIKILLERR', 'clerk123', 'SSO_TG2', 'Astikillerr (TG-2)', 'Active', 'DISTRIBUTION'],
        ['sso_dist', 'dist123', 'SSO_TG2', 'Faridpur SSO Incharge', 'Active', 'DISTRIBUTION'],
        ['je_dist', 'dist123', 'JE_DIST', 'Faridpur Dist JE', 'Active', 'DISTRIBUTION'],
        ['sdo_dist', 'dist123', 'SDO', 'Sub-Divisional Officer', 'Active', 'DISTRIBUTION'],
        ['ee_dist', 'dist123', 'EE_DIST', 'Executive Engineer Dist', 'Active', 'DISTRIBUTION'],

        // Test Authority Hierarchy
        ['jmt_test', 'test123', 'JMT', 'Junior Meter Tester', 'Active', 'TEST'],
        ['je_test', 'test123', 'JE_TEST', 'Junior Engineer Test', 'Active', 'TEST'],
        ['ae_test', 'test123', 'AE_TEST', 'Assistant Engineer Test', 'Active', 'TEST'],
        ['ae_meter', 'test123', 'AE_TEST', 'Assistant Engineer Meter', 'Active', 'TEST'],
        ['ee_test', 'test123', 'EE_TEST', 'Executive Engineer Test', 'Active', 'TEST'],
        ['se_test', 'test123', 'SE_TEST', 'Superintending Engineer Test', 'Active', 'TEST'],
      ];

      await withSheetsRetry(() =>
        sheets.spreadsheets.values.update({
          spreadsheetId: SPREADSHEET_ID,
          range: 'Users!A1:F13',
          valueInputOption: 'USER_ENTERED',
          requestBody: { values: [headers, ...defaultUsers] },
        })
      );

      invalidateSheetCache('Users', SPREADSHEET_ID, true);
    }

    // Read users from the Users sheet (cached)
    const usersRes = await cachedValuesGet(sheets, SPREADSHEET_ID, 'Users!A2:F100');

    const userRows = usersRes.data.values || [];

    // Find matching user (case-insensitive for username)
    const userRow = userRows.find(
      (row) => (row[0] || '').toString().trim().toLowerCase() === inputUsername.toLowerCase()
    );

    if (!userRow) {
      return NextResponse.json(
        {
          success: false,
          error: `Username "${inputUsername}" not found. Please verify your username or contact your Administrator.`,
        },
        { status: 401 }
      );
    }

    const storedUsername = (userRow[0] || '').toString().trim();
    const storedPassword = (userRow[1] || '').toString().trim();
    const rawRole = (userRow[2] || '').toString().trim();
    const fullName = (userRow[3] || storedUsername).toString().trim();
    const status = (userRow[4] || 'Active').toString().trim().toLowerCase();
    const rawAuthority = (userRow[5] || '').toString().trim();

    // Check account status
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

    // Normalize canonical role & authority with backward compatibility (checks role, authority, and full name hints)
    const { role, authority } = normalizeRoleAndAuthority(rawRole, rawAuthority, fullName);

    // If caller explicitly requested a specific authority, verify constraint
    if (requestedAuthority && requestedAuthority !== authority && authority !== 'ADMIN') {
      return NextResponse.json(
        {
          success: false,
          error: `Access Denied: Account "${storedUsername}" belongs to the ${authority} Authority, not ${requestedAuthority}.`,
        },
        { status: 403 }
      );
    }

    // Compile active permissions for this session
    const permissions = {
      canFillTelemetry: canFillTelemetry(role, authority),
      canFillRelaySetting: canFillRelaySetting(role, authority),
      canFillBreakerProblem: canFillBreakerProblem(role),
      canFillTransformerTesting: canFillTransformerTesting(role, authority),
      canAccessSirRelay: canAccessSirRelay(role, authority),
      canReviewAndRemark: canReviewAndRemark(role),
      canManageMasterData: canManageMasterData(role),
    };

    const roleMeta = ROLE_DEFINITIONS[role];

    return NextResponse.json({
      success: true,
      message: 'Authentication successful',
      user: {
        username: storedUsername,
        fullName: fullName || storedUsername,
        authority,
        role,
        roleTitle: roleMeta.title,
        shortTitle: roleMeta.shortTitle,
        permissions,
        loginTime: Date.now(),
      },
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
    service: 'UPPCL Enterprise Multi-Tier Authentication Service',
    database: 'Google Sheets (Users Tab with Dual Authorities & RBAC)',
  });
}
