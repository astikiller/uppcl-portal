// UPPCL Sub-Station Operations & Maintenance Portal
// Placeholder Data Models for Power Transformer Testing Sheet

export interface TransformerTestingRecord {
  id: number;
  date: string;
  time: string;
  testerName: string;
  role: string;
  authority: string;
  division: string;
  subDivision: string;
  substation: string;
  transformerName: string;
  ratingMva: string;
  voltageRatio: string; // e.g. 33/11kV
  serialNumber?: string;
  oilTemperature?: string;
  ambientTemperature?: string;
  
  // 1. Insulation Resistance (IR / Megger Test in MΩ / GΩ)
  insulationResistance?: {
    voltageApplied: string; // 2.5kV or 5kV
    hvToLv: string;
    hvToEarth: string;
    lvToEarth: string;
    polarizationIndex?: string; // 600s / 60s ratio
  };

  // 2. Oil Breakdown Voltage (BDV in kV)
  oilBdvTest?: {
    bdvValueKv: string;
    oilSampleLocation: string; // Top / Bottom
    oilColorAppearance?: string;
  };

  // 3. Winding Resistance (Ohms)
  windingResistance?: {
    tapPosition: string;
    hvResistance: { u_v: string; v_w: string; w_u: string };
    lvResistance: { u_v: string; v_w: string; w_u: string };
  };

  // 4. Auxiliary & Protection Interlocks
  protectionHealthiness?: {
    buchholzRelay: 'Healthy' | 'Faulty' | 'Not Checked';
    pressureReliefValve: 'Healthy' | 'Faulty' | 'Not Checked';
    oilSurgeRelayOltc: 'Healthy' | 'Faulty' | 'Not Checked';
    windingTemperatureIndicator: 'Healthy' | 'Faulty';
    oilTemperatureIndicator: 'Healthy' | 'Faulty';
    silicaGelCondition: 'Blue (Active)' | 'Pink (Needs Regeneration)';
  };

  overallCondition: 'Healthy / Fit for Energization' | 'Requires Maintenance / Attention' | 'Critical / Unfit';
  recommendations?: string;
  officerSignOff?: string;
}

export const PLACEHOLDER_TRANSFORMER_TEST_COLUMNS = [
  'Date',
  'Time',
  'Tester Name',
  'Role',
  'Authority',
  'Division',
  'Substation',
  'Transformer Name',
  'Rating',
  'IR HV-Earth (MΩ)',
  'IR LV-Earth (MΩ)',
  'IR HV-LV (MΩ)',
  'Oil BDV (kV)',
  'Silica Gel Status',
  'Buchholz Alarm/Trip Check',
  'Overall Test Result',
  'Recommendations',
  'Supervisory Remarks',
];

