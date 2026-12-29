// UPPCL Sub-Station Operations & Maintenance Portal
// Role-Based Access Control (RBAC) & Authority Hierarchy

export type Authority = 'TEST' | 'DISTRIBUTION' | 'ADMIN';

export type Role =
  // TEST AUTHORITY ROLES
  | 'JMT'        // Junior Meter Tester
  | 'JE_TEST'    // Junior Engineer (Test)
  | 'AE_TEST'    // Assistant Engineer (Test)
  | 'EE_TEST'    // Executive Engineer (Test)
  | 'SE_TEST'    // Superintending Engineer (Test)
  
  // DISTRIBUTION AUTHORITY ROLES
  | 'SSO_TG2'    // Sub-Station Operator / Technician Grade 2
  | 'JE_DIST'    // Junior Engineer (Distribution)
  | 'SDO'        // Sub-Divisional Officer (Distribution)
  | 'EE_DIST'    // Executive Engineer (Distribution)

  // ADMINISTRATIVE ROLE
  | 'ADMIN';

export interface UserSession {
  username: string;
  fullName: string;
  authority: Authority;
  role: Role;
  status: string;
  loginTime: number;
}

export interface RoleMetadata {
  role: Role;
  authority: Authority;
  title: string;
  shortTitle: string;
  description: string;
  badgeColor: {
    bg: string;
    text: string;
    border: string;
  };
}

export const ROLE_DEFINITIONS: Record<Role, RoleMetadata> = {
  // TEST AUTHORITY
  JMT: {
    role: 'JMT',
    authority: 'TEST',
    title: 'Junior Meter Tester',
    shortTitle: 'JMT',
    description: 'Fills Instantaneous V & I, Relay setting breaker, Problem of breaker, Power transformer testing.',
    badgeColor: { bg: 'bg-cyan-500/10', text: 'text-cyan-400', border: 'border-cyan-500/30' },
  },
  JE_TEST: {
    role: 'JE_TEST',
    authority: 'TEST',
    title: 'Junior Engineer (Test)',
    shortTitle: 'JE (Test)',
    description: 'Fills all JMT entries; reviews, comments, and remarks on subordinate entries.',
    badgeColor: { bg: 'bg-blue-500/10', text: 'text-blue-400', border: 'border-blue-500/30' },
  },
  AE_TEST: {
    role: 'AE_TEST',
    authority: 'TEST',
    title: 'Assistant Engineer (Test / Meter)',
    shortTitle: 'AE (Test / Meter)',
    description: 'Fills and submits Power Transformer Testing Proforma, standalone SIR Relay, reviews and remarks on subordinate entries.',
    badgeColor: { bg: 'bg-indigo-500/10', text: 'text-indigo-400', border: 'border-indigo-500/30' },
  },
  EE_TEST: {
    role: 'EE_TEST',
    authority: 'TEST',
    title: 'Executive Engineer (Test)',
    shortTitle: 'EE (Test)',
    description: 'Executive review and remark powers across all subordinate entries.',
    badgeColor: { bg: 'bg-purple-500/10', text: 'text-purple-400', border: 'border-purple-500/30' },
  },
  SE_TEST: {
    role: 'SE_TEST',
    authority: 'TEST',
    title: 'Superintending Engineer (Test)',
    shortTitle: 'SE (Test)',
    description: 'Apex Test Authority review, remark, and executive oversight.',
    badgeColor: { bg: 'bg-violet-500/10', text: 'text-violet-400', border: 'border-violet-500/30' },
  },

  // DISTRIBUTION AUTHORITY
  SSO_TG2: {
    role: 'SSO_TG2',
    authority: 'DISTRIBUTION',
    title: 'Sub-Station Operator / TG-2',
    shortTitle: 'SSO / TG2',
    description: 'Fills Instantaneous parameters (V & I) and Problem of breaker.',
    badgeColor: { bg: 'bg-emerald-500/10', text: 'text-emerald-400', border: 'border-emerald-500/30' },
  },
  JE_DIST: {
    role: 'JE_DIST',
    authority: 'DISTRIBUTION',
    title: 'Junior Engineer (Distribution)',
    shortTitle: 'JE (Dist)',
    description: 'Fills SSO/TG2 entries; reviews, comments, and remarks on Distribution entries.',
    badgeColor: { bg: 'bg-teal-500/10', text: 'text-teal-400', border: 'border-teal-500/30' },
  },
  SDO: {
    role: 'SDO',
    authority: 'DISTRIBUTION',
    title: 'Sub-Divisional Officer',
    shortTitle: 'SDO',
    description: 'Sub-Divisional operations; logs instantaneous telemetry & defect reports; reviews subordinate entries.',
    badgeColor: { bg: 'bg-amber-500/10', text: 'text-amber-400', border: 'border-amber-500/30' },
  },
  EE_DIST: {
    role: 'EE_DIST',
    authority: 'DISTRIBUTION',
    title: 'Executive Engineer (Distribution)',
    shortTitle: 'EE (Dist)',
    description: 'Review and remark only across all Distribution entries.',
    badgeColor: { bg: 'bg-orange-500/10', text: 'text-orange-400', border: 'border-orange-500/30' },
  },

  // ADMIN
  ADMIN: {
    role: 'ADMIN',
    authority: 'ADMIN',
    title: 'System Administrator',
    shortTitle: 'Admin',
    description: 'Full system management, master data configuration, user management, and audit access.',
    badgeColor: { bg: 'bg-rose-500/10', text: 'text-rose-400', border: 'border-rose-500/30' },
  },
};

