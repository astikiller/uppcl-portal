import { NextRequest, NextResponse } from 'next/server';
import {
  SPREADSHEET_ID,
  cachedValuesGet,
  getGoogleSheets,
} from '@/lib/sheets';
import {
  type PowerTransformerAsset,
  addTransformerToMaster16,
  formatAddedByLabel,
  getFormattedIstTimestamp,
  getOrInitAndMigrateTransformerMaster,
  isAssetActive,
  parseTransformerMasterRow,
  replaceTransformerInMaster16,
  resolveCapacityValue,
  updateTransformerTapInMaster16,
} from '@/lib/transformer-master';

export type { PowerTransformerAsset };

/**
 * GET /api/master/transformers
 * Optional query parameters:
 *   - ?substation=FARIDPUR%20RUR
 *   - ?includeInactive=true (includes Replaced / Archived rows)
 * Reads canonical 16-col `Transformer_Master` (A:P), auto-migrating legacy rows if needed.
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const substationFilter = (searchParams.get('substation') || '').trim();
    const includeInactive = searchParams.get('includeInactive') === 'true';

    const sheets = getGoogleSheets(true);
    const sheetTitle = await getOrInitAndMigrateTransformerMaster(sheets);

    // Strictly read registered assets from the Transformer_Master sheet only (Cols A:P).
    // Never fabricate fallback transformers from Master_Data incoming feeder names.
    const res = await cachedValuesGet(sheets, SPREADSHEET_ID, `'${sheetTitle}'!A2:P250`);
    const rows = res.data.values || [];

    const allParsedFromMaster: PowerTransformerAsset[] = rows
      .filter((r: any[]) => r && String(r[2] ?? '').trim() !== '' && String(r[3] ?? '').trim() !== '')
      .map((r: any[], idx: number) => parseTransformerMasterRow(r, idx + 2, true));

    let filtered = allParsedFromMaster;
    if (substationFilter) {
      const targetSub = substationFilter.trim().toLowerCase();
      filtered = filtered.filter((t) => t.substation.trim().toLowerCase() === targetSub);
    }

    if (!includeInactive) {
      filtered = filtered.filter((t) => isAssetActive(t.status));
    }

    // Include legacy aliases (`name`, `capacity`) alongside 16-col `PowerTransformerAsset` fields
    // so both `page.tsx` and `PowerTransformerTestingForm.tsx` work seamlessly.
    const transformersPayload = filtered.map((t) => ({
      ...t,
      name: t.transformerName,
      capacity: t.capacityRating,
    }));

    return NextResponse.json({
      success: true,
      sheetTitle,
      count: transformersPayload.length,
      transformers: transformersPayload,
    });
  } catch (err: any) {
    console.error('GET /api/master/transformers error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to read Transformer Master Data' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/master/transformers
 * Appends a new Power Transformer asset into `Transformer_Master` (Cols A-P).
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const division = String(body.division || '').trim();
    const subDivision = String(body.subDivision || '').trim();
    const substation = String(body.substation || '').trim();
    const transformerName = String(body.transformerName || body.name || '').trim();

    if (!substation || !transformerName) {
      return NextResponse.json(
        { success: false, error: 'Substation and Transformer Name are required.' },
        { status: 400 }
      );
    }

    const capacityRating = resolveCapacityValue(
      body.capacityRating || body.capacity,
      body.capacityOther
    );
    const uniqueNo = String(body.uniqueNo || body.transformerId || '').trim();
    const addedBy =
      String(body.addedBy || '').trim() ||
      formatAddedByLabel(body.userName || body.officerName, body.userRole, body.userAuthority);
    const addedAt = String(body.addedAt || '').trim() || getFormattedIstTimestamp();

    const assetPayload = {
      division,
      subDivision,
      substation,
      transformerName,
      make: String(body.make || ''),
      capacityRating,
      repairer: String(body.repairer || ''),
      uniqueNo,
      purchaseOrderNo: String(body.purchaseOrderNo || ''),
      totalTap: String(body.totalTap || body.tapDetails?.totalTap || '9'),
      normalTap: String(body.normalTap || body.tapDetails?.normalTap || '5'),
      maxTap: String(body.maxTap || body.tapDetails?.maxTap || '9'),
      currentTap: String(body.currentTap || body.tapDetails?.currentTap || '5'),
      status: String(body.status || 'Active'),
      addedBy,
      addedAt,
    };

    const sheets = getGoogleSheets(false);
    const result = await addTransformerToMaster16(sheets, assetPayload);

    if (result.duplicate) {
      return NextResponse.json({
        success: true,
        duplicate: true,
        message: 'Transformer already exists as Active in Master Data.',
        sheetTitle: result.sheetTitle,
      });
    }

    return NextResponse.json({
      success: true,
      message: 'New Power Transformer added to Master Data Sheet (Cols A-P).',
      sheetTitle: result.sheetTitle,
      transformer: {
        division,
        subDivision,
        substation,
        transformerName,
        name: transformerName,
        make: String(body.make || ''),
        capacityRating,
        capacity: capacityRating,
        repairer: String(body.repairer || ''),
        uniqueNo,
        purchaseOrderNo: String(body.purchaseOrderNo || ''),
        totalTap: String(body.totalTap || body.tapDetails?.totalTap || '9'),
        normalTap: String(body.normalTap || body.tapDetails?.normalTap || '5'),
        maxTap: String(body.maxTap || body.tapDetails?.maxTap || '9'),
        currentTap: String(body.currentTap || body.tapDetails?.currentTap || '5'),
        status: 'Active',
        addedBy,
        addedAt,
      },
    });
  } catch (err: any) {
    console.error('POST /api/master/transformers error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to add transformer to Master Data' },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/master/transformers
 * Supports:
 * 1. action === 'REPLACE_TRANSFORMER': Marks old transformer Status (Col N) as
 *    "Replaced (by <newUniqueNo> on <date>)" and appends new Active transformer (Cols A-P).
 * 2. action === 'UPDATE_TAP': Updates Current Tap (Col M) for an existing transformer.
 */
