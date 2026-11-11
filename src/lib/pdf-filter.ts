/**
 * Filtering and Extraction Engine for Targeted UPPCL Maintenance & Relay Reports (PDF, Excel & Print)
 */

export type ReportScope = 'BREAKER' | 'TRANSFORMER' | 'RELAY' | 'TESTING' | 'CURRENT_VIEW';
export type DateFilterMode = 'ALL' | 'SINGLE' | 'RANGE';

export interface MaintenanceReportFilterCriteria {
  scope: ReportScope;
  substation: string; // 'ALL' or specific substation
  division?: string;  // 'ALL' or specific division
  subDivision?: string; // 'ALL' or specific sub-division
  dateMode: DateFilterMode;
  singleDate: string; // YYYY-MM-DD or DD/MM/YYYY
  startDate: string;  // YYYY-MM-DD
  endDate: string;    // YYYY-MM-DD
  loggedBy: string;   // 'ALL' or specific staff name
}

export interface StaffOption {
  name: string;
  role?: string;
  authority?: string;
  label: string;
}

/**
 * Normalizes dates (DD/MM/YYYY, DD-MM-YYYY, YYYY-MM-DD, with optional time suffixes)
 * into standard ISO "YYYY-MM-DD" for safe, locale-independent inclusive string comparison.
 */