/**
 * Normalizes any legacy or variant role string into our canonical Role and Authority.
 * Backward-compatible with "admin", "clerk", "tg2", explicit role codes, and full name hints.
 */
export function normalizeRoleAndAuthority(
  rawRole: string = '',
  rawAuthority: string = '',
  fullName: string = ''
): { role: Role; authority: Authority } {
  const r = rawRole.trim().toUpperCase();
  const a = rawAuthority.trim().toUpperCase();
  const fn = fullName.trim().toUpperCase();

  // 1. Exact Canonical Role Codes
  if (r === 'JE_TEST' || r === 'JE-TEST' || r === 'JE TEST' || r === 'JETEST') {
    return { role: 'JE_TEST', authority: 'TEST' };
  }
  if (r === 'JE_DIST' || r === 'JE-DIST' || r === 'JE DIST' || r === 'JEDIST') {
    return { role: 'JE_DIST', authority: 'DISTRIBUTION' };
  }
  if (r === 'AE_TEST' || r === 'AE-TEST' || r === 'AE TEST' || r === 'AETEST') {
    return { role: 'AE_TEST', authority: 'TEST' };
  }
  if (r === 'EE_TEST' || r === 'EE-TEST' || r === 'EE TEST' || r === 'EETEST') {
    return { role: 'EE_TEST', authority: 'TEST' };
  }
  if (r === 'EE_DIST' || r === 'EE-DIST' || r === 'EE DIST' || r === 'EEDIST') {
    return { role: 'EE_DIST', authority: 'DISTRIBUTION' };
  }
  if (r === 'SE_TEST' || r === 'SE-TEST' || r === 'SE TEST' || r === 'SETEST') {
    return { role: 'SE_TEST', authority: 'TEST' };
  }
  if (r === 'SSO_TG2' || r === 'SSO-TG2' || r === 'SSO/TG2' || r === 'SSOTG2' || r === 'SSO' || r === 'TG2' || r === 'TG-2') {
    return { role: 'SSO_TG2', authority: 'DISTRIBUTION' };
  }
  if (r === 'JMT' || r.startsWith('JMT')) {
    return { role: 'JMT', authority: 'TEST' };
  }
  if (r === 'SDO' || r.startsWith('SDO')) {
    return { role: 'SDO', authority: 'DISTRIBUTION' };
  }

  // 2. Admin checks (handle 'ADMIN', 'ADMINISTRATOR', and common typos like 'ADIM')
  if (r.includes('ADMIN') || r === 'ADIM' || r.includes('ADMINISTRATOR')) {
    // If full name specifically says JMT / SDO / JE, respect that role
    if (fn.includes('JMT')) return { role: 'JMT', authority: 'TEST' };
    return { role: 'ADMIN', authority: 'ADMIN' };
  }

  // 3. JMT Check (in role, authority, or full name)
  if (r.includes('JMT') || r.includes('METER TESTER') || fn.includes('JMT')) {
    return { role: 'JMT', authority: 'TEST' };
  }

  // 4. SDO Check (in role or full name, e.g. "Sdo bhuta")
  if (r.includes('SDO') || r.includes('SUB-DIVISIONAL') || fn.includes('SDO') || fn.includes('SUB-DIV')) {
    return { role: 'SDO', authority: 'DISTRIBUTION' };
  }

  // 5. SE Check (Superintending Engineer - Test Authority)
  if (r.includes('SE_TEST') || r === 'SE' || r.includes('SUPERINTENDING') || fn.startsWith('SE ') || fn.startsWith('SE_')) {
    return { role: 'SE_TEST', authority: 'TEST' };
  }

  // 6. AE Check (Assistant Engineer - Test Authority, or Distribution if explicitly tagged)
  if (r.includes('AE') || r.includes('ASSISTANT') || fn.startsWith('AE ') || fn.startsWith('AE_') || r.includes('METER') || fn.includes('METER')) {
    if (a.includes('DIST') || r.includes('DIST') || fn.includes('DIST')) {
      return { role: 'SDO', authority: 'DISTRIBUTION' };
    }
    return { role: 'AE_TEST', authority: 'TEST' };
  }

  // 7. JE Check (Junior Engineer - Test or Distribution)
  if (r.includes('JE') || r.includes('JUNIOR ENGINEER') || fn.startsWith('JE ') || fn.startsWith('JE_') || fn.includes(' JE ')) {
    if (a.includes('TEST') || r.includes('TEST') || fn.includes('TEST')) {
      return { role: 'JE_TEST', authority: 'TEST' };
    }
    // Distribution is standard for field substations (e.g. "JE KATAIMILL")
    return { role: 'JE_DIST', authority: 'DISTRIBUTION' };
  }

  // 8. EE Check (Executive Engineer - Test or Distribution)
  if (r.includes('EE') || r.includes('EXECUTIVE') || fn.startsWith('EE ') || fn.startsWith('EE_')) {
    if (a.includes('DIST') || r.includes('DIST') || fn.includes('DIST')) {
      return { role: 'EE_DIST', authority: 'DISTRIBUTION' };
    }
    return { role: 'EE_TEST', authority: 'TEST' };
  }

  // 9. Legacy Clerk / TG2 / SSO checks
  if (
    r.includes('CLERK') ||
    r === 'TG2' ||
    r === 'SSO' ||
    r.includes('SSO') ||
    r.includes('TG-2') ||
    fn.includes('SSO') ||
    fn.includes('TG2')
  ) {
    return { role: 'SSO_TG2', authority: 'DISTRIBUTION' };
  }

  // 10. Fallback based on Authority
  if (a.includes('TEST')) {
    return { role: 'JMT', authority: 'TEST' };
  }
  return { role: 'SSO_TG2', authority: 'DISTRIBUTION' };
}

