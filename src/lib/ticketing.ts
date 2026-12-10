/**
 * UPPCL Defect Ticketing & Supervision Attribution Utility
 *
 * Implements:
 * 1. Automatic Defect Ticket generation: TKT-[YYYYMMDD]-[SUBSTATION]-[AUTO_INCREMENT]
 * 2. Supervision remark attribution formatting:
 *    [Remark Text] — Given by: [Full Name], [Role] ([Authority]) on [DD/MM/YYYY HH:MM]
 */

export type DefectTicketStatus =
  | 'OPEN'
  | 'OPEN (Defect Reported)'
  | 'AWAITING MATERIAL'
  | 'TICKET ON HOLD'
  | 'CLOSED'
  | 'DIRECT ENTRY'
  | 'OPEN / PENDING TEST ACTION'
  | 'RESOLVED / CLOSED';

export interface DefectTicket {
  id: string | number;
  ticketId: string;
  module: 'BREAKER' | 'TRANSFORMER';
  status: DefectTicketStatus;
  reportedBy: string;
  reportedAt: string;
  division: string;
  subDivision: string;
  substation: string;
  voltageLevel?: string;
  incomingFeeder?: string;
  outgoingFeeder?: string;
  feederName?: string;
  transformerName?: string;
  defect: string;
  materialRequired?: string;
  actionTaken?: string;
  actionTakenBy?: string;
  jeRemark?: string;
  supervisionRemark?: string;
  remarkGivenBy?: string;
  closedBy?: string;
  rowIndex: number;
}

/**
 * Normalizes a date input (`DD/MM/YYYY`, `DD-MM-YYYY`, `YYYY-MM-DD`, or IST today) into `YYYYMMDD`.
 */