export function parseDateToIso(dateStr?: string | null): string | null {
  if (!dateStr) return null;
  const s = String(dateStr).trim();
  if (!s) return null;

  // DD/MM/YYYY or DD-MM-YYYY (with optional trailing time e.g. "10/11/2026 11:30 AM")
  const dmyMatch = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})(?:\s|$)/);
  if (dmyMatch) {
    const day = dmyMatch[1].padStart(2, '0');
    const month = dmyMatch[2].padStart(2, '0');
    const year = dmyMatch[3];
    return `${year}-${month}-${day}`;
  }

  // YYYY-MM-DD or YYYY/MM/DD
  const ymdMatch = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})(?:\s|T|$)/);
  if (ymdMatch) {
    const year = ymdMatch[1];
    const month = ymdMatch[2].padStart(2, '0');
    const day = ymdMatch[3].padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  const parsed = new Date(s);
  if (!isNaN(parsed.getTime())) {
    try {
      return parsed.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * Alias matching YYYY-MM-DD normalization convention across review & maintenance filters
 */
export function normalizeDateToISO(dateStr?: string | null): string | null {
  return parseDateToIso(dateStr);
}

/**
 * Normalizes substation/division strings consistently for reliable comparison
 */
export function normalizeLocationKey(val?: string | null): string {
  return String(val || '').trim().toUpperCase().replace(/\s+/g, ' ');
}

/**
 * Formats standard ISO YYYY-MM-DD (or DD-MM-YYYY) into Indian format DD/MM/YYYY
 */
export function formatIsoToDisplay(dateVal?: string | null): string {
  if (!dateVal) return '';
  const iso = parseDateToIso(dateVal) || dateVal;
  const parts = iso.split('-');
  if (parts.length === 3 && parts[0].length === 4) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return String(dateVal).replace(/-/g, '/');
}

/**
 * Produces a consistent report period label, e.g. "Period: 01/11/2026 to 10/11/2026"
 */
export function formatReportPeriodLabel(
  mode: DateFilterMode,
  singleDate?: string,
  startDate?: string,
  endDate?: string,
  fallbackLabel = 'All Dates'
): string {
  if (mode === 'SINGLE') {
    const formatted = formatIsoToDisplay(singleDate);
    return formatted ? `Date: ${formatted}` : fallbackLabel;
  }
  if (mode === 'RANGE') {
    const startDisp = formatIsoToDisplay(startDate);
    const endDisp = formatIsoToDisplay(endDate);
    if (startDisp && endDisp) {
      return `Period: ${startDisp} to ${endDisp}`;
    }
    if (startDisp) return `Period: From ${startDisp}`;
    if (endDisp) return `Period: Up to ${endDisp}`;
    return fallbackLabel;
  }
  return fallbackLabel;
}

/**
 * Extract unique divisions from records and master data.
 */
export function getUniqueDivisions(records: any[] = [], masterData: any[] = []): string[] {
  const divSet = new Set<string>();
  masterData.forEach((m) => {
    if (m?.division?.trim()) divSet.add(m.division.trim());
  });
  records.forEach((r) => {
    if (r?.division?.trim()) divSet.add(r.division.trim());
  });
  return Array.from(divSet).sort();
}

/**
 * Extract unique sub-divisions (optionally scoped by division).
 */
export function getUniqueSubDivisions(
  records: any[] = [],
  masterData: any[] = [],
  selectedDivision = 'ALL'
): string[] {
  const subDivSet = new Set<string>();
  const divTarget = (selectedDivision || 'ALL').trim().toLowerCase();

  masterData.forEach((m) => {
    if (!m?.subDivision?.trim()) return;
    if (divTarget !== 'all' && (m?.division || '').trim().toLowerCase() !== divTarget) return;
    subDivSet.add(m.subDivision.trim());
  });

  records.forEach((r) => {
    if (!r?.subDivision?.trim()) return;
    if (divTarget !== 'all' && (r?.division || '').trim().toLowerCase() !== divTarget) return;
    subDivSet.add(r.subDivision.trim());
  });

  return Array.from(subDivSet).sort();
}

/**
 * Extract unique substations (optionally scoped by division and sub-division).
 */
export function getUniqueSubstations(
  records: any[] = [],
  masterData: any[] = [],
  selectedDivision = 'ALL',
  selectedSubDivision = 'ALL'
): string[] {
  const subSet = new Set<string>();
  const divTarget = (selectedDivision || 'ALL').trim().toLowerCase();
  const subDivTarget = (selectedSubDivision || 'ALL').trim().toLowerCase();

  const matchesHierarchy = (item: any) => {
    if (divTarget !== 'all' && (item?.division || '').trim().toLowerCase() !== divTarget) return false;
    if (subDivTarget !== 'all' && (item?.subDivision || '').trim().toLowerCase() !== subDivTarget) return false;
    return true;
  };

  masterData.forEach((m) => {
    if (m?.substation?.trim() && matchesHierarchy(m)) subSet.add(m.substation.trim());
  });

  records.forEach((r) => {
    if (r?.substation?.trim() && matchesHierarchy(r)) subSet.add(r.substation.trim());
  });

  return Array.from(subSet).sort();
}

/**
 * Extract unique staff options from records.
 */
export function getUniqueStaffList(records: any[]): StaffOption[] {
  const staffMap = new Map<string, StaffOption>();

  records.forEach((rec) => {
    const name = (rec.officerName || rec.loggedBy || rec.clerkName || rec.userId || '').trim();
    if (!name) return;

    if (!staffMap.has(name)) {
      const role = rec.role || rec.roleTitle || '';
      const authority = rec.authority || '';
      let label = name;
      if (role && authority) {
        label = `${name} (${role}, ${authority})`;
      } else if (role) {
        label = `${name} (${role})`;
      }

      staffMap.set(name, {
        name,
        role,
        authority,
        label,
      });
    }
  });

  return Array.from(staffMap.values()).sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Filters records by Division, Sub-Division, Sub-Station, Date/Date-Range (inclusive), and Logged-By staff.
 */
export function filterMaintenanceRecords(
  records: any[],
  criteria: MaintenanceReportFilterCriteria
): any[] {
  if (!records || !Array.isArray(records)) return [];

  const targetDivision = (criteria.division || 'ALL').trim();
  const targetSubDivision = (criteria.subDivision || 'ALL').trim();
  const targetSubstation = (criteria.substation || 'ALL').trim();
  const targetStaff = (criteria.loggedBy || 'ALL').trim();
  const dateMode = criteria.dateMode || 'ALL';

  const targetSingleIso = dateMode === 'SINGLE' ? parseDateToIso(criteria.singleDate) : null;
  let targetStartIso = dateMode === 'RANGE' ? parseDateToIso(criteria.startDate) : null;
  let targetEndIso = dateMode === 'RANGE' ? parseDateToIso(criteria.endDate) : null;

  // Swap defensively if user picked From > To
  if (targetStartIso && targetEndIso && targetStartIso > targetEndIso) {
    const tmp = targetStartIso;
    targetStartIso = targetEndIso;
    targetEndIso = tmp;
  }

  return records.filter((rec) => {
    // 1. Division Filter
    if (targetDivision && targetDivision.toUpperCase() !== 'ALL') {
      const recDiv = (rec.division || '').trim().toLowerCase();
      if (recDiv !== targetDivision.toLowerCase()) return false;
    }

    // 2. Sub-Division Filter
    if (targetSubDivision && targetSubDivision.toUpperCase() !== 'ALL') {
      const recSubDiv = (rec.subDivision || '').trim().toLowerCase();
      if (recSubDiv !== targetSubDivision.toLowerCase()) return false;
    }

    // 3. Substation Filter
    if (targetSubstation && targetSubstation.toUpperCase() !== 'ALL') {
      const recSub = (rec.substation || '').trim().toLowerCase();
      if (recSub !== targetSubstation.toLowerCase()) {
        return false;
      }
    }

    // 4. Logged-by Staff Filter
    if (targetStaff && targetStaff.toUpperCase() !== 'ALL') {
      const recName = (rec.officerName || rec.loggedBy || rec.clerkName || rec.userId || '').trim().toLowerCase();
      if (recName !== targetStaff.toLowerCase()) {
        return false;
      }
    }

    // 5. Date Filter (Inclusive on SINGLE and RANGE)
    if (dateMode === 'SINGLE') {
      if (!targetSingleIso) return true;
      const recIso = parseDateToIso(rec.date);
      if (!recIso || recIso !== targetSingleIso) {
        return false;
      }
    } else if (dateMode === 'RANGE') {
      if (!targetStartIso && !targetEndIso) return true;
      const recIso = parseDateToIso(rec.date);
      if (!recIso) return false;

      if (targetStartIso && recIso < targetStartIso) {
        return false;
      }
      if (targetEndIso && recIso > targetEndIso) {
        return false;
      }
    }

    return true;
  });
}

/**
 * Constructs an informative, standardized PDF filename based on chosen filters.
 */
export function generateReportFilename(
  reportType: 'BREAKER' | 'TRANSFORMER' | 'RELAY' | 'TESTING' | 'TELEMETRY' | 'ACTIVITY',
  criteria: MaintenanceReportFilterCriteria
): string {
  const typePart =
    reportType === 'BREAKER'
      ? 'Breaker_Maintenance'
      : reportType === 'TRANSFORMER'
      ? 'Transformer_Maintenance'
      : reportType === 'RELAY'
      ? 'SIR_Relay_Protection'
      : reportType === 'TESTING'
      ? 'Transformer_Testing'
      : reportType === 'ACTIVITY'
      ? 'My_Activity_History'
      : 'Instantaneous_Telemetry';

  const cleanSubstation =
    criteria.substation && criteria.substation !== 'ALL'
      ? criteria.substation.replace(/[^a-zA-Z0-9]/g, '_')
      : 'All_Substations';

  let datePart = 'All_Dates';
  if (criteria.dateMode === 'SINGLE' && criteria.singleDate) {
    datePart = (parseDateToIso(criteria.singleDate) || criteria.singleDate).replace(/[^a-zA-Z0-9]/g, '-');
  } else if (criteria.dateMode === 'RANGE') {
    const s = criteria.startDate ? (parseDateToIso(criteria.startDate) || criteria.startDate) : 'FromStart';
    const e = criteria.endDate ? (parseDateToIso(criteria.endDate) || criteria.endDate) : 'ToEnd';
    datePart = `${s}_to_${e}`.replace(/[^a-zA-Z0-9]/g, '-');
  }

  const staffPart =
    criteria.loggedBy && criteria.loggedBy !== 'ALL'
      ? `_${criteria.loggedBy.replace(/[^a-zA-Z0-9]/g, '_')}`
      : '';

  return `UPPCL_${typePart}_${cleanSubstation}${staffPart}_${datePart}.pdf`;
}