// ==========================================
// RBAC PERMISSION HELPERS
// ==========================================

/**
 * 1. Can user fill Instantaneous V & I parameters?
 * - Distribution: SSO_TG2, JE_DIST, SDO, EE_DIST (All Distribution Authority roles)
 * - Test: JMT, JE_TEST
 * - Admin
 */
export function canFillTelemetry(role: Role, authority?: Authority | string): boolean {
  if (role === 'ADMIN') return true;
  const a = (authority || '').toString().toUpperCase().trim();
  if (a === 'DISTRIBUTION') return true;
  return (
    role === 'SSO_TG2' ||
    role === 'JE_DIST' ||
    role === 'SDO' ||
    role === 'EE_DIST' ||
    role === 'JMT' ||
    role === 'JE_TEST'
  );
}

/**
 * 2. Can user fill Relay Setting Breaker?
 * - Test: All TEST authority roles (JMT, JE_TEST, AE_TEST, EE_TEST, SE_TEST)
 * - Admin
 * - Distribution Authority is strictly excluded.
 */
export function canFillRelaySetting(role: Role, authority?: Authority | string): boolean {
  const r = (role || '').toString().toUpperCase().trim();
  const a = (authority || '').toString().toUpperCase().trim();
  if (a === 'DISTRIBUTION') return false;
  if (r === 'SSO_TG2' || r === 'JE_DIST' || r === 'SDO' || r === 'EE_DIST') return false;
  return (
    r === 'ADMIN' ||
    a === 'ADMIN' ||
    a === 'TEST' ||
    r === 'JMT' ||
    r === 'JE_TEST' ||
    r === 'AE_TEST' ||
    r === 'EE_TEST' ||
    r === 'SE_TEST'
  );
}

