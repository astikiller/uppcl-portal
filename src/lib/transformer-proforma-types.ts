/**
 * UPPCL Power Transformer Testing Proforma Data Models
 * Exactly mapped to the official UPPCL template: POWER TF TESTING FORMATE.xlsx
 */

export type TestTypeCategory = 'NEW_TF' | 'REPLACE_TF' | 'TAP_CHANGE';
export type TapChangeOption = 'YES' | 'NO';

export interface OldTransformerDetails {
  transformerName: string;
  make: string;
  repairer: string;
  capacity: string;
  uniqueNo: string;
  purchaseOrderNo: string;
  currentTap: string;
  totalTap?: string;
  normalTap?: string;
  maxTap?: string;
  status?: string;
  addedBy?: string;
  addedAt?: string;
}

export interface PhaseThreeReading {
  r: string;
  y: string;
  b: string;
  // Aliases for Excel column backwards-compatibility
  cd?: string;
  ef?: string;
  gh?: string;
}

export interface TapReadingOpenCircuit {
  tapNo: number;
  htVoltage: { ry: string; yb: string; br: string };
  ltVoltage: { ry: string; yb: string; br: string };
  ltPhaseNeutralVoltage: { rn: string; yn: string; bn: string };
}

export interface MagnetizationSubTable {
  title: string; // e.g. "TAP NO - 1", "TAP NO - NORMAL", "TAP NO - 9", "TAP NO - CURRENT"
  rOpen: { ry: string; yb: string; br: string };
  yOpen: { ry: string; yb: string; br: string };
  bOpen: { ry: string; yb: string; br: string };
}

export interface TapReadingShortCircuit {
  tapNo: number;
  htVoltage: { ry: string; yb: string; br: string };
  htAmp: { r: string; y: string; b: string };
  ltAmp: { r: string; y: string; b: string; n: string };
}

export interface TransformerProformaData {
  id?: string | number;
  createdAt?: string;
  submittedBy?: string;
  submittedRole?: string;
  submittedAuthority?: string;

  // Step 1: Type of Test Selection
  typeOfTest: TestTypeCategory;
  tapChangeOption?: TapChangeOption; // 'YES' | 'NO' when typeOfTest === 'TAP_CHANGE'
  oldTapPosition?: string; // when tapChangeOption === 'YES' (e.g. '4')
  newTapPosition?: string; // when tapChangeOption === 'YES' (e.g. '5')
  currentRoutineTap?: string; // when tapChangeOption === 'NO' (e.g. '5')

  // When typeOfTest === 'REPLACE_TF'
  oldTransformer?: OldTransformerDetails;

  // Section 01: Header & Location Details
  division: string;
  subDivision: string;
  substation: string;
  testingDate: string;

  // Section 02: Power Transformer Details (New or Active Transformer)
  transformerName: string;
  make: string;
  repairer: string;
  capacity: '5 MVA' | '8 MVA' | '10 MVA' | string;
  capacityOther?: string;
  uniqueNo: string;
  purchaseOrderNo: string;

  // Section 03: Tap Details, Silica Gel, Temperature & Earthing
  tapDetails: {
    totalTap: string;
    normalTap: string;
    maxTap: string;
    currentTap: string;
  };
  silicaGel: 'BLUE' | 'PINK' | 'MIX' | string;
  temperature: {
    wti: string;
    oti: string;
  };
  earthingResistance: {
    bodyResistance: string;
    neutralResistance: string;
  };

  // Section 04: Megger Result & Continuity Test
  meggerResult: {
    htToEarth: PhaseThreeReading;
    ltToEarth: PhaseThreeReading;
    htToLt: PhaseThreeReading;
  };
  continuityTest: {
    ht: PhaseThreeReading;
    lt: PhaseThreeReading;
  };

  // Section 05: Open Circuit Test (Taps 1 to 9)
  openCircuitTest: TapReadingOpenCircuit[];

  // Section 06: Magnetization Test (4 Sub-Tables: Tap 1, Normal, Tap 9, Current)
  magnetizationTest: {
    tap1: MagnetizationSubTable;
    tapNormal: MagnetizationSubTable;
    tap9: MagnetizationSubTable;
    tapCurrent: MagnetizationSubTable;
  };

  // Section 07: Short Circuit Test (Taps 1 to 9)
  shortCircuitTest: TapReadingShortCircuit[];

  // Section 08: Protection & Auxiliary Interlocks + 33KV Breaker
  protectionInterlocks: {
    buchholz: { trip: 'OK' | 'TRIPPED' | 'NOT WORKING' | string; alarm: 'OK' | 'ALARM' | 'NOT WORKING' | string };
    wti: { trip: 'OK' | 'TRIPPED' | 'NOT WORKING' | string; alarm: 'OK' | 'ALARM' | 'NOT WORKING' | string };
    oti: { trip: 'OK' | 'TRIPPED' | 'NOT WORKING' | string; alarm: 'OK' | 'ALARM' | 'NOT WORKING' | string };
    mog: { alarm: 'OK' | 'ALARM' | 'NOT WORKING' | string };
    prv: { trip: 'OK' | 'TRIPPED' | 'NOT WORKING' | string };
  };
  breaker33kv: {
    ctr: string;
    maxPhaseCurrent: string;
    phaseOverCurrent: {
      i_gt: string;
      t_gt: string;
      i_gtgt: string;
      t_gtgt: string;
    };
    earthFaultCurrent: {
      io_gt: string;
      to_gt: string;
      io_gtgt: string;
      to_gtgt: string;
    };
  };

