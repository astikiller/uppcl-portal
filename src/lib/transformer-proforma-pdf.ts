/**
 * UPPCL Power Transformer Testing Proforma PDF Generator
 * Renders an official, printable multi-page A4 document matching the proforma.
 */

import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { TransformerProformaData } from './transformer-proforma-types';
import { MVVNL_LOGO_BASE64, UPPCL_LOGO_BASE64 } from './uppcl-logo-base64';

export function exportTransformerProformaPDF(data: TransformerProformaData, filename?: string): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 210mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 297mm
  const margin = 12;

  // Header drawing function
  const drawHeader = (pageNo: number) => {
    // Top banner
    doc.setFillColor(0, 51, 102); // UPPCL Navy #003366
    doc.rect(0, 0, pageWidth, 3.5, 'F');

    // Official Circular Logos on Left (MVVNL Seal) and Right (UPPCL Emblem)
    try {
      if (MVVNL_LOGO_BASE64) {
        doc.addImage(MVVNL_LOGO_BASE64, 'PNG', margin, 4.5, 17, 17);
      }
      if (UPPCL_LOGO_BASE64) {
        doc.addImage(UPPCL_LOGO_BASE64, 'JPEG', pageWidth - margin - 17, 4.5, 17, 17);
      }
    } catch (e) {
      console.warn('Failed to draw header logos', e);
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(0, 51, 102);
    doc.text('UTTAR PRADESH POWER CORPORATION LIMITED (UPPCL)', pageWidth / 2, 8.5, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    doc.text('MADHYANCHAL VIDYUT VITRAN NIGAM LIMITED', pageWidth / 2, 12.5, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    doc.text('ELECTRICAL TEST DIVISION, BAREILLY', pageWidth / 2, 16.5, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(71, 85, 105);
    doc.text('KATJU MARG, OPPOSITE CIRCUIT HOUSE, BAREILLY', pageWidth / 2, 20, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text('POWER TRANSFORMER TESTING PROFORMA REPORT', pageWidth / 2, 24, { align: 'center' });

    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.4);
    doc.line(margin, 26, pageWidth - margin, 26);
  };

  drawHeader(1);

  // Helper to determine if a tap is active for testing
  const isTapActive = (tapNo: number): boolean => {
    if (data.typeOfTest === 'NEW_TF' || data.typeOfTest === 'REPLACE_TF') return true;
    if (data.typeOfTest === 'TAP_CHANGE') {
      if (data.tapChangeOption === 'YES') {
        const oldTap = parseInt(data.oldTapPosition || '4', 10);
        const newTap = parseInt(data.newTapPosition || '5', 10);
        return tapNo === oldTap || tapNo === newTap;
      } else {
        const curTap = parseInt(data.currentRoutineTap || data.tapDetails?.currentTap || '5', 10);
        return tapNo === curTap;
      }
    }
    return true;
  };

  let typeTestStr = 'NEW T/F (COMMISSIONING)';
  if (data.typeOfTest === 'REPLACE_TF') {
    typeTestStr = `REPLACE T/F [Replaced: ${data.oldTransformer?.transformerName || 'Old T/F'}]`;
  } else if (data.typeOfTest === 'TAP_CHANGE') {
    typeTestStr = data.tapChangeOption === 'YES'
      ? `TAP CHANGE (YES: TAP ${data.oldTapPosition || ''} -> ${data.newTapPosition || ''})`
      : `TAP CHANGE (NO: ROUTINE TEST AT TAP ${data.currentRoutineTap || data.tapDetails?.currentTap || '5'})`;
  }

  // 1. Location & Transformer Details Grid
  const metaRows: any[] = [
    [
      { content: 'Type of Test:', styles: { fontStyle: 'bold', textColor: [0, 51, 102] } },
      { content: typeTestStr, colSpan: 3, styles: { fontStyle: 'bold', textColor: [2, 132, 199] } },
    ],
    [
      { content: 'Name of Division:', styles: { fontStyle: 'bold', textColor: [0, 51, 102] } },
      data.division || '—',
      { content: 'Testing Date:', styles: { fontStyle: 'bold', textColor: [0, 51, 102] } },
      data.testingDate || '—',
    ],
    [
      { content: 'Name of Sub-Division:', styles: { fontStyle: 'bold', textColor: [0, 51, 102] } },
      data.subDivision || '—',
      { content: 'Transformer Name:', styles: { fontStyle: 'bold', textColor: [0, 51, 102] } },
      data.transformerName || '—',
    ],
    [
      { content: 'Name of Sub-Station:', styles: { fontStyle: 'bold', textColor: [0, 51, 102] } },
      data.substation || '—',
      { content: 'Capacity (MVA):', styles: { fontStyle: 'bold', textColor: [0, 51, 102] } },
      data.capacity || '5 MVA',
    ],
    [
      { content: 'Make / Manufacturer:', styles: { fontStyle: 'bold' } },
      data.make || '—',
      { content: 'Repairer:', styles: { fontStyle: 'bold' } },
      data.repairer || '—',
    ],
    [
      { content: 'Unique No:', styles: { fontStyle: 'bold' } },
      data.uniqueNo || '—',
      { content: 'Purchase Order No:', styles: { fontStyle: 'bold' } },
      data.purchaseOrderNo || '—',
    ],
  ];

  if (data.typeOfTest === 'REPLACE_TF' && data.oldTransformer) {
    const old = data.oldTransformer;
    metaRows.push([
      { content: 'Replaced Old T/F:', styles: { fontStyle: 'bold', textColor: [180, 83, 9] } },
      {
        content: `${old.transformerName} (Make: ${old.make || '—'}, Cap: ${old.capacity || '—'}, Unique No: ${old.uniqueNo || '—'}, PO: ${old.purchaseOrderNo || '—'}, Last Tap: ${old.currentTap || '—'})`,
        colSpan: 3,
        styles: { fontStyle: 'italic', textColor: [146, 64, 14] },
      },
    ]);
  }

  autoTable(doc, {
    startY: 28,
    margin: { left: margin, right: margin },
    body: metaRows as any,
    theme: 'grid',
    styles: { fontSize: 7, cellPadding: 1.5, lineColor: [203, 213, 225], lineWidth: 0.15 },
    columnStyles: {
      0: { cellWidth: 35, fillColor: [248, 250, 252] },
      1: { cellWidth: 58 },
      2: { cellWidth: 35, fillColor: [248, 250, 252] },
      3: { cellWidth: 58 },
    },
  });

  // 2. Tap, Silica Gel, Temp, Earthing
  const tapRows = [
    [
      { content: 'TAP DETAILS', colSpan: 2, styles: { fontStyle: 'bold', fillColor: [241, 245, 249], textColor: [0, 51, 102] } },
      { content: 'PHYSICAL & EARTHING PARAMETERS', colSpan: 2, styles: { fontStyle: 'bold', fillColor: [241, 245, 249], textColor: [0, 51, 102] } },
    ],
    [
      `Total Tap: ${data.tapDetails?.totalTap || '—'}`,
      `Normal Tap: ${data.tapDetails?.normalTap || '—'}`,
      `Silica Gel Condition: ${data.silicaGel || 'BLUE'}`,
      `Temperature: WTI = ${data.temperature?.wti || '—'}°C | OTI = ${data.temperature?.oti || '—'}°C`,
    ],
    [
      `Max Tap: ${data.tapDetails?.maxTap || '—'}`,
      `Current Tap: ${data.tapDetails?.currentTap || '—'}`,
      `Body Resistance: ${data.earthingResistance?.bodyResistance || '—'} Ω`,
      `Neutral Resistance: ${data.earthingResistance?.neutralResistance || '—'} Ω`,
    ],
  ];

  autoTable(doc, {
    startY: (doc as any).lastAutoTable.finalY + 3,
    margin: { left: margin, right: margin },
    body: tapRows as any,
    theme: 'grid',
    styles: { fontSize: 7, cellPadding: 1.5, lineColor: [203, 213, 225], lineWidth: 0.15 },
  });

  // 3. Megger Result (Insulation Resistance)
  const meggerHead = [
    [
      { content: 'MEGGER RESULT (INSULATION RESISTANCE)', colSpan: 4, styles: { halign: 'center', fontStyle: 'bold', fillColor: [0, 51, 102], textColor: [255, 255, 255] } },
    ],
    [
      { content: 'PARAMETER', styles: { fontStyle: 'bold' } },
      { content: 'R - PHASE (MΩ)', styles: { fontStyle: 'bold', halign: 'center', textColor: [185, 28, 28] } },
      { content: 'Y - PHASE (MΩ)', styles: { fontStyle: 'bold', halign: 'center', textColor: [180, 83, 9] } },
      { content: 'B - PHASE (MΩ)', styles: { fontStyle: 'bold', halign: 'center', textColor: [29, 78, 216] } },
    ],
  ];

  const meggerBody = [
    [
      'HT TO EARTH',
      data.meggerResult?.htToEarth?.r || data.meggerResult?.htToEarth?.cd || '—',
      data.meggerResult?.htToEarth?.y || data.meggerResult?.htToEarth?.ef || '—',
      data.meggerResult?.htToEarth?.b || data.meggerResult?.htToEarth?.gh || '—',
    ],
    [
      'LT TO EARTH',
      data.meggerResult?.ltToEarth?.r || data.meggerResult?.ltToEarth?.cd || '—',
      data.meggerResult?.ltToEarth?.y || data.meggerResult?.ltToEarth?.ef || '—',
      data.meggerResult?.ltToEarth?.b || data.meggerResult?.ltToEarth?.gh || '—',
    ],
    [
      'HT TO LT',
      data.meggerResult?.htToLt?.r || data.meggerResult?.htToLt?.cd || '—',
      data.meggerResult?.htToLt?.y || data.meggerResult?.htToLt?.ef || '—',
      data.meggerResult?.htToLt?.b || data.meggerResult?.htToLt?.gh || '—',
    ],
  ];

  autoTable(doc, {
    startY: (doc as any).lastAutoTable.finalY + 2.5,
    margin: { left: margin, right: margin },
    head: meggerHead as any,
    body: meggerBody as any,
    theme: 'grid',
    headStyles: { fillColor: [241, 245, 249], textColor: [30, 41, 59], fontSize: 6.8, fontStyle: 'bold' },
    styles: { fontSize: 6.8, cellPadding: 1.3, halign: 'center', lineColor: [203, 213, 225], lineWidth: 0.15 },
    columnStyles: {
      0: { halign: 'left', fontStyle: 'bold', cellWidth: 54 },
      1: { cellWidth: 44 },
      2: { cellWidth: 44 },
      3: { cellWidth: 44 },
    },
  });

  // 4. Continuity Test
  const continuityHead = [
    [
      { content: 'CONTINUITY TEST', colSpan: 4, styles: { halign: 'center', fontStyle: 'bold', fillColor: [0, 51, 102], textColor: [255, 255, 255] } },
    ],
    [
      { content: 'WINDING', styles: { fontStyle: 'bold' } },
      { content: 'R - PHASE', styles: { fontStyle: 'bold', halign: 'center', textColor: [185, 28, 28] } },
      { content: 'Y - PHASE', styles: { fontStyle: 'bold', halign: 'center', textColor: [180, 83, 9] } },
      { content: 'B - PHASE', styles: { fontStyle: 'bold', halign: 'center', textColor: [29, 78, 216] } },
    ],
  ];

  const continuityBody = [
    [
      'HT Winding',
      data.continuityTest?.ht?.r || data.continuityTest?.ht?.cd || 'OK',
      data.continuityTest?.ht?.y || data.continuityTest?.ht?.ef || 'OK',
      data.continuityTest?.ht?.b || data.continuityTest?.ht?.gh || 'OK',
    ],
    [
      'LT Winding',
      data.continuityTest?.lt?.r || data.continuityTest?.lt?.cd || 'OK',
      data.continuityTest?.lt?.y || data.continuityTest?.lt?.ef || 'OK',
      data.continuityTest?.lt?.b || data.continuityTest?.lt?.gh || 'OK',
    ],
  ];

  autoTable(doc, {
    startY: (doc as any).lastAutoTable.finalY + 2.5,
    margin: { left: margin, right: margin },
    head: continuityHead as any,
    body: continuityBody as any,
    theme: 'grid',
    headStyles: { fillColor: [241, 245, 249], textColor: [30, 41, 59], fontSize: 6.8, fontStyle: 'bold' },
    styles: { fontSize: 6.8, cellPadding: 1.3, halign: 'center', lineColor: [203, 213, 225], lineWidth: 0.15 },
    columnStyles: {
      0: { halign: 'left', fontStyle: 'bold', cellWidth: 54 },
      1: { cellWidth: 44 },
      2: { cellWidth: 44 },
      3: { cellWidth: 44 },
    },
  });

  // 5. Open Circuit Test (Taps 1 to 9)
  const ocHead = [
    [
      { content: 'Tap', rowSpan: 2, styles: { halign: 'center', valign: 'middle' } },
      { content: 'HT Voltage (V)', colSpan: 3, styles: { halign: 'center' } },
      { content: 'LT Voltage (V)', colSpan: 3, styles: { halign: 'center' } },
      { content: 'LT Phase-Neutral Voltage (V)', colSpan: 3, styles: { halign: 'center' } },
    ],
    ['R - Y', 'Y - B', 'B - R', 'R - Y', 'Y - B', 'B - R', 'R - N', 'Y - N', 'B - N'],
  ];

  const ocBody = (data.openCircuitTest || []).map((t, idx) => {
    const tapNo = t.tapNo || idx + 1;
    const active = isTapActive(tapNo);
    if (!active) {
      return [tapNo, '—', '—', '—', '—', '—', '—', '—', '—', '—'];
    }
    return [
      tapNo,
      t.htVoltage?.ry || '—',
      t.htVoltage?.yb || '—',
      t.htVoltage?.br || '—',
      t.ltVoltage?.ry || '—',
      t.ltVoltage?.yb || '—',
      t.ltVoltage?.br || '—',
      t.ltPhaseNeutralVoltage?.rn || '—',
      t.ltPhaseNeutralVoltage?.yn || '—',
      t.ltPhaseNeutralVoltage?.bn || '—',
    ];
  });

  autoTable(doc, {
    startY: (doc as any).lastAutoTable.finalY + 3,
    margin: { left: margin, right: margin },
    head: ocHead as any,
    body: ocBody,
    theme: 'grid',
    headStyles: { fillColor: [0, 51, 102], textColor: [255, 255, 255], fontSize: 6.5, fontStyle: 'bold', halign: 'center' },
    styles: { fontSize: 6.5, cellPadding: 1.2, halign: 'center', lineColor: [203, 213, 225], lineWidth: 0.15 },
  });

  // Page 2: Magnetization, Short Circuit, Protection, Remarks & Signatures
  doc.addPage();
  drawHeader(2);

  // 5. Magnetization Test (4 Sub-Tables)
  const magRows = [
    [
      { content: 'MAGNETIZATION TEST — TAP NO - 1', colSpan: 4, styles: { fontStyle: 'bold', fillColor: [241, 245, 249], textColor: [0, 51, 102] } },
      { content: 'MAGNETIZATION TEST — TAP NO - NORMAL', colSpan: 4, styles: { fontStyle: 'bold', fillColor: [241, 245, 249], textColor: [0, 51, 102] } },
    ],
    ['Condition', 'R - Y', 'Y - B', 'B - R', 'Condition', 'R - Y', 'Y - B', 'B - R'],
    [
      'R - OPEN',
      data.magnetizationTest?.tap1?.rOpen?.ry || '—',
      data.magnetizationTest?.tap1?.rOpen?.yb || '—',
      data.magnetizationTest?.tap1?.rOpen?.br || '—',
      'R - OPEN',
      data.magnetizationTest?.tapNormal?.rOpen?.ry || '—',
      data.magnetizationTest?.tapNormal?.rOpen?.yb || '—',
      data.magnetizationTest?.tapNormal?.rOpen?.br || '—',
    ],
    [
      'Y - OPEN',
      data.magnetizationTest?.tap1?.yOpen?.ry || '—',
      data.magnetizationTest?.tap1?.yOpen?.yb || '—',
      data.magnetizationTest?.tap1?.yOpen?.br || '—',
      'Y - OPEN',
      data.magnetizationTest?.tapNormal?.yOpen?.ry || '—',
      data.magnetizationTest?.tapNormal?.yOpen?.yb || '—',
      data.magnetizationTest?.tapNormal?.yOpen?.br || '—',
    ],
    [
      'B - OPEN',
      data.magnetizationTest?.tap1?.bOpen?.ry || '—',
      data.magnetizationTest?.tap1?.bOpen?.yb || '—',
      data.magnetizationTest?.tap1?.bOpen?.br || '—',
      'B - OPEN',
      data.magnetizationTest?.tapNormal?.bOpen?.ry || '—',
      data.magnetizationTest?.tapNormal?.bOpen?.yb || '—',
      data.magnetizationTest?.tapNormal?.bOpen?.br || '—',
    ],
    [
      { content: 'MAGNETIZATION TEST — TAP NO - 9', colSpan: 4, styles: { fontStyle: 'bold', fillColor: [241, 245, 249], textColor: [0, 51, 102] } },
      { content: 'MAGNETIZATION TEST — TAP NO - CURRENT', colSpan: 4, styles: { fontStyle: 'bold', fillColor: [241, 245, 249], textColor: [0, 51, 102] } },
    ],
    ['Condition', 'R - Y', 'Y - B', 'B - R', 'Condition', 'R - Y', 'Y - B', 'B - R'],
    [
      'R - OPEN',
      data.magnetizationTest?.tap9?.rOpen?.ry || '—',
      data.magnetizationTest?.tap9?.rOpen?.yb || '—',
      data.magnetizationTest?.tap9?.rOpen?.br || '—',
      'R - OPEN',
      data.magnetizationTest?.tapCurrent?.rOpen?.ry || '—',
      data.magnetizationTest?.tapCurrent?.rOpen?.yb || '—',
      data.magnetizationTest?.tapCurrent?.rOpen?.br || '—',
    ],
    [
      'Y - OPEN',
      data.magnetizationTest?.tap9?.yOpen?.ry || '—',
      data.magnetizationTest?.tap9?.yOpen?.yb || '—',
      data.magnetizationTest?.tap9?.yOpen?.br || '—',
      'Y - OPEN',
      data.magnetizationTest?.tapCurrent?.yOpen?.ry || '—',
      data.magnetizationTest?.tapCurrent?.yOpen?.yb || '—',
      data.magnetizationTest?.tapCurrent?.yOpen?.br || '—',
    ],
    [
      'B - OPEN',
      data.magnetizationTest?.tap9?.bOpen?.ry || '—',
      data.magnetizationTest?.tap9?.bOpen?.yb || '—',
      data.magnetizationTest?.tap9?.bOpen?.br || '—',
      'B - OPEN',
      data.magnetizationTest?.tapCurrent?.bOpen?.ry || '—',
      data.magnetizationTest?.tapCurrent?.bOpen?.yb || '—',
      data.magnetizationTest?.tapCurrent?.bOpen?.br || '—',
    ],
  ];

  autoTable(doc, {
    startY: 28,
    margin: { left: margin, right: margin },
    body: magRows as any,
    theme: 'grid',
    styles: { fontSize: 6.3, cellPadding: 1.2, halign: 'center', lineColor: [203, 213, 225], lineWidth: 0.15 },
    columnStyles: {
      0: { cellWidth: 23, fontStyle: 'bold' },
      4: { cellWidth: 23, fontStyle: 'bold' },
    },
  });

  // 6. Short Circuit Test (Taps 1 to 9)
  const scHead = [
    [
      { content: 'Tap', rowSpan: 2, styles: { halign: 'center', valign: 'middle' } },
      { content: 'HT Voltage (V)', colSpan: 3, styles: { halign: 'center' } },
      { content: 'HT Current (Amp)', colSpan: 3, styles: { halign: 'center' } },
      { content: 'LT Current (Amp)', colSpan: 4, styles: { halign: 'center' } },
    ],
    ['R - Y', 'Y - B', 'B - R', 'R', 'Y', 'B', 'R', 'Y', 'B', 'N'],
  ];

  const scBody = (data.shortCircuitTest || []).map((t, idx) => {
    const tapNo = t.tapNo || idx + 1;
    const active = isTapActive(tapNo);
    if (!active) {
      return [tapNo, '—', '—', '—', '—', '—', '—', '—', '—', '—', '—'];
    }
    return [
      tapNo,
      t.htVoltage?.ry || '—',
      t.htVoltage?.yb || '—',
      t.htVoltage?.br || '—',
      t.htAmp?.r || '—',
      t.htAmp?.y || '—',
      t.htAmp?.b || '—',
      t.ltAmp?.r || '—',
      t.ltAmp?.y || '—',
      t.ltAmp?.b || '—',
      t.ltAmp?.n || '—',
    ];
  });

  autoTable(doc, {
    startY: (doc as any).lastAutoTable.finalY + 3,
    margin: { left: margin, right: margin },
    head: scHead as any,
    body: scBody,
    theme: 'grid',
    headStyles: { fillColor: [0, 51, 102], textColor: [255, 255, 255], fontSize: 6.5, fontStyle: 'bold', halign: 'center' },
    styles: { fontSize: 6.5, cellPadding: 1.2, halign: 'center', lineColor: [203, 213, 225], lineWidth: 0.15 },
  });

  // 7. Protection Interlocks & 33KV Breaker Settings
  const protRows = [
    [
      { content: 'PROTECTION & AUXILIARY INTERLOCKS', colSpan: 2, styles: { fontStyle: 'bold', fillColor: [241, 245, 249], textColor: [0, 51, 102] } },
      { content: '33 KV BREAKER PROTECTION SETTINGS', colSpan: 2, styles: { fontStyle: 'bold', fillColor: [241, 245, 249], textColor: [0, 51, 102] } },
    ],
    [
      `Buchholz Relay: TRIP = ${data.protectionInterlocks?.buchholz?.trip || 'OK'} | ALARM = ${data.protectionInterlocks?.buchholz?.alarm || 'OK'}`,
      `WTI: TRIP = ${data.protectionInterlocks?.wti?.trip || 'OK'} | ALARM = ${data.protectionInterlocks?.wti?.alarm || 'OK'}`,
      `CTR: ${data.breaker33kv?.ctr || '—'}`,
      `Max Phase Current: ${data.breaker33kv?.maxPhaseCurrent || '—'}`,
    ],
    [
      `OTI: TRIP = ${data.protectionInterlocks?.oti?.trip || 'OK'} | ALARM = ${data.protectionInterlocks?.oti?.alarm || 'OK'}`,
      `MOG: ALARM = ${data.protectionInterlocks?.mog?.alarm || 'OK'} | PRV: TRIP = ${data.protectionInterlocks?.prv?.trip || 'OK'}`,
      `Phase Over Current: I> = ${data.breaker33kv?.phaseOverCurrent?.i_gt || '—'}, t> = ${data.breaker33kv?.phaseOverCurrent?.t_gt || '—'}, I>> = ${data.breaker33kv?.phaseOverCurrent?.i_gtgt || '—'}, t>> = ${data.breaker33kv?.phaseOverCurrent?.t_gtgt || '—'}`,
      `Earth Fault Current: Io> = ${data.breaker33kv?.earthFaultCurrent?.io_gt || '—'}, to> = ${data.breaker33kv?.earthFaultCurrent?.to_gt || '—'}, Io>> = ${data.breaker33kv?.earthFaultCurrent?.io_gtgt || '—'}, to>> = ${data.breaker33kv?.earthFaultCurrent?.to_gtgt || '—'}`,
    ],
  ];

  autoTable(doc, {
    startY: (doc as any).lastAutoTable.finalY + 3,
    margin: { left: margin, right: margin },
    body: protRows as any,
    theme: 'grid',
    styles: { fontSize: 6.5, cellPadding: 1.5, lineColor: [203, 213, 225], lineWidth: 0.15 },
  });

  // 8. Remarks Block
  const remarkStartY = (doc as any).lastAutoTable.finalY + 3;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, remarkStartY, pageWidth - margin * 2, 14, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(0, 51, 102);
  doc.text('OFFICIAL REMARKS & EVALUATION:', margin + 3, remarkStartY + 4);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(30, 41, 59);
  let remarkText = data.remark || 'Tested healthy in all parameters. All interlocks, ratio, IR, and continuity verified normal before energization.';
  if (data.typeOfTest === 'REPLACE_TF' && data.oldTransformer) {
    const old = data.oldTransformer;
    const replaceNote = `[Replaced Old T/F: ${old.transformerName}, Make: ${old.make || '—'}, Cap: ${old.capacity || '—'}, Unique No: ${old.uniqueNo || '—'}, PO: ${old.purchaseOrderNo || '—'}]`;
    remarkText = `${remarkText} | ${replaceNote}`;
  }
  const splitRemark = doc.splitTextToSize(remarkText, pageWidth - margin * 2 - 6);
  doc.text(splitRemark, margin + 3, remarkStartY + 8.5);

  // 9. Signatories Block (Exact 2 Rows: SSO, JE D, SDO, JE M, AE M; EE D, EE T)
  const sigStartY = remarkStartY + 18;

  // Row 1 Signatories (5 officers)
  const row1Officers = [
    { label: 'SSO ON DUTY', name: data.signatories?.ssoOnDuty || 'Operating SSO' },
    { label: 'JE (D)', name: data.signatories?.jeD || 'JE (Dist)' },
    { label: 'SDO', name: data.signatories?.sdo || 'SDO (Dist)' },
    { label: 'JE (M)', name: data.signatories?.jeM || 'JE (Meter / Test)' },
    { label: 'AE (M)', name: data.signatories?.aeM || 'AE (Meter / Test)' },
  ];

  const colWidth5 = (pageWidth - margin * 2 - 4 * 4) / 5;
  row1Officers.forEach((o, i) => {
    const x = margin + i * (colWidth5 + 4);
    doc.setDrawColor(203, 213, 225);
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(x, sigStartY, colWidth5, 15, 1, 1, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(0, 51, 102);
    doc.text(o.label, x + colWidth5 / 2, sigStartY + 4, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    doc.setTextColor(30, 41, 59);
    doc.text(o.name, x + colWidth5 / 2, sigStartY + 8, { align: 'center' });

    doc.setDrawColor(148, 163, 184);
    doc.setLineDashPattern([1, 1], 0);
    doc.line(x + 2, sigStartY + 11.5, x + colWidth5 - 2, sigStartY + 11.5);
    doc.setLineDashPattern([], 0);

    doc.setFontSize(5);
    doc.setTextColor(148, 163, 184);
    doc.text('Date: ________', x + colWidth5 / 2, sigStartY + 14, { align: 'center' });
  });

  // Row 2 Senior Signatories (EE D, EE T)
  const row2StartY = sigStartY + 18;
  const colWidth2 = 60;
  const leftX = margin + 25;
  const rightX = pageWidth - margin - 25 - colWidth2;

  const row2Officers = [
    { x: leftX, label: 'EE (D) — Executive Engineer (Distribution)', name: data.signatories?.eeD || 'EE (Distribution)' },
    { x: rightX, label: 'EE (T) — Executive Engineer (Test)', name: data.signatories?.eeT || 'EE (Test)' },
  ];

  row2Officers.forEach((o) => {
    doc.setDrawColor(203, 213, 225);
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(o.x, row2StartY, colWidth2, 16, 1, 1, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(0, 51, 102);
    doc.text(o.label, o.x + colWidth2 / 2, row2StartY + 4.5, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(30, 41, 59);
    doc.text(o.name, o.x + colWidth2 / 2, row2StartY + 8.5, { align: 'center' });

    doc.setDrawColor(148, 163, 184);
    doc.setLineDashPattern([1, 1], 0);
    doc.line(o.x + 4, row2StartY + 12.5, o.x + colWidth2 - 4, row2StartY + 12.5);
    doc.setLineDashPattern([], 0);

    doc.setFontSize(5);
    doc.setTextColor(148, 163, 184);
    doc.text('Date: ________', o.x + colWidth2 / 2, row2StartY + 15, { align: 'center' });
  });

  // Footer Disclaimer
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6);
  doc.setTextColor(148, 163, 184);
  doc.text(
    'UPPCL Sub-Station Operations & Maintenance Portal • Official Certified Transformer Testing Record',
    margin,
    pageHeight - 5
  );
  doc.text(`Page 2 of 2`, pageWidth - margin, pageHeight - 5, { align: 'right' });

  // Page 1 footer
  doc.setPage(1);
  doc.text(
    'UPPCL Sub-Station Operations & Maintenance Portal • Official Certified Transformer Testing Record',
    margin,
    pageHeight - 5
  );
  doc.text(`Page 1 of 2`, pageWidth - margin, pageHeight - 5, { align: 'right' });

  const defaultFilename = `POWER_TF_TESTING_${(data.substation || 'SUBSTATION').replace(/[^a-zA-Z0-9]/g, '_')}_${(data.testingDate || '').replace(/[^a-zA-Z0-9]/g, '-')}.pdf`;
  doc.save(filename || defaultFilename);
}