/**
 * 2b. Can user fill Relay Protection Settings (CTR, O/C, E/F, Relay Remark) directly
 * without first choosing a prior SSO / TG2 reading from the datewise sheet?
 * - Test: All TEST authority roles (JMT, JE_TEST, AE_TEST, EE_TEST, SE_TEST)
 * - Admin
 * - Distribution Authority is strictly excluded.
 */
export function canBypassRelayFieldLock(role?: Role | string, authority?: Authority | string): boolean {
  if (!role) return false;
  const r = role.toString().toUpperCase().trim();
  const a = (authority || '').toString().toUpperCase().trim();
  if (a === 'DISTRIBUTION') return false;
  if (r === 'SSO_TG2' || r === 'JE_DIST' || r === 'SDO' || r === 'EE_DIST') return false;
  return (
    r === 'ADMIN' ||
    a === 'ADMIN' ||
    a === 'TEST' ||
    r === 'JMT' ||
    r === 'JE_TEST' ||
    r === 'AE_TEST' ||
    r === 'EE_TEST' ||
    r === 'SE_TEST' ||
    r === 'JE'
  );
}

/**
 * 3. Can user fill Problem of Breaker / Maintenance Defect?
 * - Test: JMT, JE_TEST, AE_TEST, EE_TEST
 * - Distribution (Defect Reporting Only): JE_DIST, SDO, EE_DIST
 * - Note: SSO_TG2 is strictly View-Only on Breaker & Transformer Maintenance pages (Fills V&I + View Own).
 * - Admin
 */
export function canFillBreakerProblem(role: Role): boolean {
  return (
    role === 'JMT' ||
    role === 'JE_TEST' ||
    role === 'AE_TEST' ||
    role === 'EE_TEST' ||
    role === 'JE_DIST' ||
    role === 'SDO' ||
    role === 'EE_DIST' ||
    role === 'ADMIN'
  );
}

/**
 * 4. Can user fill Power Transformer Testing / Maintenance?
 * - Test: JMT, JE_TEST
 * - Distribution (Defect Reporting): JE_DIST, SDO, SSO_TG2
 * - Admin
 */
export function canFillTransformerTesting(role: Role, authority?: Authority | string): boolean {
  if (authority && authority.toString().toUpperCase().trim() === 'DISTRIBUTION') return false;
  return (
    role === 'JMT' ||
    role === 'JE_TEST' ||
    role === 'AE_TEST' ||
    role === 'EE_TEST' ||
    role === 'ADMIN'
  );
}

