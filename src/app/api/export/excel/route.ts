import { NextResponse } from 'next/server';
import fs from 'node:fs/promises';
import path from 'node:path';
import * as XLSX from 'xlsx';
import { canExportExcel, normalizeRoleAndAuthority } from '@/lib/rbac';
import { buildExcelWorkbook, ExcelExportOptions } from '@/lib/excel-export';
import {
  buildBreakerMaintenanceWorkbookExcelJS,
  buildTransformerMaintenanceWorkbookExcelJS,
} from '@/lib/breaker-maintenance-excel';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { module, records = [], metadata = {}, user } = body;

    if (!user) {
      return NextResponse.json(
        { error: 'Authentication required. User context is missing.' },
        { status: 401 }
      );
    }

    // Role-Based Access Control (RBAC) Verification
    // Telemetry (V & I) exports are open to all logged-in roles.
    // For maintenance / relay modules, authorized for AE (Test / Meter), EE (Test/Dist), JE (Test), SE (Test), and Admin.
    const { role, authority } = normalizeRoleAndAuthority(user.role || '', user.authority || '', user.fullName || '');

    const isAuthorized =
      module === 'TELEMETRY' ||
      canExportExcel(role, authority);

    if (!isAuthorized) {
      return NextResponse.json(
        { error: 'Access denied. Excel export is restricted to AE (Test / Meter), EE, JE (Test), SE (Test), and Admin.' },
        { status: 403 }
      );
    }

    if (!module) {
      return NextResponse.json(
        { error: 'Module parameter is required (BREAKER, TRANSFORMER, RELAY, etc.)' },
        { status: 400 }
      );
    }

    const cleanModule = module.toLowerCase();
    const cleanSub = (metadata.substation || 'All_Substations').replace(/[^a-zA-Z0-9]/g, '_');
    const dateStr = new Date().toISOString().split('T')[0];

    if (module === 'BREAKER' || module === 'TRANSFORMER') {
      const tplFile =
        module === 'TRANSFORMER'
          ? 'public/templates/POWER_TRANSFORMER_MAINTENANCE_FORMAT.xlsx'
          : 'public/templates/BREAKER_MAINTENANCE_FORMAT.xlsx';
      let templateBuffer: ArrayBuffer | undefined;
      let logoData: { base64: string; extension: 'jpeg' | 'png' } | null = null;
      try {
        const tplBytes = await fs.readFile(path.join(process.cwd(), tplFile));
        templateBuffer = tplBytes.buffer.slice(tplBytes.byteOffset, tplBytes.byteOffset + tplBytes.byteLength);
      } catch {}
      try {
        const logoBytes = await fs.readFile(path.join(process.cwd(), 'public/uppcl-logo.jpg'));
        logoData = {
          base64: `data:image/jpeg;base64,${logoBytes.toString('base64')}`,
          extension: 'jpeg',
        };
      } catch {}

      const builder =
        module === 'TRANSFORMER'
          ? buildTransformerMaintenanceWorkbookExcelJS
          : buildBreakerMaintenanceWorkbookExcelJS;

      const { workbook, filename } = await builder({
        records,
        metadata: {
          moduleName:
            metadata.moduleName ||
            (module === 'TRANSFORMER'
              ? 'UPPCL Power Transformer Maintenance Register'
              : 'UPPCL Breaker Maintenance Register'),
          userFullName: user.fullName || user.username,
          userRole: user.roleTitle || role,
          userAuthority: authority,
          substation: metadata.substation,
          division: metadata.division,
          subDivision: metadata.subDivision,
          voltageLevel: metadata.voltageLevel,
          transformerName: metadata.transformerName,
          datePeriod: metadata.datePeriod,
          loggedBy: metadata.loggedBy,
        },
        templateBuffer,
        logoData,
      });

      const excelBuf = await workbook.xlsx.writeBuffer();
      return new Response(excelBuf, {
        status: 200,
        headers: {
          'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': `attachment; filename="${filename}"`,
        },
      });
    }

    // Build workbook for non-Breaker modules
    const exportOptions: ExcelExportOptions = {
      module,
      records,
      metadata: {
        moduleName: metadata.moduleName || `${module} Export`,
        userFullName: user.fullName || user.username,
        userRole: user.roleTitle || role,
        userAuthority: authority,
        substation: metadata.substation,
        division: metadata.division,
        subDivision: metadata.subDivision,
        voltageLevel: metadata.voltageLevel,
        datePeriod: metadata.datePeriod,
        loggedBy: metadata.loggedBy,
        additionalFilters: metadata.additionalFilters,
      },
    };

    const wb = buildExcelWorkbook(exportOptions);
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    const filename = `UPPCL_${cleanModule}_export_${cleanSub}_${dateStr}.xlsx`;

    return new Response(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  } catch (error: any) {
    console.error('Error generating Excel export:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to generate Excel export' },
      { status: 500 }
    );
  }
}