export function formatTicketDateYYYYMMDD(dateInput?: string): string {
  if (dateInput) {
    const s = dateInput.trim();
    if (/^\d{8}$/.test(s)) return s;
    const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
    if (dmy) {
      return `${dmy[3]}${dmy[2].padStart(2, '0')}${dmy[1].padStart(2, '0')}`;
    }
    const ymd = s.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/);
    if (ymd) {
      return `${ymd[1]}${ymd[2].padStart(2, '0')}${ymd[3].padStart(2, '0')}`;
    }
  }
  const now = new Date();
  const istParts = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }).split('-');
  if (istParts.length === 3) {
    return `${istParts[0]}${istParts[1]}${istParts[2]}`;
  }
  return `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
}

/**
 * Extracts a clean uppercase [A-Z] substation code (up to 10 characters) before `_` or `-`,
 * stripping long numeric codes and suffixes (e.g. "FARIDPUR RURAL_341922" -> "FARIDPUR",
 * "KUWAN TANDA_341922" -> "KUWANTANDA", "OLD BANK-34192210565WD1" -> "OLDBANK").
 */
export function cleanSubstationCodeForTicket(rawSubstationName?: string): string {
  const beforeDelim = (rawSubstationName || '').split(/[_-]/)[0] || '';
  const words = beforeDelim
    .toUpperCase()
    .replace(/[^A-Z\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (words.length === 0) return 'SUB';
  const joined = words.join('');
  if (
    words.length >= 2 &&
    words[0].length >= 6 &&
    (words[1] === 'RURAL' || words[1] === 'RUR' || words[1] === 'URBAN' || joined.length > 10)
  ) {
    return words[0].slice(0, 10);
  }
  return joined.slice(0, 10) || 'SUB';
}

/**
 * Generates an official Defect Ticket ID based on date, substation, and 3-digit sequence.
 * Format: TKT-YYYYMMDD-SUBSTATION-NNN (e.g., TKT-20261110-FARIDPUR-001)
 */
export function generateMaintenanceTicketId(
  dateStr?: string,
  rawSubstationName?: string,
  existingTickets: string[] = []
): string {
  const ymdStr = formatTicketDateYYYYMMDD(dateStr);
  const cleanSub = cleanSubstationCodeForTicket(rawSubstationName);
  const prefix = `TKT-${ymdStr}-${cleanSub}-`;

  let matchingCount = 0;
  let maxSeq = 0;

  existingTickets.forEach((rawTkt) => {
    const t = String(rawTkt || '').trim().toUpperCase();
    if (!t || t === '—') return;

    if (t.startsWith(prefix)) {
      matchingCount += 1;
      const num = parseInt(t.slice(prefix.length), 10);
      if (!isNaN(num) && num > maxSeq) maxSeq = num;
      return;
    }

    // Also match historical/glitched IDs for the same date & cleaned substation code
    const m = t.match(/^(?:TKT-)?(\d{8})-(.+)-(\d+)$/);
    if (m && m[1] === ymdStr && cleanSubstationCodeForTicket(m[2]) === cleanSub) {
      matchingCount += 1;
      const num = parseInt(m[3], 10);
      if (!isNaN(num) && num > maxSeq) maxSeq = num;
    }
  });

  const nextSeq = String(Math.max(matchingCount, maxSeq) + 1).padStart(3, '0');
  return `${prefix}${nextSeq}`;
}

/**
 * Backwards-compatible wrapper for generateMaintenanceTicketId.
 */
export function generateDefectTicketId(
  substation: string,
  dateInput?: string,
  existingTicketIds: string[] = []
): string {
  return generateMaintenanceTicketId(dateInput, substation, existingTicketIds);
}

/**
 * Normalizes any raw/glitched Ticket ID (or missing TKT- prefix) to TKT-YYYYMMDD-SUBSTATION-NNN.
 */
export function formatTicketIdForDisplay(
  ticketId?: string,
  date?: string,
  substation?: string,
  index?: number | string
): string {
  const raw = String(ticketId || '').trim();
  if (raw === '—') return '—';
  if (!raw && (index === undefined || index === null || index === '')) return '—';

  const flexMatch = raw.toUpperCase().match(/^(?:TKT-)?(\d{8})-(.+)-([A-Z]*\d+)$/);
  if (flexMatch) {
    const ymd = flexMatch[1];
    const parsedSub = cleanSubstationCodeForTicket(flexMatch[2]);
    const subCode = parsedSub !== 'SUB' ? parsedSub : cleanSubstationCodeForTicket(substation);
    const seqDigitsMatch = flexMatch[3].match(/(\d+)$/);
    const seq = String(parseInt(seqDigitsMatch ? seqDigitsMatch[1] : '1', 10) || 1).padStart(3, '0');
    return `TKT-${ymd}-${subCode}-${seq}`;
  }

  const ymd = formatTicketDateYYYYMMDD(date);
  const subCode = cleanSubstationCodeForTicket(substation);
  const trailingNumMatch = raw.match(/(\d+)$/);
  const parsedSeq = trailingNumMatch
    ? parseInt(trailingNumMatch[1], 10)
    : typeof index === 'number'
    ? index
    : parseInt(String(index || ''), 10);
  const seqNum = !isNaN(parsedSeq) && parsedSeq > 0 ? parsedSeq : 1;

  return `TKT-${ymd}-${subCode}-${String(seqNum).padStart(3, '0')}`;
}

/**
 * Resolves clean display Ticket ID for a maintenance record, preserving '—' for DIRECT ENTRY rows.
 */
export function resolveRecordTicketId(rec: any, fallbackIndex?: number): string {
  if (!rec) return '—';
  const raw = String(rec.ticketId || '').trim();
  const statusUpper = String(rec.ticketStatus || '').toUpperCase().trim();
  if (raw === '—' || (!raw && statusUpper === 'DIRECT ENTRY')) {
    return '—';
  }
  return formatTicketIdForDisplay(raw, rec.date, rec.substation, fallbackIndex ?? rec.id ?? rec.rowIndex);
}

/**
 * Formats a supervisory remark with explicit officer attribution:
 * Format: [Remark Text] — Given by: [Full Name], [Role] ([Authority]) on [DD/MM/YYYY HH:MM]
 */
export function formatSupervisionRemark(
  remarkText: string,
  userFullName: string,
  userRole: string,
  userAuthority: string,
  dateStr?: string,
  timeStr?: string
): { formattedRemark: string; remarkGivenBy: string } {
  const cleanRemark = (remarkText || '').trim();
  const name = userFullName || 'Authorized Officer';
  const role = userRole || 'Supervisory';
  const authority = userAuthority || 'UPPCL';

  let timestamp = '';
  if (dateStr && timeStr) {
    timestamp = `${dateStr} ${timeStr}`;
  } else {
    const now = new Date();
    const d = String(now.getDate()).padStart(2, '0');
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const y = now.getFullYear();
    const h = String(now.getHours()).padStart(2, '0');
    const min = String(now.getMinutes()).padStart(2, '0');
    timestamp = `${d}/${m}/${y} ${h}:${min}`;
  }

  const remarkGivenBy = `${name}, ${role} (${authority}) on ${timestamp}`;
  const formattedRemark = `${cleanRemark} — Given by: ${remarkGivenBy}`;

  return { formattedRemark, remarkGivenBy };
}