/**
 * 4a-1. Can user fill and submit the Power Transformer Testing Proforma?
 * Designated for Test Authority: JMT, JE (Test), AE (Test / Meter), EE (Test), and Admin.
 */
export function canFillTransformerProforma(role?: Role | string, authority?: Authority | string): boolean {
  if (!role) return false;
  const r = role.toString().toUpperCase().trim();
  const a = (authority || '').toString().toUpperCase().trim();
  if (a === 'DISTRIBUTION') return false;
  if (r === 'ADMIN' || a === 'ADMIN') return true;

  // JMT (Junior Meter Tester)
  if (r === 'JMT' || r.includes('JMT') || r.includes('METER TESTER')) return true;

  // JE (Test Authority)
  if (
    r === 'JE_TEST' ||
    (r.includes('JE') && (a.includes('TEST') || r.includes('TEST')))
  ) {
    return true;
  }

  // AE (Test / Meter Authority)
  if (
    r === 'AE_TEST' ||
    r === 'AE_METER' ||
    (r.includes('AE') && (a.includes('TEST') || r.includes('TEST') || r.includes('METER')))
  ) {
    return true;
  }

  // EE (Test Authority)
  if (
    r === 'EE_TEST' ||
    (r.includes('EE') && (a.includes('TEST') || r.includes('TEST')))
  ) {
    return true;
  }

  return false;
}

/**
 * 4a-2. Can user review and add remarks to Power Transformer Testing Proformas?
 * Designated for JE (Test), AE (Test / Meter), EE (Test/Distribution), and Admin.
 */
export function canReviewTransformerProforma(role?: Role | string, authority?: Authority | string): boolean {
  if (!role) return false;
  const r = role.toString().toUpperCase().trim();
  const a = (authority || '').toString().toUpperCase().trim();
  if (a === 'DISTRIBUTION') return false;
  if (r === 'ADMIN' || a === 'ADMIN') return true;
  return (
    r === 'JE_TEST' ||
    (r === 'JE' && a === 'TEST') ||
    r === 'AE_TEST' ||
    r === 'AE_METER' ||
    (r.includes('AE') && (a.includes('TEST') || r.includes('TEST') || r.includes('METER'))) ||
    r === 'EE_TEST' ||
    r === 'EE_DIST' ||
    r === 'EE' ||
    r === 'SE_TEST'
  );
}

/**
 * 4b. Is the user Distribution Authority with Defect Reporting Only permissions?
 * Roles: JE (Distribution), SDO (Distribution), EE (Distribution)
 * Can enter ONLY hierarchy & defect description; cannot enter Material Required or Action Taken.
 * (SSO_TG2 is excluded as SSO_TG2 is View-Only on maintenance modules.)
 */
export function isDistributionDefectOnly(role?: Role | string, authority?: Authority | string): boolean {
  if (!role) return false;
  const r = role.toString().toUpperCase().trim();
  const a = (authority || '').toString().toUpperCase().trim();
  if (r === 'ADMIN' || a === 'ADMIN') return false;
  if (r === 'SSO_TG2' || r === 'SSO' || r === 'TG2' || r === 'TG-2') return false;
  if (a === 'DISTRIBUTION') return true;
  return r === 'JE_DIST' || r === 'SDO' || r === 'EE_DIST';
}

/**
 * 4c. Can the user resolve or work on incoming Defect Tickets raised by Distribution?
 * Roles: JE (Test), AE (Test), EE (Test), and Admin
 */
export function canResolveDefectTicket(role?: Role | string, authority?: Authority | string): boolean {
  return canJeTestWorkOnTicket(role, authority) || canFinalCloseTicket(role, authority);
}

/**
 * 4c-1. Can user perform JE (Test) maintenance actions?
 * (Enter material required, action taken, JE remark, save material or put ticket on hold)
 * Roles: JE (Test), AE (Test), and Admin
 */