export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const action = body.action as string;

    const sheets = getGoogleSheets(false);

    if (action === 'REPLACE_TRANSFORMER') {
      const substation = String(body.substation || '').trim();
      const newTf = body.newTransformer || {};
      const newName = String(newTf.transformerName || newTf.name || '').trim();
      if (!substation || !newName) {
        return NextResponse.json(
          { success: false, error: 'Substation and newTransformer details are required.' },
          { status: 400 }
        );
      }

      const addedBy =
        String(newTf.addedBy || body.addedBy || '').trim() ||
        formatAddedByLabel(body.userName || body.officerName, body.userRole, body.userAuthority);
      const addedAt = String(newTf.addedAt || '').trim() || getFormattedIstTimestamp();

      const res = await replaceTransformerInMaster16(sheets, {
        substation,
        oldTransformerName: body.oldTransformerName,
        oldUniqueNo: body.oldUniqueNo,
        oldRowId: typeof body.oldRowId === 'number' ? body.oldRowId : undefined,
        replacedDate: body.replacedDate,
        newAsset: {
          division: String(body.division || newTf.division || ''),
          subDivision: String(body.subDivision || newTf.subDivision || ''),
          substation,
          transformerName: newName,
          make: String(newTf.make || ''),
          capacityRating: resolveCapacityValue(
            newTf.capacityRating || newTf.capacity,
            newTf.capacityOther
          ),
          repairer: String(newTf.repairer || ''),
          uniqueNo: String(newTf.uniqueNo || newTf.transformerId || ''),
          purchaseOrderNo: String(newTf.purchaseOrderNo || ''),
          totalTap: String(newTf.totalTap || '9'),
          normalTap: String(newTf.normalTap || '5'),
          maxTap: String(newTf.maxTap || '9'),
          currentTap: String(newTf.currentTap || '5'),
          status: 'Active',
          addedBy,
          addedAt,
        },
      });

      return NextResponse.json({
        success: true,
        message: 'Old transformer archived and new transformer added to Master Data (Cols A-P).',
        archivedRowNumber: res.archivedRowNumber,
        newStatusLabel: res.newStatusLabel,
      });
    }

    if (action === 'UPDATE_TAP') {
      const { substation, transformerName, uniqueNo, newTapPosition, rowId } = body;
      if (!substation || (!transformerName && !uniqueNo && !rowId) || newTapPosition === undefined) {
        return NextResponse.json(
          { success: false, error: 'Missing required tap update details.' },
          { status: 400 }
        );
      }

      const res = await updateTransformerTapInMaster16(sheets, {
        substation: String(substation),
        transformerName: transformerName ? String(transformerName) : undefined,
        uniqueNo: uniqueNo ? String(uniqueNo) : undefined,
        rowId: typeof rowId === 'number' ? rowId : undefined,
        newTapPosition: String(newTapPosition),
      });

      if (!res.updatedRowNumber) {
        return NextResponse.json(
          { success: false, error: 'Matching active transformer not found in Master Data.' },
          { status: 404 }
        );
      }

      return NextResponse.json({
        success: true,
        message: `Updated Current Tap (Col M) to ${newTapPosition}`,
        updatedRowNumber: res.updatedRowNumber,
      });
    }

    return NextResponse.json(
      { success: false, error: 'Invalid PATCH action for Transformer Master Data.' },
      { status: 400 }
    );
  } catch (err: any) {
    console.error('PATCH /api/master/transformers error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to update Transformer Master Data' },
      { status: 500 }
    );
  }
}