  // Section 09: Remarks & Signatories
  remark: string;
  supervisoryRemarks?: string;
  remarkGivenBy?: string;
  signatories: {
    ssoOnDuty: string;
    jeD: string;
    sdo: string;
    jeM: string;
    aeM: string;
    eeD: string;
    eeT: string;
  };
}

export function createDefaultProformaState(): TransformerProformaData {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');

  // Initialize 9 taps for Open Circuit Test
  const openCircuitTest: TapReadingOpenCircuit[] = Array.from({ length: 9 }, (_, i) => ({
    tapNo: i + 1,
    htVoltage: { ry: '', yb: '', br: '' },
    ltVoltage: { ry: '', yb: '', br: '' },
    ltPhaseNeutralVoltage: { rn: '', yn: '', bn: '' },
  }));

  // Initialize 4 magnetization sub-tables
  const createMagSub = (title: string): MagnetizationSubTable => ({
    title,
    rOpen: { ry: '', yb: '', br: '' },
    yOpen: { ry: '', yb: '', br: '' },
    bOpen: { ry: '', yb: '', br: '' },
  });

  // Initialize 9 taps for Short Circuit Test
  const shortCircuitTest: TapReadingShortCircuit[] = Array.from({ length: 9 }, (_, i) => ({
    tapNo: i + 1,
    htVoltage: { ry: '', yb: '', br: '' },
    htAmp: { r: '', y: '', b: '' },
    ltAmp: { r: '', y: '', b: '', n: '' },
  }));

  return {
    typeOfTest: 'NEW_TF',
    tapChangeOption: 'NO',
    oldTapPosition: '4',
    newTapPosition: '5',
    currentRoutineTap: '5',

    division: '',
    subDivision: '',
    substation: '',
    testingDate: `${dd}/${mm}/${yyyy}`,

    transformerName: '',
    make: '',
    repairer: '',
    capacity: '5 MVA',
    capacityOther: '',
    uniqueNo: '',
    purchaseOrderNo: '',

    tapDetails: {
      totalTap: '9',
      normalTap: '5',
      maxTap: '9',
      currentTap: '5',
    },
    silicaGel: 'BLUE',
    temperature: {
      wti: '32',
      oti: '30',
    },
    earthingResistance: {
      bodyResistance: '0.8',
      neutralResistance: '0.5',
    },

    meggerResult: {
      htToEarth: { r: '> 1000 MΩ', y: '> 1000 MΩ', b: '> 1000 MΩ', cd: '> 1000 MΩ', ef: '> 1000 MΩ', gh: '> 1000 MΩ' },
      ltToEarth: { r: '> 500 MΩ', y: '> 500 MΩ', b: '> 500 MΩ', cd: '> 500 MΩ', ef: '> 500 MΩ', gh: '> 500 MΩ' },
      htToLt: { r: '> 1000 MΩ', y: '> 1000 MΩ', b: '> 1000 MΩ', cd: '> 1000 MΩ', ef: '> 1000 MΩ', gh: '> 1000 MΩ' },
    },
    continuityTest: {
      ht: { r: 'OK', y: 'OK', b: 'OK', cd: 'OK', ef: 'OK', gh: 'OK' },
      lt: { r: 'OK', y: 'OK', b: 'OK', cd: 'OK', ef: 'OK', gh: 'OK' },
    },

    openCircuitTest,
    magnetizationTest: {
      tap1: createMagSub('TAP NO - 1'),
      tapNormal: createMagSub('TAP NO - NORMAL'),
      tap9: createMagSub('TAP NO - 9'),
      tapCurrent: createMagSub('TAP NO - CURRENT'),
    },
    shortCircuitTest,

    protectionInterlocks: {
      buchholz: { trip: 'OK', alarm: 'OK' },
      wti: { trip: 'OK', alarm: 'OK' },
      oti: { trip: 'OK', alarm: 'OK' },
      mog: { alarm: 'OK' },
      prv: { trip: 'OK' },
    },
    breaker33kv: {
      ctr: '200/5',
      maxPhaseCurrent: '180 A',
      phaseOverCurrent: {
        i_gt: '100%',
        t_gt: '0.1s',
        i_gtgt: '400%',
        t_gtgt: '0.02s',
      },
      earthFaultCurrent: {
        io_gt: '20%',
        to_gt: '0.1s',
        io_gtgt: '100%',
        to_gtgt: '0.02s',
      },
    },

    remark: 'Power Transformer tested healthy in all parameters. All interlocks, ratio, IR, and continuity verified normal before energization.',
    signatories: {
      ssoOnDuty: '',
      jeD: '',
      sdo: '',
      jeM: '',
      aeM: '',
      eeD: '',
      eeT: '',
    },
  };
}