export function canJeTestWorkOnTicket(role?: Role | string, authority?: Authority | string): boolean {
  if (!role) return false;
  const r = role.toString().toUpperCase().trim();
  const a = (authority || '').toString().toUpperCase().trim();
  if (a === 'DISTRIBUTION') return false;
  if (r === 'ADMIN' || a === 'ADMIN') return true;
  return r === 'JE_TEST' || (r === 'JE' && a === 'TEST') || r === 'AE_TEST' || (r === 'AE' && a === 'TEST');
}

/**
 * 4c-2. Can user perform Final Closure of a Defect Ticket?
 * Roles: AE (Test / Meter), EE (Test), EE (Distribution), and Admin
 * STRICT CONSTRAINT: JE (Test) and Distribution roles CANNOT permanently close tickets.
 */
export function canFinalCloseTicket(role?: Role | string, authority?: Authority | string): boolean {
  if (!role) return false;
  const r = role.toString().toUpperCase().trim();
  const a = (authority || '').toString().toUpperCase().trim();
  if (a === 'DISTRIBUTION') return false;
  if (r === 'ADMIN' || a === 'ADMIN') return true;

  // Explicitly deny JE roles from final closure
  if (r === 'JE_TEST' || (r === 'JE' && a === 'TEST') || r === 'JE_DIST' || r === 'SSO_TG2') {
    return false;
  }

  return (
    r === 'AE_TEST' ||
    r === 'AE_METER' ||
    (r.includes('AE') && (a.includes('TEST') || r.includes('TEST') || r.includes('METER'))) ||
    r === 'EE_TEST' ||
    r === 'EE_DIST' ||
    r === 'EE' ||
    r === 'SE_TEST'
  );
}

/**
 * 4d. Can the user enter official supervisory remarks on maintenance records?
 * Roles: AE (Test), EE (Test/Distribution), SE (Test), and Admin
 */
export function canEnterSupervisionRemark(role?: Role | string, authority?: Authority | string): boolean {
  if (!role) return false;
  const r = role.toString().toUpperCase().trim();
  const a = (authority || '').toString().toUpperCase().trim();
  if (a === 'DISTRIBUTION') return false;
  if (r === 'ADMIN' || a === 'ADMIN') return true;
  return (
    r === 'AE_TEST' ||
    (r === 'AE' && a === 'TEST') ||
    r === 'EE_TEST' ||
    r === 'EE_DIST' ||
    r === 'SE_TEST'
  );
}

/**
 * 5. Can user fill and submit the "SIR Relay" direct entry form?
 * STRICT CONSTRAINT: ONLY Test Authority Officers (JE Test, AE Test, EE Test, and Admin).
 * Distribution Authority (JE Dist, SDO, EE Dist, SSO/TG2) are STRICTLY PROHIBITED from SIR entry.
 */
export function canAccessSirRelay(role: Role, authority?: Authority | string): boolean {
  if (authority && authority.toString().toUpperCase().trim() === 'DISTRIBUTION') return false;
  return (
    role === 'AE_TEST' ||
    role === 'JE_TEST' ||
    role === 'EE_TEST' ||
    role === 'ADMIN'
  );
}

/**
 * 5b. Is the user strictly Distribution Authority?
 */
export function isDistributionAuthority(role?: Role | string, authority?: Authority | string): boolean {
  if (!role && !authority) return false;
  const a = (authority || '').toString().toUpperCase().trim();
  const r = (role || '').toString().toUpperCase().trim();
  if (r === 'ADMIN' || a === 'ADMIN') return false;
  if (a === 'DISTRIBUTION') return true;
  return (
    r === 'SSO_TG2' ||
    r === 'JE_DIST' ||
    r === 'SDO' ||
    r === 'EE_DIST' ||
    r.includes('DIST')
  );
}

/**
 * 6. Can user review and remark on entries?
 * - Test: JE_TEST, AE_TEST, EE_TEST, SE_TEST
 * - Distribution: JE_DIST, SDO, EE_DIST
 * - Admin
 */
export function canReviewAndRemark(role: Role): boolean {
  return (
    role === 'JE_TEST' ||
    role === 'AE_TEST' ||
    role === 'EE_TEST' ||
    role === 'SE_TEST' ||
    role === 'JE_DIST' ||
    role === 'SDO' ||
    role === 'EE_DIST' ||
    role === 'ADMIN'
  );
}

/**
 * 6b. Is the user field staff with View-Only access on Review Dashboard (remarks disabled)?
 * - Test: JMT (Junior Meter Tester)
 * - Distribution: SSO_TG2 (Sub-Station Operator / TG2)
 */
export function isStaffViewOnly(role: Role): boolean {
  return role === 'JMT' || role === 'SSO_TG2';
}

/**
 * 6c. Can the user access the Review / Inspection Dashboard?
 * - Supervisors can review and remark.
 * - Staff (JMT, SSO/TG2) can view all register entries and supervisor remarks (read-only).
 * All authenticated users can access the dashboard.
 */
export function canAccessReviewDashboard(role: Role): boolean {
  return canReviewAndRemark(role) || isStaffViewOnly(role);
}

/**
 * 7. CROSS-AUTHORITY REMARK PERMISSION RULE:
 * - Distribution roles CANNOT remark on Test roles' entries.
 * - Test roles CAN remark on Distribution roles' entries.
 * - Admin can remark on all entries.
 */
export function canRemarkOnEntry(
  userRole: Role,
  userAuthority: Authority,
  entryAuthority: Authority
): boolean {
  if (userRole === 'ADMIN' || userAuthority === 'ADMIN') return true;
  if (!canReviewAndRemark(userRole)) return false;

  // Rule: Distribution roles CANNOT remark on Test entries
  if (userAuthority === 'DISTRIBUTION' && entryAuthority === 'TEST') {
    return false;
  }

  // Rule: Test roles CAN remark on Distribution and Test entries
  if (userAuthority === 'TEST') {
    return true;
  }

  // Distribution roles can remark on Distribution entries
  if (userAuthority === 'DISTRIBUTION' && entryAuthority === 'DISTRIBUTION') {
    return true;
  }

  return false;
}

/**
 * 8. Can user configure Master Data?
 */
export function canManageMasterData(role: Role): boolean {
  return role === 'ADMIN';
}

/**
 * 9. Can user export raw data to Excel (.xlsx)?
 * RBAC Rule:
 * Authorized roles across modules:
 * - AE (Test / Meter)
 * - EE (Test)
 * - EE (Distribution)
 * - JE (Test)
 * - SE (Test)
 * - Admin (System Administrator)
 */
export function canExportExcel(role?: Role | string, authority?: Authority | string): boolean {
  if (!role) return false;
  const r = role.toString().toUpperCase().trim();
  const a = (authority || '').toString().toUpperCase().trim();

  // Admin
  if (r === 'ADMIN' || a === 'ADMIN') return true;

  // AE (Test / Meter)
  if (
    r === 'AE_TEST' ||
    r === 'AE_METER' ||
    (r.includes('AE') && (a.includes('TEST') || r.includes('TEST') || r.includes('METER')))
  ) {
    return true;
  }

  // JE (Test)
  if (r === 'JE_TEST' || (r === 'JE' && a.includes('TEST'))) return true;

  // EE (Test) & EE (Distribution)
  if (
    r === 'EE_TEST' ||
    r === 'EE_DIST' ||
    (r === 'EE' && (a.includes('TEST') || a.includes('DISTRIBUTION')))
  ) {
    return true;
  }

  // SE (Test)
  if (r === 'SE_TEST' || (r === 'SE' && a.includes('TEST'))) return true;

  return false;
}

