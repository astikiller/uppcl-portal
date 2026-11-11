'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  TransformerProformaData,
  TestTypeCategory,
  TapChangeOption,
  OldTransformerDetails,
  createDefaultProformaState,
} from '@/lib/transformer-proforma-types';
import { exportTransformerProformaExcel } from '@/lib/transformer-proforma-excel';
import { exportTransformerProformaPDF } from '@/lib/transformer-proforma-pdf';
import { generateMaintenancePdf } from '@/lib/pdf-generator';
import { exportToExcelFile } from '@/lib/excel-export';
import { canFillTransformerProforma, canReviewTransformerProforma, canExportExcel } from '@/lib/rbac';

export interface PowerTransformerAsset {
  id: number;
  division: string;
  subDivision: string;
  substation: string;
  transformerName: string;
  capacityRating: string;
  transformerId?: string;
  status: string;
  make?: string;
  repairer?: string;
  uniqueNo?: string;
  purchaseOrderNo?: string;
  currentTap?: string;
  totalTap?: string;
  normalTap?: string;
  maxTap?: string;
  addedBy?: string;
  addedAt?: string;
}

export interface TestingProformaHeaderActions {
  downloadPdf: () => void;
  exportExcel: () => void;
  printPreview: () => void;
}

interface PowerTransformerTestingFormProps {
  user: {
    username: string;
    fullName: string;
    role: string;
    authority: string;
  };
  masterSubstations?: string[];
  masterData?: Array<{ division: string; subDivision: string; substation: string }>;
  actionsRef?: React.MutableRefObject<TestingProformaHeaderActions | null>;
  onOpenPrintPreview?: (records: any[]) => void;
}

export default function PowerTransformerTestingForm({
  user,
  masterSubstations = [],
  masterData = [],
  actionsRef,
  onOpenPrintPreview,
}: PowerTransformerTestingFormProps) {
  // Main form state initialized with official defaults
  const [proforma, setProforma] = useState<TransformerProformaData>(() => createDefaultProformaState());
  const [substationTransformers, setSubstationTransformers] = useState<PowerTransformerAsset[]>([]);
  const [isLoadingTransformers, setIsLoadingTransformers] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Past submissions state
  const [historyRecords, setHistoryRecords] = useState<any[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [historyDivisionFilter, setHistoryDivisionFilter] = useState('');
  const [historySubDivisionFilter, setHistorySubDivisionFilter] = useState('');
  const [historySubstationFilter, setHistorySubstationFilter] = useState('');
  const [historyDateFilter, setHistoryDateFilter] = useState('');
  const [viewingProformaRecord, setViewingProformaRecord] = useState<any | null>(null);

  // Supervisory Remark modal / inline state
  const [activeRemarkRecord, setActiveRemarkRecord] = useState<any | null>(null);
  const [supervisoryRemarkText, setSupervisoryRemarkText] = useState('');
  const [isSavingRemark, setIsSavingRemark] = useState(false);

  // Section collapse state (all open by default for visibility)
  const [collapsedSections, setCollapsedSections] = useState<Record<number, boolean>>({});

  const toggleSection = (sectionNo: number) => {
    setCollapsedSections((prev) => ({ ...prev, [sectionNo]: !prev[sectionNo] }));
  };

  const expandAll = () => setCollapsedSections({});
  const collapseAll = () => {
    const all: Record<number, boolean> = {};
    for (let i = 1; i <= 9; i++) all[i] = true;
    setCollapsedSections(all);
  };

  const isAuthorizedToFill = canFillTransformerProforma(user.role, user.authority);
  const isAuthorizedToReview = canReviewTransformerProforma(user.role, user.authority);
  const isAuthorizedExcel = canExportExcel(user.role, user.authority);
  const isDistribution = user.authority === 'DISTRIBUTION';

  // Available divisions for history cascading filter
  const historyAvailableDivisions = useMemo(() => {
    const set = new Set<string>();
    masterData.forEach((d) => { if (d.division) set.add(d.division); });
    historyRecords.forEach((r) => { if (r.division) set.add(r.division); });
    if (set.size === 0) set.add('EDD II BAREILLY');
    return Array.from(set);
  }, [masterData, historyRecords]);

  // Available sub-divisions for history cascading filter
  const historyAvailableSubDivisions = useMemo(() => {
    const set = new Set<string>();
    const filteredMaster = historyDivisionFilter
      ? masterData.filter((d) => d.division.toLowerCase() === historyDivisionFilter.toLowerCase())
      : masterData;
    filteredMaster.forEach((d) => { if (d.subDivision) set.add(d.subDivision); });
    const filteredHistory = historyDivisionFilter
      ? historyRecords.filter((r) => (r.division || '').toLowerCase() === historyDivisionFilter.toLowerCase())
      : historyRecords;
    filteredHistory.forEach((r) => { if (r.subDivision) set.add(r.subDivision); });
    return Array.from(set);
  }, [masterData, historyRecords, historyDivisionFilter]);

  // Available substations for history cascading filter
  const historyAvailableSubstations = useMemo(() => {
    const set = new Set<string>();
    let filteredMaster = masterData;
    if (historyDivisionFilter) {
      filteredMaster = filteredMaster.filter((d) => d.division.toLowerCase() === historyDivisionFilter.toLowerCase());
    }
    if (historySubDivisionFilter) {
      filteredMaster = filteredMaster.filter((d) => d.subDivision.toLowerCase() === historySubDivisionFilter.toLowerCase());
    }
    filteredMaster.forEach((d) => { if (d.substation) set.add(d.substation); });

    let filteredRecs = historyRecords;
    if (historyDivisionFilter) {
      filteredRecs = filteredRecs.filter((r) => (r.division || '').toLowerCase() === historyDivisionFilter.toLowerCase());
    }
    if (historySubDivisionFilter) {
      filteredRecs = filteredRecs.filter((r) => (r.subDivision || '').toLowerCase() === historySubDivisionFilter.toLowerCase());
    }
    filteredRecs.forEach((r) => { if (r.substation) set.add(r.substation); });

    if (!historyDivisionFilter && !historySubDivisionFilter && set.size === 0 && masterSubstations && masterSubstations.length > 0) {
      masterSubstations.forEach((s) => set.add(s));
    }
    return Array.from(set);
  }, [masterData, historyRecords, historyDivisionFilter, historySubDivisionFilter, masterSubstations]);

  // Strict 3-Level Cascading Hierarchy Lists from masterData
  const availableDivisions = useMemo(() => {
    return Array.from(
      new Set(masterData.map((d) => (d.division || '').trim()).filter(Boolean))
    );
  }, [masterData]);

  const availableSubDivisions = useMemo(() => {
    const divKey = proforma.division.trim().toLowerCase();
    if (!divKey) return [];
    return Array.from(
      new Set(
        masterData
          .filter((d) => (d.division || '').trim().toLowerCase() === divKey)
          .map((d) => (d.subDivision || '').trim())
          .filter(Boolean)
      )
    );
  }, [masterData, proforma.division]);

  const availableSubstations = useMemo(() => {
    const divKey = proforma.division.trim().toLowerCase();
    const subDivKey = proforma.subDivision.trim().toLowerCase();
    if (!divKey || !subDivKey) return [];
    return Array.from(
      new Set(
        masterData
          .filter(
            (d) =>
              (d.division || '').trim().toLowerCase() === divKey &&
              (d.subDivision || '').trim().toLowerCase() === subDivKey
          )
          .map((d) => (d.substation || '').trim())
          .filter(Boolean)
      )
    );
  }, [masterData, proforma.division, proforma.subDivision]);

  // Fetch strictly active transformers from Transformer_Master whenever proforma.substation changes
  const filterStrictMasterAssets = (rows: any[], substationName: string): PowerTransformerAsset[] => {
    const normSub = substationName.trim().toLowerCase();
    if (!normSub || !Array.isArray(rows)) return [];
    return rows.filter((t) => {
      const tName = String(t?.transformerName || t?.name || '').trim();
      const tSub = String(t?.substation || '').trim().toLowerCase();
      const tStatus = String(t?.status || '').trim().toLowerCase();
      const tAddedBy = String(t?.addedBy || '').trim().toLowerCase();
      return (
        tName.length > 0 &&
        tSub === normSub &&
        tStatus === 'active' &&
        !tAddedBy.includes('fallback')
      );
    });
  };

  useEffect(() => {
    const targetSub = proforma.substation.trim();
    setSubstationTransformers([]);
    setProforma((prev) => ({
      ...prev,
      oldTransformer: undefined,
      transformerName: prev.typeOfTest === 'TAP_CHANGE' ? '' : prev.transformerName,
    }));

    if (!targetSub) {
      return;
    }

    let active = true;
    setIsLoadingTransformers(true);
    fetch(`/api/master/transformers?substation=${encodeURIComponent(targetSub)}`)
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        if (data.success && Array.isArray(data.transformers)) {
          setSubstationTransformers(filterStrictMasterAssets(data.transformers, targetSub));
        } else {
          setSubstationTransformers([]);
        }
      })
      .catch(() => {
        if (active) setSubstationTransformers([]);
      })
      .finally(() => {
        if (active) setIsLoadingTransformers(false);
      });

    return () => {
      active = false;
    };
  }, [proforma.substation]);

  const hasSubstationSelected = proforma.substation.trim().length > 0;
  const activeMasterCount = substationTransformers.length;
  const hasZeroMasterTransformers = hasSubstationSelected && !isLoadingTransformers && activeMasterCount === 0;
  const hasValidSelectedMasterTransformer =
    proforma.typeOfTest === 'REPLACE_TF'
      ? Boolean(
          proforma.oldTransformer?.transformerName &&
            substationTransformers.some((t) => t.transformerName === proforma.oldTransformer?.transformerName)
        )
      : proforma.typeOfTest === 'TAP_CHANGE'
      ? Boolean(
          proforma.transformerName &&
            substationTransformers.some((t) => t.transformerName === proforma.transformerName)
        )
      : true;
  const isSubmitBlockedByMasterData =
    !proforma.division.trim() ||
    !proforma.subDivision.trim() ||
    !hasSubstationSelected ||
    (proforma.typeOfTest !== 'NEW_TF' &&
      (isLoadingTransformers || activeMasterCount === 0 || !hasValidSelectedMasterTransformer));

  const renderEmptyMasterDataWarningCard = () => (
    <div className="p-5 rounded-2xl bg-amber-500/10 border-2 border-amber-500/40 text-amber-950 dark:text-amber-200 space-y-3">
      <div className="flex items-start gap-3">
        <span className="text-2xl leading-none">⚠️</span>
        <div className="space-y-1 flex-1">
          <p className="text-sm font-extrabold text-amber-900 dark:text-amber-200">
            No Power Transformer found in the Master Data Sheet for {proforma.substation}.
          </p>
          <p className="text-xs leading-relaxed opacity-90">
            Please commission a transformer using <strong>&ldquo;🆕 New T/F&rdquo;</strong> first before performing a Replacement or Tap Change.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          onClick={() => {
            updateField('typeOfTest', 'NEW_TF');
            updateField('oldTransformer', undefined);
          }}
          className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold shadow-sm transition-all flex items-center gap-1.5"
        >
          <span>Switch to 🆕 New T/F Mode</span>
        </button>
      </div>
    </div>
  );

  // Load history records from backend
  const loadHistory = async () => {
    setIsLoadingHistory(true);
    try {
      const res = await fetch('/api/maintenance/transformer-testing');
      const data = await res.json();
      if (data.success && data.records) {
        setHistoryRecords(data.records);
      }
    } catch (err) {
      console.error('Failed to load transformer testing history', err);
    } finally {
      setIsLoadingHistory(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  // Filtered history records with cascading hierarchy
  const filteredHistory = useMemo(() => {
    return historyRecords.filter((rec) => {
      const matchesDivision =
        !historyDivisionFilter ||
        (rec.division || '').toLowerCase().includes(historyDivisionFilter.toLowerCase());
      const matchesSubDivision =
        !historySubDivisionFilter ||
        (rec.subDivision || '').toLowerCase().includes(historySubDivisionFilter.toLowerCase());
      const matchesSubstation =
        !historySubstationFilter ||
        (rec.substation || '').toLowerCase().includes(historySubstationFilter.toLowerCase());
      const matchesDate =
        !historyDateFilter ||
        (rec.date || '').includes(historyDateFilter);
      return matchesDivision && matchesSubDivision && matchesSubstation && matchesDate;
    });
  }, [historyRecords, historyDivisionFilter, historySubDivisionFilter, historySubstationFilter, historyDateFilter]);

  useEffect(() => {
    if (!actionsRef) return;
    actionsRef.current = {
      downloadPdf: () => {
        if ((user.authority || '').toUpperCase().trim() === 'DISTRIBUTION') {
          generateMaintenancePdf({
            reportType: 'TESTING',
            title: 'UPPCL - Power Transformer Testing Diagnostics Register',
            records: filteredHistory,
            userFullName: user.fullName || user.username,
            userRole: user.role,
            userAuthority: user.authority,
            division: historyDivisionFilter || 'All Divisions',
            subDivision: historySubDivisionFilter || 'All Sub-Divisions',
            substation: historySubstationFilter || 'All Sub-Stations',
            filterDate: historyDateFilter || 'All Dates',
          });
        } else {
          exportTransformerProformaPDF(proforma);
        }
      },
      exportExcel: async () => {
        if ((user.authority || '').toUpperCase().trim() === 'DISTRIBUTION') {
          await exportToExcelFile({
            module: 'TESTING',
            records: filteredHistory,
            metadata: {
              moduleName: 'UPPCL Power Transformer Testing Register',
              userFullName: user.fullName || user.username,
              userRole: user.role,
              userAuthority: user.authority,
              substation: historySubstationFilter || 'All Sub-Stations',
              division: historyDivisionFilter || 'All Divisions',
              datePeriod: historyDateFilter || 'All Dates',
            },
          });
        } else {
          await exportTransformerProformaExcel(proforma);
        }
      },
      printPreview: () => {
        if (onOpenPrintPreview) {
          onOpenPrintPreview(filteredHistory);
        } else {
          exportTransformerProformaPDF(proforma);
        }
      },
    };
  });

  // Handler for form field updates
  const updateField = (path: string, value: any) => {
    setProforma((prev) => {
      const copy = JSON.parse(JSON.stringify(prev));
      const parts = path.split('.');
      let current = copy;
      for (let i = 0; i < parts.length - 1; i++) {
        if (!current[parts[i]]) current[parts[i]] = {};
        current = current[parts[i]];
      }
      const lastKey = parts[parts.length - 1];
      current[lastKey] = value;

      // Bidirectional sync for Megger & Continuity (r/y/b <=> cd/ef/gh)
      if (path.startsWith('meggerResult.') || path.startsWith('continuityTest.')) {
        if (lastKey === 'r') current.cd = value;
        else if (lastKey === 'y') current.ef = value;
        else if (lastKey === 'b') current.gh = value;
        else if (lastKey === 'cd') current.r = value;
        else if (lastKey === 'ef') current.y = value;
        else if (lastKey === 'gh') current.b = value;
      }

      return copy;
    });
  };

  // Targeted Tap Active Logic
  const isTapActive = (tapNo: number): boolean => {
    if (proforma.typeOfTest === 'NEW_TF' || proforma.typeOfTest === 'REPLACE_TF') {
      return true; // All 9 taps required
    }
    if (proforma.typeOfTest === 'TAP_CHANGE') {
      if (proforma.tapChangeOption === 'YES') {
        const oldTap = parseInt(proforma.oldTapPosition || '4', 10);
        const newTap = parseInt(proforma.newTapPosition || '5', 10);
        return tapNo === oldTap || tapNo === newTap;
      } else {
        const curTap = parseInt(proforma.currentRoutineTap || proforma.tapDetails?.currentTap || '5', 10);
        return tapNo === curTap;
      }
    }
    return true;
  };

  // Submit proforma to server
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitSuccess(null);
    setSubmitError(null);

    if (!proforma.division || !proforma.subDivision || !proforma.substation) {
      setSubmitError('Please select Division, Sub-Division, and Sub-Station.');
      return;
    }

    if (proforma.typeOfTest === 'REPLACE_TF') {
      if (isLoadingTransformers) {
        setSubmitError('Please wait until Master Data transformers finish loading.');
        return;
      }
      if (substationTransformers.length === 0) {
        setSubmitError(
          `No Power Transformer found in the Master Data Sheet for ${proforma.substation}. Please commission a transformer using "New T/F" first.`
        );
        return;
      }
      if (
        !proforma.oldTransformer?.transformerName ||
        !substationTransformers.some((t) => t.transformerName === proforma.oldTransformer?.transformerName)
      ) {
        setSubmitError('Please select a valid active Existing Transformer from Master Data to replace.');
        return;
      }
      if (!proforma.transformerName) {
        setSubmitError('Please specify the Name / Bay of the New Replacement Transformer.');
        return;
      }
    } else if (proforma.typeOfTest === 'TAP_CHANGE') {
      if (isLoadingTransformers) {
        setSubmitError('Please wait until Master Data transformers finish loading.');
        return;
      }
      if (substationTransformers.length === 0) {
        setSubmitError(
          `No Power Transformer found in the Master Data Sheet for ${proforma.substation}. Please commission a transformer using "New T/F" first.`
        );
        return;
      }
      if (
        !proforma.transformerName ||
        !substationTransformers.some((t) => t.transformerName === proforma.transformerName)
      ) {
        setSubmitError('Please select a valid active Power Transformer from Master Data.');
        return;
      }
    } else {
      if (!proforma.transformerName) {
        setSubmitError('Please specify the Name / Bay of the Power Transformer.');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const payload = {
        userRole: user.role,
        userAuthority: user.authority,
        userName: user.fullName || user.username,
        proformaData: proforma,
      };

      const res = await fetch('/api/maintenance/transformer-testing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const result = await res.json();
      if (result.success) {
        setSubmitSuccess(result.message || 'Power Transformer Testing Proforma saved successfully!');
        loadHistory();
        // Refresh master data transformers strictly from Transformer_Master
        fetch(`/api/master/transformers?substation=${encodeURIComponent(proforma.substation)}`)
          .then((r) => r.json())
          .then((d) => {
            if (d.success && Array.isArray(d.transformers)) {
              setSubstationTransformers(filterStrictMasterAssets(d.transformers, proforma.substation));
            }
          })
          .catch(() => {});
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        setSubmitError(result.error || 'Failed to save proforma.');
      }
    } catch (err: any) {
      setSubmitError(err.message || 'Network error saving proforma.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle supervisory remark submission
  const handleSaveRemark = async () => {
    if (!activeRemarkRecord || !supervisoryRemarkText.trim()) return;
    setIsSavingRemark(true);
    try {
      const res = await fetch('/api/maintenance/transformer-testing', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rowIndex: activeRemarkRecord.rowIndex,
          entryAuthority: activeRemarkRecord.authority,
          remark: supervisoryRemarkText.trim(),
          userRole: user.role,
          userAuthority: user.authority,
          userName: user.fullName || user.username,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setActiveRemarkRecord(null);
        setSupervisoryRemarkText('');
        loadHistory();
      } else {
        alert(data.error || 'Failed to post supervisory remark.');
      }
    } catch (err: any) {
      alert(err.message || 'Network error updating remark.');
    } finally {
      setIsSavingRemark(false);
    }
  };

  // Helper to get or build proforma data for any record
  const getProformaDataForRecord = (rec: any): TransformerProformaData => {
    if (rec.proformaData) return rec.proformaData;
    const def = createDefaultProformaState();
    def.division = rec.division || '';
    def.subDivision = rec.subDivision || '';
    def.substation = rec.substation || '';
    def.testingDate = rec.date || '';
    def.transformerName = rec.transformerName || '';
    def.remark = rec.remarks || '';
    def.supervisoryRemarks = rec.supervisoryRemarks || '';
    def.submittedBy = rec.officerName || '';
    def.submittedRole = rec.role || '';
    def.submittedAuthority = rec.authority || '';
    if (rec.hvLvMegger) def.meggerResult.htToLt.r = rec.hvLvMegger;
    if (rec.hvEMegger) def.meggerResult.htToEarth.r = rec.hvEMegger;
    if (rec.lvEMegger) def.meggerResult.ltToEarth.r = rec.lvEMegger;
    return def;
  };

  // Reusable Full Proforma Inspection Modal
  const renderProformaModal = () => {
    if (!viewingProformaRecord) return null;
    const rec = viewingProformaRecord;
    const recPData = getProformaDataForRecord(rec);

    return (
      <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
          {/* Modal Header */}
          <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950/50">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-blue-500/20 text-blue-600 dark:text-blue-400 border border-blue-500/30">
                  UPPCL Official Proforma
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                  {rec.substation || recPData.substation} • {rec.date || recPData.testingDate}
                </span>
              </div>
              <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span>⚡ {rec.transformerName || recPData.transformerName}</span>
                {recPData.capacity && (
                  <span className="text-xs px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 font-mono font-bold">
                    {recPData.capacity}
                  </span>
                )}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setViewingProformaRecord(null)}
              className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 flex items-center justify-center transition-all text-sm font-bold"
            >
              ✕
            </button>
          </div>

          {/* Modal Body - Scrollable */}
          <div className="p-5 sm:p-6 overflow-y-auto space-y-6 text-xs text-slate-800 dark:text-slate-200">
            {/* Meta & Location Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
              <div>
                <span className="block text-[10px] uppercase font-bold text-slate-500">Division</span>
                <span className="font-semibold">{rec.division || recPData.division || '—'}</span>
              </div>
              <div>
                <span className="block text-[10px] uppercase font-bold text-slate-500">Sub-Division</span>
                <span className="font-semibold">{rec.subDivision || recPData.subDivision || '—'}</span>
              </div>
              <div>
                <span className="block text-[10px] uppercase font-bold text-slate-500">Sub-Station</span>
                <span className="font-semibold text-blue-600 dark:text-blue-400 font-bold">{rec.substation || recPData.substation || '—'}</span>
              </div>
              <div>
                <span className="block text-[10px] uppercase font-bold text-slate-500">Testing Date</span>
                <span className="font-mono font-semibold">{rec.date || recPData.testingDate || '—'}</span>
              </div>
            </div>

            {/* Transformer Specs & Type of Test */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700/60 pb-2">
                <span className="font-bold text-slate-900 dark:text-white uppercase tracking-wider text-[11px]">
                  Power Transformer Specifications
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20 font-bold">
                  Type: {rec.testingType || recPData.typeOfTest || 'Routine Test'}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <span className="block text-[10px] text-slate-500">Make</span>
                  <span className="font-semibold">{recPData.make || '—'}</span>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-500">Repairer</span>
                  <span className="font-semibold">{recPData.repairer || '—'}</span>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-500">Unique / Serial No.</span>
                  <span className="font-mono font-semibold">{recPData.uniqueNo || '—'}</span>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-500">P.O. Number</span>
                  <span className="font-mono font-semibold">{recPData.purchaseOrderNo || '—'}</span>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-500">Tap Position</span>
                  <span className="font-mono font-semibold">Current: {recPData.tapDetails?.currentTap || '—'} / Total: {recPData.tapDetails?.totalTap || '—'}</span>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-500">Silica Gel</span>
                  <span className="font-semibold">{recPData.silicaGel || '—'}</span>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-500">Temperature</span>
                  <span className="font-mono font-semibold">WTI: {recPData.temperature?.wti || '—'}°C | OTI: {recPData.temperature?.oti || '—'}°C</span>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-500">Earthing Resistance</span>
                  <span className="font-mono font-semibold">Body: {recPData.earthingResistance?.bodyResistance || '—'}Ω | Neutral: {recPData.earthingResistance?.neutralResistance || '—'}Ω</span>
                </div>
              </div>
            </div>

            {/* Megger Results (Insulation Resistance) */}
            <div className="space-y-2">
              <h4 className="font-bold text-slate-900 dark:text-white uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                <span>🔌 Megger Result (Insulation Resistance - MΩ)</span>
              </h4>
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 dark:bg-slate-800 text-[10px] uppercase font-bold text-slate-600 dark:text-slate-400">
                    <tr>
                      <th className="px-3 py-2">Parameter</th>
                      <th className="px-3 py-2 font-mono">R - Phase (MΩ)</th>
                      <th className="px-3 py-2 font-mono">Y - Phase (MΩ)</th>
                      <th className="px-3 py-2 font-mono">B - Phase (MΩ)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                    <tr>
                      <td className="px-3 py-2 font-semibold">HT TO EARTH</td>
                      <td className="px-3 py-2 text-blue-600 dark:text-blue-400">{recPData.meggerResult?.htToEarth?.r || rec.hvEMegger || '—'}</td>
                      <td className="px-3 py-2 text-blue-600 dark:text-blue-400">{recPData.meggerResult?.htToEarth?.y || '—'}</td>
                      <td className="px-3 py-2 text-blue-600 dark:text-blue-400">{recPData.meggerResult?.htToEarth?.b || '—'}</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-semibold">LT TO EARTH</td>
                      <td className="px-3 py-2 text-blue-600 dark:text-blue-400">{recPData.meggerResult?.ltToEarth?.r || rec.lvEMegger || '—'}</td>
                      <td className="px-3 py-2 text-blue-600 dark:text-blue-400">{recPData.meggerResult?.ltToEarth?.y || '—'}</td>
                      <td className="px-3 py-2 text-blue-600 dark:text-blue-400">{recPData.meggerResult?.ltToEarth?.b || '—'}</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-semibold">HT TO LT</td>
                      <td className="px-3 py-2 text-blue-600 dark:text-blue-400">{recPData.meggerResult?.htToLt?.r || rec.hvLvMegger || '—'}</td>
                      <td className="px-3 py-2 text-blue-600 dark:text-blue-400">{recPData.meggerResult?.htToLt?.y || '—'}</td>
                      <td className="px-3 py-2 text-blue-600 dark:text-blue-400">{recPData.meggerResult?.htToLt?.b || '—'}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Protection & Auxiliary Interlocks */}
            <div className="space-y-2">
              <h4 className="font-bold text-slate-900 dark:text-white uppercase tracking-wider text-[11px]">
                🛡️ Protection &amp; Auxiliary Interlocks
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 text-center">
                  <span className="block text-[10px] text-slate-500 font-bold">Buchholz</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                    {recPData.protectionInterlocks?.buchholz?.trip || 'OK'}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 text-center">
                  <span className="block text-[10px] text-slate-500 font-bold">WTI Trip/Alarm</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                    {recPData.protectionInterlocks?.wti?.trip || 'OK'}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 text-center">
                  <span className="block text-[10px] text-slate-500 font-bold">OTI Trip/Alarm</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                    {recPData.protectionInterlocks?.oti?.trip || 'OK'}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 text-center">
                  <span className="block text-[10px] text-slate-500 font-bold">MOG Alarm</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                    {recPData.protectionInterlocks?.mog?.alarm || 'OK'}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 text-center">
                  <span className="block text-[10px] text-slate-500 font-bold">PRV Trip</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                    {recPData.protectionInterlocks?.prv?.trip || 'OK'}
                  </span>
                </div>
              </div>
            </div>

            {/* 33KV Breaker Protection */}
            {recPData.breaker33kv && (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-2">
                <span className="font-bold text-slate-900 dark:text-white uppercase tracking-wider text-[11px] block">
                  33KV Breaker Relay Protection Setting
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px]">
                  <div><span className="text-slate-500 text-[10px] block">CTR:</span> <strong>{recPData.breaker33kv.ctr || '—'}</strong></div>
                  <div><span className="text-slate-500 text-[10px] block">O/C I&gt;:</span> <strong>{recPData.breaker33kv.phaseOverCurrent?.i_gt || '—'}</strong></div>
                  <div><span className="text-slate-500 text-[10px] block">O/C t&gt;:</span> <strong>{recPData.breaker33kv.phaseOverCurrent?.t_gt || '—'}</strong></div>
                  <div><span className="text-slate-500 text-[10px] block">E/F Io&gt;:</span> <strong>{recPData.breaker33kv.earthFaultCurrent?.io_gt || '—'}</strong></div>
                </div>
              </div>
            )}

            {/* Action Taken & Remarks */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900/40 space-y-1">
                <span className="font-bold text-blue-900 dark:text-blue-300 uppercase tracking-wider text-[10px] block">
                  Action Taken &amp; Test Summary (Testing Officer)
                </span>
                <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-line font-mono">
                  {recPData.remark || rec.remarks || 'No action taken summary provided.'}
                </p>
                <div className="pt-2 text-[10px] text-slate-400">
                  Tested by: <strong className="text-slate-700 dark:text-slate-300">{rec.officerName || recPData.submittedBy || 'Testing Officer'}</strong> ({rec.role || recPData.submittedRole || ''})
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 space-y-1">
                <span className="font-bold text-amber-900 dark:text-amber-300 uppercase tracking-wider text-[10px] block">
                  Supervisory Remarks &amp; Sign-off
                </span>
                <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-line font-mono">
                  {recPData.supervisoryRemarks || rec.supervisoryRemarks || 'No supervisory remarks recorded yet.'}
                </p>
              </div>
            </div>
          </div>

          {/* Modal Footer */}
          <div className="p-4 sm:p-5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 flex flex-wrap items-center justify-between gap-3">
            <div className="text-[11px] text-slate-500 font-mono">
              Official UPPCL Electrical Test Division Record
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => exportTransformerProformaPDF(recPData, `TF_Testing_${rec.substation}_${rec.date}`)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-red-600 hover:bg-red-500 text-white flex items-center gap-1.5 shadow transition-all active:scale-95"
              >
                <span>📕</span>
                <span>Download Official PDF</span>
              </button>

              {isAuthorizedExcel && (
                <button
                  type="button"
                  onClick={() => exportTransformerProformaExcel(recPData, `TF_Testing_${rec.substation}_${rec.date}`)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1.5 shadow transition-all active:scale-95"
                >
                  <span>📗</span>
                  <span>Export Excel (.xlsx)</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setViewingProformaRecord(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 transition-all"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // DISTRIBUTION AUTHORITY: STRICTLY READ-ONLY VIEW (NO FORM INPUTS OR SUBMISSIONS)
  if (isDistribution) {
    return (
      <div className="space-y-6">
        <div className="flex justify-end">
          <button
            type="button"
            onClick={loadHistory}
            disabled={isLoadingHistory}
            className="px-3.5 py-2 rounded-full text-xs font-medium bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 flex items-center gap-1.5 shadow-2xs transition"
          >
            <span>{isLoadingHistory ? '🔄 Refreshing...' : '🔄 Refresh Records'}</span>
          </button>
        </div>

        {/* Cascading Filter Bar */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Filter Testing Proforma Records
            </span>
            <span className="text-[11px] font-mono text-slate-500">
              Showing {filteredHistory.length} of {historyRecords.length} records
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3 text-xs">
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Division</label>
              <select
                value={historyDivisionFilter}
                onChange={(e) => {
                  setHistoryDivisionFilter(e.target.value);
                  setHistorySubDivisionFilter('');
                  setHistorySubstationFilter('');
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              >
                <option value="">All Divisions</option>
                {historyAvailableDivisions.map((div) => (
                  <option key={div} value={div}>
                    {div}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Sub-Division</label>
              <select
                value={historySubDivisionFilter}
                onChange={(e) => {
                  setHistorySubDivisionFilter(e.target.value);
                  setHistorySubstationFilter('');
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              >
                <option value="">All Sub-Divisions</option>
                {historyAvailableSubDivisions.map((sd) => (
                  <option key={sd} value={sd}>
                    {sd}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Substation</label>
              <select
                value={historySubstationFilter}
                onChange={(e) => setHistorySubstationFilter(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              >
                <option value="">All Substations</option>
                {historyAvailableSubstations.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Date Filter</label>
              <input
                type="text"
                value={historyDateFilter}
                onChange={(e) => setHistoryDateFilter(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                placeholder="DD/MM/YYYY or YYYY"
              />
            </div>

            <div className="flex items-end">
              <button
                type="button"
                onClick={() => {
                  setHistoryDivisionFilter('');
                  setHistorySubDivisionFilter('');
                  setHistorySubstationFilter('');
                  setHistoryDateFilter('');
                }}
                className="w-full py-2 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-all"
              >
                Clear Filters
              </button>
            </div>
          </div>
        </div>

        {/* Records Table Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-6 shadow-sm space-y-4">
          <div className="w-full overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
            <table className="w-full table-fixed border-collapse text-left text-xs">
              <thead className="bg-slate-100 dark:bg-slate-800/80 text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase">
                <tr>
                  <th className="w-[22%] pl-4 pr-3 py-3">Date, Sub-Station &amp; Transformer</th>
                  <th className="w-[15%] px-3 py-3">Tested By</th>
                  <th className="w-[30%] px-3 py-3">Test Summary &amp; Action</th>
                  <th className="w-[21%] px-3 py-3">Testing Officer Remarks</th>
                  <th className="w-[12%] pl-3 pr-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredHistory.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-12 text-center text-slate-400">
                      {isLoadingHistory ? 'Loading records...' : 'No power transformer testing records found matching criteria.'}
                    </td>
                  </tr>
                ) : (
                  filteredHistory.map((rec, idx) => {
                    const recPData = getProformaDataForRecord(rec);
                    return (
                      <tr key={rec.id || idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="pl-4 pr-3 py-3 align-top break-words whitespace-normal">
                          <div className="space-y-1">
                            <div className="font-bold text-slate-900 dark:text-white leading-snug">
                              {rec.substation || recPData.substation || '—'}
                              {(rec.division || recPData.division) ? (
                                <span className="font-normal text-[11px] text-slate-500"> ({rec.division || recPData.division})</span>
                              ) : null}
                            </div>
                            <div className="font-bold text-blue-600 dark:text-blue-400 break-words">
                              {rec.transformerName || recPData.transformerName || '—'}
                              {recPData.capacity ? ` (${recPData.capacity})` : ''}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500">
                              #{idx + 1} • {rec.date || recPData.testingDate || '—'} {rec.time || ''}
                            </div>
                            <div>
                              <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-mono bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border border-cyan-500/20 font-semibold">
                                {rec.testingType || recPData.typeOfTest || 'Routine'}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3 align-top break-words whitespace-normal text-slate-600 dark:text-slate-300">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {rec.officerName || recPData.submittedBy || 'Testing Officer'}
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            {rec.role || recPData.submittedRole}
                          </div>
                          {(rec.authority || recPData.submittedAuthority) && (
                            <span className="inline-block mt-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30">
                              {rec.authority || recPData.submittedAuthority}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 align-top break-words whitespace-normal text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                          <div className="line-clamp-4" title={recPData.remark || rec.remarks}>
                            {recPData.remark || rec.remarks || <span className="text-slate-400 italic">No summary logged</span>}
                          </div>
                        </td>
                        <td className="px-3 py-3 align-top break-words whitespace-normal text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                          {recPData.supervisoryRemarks || rec.supervisoryRemarks ? (
                            <div className="text-emerald-600 dark:text-emerald-400 line-clamp-4 text-[11px]" title={recPData.supervisoryRemarks || rec.supervisoryRemarks}>
                              {recPData.supervisoryRemarks || rec.supervisoryRemarks}
                            </div>
                          ) : (
                            <span className="text-slate-400 italic">No remarks yet</span>
                          )}
                        </td>
                        <td className="pl-3 pr-4 py-3 text-right align-top">
                          <div className="flex flex-col items-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setViewingProformaRecord(rec)}
                              className="w-full px-2.5 py-1 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white shadow-xs transition-all text-center"
                              title="View Full Test Proforma & Download PDF"
                            >
                              🔍 View
                            </button>
                            <button
                              type="button"
                              onClick={() => exportTransformerProformaPDF(recPData, `TF_Testing_${rec.substation}_${rec.date}`)}
                              className="w-full px-2 py-1 rounded-lg text-[11px] font-semibold bg-red-50 hover:bg-red-100 text-red-700 dark:bg-red-950 dark:hover:bg-red-900 dark:text-red-300 text-center"
                              title="Direct Download PDF"
                            >
                              📄 PDF
                            </button>
                            {isAuthorizedExcel && (
                              <button
                                type="button"
                                onClick={() => exportTransformerProformaExcel(recPData, `TF_Testing_${rec.substation}_${rec.date}`)}
                                className="w-full px-2 py-1 rounded-lg text-[11px] font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:hover:bg-emerald-900 dark:text-emerald-300 text-center"
                                title="Export Full 92-Row Official Proforma (.xlsx)"
                              >
                                📊 XLS
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Modal for Proforma Inspection */}
        {viewingProformaRecord && renderProformaModal()}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Utility Controls */}
      <div className="flex flex-wrap items-center justify-end gap-3 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl px-5 py-3 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (confirm('Reset form with standard sample testing values?')) {
                setProforma(createDefaultProformaState());
              }
            }}
            className="px-3.5 py-1.5 rounded-full text-xs font-medium bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 flex items-center gap-1.5 transition"
            title="Load standard sample data into form"
          >
            <span>🔄</span>
            <span>Sample Data</span>
          </button>

          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-full px-2.5 py-1 text-[11px]">
            <button
              type="button"
              onClick={expandAll}
              className="px-2 py-0.5 rounded-full text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white font-medium"
            >
              Expand All
            </button>
            <span className="text-slate-400">|</span>
            <button
              type="button"
              onClick={collapseAll}
              className="px-2 py-0.5 rounded-full text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white font-medium"
            >
              Collapse
            </button>
          </div>
        </div>
      </div>

      {submitSuccess && (
        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-lg">✅</span>
            <span>{submitSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setSubmitSuccess(null)}
            className="hover:opacity-75 font-bold ml-4"
          >
            ✕
          </button>
        </div>
      )}

      {submitError && (
        <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-lg">⚠️</span>
            <span>{submitError}</span>
          </div>
          <button
            type="button"
            onClick={() => setSubmitError(null)}
            className="hover:opacity-75 font-bold ml-4"
          >
            ✕
          </button>
        </div>
      )}

      {/* Main Interactive Form */}
      <form onSubmit={handleSubmit} className="space-y-6">
        {/* ========================================================
            SECTION 01: HEADER, LOCATION & TYPE OF TEST WORKFLOW
            ======================================================== */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-7 shadow-sm transition-all">
          <div
            className="flex items-center justify-between cursor-pointer select-none"
            onClick={() => toggleSection(1)}
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 font-bold flex items-center justify-center text-sm">
                01
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span>Location &amp; Type of Test</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Select Division, Sub-Division, Sub-Station, Testing Date, and Type of Test
                </p>
              </div>
            </div>
            <span className="text-slate-400 text-sm">
              {collapsedSections[1] ? '▼' : '▲'}
            </span>
          </div>

          {!collapsedSections[1] && (
            <div className="mt-6 pt-6 border-t border-slate-100 dark:border-slate-800/80 space-y-6">
              {/* Hierarchy Inputs (Strict 3-Level Cascading Select Dropdowns) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                    Name of Division *
                  </label>
                  <select
                    value={proforma.division}
                    onChange={(e) => {
                      const nextDivision = e.target.value;
                      setSubstationTransformers([]);
                      setProforma((prev) => ({
                        ...prev,
                        division: nextDivision,
                        subDivision: '',
                        substation: '',
                        oldTransformer: undefined,
                        transformerName: prev.typeOfTest === 'NEW_TF' ? prev.transformerName : '',
                      }));
                    }}
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-medium focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                  >
                    <option value="">-- Select Division --</option>
                    {availableDivisions.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                    Name of Sub-Division *
                  </label>
                  <select
                    value={proforma.subDivision}
                    disabled={!proforma.division}
                    onChange={(e) => {
                      const nextSubDiv = e.target.value;
                      setSubstationTransformers([]);
                      setProforma((prev) => ({
                        ...prev,
                        subDivision: nextSubDiv,
                        substation: '',
                        oldTransformer: undefined,
                        transformerName: prev.typeOfTest === 'NEW_TF' ? prev.transformerName : '',
                      }));
                    }}
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-medium focus:ring-2 focus:ring-blue-500 focus:outline-hidden disabled:opacity-50"
                  >
                    <option value="">
                      {!proforma.division ? '-- Select Division First --' : '-- Select Sub-Division --'}
                    </option>
                    {availableSubDivisions.map((sd) => (
                      <option key={sd} value={sd}>
                        {sd}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                    Name of Sub-Station *
                  </label>
                  <select
                    value={proforma.substation}
                    disabled={!proforma.division || !proforma.subDivision}
                    onChange={(e) => {
                      const nextSub = e.target.value;
                      setProforma((prev) => ({
                        ...prev,
                        substation: nextSub,
                        oldTransformer: undefined,
                        transformerName: prev.typeOfTest === 'TAP_CHANGE' ? '' : prev.transformerName,
                      }));
                    }}
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl border border-blue-400/50 dark:border-blue-500/40 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-semibold focus:ring-2 focus:ring-blue-500 focus:outline-hidden disabled:opacity-50"
                  >
                    <option value="">
                      {!proforma.division || !proforma.subDivision
                        ? '-- Select Division & Sub-Division First --'
                        : availableSubstations.length === 0
                        ? '-- No Sub-Stations Found --'
                        : `-- Select Sub-Station (${availableSubstations.length}) --`}
                    </option>
                    {availableSubstations.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                    Testing Date *
                  </label>
                  <input
                    type="text"
                    value={proforma.testingDate}
                    onChange={(e) => updateField('testingDate', e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-medium focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                    placeholder="DD/MM/YYYY"
                    required
                  />
                </div>
              </div>

              {/* Type of Test Selector */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between mb-3">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
                    <span>⚡ Choose Type of Test</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                  {/* Mode 1: New T/F */}
                  <div
                    onClick={() => {
                      updateField('typeOfTest', 'NEW_TF');
                      updateField('oldTransformer', undefined);
                    }}
                    className={`p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                      proforma.typeOfTest === 'NEW_TF'
                        ? 'bg-blue-500/10 border-blue-600 dark:border-blue-400 shadow-md ring-2 ring-blue-500/20'
                        : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 hover:border-blue-400/60'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-2">
                        <span className="text-xl">🆕</span>
                        <span className="text-sm font-extrabold text-slate-900 dark:text-white">New T/F</span>
                      </div>
                      {proforma.typeOfTest === 'NEW_TF' && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-600 text-white font-mono">
                          ACTIVE
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-bold text-blue-600 dark:text-blue-400">
                      New Transformer Commissioning
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                      Fresh manual entry. Auto-syncs into Substation Master Data. Full all-tap testing (Taps 1 to 9) required.
                    </p>
                  </div>

                  {/* Mode 2: Replace T/F */}
                  <div
                    onClick={() => {
                      updateField('typeOfTest', 'REPLACE_TF');
                    }}
                    className={`p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                      hasZeroMasterTransformers && proforma.typeOfTest !== 'REPLACE_TF'
                        ? 'opacity-65 bg-slate-100/80 dark:bg-slate-800/20 border-slate-200 dark:border-slate-800 hover:border-amber-400/60'
                        : proforma.typeOfTest === 'REPLACE_TF'
                        ? 'bg-amber-500/10 border-amber-500 dark:border-amber-400 shadow-md ring-2 ring-amber-500/20'
                        : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 hover:border-amber-400/60'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1.5">
                      <div className="flex items-center gap-2">
                        <span className="text-xl">🔄</span>
                        <span className="text-sm font-extrabold text-slate-900 dark:text-white">Replace T/F</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {hasSubstationSelected && (
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold font-mono border ${
                              isLoadingTransformers
                                ? 'bg-slate-500/10 text-slate-500 border-slate-400/30 animate-pulse'
                                : activeMasterCount === 0
                                ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
                                : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                            }`}
                          >
                            {isLoadingTransformers
                              ? 'Checking...'
                              : activeMasterCount === 0
                              ? '0 Transformers in Master Data'
                              : `${activeMasterCount} Active ${activeMasterCount === 1 ? 'Transformer' : 'Transformers'}`}
                          </span>
                        )}
                        {proforma.typeOfTest === 'REPLACE_TF' && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-600 text-white font-mono">
                            ACTIVE
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="text-xs font-bold text-amber-600 dark:text-amber-400">
                      Transformer Replacement
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                      {hasZeroMasterTransformers
                        ? `⚠️ Unavailable for ${proforma.substation}: commission a transformer via 🆕 New T/F first.`
                        : 'Select old transformer to archive, enter new replacement details. Full all-tap testing (Taps 1 to 9) for new T/F.'}
                    </p>
                  </div>

                  {/* Mode 3: Tap Change */}
                  <div
                    onClick={() => {
                      updateField('typeOfTest', 'TAP_CHANGE');
                      if (!substationTransformers.some((t) => t.transformerName === proforma.transformerName)) {
                        updateField('transformerName', '');
                      }
                    }}
                    className={`p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                      hasZeroMasterTransformers && proforma.typeOfTest !== 'TAP_CHANGE'
                        ? 'opacity-65 bg-slate-100/80 dark:bg-slate-800/20 border-slate-200 dark:border-slate-800 hover:border-emerald-400/60'
                        : proforma.typeOfTest === 'TAP_CHANGE'
                        ? 'bg-emerald-500/10 border-emerald-500 dark:border-emerald-400 shadow-md ring-2 ring-emerald-500/20'
                        : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 hover:border-emerald-400/60'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1.5">
                      <div className="flex items-center gap-2">
                        <span className="text-xl">⚙️</span>
                        <span className="text-sm font-extrabold text-slate-900 dark:text-white">Tap Change</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {hasSubstationSelected && (
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold font-mono border ${
                              isLoadingTransformers
                                ? 'bg-slate-500/10 text-slate-500 border-slate-400/30 animate-pulse'
                                : activeMasterCount === 0
                                ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
                                : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                            }`}
                          >
                            {isLoadingTransformers
                              ? 'Checking...'
                              : activeMasterCount === 0
                              ? '0 Transformers in Master Data'
                              : `${activeMasterCount} Active ${activeMasterCount === 1 ? 'Transformer' : 'Transformers'}`}
                          </span>
                        )}
                        {proforma.typeOfTest === 'TAP_CHANGE' && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-600 text-white font-mono">
                            ACTIVE
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                      Routine / Tap Change Testing
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                      {hasZeroMasterTransformers
                        ? `⚠️ Unavailable for ${proforma.substation}: commission a transformer via 🆕 New T/F first.`
                        : 'Choose if tap changed (YES/NO). Targeted matrix activates only the relevant tap position(s).'}
                    </p>
                  </div>
                </div>

                {hasZeroMasterTransformers && (
                  <div className="mt-3 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      ⚠️ <strong>{proforma.substation}</strong> has <strong>0 active transformers</strong> registered in the Master Data Sheet. Use <strong>🆕 New T/F</strong> to commission the first unit.
                    </span>
                    {proforma.typeOfTest !== 'NEW_TF' && (
                      <button
                        type="button"
                        onClick={() => {
                          updateField('typeOfTest', 'NEW_TF');
                          updateField('oldTransformer', undefined);
                        }}
                        className="px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-bold shadow-xs"
                      >
                        Switch to 🆕 New T/F Mode
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* ========================================================
            SECTION 02: CONDITIONAL WORKFLOW ACCORDING TO TYPE OF TEST
            ======================================================== */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-7 shadow-sm transition-all">
          <div
            className="flex items-center justify-between cursor-pointer select-none"
            onClick={() => toggleSection(2)}
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 font-bold flex items-center justify-center text-sm">
                02
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span>Power Transformer Details</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {proforma.typeOfTest === 'NEW_TF' && 'Fresh entry of new commissioning transformer details.'}
                  {proforma.typeOfTest === 'REPLACE_TF' && 'Select old transformer being replaced, then enter new replacement specifications.'}
                  {proforma.typeOfTest === 'TAP_CHANGE' && 'Select existing transformer, verify tap positions, and check targeted matrix.'}
                </p>
              </div>
            </div>
            <span className="text-slate-400 text-sm">
              {collapsedSections[2] ? '▼' : '▲'}
            </span>
          </div>

          {!collapsedSections[2] && (
            <div className="mt-6 pt-6 border-t border-slate-100 dark:border-slate-800/80 space-y-6">
              {/* ----------------------------------------------------
                  MODE A: NEW T/F (COMMISSIONING)
                  ---------------------------------------------------- */}
              {proforma.typeOfTest === 'NEW_TF' && (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="sm:col-span-1">
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                        New Transformer Name / Bay / Feeder *
                      </label>
                      <input
                        type="text"
                        value={proforma.transformerName}
                        onChange={(e) => updateField('transformerName', e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-semibold focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                        placeholder="e.g. 10 MVA T-2 (Bay 4)"
                        required
                      />
                    </div>

                    <div className="sm:col-span-1">
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                        Make *
                      </label>
                      <input
                        type="text"
                        value={proforma.make}
                        onChange={(e) => updateField('make', e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-medium focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                        placeholder="e.g. BHEL / CGL / ABB"
                        required
                      />
                    </div>

                    <div className="sm:col-span-1">
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                        Capacity (MVA) *
                      </label>
                      <div className="flex items-center gap-1.5">
                        {['5 MVA', '8 MVA', '10 MVA', 'OTHER'].map((cap) => (
                          <button
                            key={cap}
                            type="button"
                            onClick={() => updateField('capacity', cap)}
                            className={`flex-1 py-2 text-[11px] font-bold rounded-xl border transition-all ${
                              proforma.capacity === cap
                                ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            {cap}
                          </button>
                        ))}
                      </div>
                      {proforma.capacity === 'OTHER' && (
                        <input
                          type="text"
                          value={proforma.capacityOther || ''}
                          onChange={(e) => updateField('capacityOther', e.target.value)}
                          className="mt-2 w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono"
                          placeholder="Specify capacity (e.g. 12.5 MVA)"
                        />
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                        Repairer / OEM
                      </label>
                      <input
                        type="text"
                        value={proforma.repairer}
                        onChange={(e) => updateField('repairer', e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-medium"
                        placeholder="e.g. Bareilly Workshop / OEM"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                        Unique No.
                      </label>
                      <input
                        type="text"
                        value={proforma.uniqueNo}
                        onChange={(e) => updateField('uniqueNo', e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-medium"
                        placeholder="e.g. PT-33/11-04"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                        Purchase Order No.
                      </label>
                      <input
                        type="text"
                        value={proforma.purchaseOrderNo}
                        onChange={(e) => updateField('purchaseOrderNo', e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-medium"
                        placeholder="e.g. PO/UPPCL/2026/01"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* ----------------------------------------------------
                  MODE B: REPLACE T/F (TRANSFORMER REPLACEMENT)
                  ---------------------------------------------------- */}
              {proforma.typeOfTest === 'REPLACE_TF' && (
                !hasSubstationSelected ? (
                  <div className="p-4 rounded-2xl bg-slate-100 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300">
                    ℹ️ Please select or enter a <strong>Sub-Station</strong> in Section 01 to view registered Master Data transformers.
                  </div>
                ) : isLoadingTransformers ? (
                  <div className="p-4 rounded-2xl bg-blue-500/10 border border-blue-500/30 text-xs text-blue-700 dark:text-blue-300 animate-pulse">
                    🔄 Loading registered transformers from Master Data Sheet for <strong>{proforma.substation}</strong>...
                  </div>
                ) : substationTransformers.length === 0 ? (
                  renderEmptyMasterDataWarningCard()
                ) : (
                <div className="space-y-6">
                  {/* Step B1: Select Old Transformer */}
                  <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-amber-900 dark:text-amber-300 flex items-center gap-2">
                        <span>1. Select Existing Transformer to be Replaced</span>
                      </h4>
                      <span className="text-[10px] text-amber-700 dark:text-amber-400 font-mono">
                        Master Data Linked ({activeMasterCount} Active)
                      </span>
                    </div>

                    <select
                      value={proforma.oldTransformer?.transformerName || ''}
                      onChange={(e) => {
                        const selName = e.target.value;
                        const found = substationTransformers.find((t) => t.transformerName === selName);
                        if (found) {
                          updateField('oldTransformer', {
                            transformerName: found.transformerName,
                            make: found.make || '',
                            repairer: found.repairer || '',
                            capacity: found.capacityRating || '',
                            uniqueNo: found.uniqueNo || found.transformerId || '',
                            purchaseOrderNo: found.purchaseOrderNo || '',
                            currentTap: found.currentTap || '5',
                            totalTap: found.totalTap || '9',
                            normalTap: found.normalTap || '5',
                            maxTap: found.maxTap || '9',
                            status: found.status || 'Active',
                            addedBy: found.addedBy || '',
                            addedAt: found.addedAt || '',
                          });
                        } else {
                          updateField('oldTransformer', undefined);
                        }
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-amber-400/60 dark:border-amber-600/60 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-bold focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
                    >
                      <option value="">-- Choose Existing Transformer from Master Data --</option>
                      {substationTransformers.map((t, idx) => (
                        <option key={idx} value={t.transformerName}>
                          {t.transformerName} {t.capacityRating ? `(${t.capacityRating})` : ''} {t.uniqueNo ? `[#${t.uniqueNo}]` : ''} - Tap {t.currentTap || '5'}
                        </option>
                      ))}
                    </select>

                    {/* Read-Only Summary Card for Old T/F */}
                    {proforma.oldTransformer && (
                      <div className="mt-3 p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-amber-500/40 text-xs space-y-2.5">
                        <div className="flex items-center justify-between border-b border-amber-200 dark:border-amber-900/60 pb-1.5">
                          <span className="font-bold text-amber-800 dark:text-amber-300">
                            📋 Old T/F Master Details (Being Replaced)
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-red-500/15 text-red-600 dark:text-red-400 font-bold">
                            Status Will Archive as Replaced
                          </span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[11px]">
                          <div>
                            <span className="text-slate-500 block">Name:</span>
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {proforma.oldTransformer.transformerName}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-500 block">Make:</span>
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {proforma.oldTransformer.make || '—'}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-500 block">Capacity (MVA):</span>
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {proforma.oldTransformer.capacity || '—'}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-500 block">Repairer / OEM:</span>
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {proforma.oldTransformer.repairer || '—'}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-500 block">Unique No.:</span>
                            <span className="font-semibold text-slate-800 dark:text-slate-200 font-mono">
                              {proforma.oldTransformer.uniqueNo || '—'}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-500 block">Purchase Order No.:</span>
                            <span className="font-semibold text-slate-800 dark:text-slate-200 font-mono">
                              {proforma.oldTransformer.purchaseOrderNo || '—'}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-500 block">Tap Details (Cur / Tot / Nor / Max):</span>
                            <span className="font-bold text-amber-600 font-mono">
                              Tap {proforma.oldTransformer.currentTap || '5'} ({proforma.oldTransformer.totalTap || '9'} / {proforma.oldTransformer.normalTap || '5'} / {proforma.oldTransformer.maxTap || '9'})
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-500 block">Added By / Timestamp:</span>
                            <span className="font-semibold text-slate-700 dark:text-slate-300">
                              {proforma.oldTransformer.addedBy || '—'}
                              {proforma.oldTransformer.addedAt ? (
                                <span className="block text-[10px] font-mono text-slate-500">
                                  {proforma.oldTransformer.addedAt}
                                </span>
                              ) : null}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Step B2: Enter New Replacement T/F Details */}
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/80 space-y-4">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-2">
                      <span>2. New Replacement T/F Details (Incoming Active Asset)</span>
                    </h4>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-[11px] font-bold uppercase text-slate-600 dark:text-slate-400 mb-1">
                          New Transformer Name / Bay *
                        </label>
                        <input
                          type="text"
                          value={proforma.transformerName}
                          onChange={(e) => updateField('transformerName', e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold"
                          placeholder="e.g. 10 MVA T-1 (New)"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold uppercase text-slate-600 dark:text-slate-400 mb-1">
                          Make *
                        </label>
                        <input
                          type="text"
                          value={proforma.make}
                          onChange={(e) => updateField('make', e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium"
                          placeholder="e.g. BHEL"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold uppercase text-slate-600 dark:text-slate-400 mb-1">
                          Capacity (MVA) *
                        </label>
                        <div className="flex items-center gap-1">
                          {['5 MVA', '8 MVA', '10 MVA', 'OTHER'].map((cap) => (
                            <button
                              key={cap}
                              type="button"
                              onClick={() => updateField('capacity', cap)}
                              className={`flex-1 py-1.5 text-[10px] font-bold rounded-lg border ${
                                proforma.capacity === cap
                                  ? 'bg-blue-600 text-white border-blue-600'
                                  : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              {cap}
                            </button>
                          ))}
                        </div>
                        {proforma.capacity === 'OTHER' && (
                          <input
                            type="text"
                            value={proforma.capacityOther || ''}
                            onChange={(e) => updateField('capacityOther', e.target.value)}
                            className="mt-2 w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono"
                            placeholder="Specify capacity (e.g. 12.5 MVA)"
                          />
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-[11px] font-bold uppercase text-slate-600 dark:text-slate-400 mb-1">
                          Repairer
                        </label>
                        <input
                          type="text"
                          value={proforma.repairer}
                          onChange={(e) => updateField('repairer', e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium"
                          placeholder="e.g. Bareilly Workshop"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold uppercase text-slate-600 dark:text-slate-400 mb-1">
                          Unique No.
                        </label>
                        <input
                          type="text"
                          value={proforma.uniqueNo}
                          onChange={(e) => updateField('uniqueNo', e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium"
                          placeholder="e.g. PT-NEW-2026"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold uppercase text-slate-600 dark:text-slate-400 mb-1">
                          Purchase Order No.
                        </label>
                        <input
                          type="text"
                          value={proforma.purchaseOrderNo}
                          onChange={(e) => updateField('purchaseOrderNo', e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium"
                          placeholder="e.g. PO/2026/088"
                        />
                      </div>
                    </div>
                  </div>
                </div>
                )
              )}

              {/* ----------------------------------------------------
                  MODE C: TAP CHANGE (ROUTINE / TARGETED TAP TESTING)
                  ---------------------------------------------------- */}
              {proforma.typeOfTest === 'TAP_CHANGE' && (
                !hasSubstationSelected ? (
                  <div className="p-4 rounded-2xl bg-slate-100 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300">
                    ℹ️ Please select or enter a <strong>Sub-Station</strong> in Section 01 to view registered Master Data transformers.
                  </div>
                ) : isLoadingTransformers ? (
                  <div className="p-4 rounded-2xl bg-blue-500/10 border border-blue-500/30 text-xs text-blue-700 dark:text-blue-300 animate-pulse">
                    🔄 Loading registered transformers from Master Data Sheet for <strong>{proforma.substation}</strong>...
                  </div>
                ) : substationTransformers.length === 0 ? (
                  renderEmptyMasterDataWarningCard()
                ) : (
                <div className="space-y-6">
                  {/* Select Existing Transformer */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                        Select Transformer on Feeder/Bay * ({activeMasterCount} Active in Master Data)
                      </label>
                      <select
                        value={proforma.transformerName}
                        onChange={(e) => {
                          const selName = e.target.value;
                          updateField('transformerName', selName);
                          const found = substationTransformers.find((t) => t.transformerName === selName);
                          if (found) {
                            if (found.capacityRating) {
                              const cap = found.capacityRating.toUpperCase().trim();
                              if (/^5(\.0+)?\s*(MVA)?$/.test(cap)) {
                                updateField('capacity', '5 MVA');
                                updateField('capacityOther', '');
                              } else if (/^8(\.0+)?\s*(MVA)?$/.test(cap)) {
                                updateField('capacity', '8 MVA');
                                updateField('capacityOther', '');
                              } else if (/^10(\.0+)?\s*(MVA)?$/.test(cap)) {
                                updateField('capacity', '10 MVA');
                                updateField('capacityOther', '');
                              } else {
                                updateField('capacity', 'OTHER');
                                updateField('capacityOther', found.capacityRating);
                              }
                            }
                            updateField('make', found.make || '');
                            updateField('repairer', found.repairer || '');
                            updateField('uniqueNo', found.uniqueNo || found.transformerId || '');
                            updateField('purchaseOrderNo', found.purchaseOrderNo || '');
                            const tTap = found.currentTap || '5';
                            updateField('oldTapPosition', tTap);
                            updateField('currentRoutineTap', tTap);
                            updateField('tapDetails.totalTap', found.totalTap || '9');
                            updateField('tapDetails.normalTap', found.normalTap || '5');
                            updateField('tapDetails.maxTap', found.maxTap || '9');
                            updateField('tapDetails.currentTap', tTap);
                          }
                        }}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-500/50 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-bold focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                      >
                        <option value="">-- Choose Transformer from Master Data --</option>
                        {substationTransformers.map((t, idx) => (
                          <option key={idx} value={t.transformerName}>
                            {t.transformerName} {t.capacityRating ? `(${t.capacityRating})` : ''} {t.uniqueNo ? `[#${t.uniqueNo}]` : ''} - Active Tap {t.currentTap || '5'}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Tap Position Changed Toggle */}
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                        Is Tap Position Changed? *
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => updateField('tapChangeOption', 'YES')}
                          className={`py-2 text-xs font-bold rounded-xl border transition-all ${
                            proforma.tapChangeOption === 'YES'
                              ? 'bg-emerald-600 text-white border-emerald-600 shadow-md ring-2 ring-emerald-500/20'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          1. YES (Tap Changed)
                        </button>
                        <button
                          type="button"
                          onClick={() => updateField('tapChangeOption', 'NO')}
                          className={`py-2 text-xs font-bold rounded-xl border transition-all ${
                            proforma.tapChangeOption === 'NO'
                              ? 'bg-blue-600 text-white border-blue-600 shadow-md ring-2 ring-blue-500/20'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          2. NO (Routine at Existing Tap)
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Read-Only Card: Existing T/F Details */}
                  {proforma.transformerName && (() => {
                    const selectedMaster = substationTransformers.find(
                      (t) => t.transformerName === proforma.transformerName
                    );
                    const displayCapacity =
                      proforma.capacity === 'OTHER' && proforma.capacityOther
                        ? proforma.capacityOther
                        : proforma.capacity || '5 MVA';
                    return (
                      <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 text-xs">
                        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-2 mb-2.5">
                          <span className="font-bold text-slate-800 dark:text-slate-200">
                            📋 Existing T/F Master Record: {proforma.transformerName}
                          </span>
                          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-mono font-bold">
                            Current Active Tap: Tap {proforma.tapDetails?.currentTap || '5'}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px]">
                          <div>
                            <span className="text-slate-500 block">Make:</span>
                            <span className="font-semibold text-slate-800 dark:text-slate-200">{proforma.make || '—'}</span>
                          </div>
                          <div>
                            <span className="text-slate-500 block">Capacity (MVA):</span>
                            <span className="font-semibold text-slate-800 dark:text-slate-200">{displayCapacity}</span>
                          </div>
                          <div>
                            <span className="text-slate-500 block">Repairer / OEM:</span>
                            <span className="font-semibold text-slate-800 dark:text-slate-200">{proforma.repairer || '—'}</span>
                          </div>
                          <div>
                            <span className="text-slate-500 block">Unique No.:</span>
                            <span className="font-semibold text-slate-800 dark:text-slate-200 font-mono">
                              {proforma.uniqueNo || '—'}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-500 block">Purchase Order No.:</span>
                            <span className="font-semibold text-slate-800 dark:text-slate-200 font-mono">
                              {proforma.purchaseOrderNo || '—'}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-500 block">Tap Details (Tot / Nor / Max):</span>
                            <span className="font-semibold text-slate-800 dark:text-slate-200 font-mono">
                              {proforma.tapDetails.totalTap || '9'} / {proforma.tapDetails.normalTap || '5'} / {proforma.tapDetails.maxTap || '9'}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-500 block">Added By:</span>
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {selectedMaster?.addedBy || '—'}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-500 block">Added Date &amp; Time:</span>
                            <span className="font-semibold text-slate-800 dark:text-slate-200 font-mono">
                              {selectedMaster?.addedAt || '—'}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Sub-Option C1: YES (Tap Changed) */}
                  {proforma.tapChangeOption === 'YES' && (
                    <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[11px] font-bold uppercase text-slate-700 dark:text-slate-300 mb-1">
                            Old (Previous) Tap Position *
                          </label>
                          <select
                            value={proforma.oldTapPosition || '4'}
                            onChange={(e) => updateField('oldTapPosition', e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold font-mono"
                          >
                            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((t) => (
                              <option key={t} value={t}>Tap {t}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold uppercase text-slate-700 dark:text-slate-300 mb-1">
                            New (Current) Tap Position *
                          </label>
                          <select
                            value={proforma.newTapPosition || '5'}
                            onChange={(e) => {
                              const val = e.target.value;
                              updateField('newTapPosition', val);
                              updateField('tapDetails.currentTap', val);
                            }}
                            className="w-full px-3 py-2 rounded-xl border border-emerald-500 bg-white dark:bg-slate-800 text-xs font-bold font-mono text-emerald-600 dark:text-emerald-400"
                          >
                            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((t) => (
                              <option key={t} value={t}>Tap {t} (New Active)</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-500/20 text-[11px] text-emerald-800 dark:text-emerald-300 font-mono">
                        Targeted Matrix: Testing enabled ONLY for <strong>Tap {proforma.oldTapPosition}</strong> and <strong>Tap {proforma.newTapPosition}</strong>.
                      </div>
                    </div>
                  )}

                  {/* Sub-Option C2: NO (Routine Test at Existing Tap) */}
                  {proforma.tapChangeOption === 'NO' && (
                    <div className="p-4 rounded-2xl bg-blue-500/10 border border-blue-500/30 space-y-3">
                      <div className="max-w-xs">
                        <label className="block text-[11px] font-bold uppercase text-slate-700 dark:text-slate-300 mb-1">
                          Current / Operating Tap Position *
                        </label>
                        <select
                          value={proforma.currentRoutineTap || proforma.tapDetails?.currentTap || '5'}
                          onChange={(e) => {
                            const val = e.target.value;
                            updateField('currentRoutineTap', val);
                            updateField('tapDetails.currentTap', val);
                          }}
                          className="w-full px-3 py-2 rounded-xl border border-blue-400 bg-white dark:bg-slate-800 text-xs font-bold font-mono"
                        >
                          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((t) => (
                            <option key={t} value={t}>Tap {t} (Operating Tap)</option>
                          ))}
                        </select>
                      </div>

                      <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-blue-500/20 text-[11px] text-blue-800 dark:text-blue-300 font-mono">
                        Targeted Matrix: Testing enabled ONLY for active <strong>Tap {proforma.currentRoutineTap || proforma.tapDetails?.currentTap || '5'}</strong>. All other tap rows are bypassed.
                      </div>
                    </div>
                  )}
                </div>
                )
              )}
            </div>
          )}
        </div>

        {/* ========================================================
            SECTION 03: TAP DETAILS, SILICA GEL, TEMPERATURE & EARTHING
            ======================================================== */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-7 shadow-sm transition-all">
          <div
            className="flex items-center justify-between cursor-pointer select-none"
            onClick={() => toggleSection(3)}
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold flex items-center justify-center text-sm">
                03
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Tap Details, Silica Gel, Temperature &amp; Earthing
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Tap Positions (2x2), Breather Silica Gel, WTI/OTI, and Body/Neutral Resistance
                </p>
              </div>
            </div>
            <span className="text-slate-400 text-sm">
              {collapsedSections[3] ? '▼' : '▲'}
            </span>
          </div>

          {!collapsedSections[3] && (
            <div className="mt-6 pt-6 border-t border-slate-100 dark:border-slate-800/80 grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Tap Details (2x2 grid) */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-3 flex items-center gap-2">
                  <span>🔢 Tap Details</span>
                </h4>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Total Tap</label>
                    <input
                      type="text"
                      value={proforma.tapDetails.totalTap}
                      onChange={(e) => updateField('tapDetails.totalTap', e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-center font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Normal Tap</label>
                    <input
                      type="text"
                      value={proforma.tapDetails.normalTap}
                      onChange={(e) => updateField('tapDetails.normalTap', e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-center font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Max Tap</label>
                    <input
                      type="text"
                      value={proforma.tapDetails.maxTap}
                      onChange={(e) => updateField('tapDetails.maxTap', e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-center font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Current Tap</label>
                    <input
                      type="text"
                      value={proforma.tapDetails.currentTap}
                      onChange={(e) => updateField('tapDetails.currentTap', e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-center font-bold text-blue-600 dark:text-blue-400"
                    />
                  </div>
                </div>
              </div>

              {/* Silica Gel & Temperature */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 space-y-4">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-2">
                    <span>🧪 Silica Gel Condition</span>
                  </h4>
                  <div className="flex items-center gap-2">
                    {['BLUE', 'PINK', 'MIX'].map((color) => (
                      <button
                        key={color}
                        type="button"
                        onClick={() => updateField('silicaGel', color)}
                        className={`flex-1 py-1.5 text-xs font-bold rounded-lg border transition-all ${
                          proforma.silicaGel === color
                            ? color === 'BLUE'
                              ? 'bg-blue-600 text-white border-blue-600'
                              : color === 'PINK'
                              ? 'bg-pink-600 text-white border-pink-600'
                              : 'bg-purple-600 text-white border-purple-600'
                            : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {color}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-2">
                    <span>🌡️ Temperature (°C)</span>
                  </h4>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">WTI (°C)</label>
                      <input
                        type="text"
                        value={proforma.temperature.wti}
                        onChange={(e) => updateField('temperature.wti', e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-center"
                        placeholder="e.g. 32"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">OTI (°C)</label>
                      <input
                        type="text"
                        value={proforma.temperature.oti}
                        onChange={(e) => updateField('temperature.oti', e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-center"
                        placeholder="e.g. 30"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Earthing Resistance */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-3 flex items-center gap-2">
                  <span>⚡ Earthing Resistance (Ω)</span>
                </h4>
                <div className="space-y-3">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Body Resistance (Ω)</label>
                    <input
                      type="text"
                      value={proforma.earthingResistance.bodyResistance}
                      onChange={(e) => updateField('earthingResistance.bodyResistance', e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono"
                      placeholder="e.g. 0.8"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Neutral Resistance (Ω)</label>
                    <input
                      type="text"
                      value={proforma.earthingResistance.neutralResistance}
                      onChange={(e) => updateField('earthingResistance.neutralResistance', e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono"
                      placeholder="e.g. 0.5"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ========================================================
            SECTION 04: MEGGER RESULT & CONTINUITY TEST
            ======================================================== */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-7 shadow-sm transition-all">
          <div
            className="flex items-center justify-between cursor-pointer select-none"
            onClick={() => toggleSection(4)}
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-bold flex items-center justify-center text-sm">
                04
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Megger Result &amp; Continuity Test
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Insulation Resistance (HT-E, LT-E, HT-LT) and Winding Continuity Verification
                </p>
              </div>
            </div>
            <span className="text-slate-400 text-sm">
              {collapsedSections[4] ? '▼' : '▲'}
            </span>
          </div>

          {!collapsedSections[4] && (
            <div className="mt-6 pt-6 border-t border-slate-100 dark:border-slate-800/80 space-y-6">
              {/* Megger Result Table */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Megger Result (Insulation Resistance)
                  </h4>
                  <span className="text-[11px] font-mono text-slate-500">
                    Unit: Mega Ohm (MΩ)
                  </span>
                </div>
                <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 dark:bg-slate-800/80 text-[11px] font-bold uppercase">
                      <tr>
                        <th className="px-4 py-2.5 text-slate-700 dark:text-slate-300">PARAMETER</th>
                        <th className="px-4 py-2.5 text-red-600 dark:text-red-400 font-extrabold">R - PHASE (MΩ)</th>
                        <th className="px-4 py-2.5 text-amber-500 dark:text-amber-400 font-extrabold">Y - PHASE (MΩ)</th>
                        <th className="px-4 py-2.5 text-blue-600 dark:text-blue-400 font-extrabold">B - PHASE (MΩ)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono text-xs">
                      <tr>
                        <td className="px-4 py-2.5 font-bold font-sans text-slate-800 dark:text-slate-200">HT TO EARTH</td>
                        <td className="px-4 py-2">
                          <input
                            type="text"
                            value={proforma.meggerResult.htToEarth.r ?? proforma.meggerResult.htToEarth.cd ?? ''}
                            onChange={(e) => updateField('meggerResult.htToEarth.r', e.target.value)}
                            placeholder="R Phase (MΩ)"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium"
                          />
                        </td>
                        <td className="px-4 py-2">
                          <input
                            type="text"
                            value={proforma.meggerResult.htToEarth.y ?? proforma.meggerResult.htToEarth.ef ?? ''}
                            onChange={(e) => updateField('meggerResult.htToEarth.y', e.target.value)}
                            placeholder="Y Phase (MΩ)"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium"
                          />
                        </td>
                        <td className="px-4 py-2">
                          <input
                            type="text"
                            value={proforma.meggerResult.htToEarth.b ?? proforma.meggerResult.htToEarth.gh ?? ''}
                            onChange={(e) => updateField('meggerResult.htToEarth.b', e.target.value)}
                            placeholder="B Phase (MΩ)"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium"
                          />
                        </td>
                      </tr>
                      <tr>
                        <td className="px-4 py-2.5 font-bold font-sans text-slate-800 dark:text-slate-200">LT TO EARTH</td>
                        <td className="px-4 py-2">
                          <input
                            type="text"
                            value={proforma.meggerResult.ltToEarth.r ?? proforma.meggerResult.ltToEarth.cd ?? ''}
                            onChange={(e) => updateField('meggerResult.ltToEarth.r', e.target.value)}
                            placeholder="R Phase (MΩ)"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium"
                          />
                        </td>
                        <td className="px-4 py-2">
                          <input
                            type="text"
                            value={proforma.meggerResult.ltToEarth.y ?? proforma.meggerResult.ltToEarth.ef ?? ''}
                            onChange={(e) => updateField('meggerResult.ltToEarth.y', e.target.value)}
                            placeholder="Y Phase (MΩ)"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium"
                          />
                        </td>
                        <td className="px-4 py-2">
                          <input
                            type="text"
                            value={proforma.meggerResult.ltToEarth.b ?? proforma.meggerResult.ltToEarth.gh ?? ''}
                            onChange={(e) => updateField('meggerResult.ltToEarth.b', e.target.value)}
                            placeholder="B Phase (MΩ)"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium"
                          />
                        </td>
                      </tr>
                      <tr>
                        <td className="px-4 py-2.5 font-bold font-sans text-slate-800 dark:text-slate-200">HT TO LT</td>
                        <td className="px-4 py-2">
                          <input
                            type="text"
                            value={proforma.meggerResult.htToLt.r ?? proforma.meggerResult.htToLt.cd ?? ''}
                            onChange={(e) => updateField('meggerResult.htToLt.r', e.target.value)}
                            placeholder="R Phase (MΩ)"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium"
                          />
                        </td>
                        <td className="px-4 py-2">
                          <input
                            type="text"
                            value={proforma.meggerResult.htToLt.y ?? proforma.meggerResult.htToLt.ef ?? ''}
                            onChange={(e) => updateField('meggerResult.htToLt.y', e.target.value)}
                            placeholder="Y Phase (MΩ)"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium"
                          />
                        </td>
                        <td className="px-4 py-2">
                          <input
                            type="text"
                            value={proforma.meggerResult.htToLt.b ?? proforma.meggerResult.htToLt.gh ?? ''}
                            onChange={(e) => updateField('meggerResult.htToLt.b', e.target.value)}
                            placeholder="B Phase (MΩ)"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium"
                          />
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Continuity Test Table */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Continuity Test
                  </h4>
                  <span className="text-[11px] font-mono text-slate-500">
                    Winding Continuity Verification
                  </span>
                </div>
                <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 dark:bg-slate-800/80 text-[11px] font-bold uppercase">
                      <tr>
                        <th className="px-4 py-2.5 text-slate-700 dark:text-slate-300">WINDING</th>
                        <th className="px-4 py-2.5 text-red-600 dark:text-red-400 font-extrabold">R - PHASE</th>
                        <th className="px-4 py-2.5 text-amber-500 dark:text-amber-400 font-extrabold">Y - PHASE</th>
                        <th className="px-4 py-2.5 text-blue-600 dark:text-blue-400 font-extrabold">B - PHASE</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono text-xs">
                      <tr>
                        <td className="px-4 py-2.5 font-bold font-sans text-slate-800 dark:text-slate-200">HT Winding</td>
                        <td className="px-4 py-2">
                          <input
                            type="text"
                            value={proforma.continuityTest.ht.r ?? proforma.continuityTest.ht.cd ?? ''}
                            onChange={(e) => updateField('continuityTest.ht.r', e.target.value)}
                            placeholder="R Phase"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium"
                          />
                        </td>
                        <td className="px-4 py-2">
                          <input
                            type="text"
                            value={proforma.continuityTest.ht.y ?? proforma.continuityTest.ht.ef ?? ''}
                            onChange={(e) => updateField('continuityTest.ht.y', e.target.value)}
                            placeholder="Y Phase"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium"
                          />
                        </td>
                        <td className="px-4 py-2">
                          <input
                            type="text"
                            value={proforma.continuityTest.ht.b ?? proforma.continuityTest.ht.gh ?? ''}
                            onChange={(e) => updateField('continuityTest.ht.b', e.target.value)}
                            placeholder="B Phase"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium"
                          />
                        </td>
                      </tr>
                      <tr>
                        <td className="px-4 py-2.5 font-bold font-sans text-slate-800 dark:text-slate-200">LT Winding</td>
                        <td className="px-4 py-2">
                          <input
                            type="text"
                            value={proforma.continuityTest.lt.r ?? proforma.continuityTest.lt.cd ?? ''}
                            onChange={(e) => updateField('continuityTest.lt.r', e.target.value)}
                            placeholder="R Phase"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium"
                          />
                        </td>
                        <td className="px-4 py-2">
                          <input
                            type="text"
                            value={proforma.continuityTest.lt.y ?? proforma.continuityTest.lt.ef ?? ''}
                            onChange={(e) => updateField('continuityTest.lt.y', e.target.value)}
                            placeholder="Y Phase"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium"
                          />
                        </td>
                        <td className="px-4 py-2">
                          <input
                            type="text"
                            value={proforma.continuityTest.lt.b ?? proforma.continuityTest.lt.gh ?? ''}
                            onChange={(e) => updateField('continuityTest.lt.b', e.target.value)}
                            placeholder="B Phase"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium"
                          />
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ========================================================
            SECTION 05: OPEN CIRCUIT TEST (TAPS 1 TO 9)
            ======================================================== */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-7 shadow-sm transition-all">
          <div
            className="flex items-center justify-between cursor-pointer select-none"
            onClick={() => toggleSection(5)}
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-violet-500/10 text-violet-600 dark:text-violet-400 font-bold flex items-center justify-center text-sm">
                05
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span>Open Circuit Test (Voltage Ratio)</span>
                  {proforma.typeOfTest === 'TAP_CHANGE' && (
                    <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-mono font-bold">
                      Targeted Matrix Mode
                    </span>
                  )}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  HT Voltage (R-Y, Y-B, B-R), LT Voltage (R-Y, Y-B, B-R), and LT Phase-Neutral (R-N, Y-N, B-N)
                </p>
              </div>
            </div>
            <span className="text-slate-400 text-sm">
              {collapsedSections[5] ? '▼' : '▲'}
            </span>
          </div>

          {!collapsedSections[5] && (
            <div className="mt-6 pt-6 border-t border-slate-100 dark:border-slate-800/80">
              {proforma.typeOfTest === 'TAP_CHANGE' && (
                <div className="mb-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-800 dark:text-emerald-300 flex items-center justify-between">
                  <span className="font-semibold">
                    ⚡ Targeted Testing Enabled for: {proforma.tapChangeOption === 'YES' ? `Tap ${proforma.oldTapPosition} (Old) & Tap ${proforma.newTapPosition} (New)` : `Tap ${proforma.currentRoutineTap || proforma.tapDetails?.currentTap || '5'} (Routine Operating Tap)`}
                  </span>
                  <span className="text-[10px] opacity-80">Untested tap rows are bypassed and disabled.</span>
                </div>
              )}

              <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-center text-xs">
                  <thead className="bg-slate-100 dark:bg-slate-800/80 text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    <tr className="border-b border-slate-200 dark:border-slate-700">
                      <th rowSpan={2} className="px-3 py-2 border-r border-slate-200 dark:border-slate-700">Tap</th>
                      <th colSpan={3} className="px-3 py-1.5 border-r border-slate-200 dark:border-slate-700 bg-blue-500/10 text-blue-600 dark:text-blue-400">
                        HT VOLTAGE (V)
                      </th>
                      <th colSpan={3} className="px-3 py-1.5 border-r border-slate-200 dark:border-slate-700 bg-cyan-500/10 text-cyan-600 dark:text-cyan-400">
                        LT VOLTAGE (V)
                      </th>
                      <th colSpan={3} className="px-3 py-1.5 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                        LT PHASE TO NEUTRAL (V)
                      </th>
                      <th rowSpan={2} className="px-3 py-2 border-l border-slate-200 dark:border-slate-700">Status</th>
                    </tr>
                    <tr className="text-[10px] uppercase font-mono">
                      <th className="px-2 py-1">R-Y</th>
                      <th className="px-2 py-1">Y-B</th>
                      <th className="px-2 py-1 border-r border-slate-200 dark:border-slate-700">B-R</th>
                      <th className="px-2 py-1">R-Y</th>
                      <th className="px-2 py-1">Y-B</th>
                      <th className="px-2 py-1 border-r border-slate-200 dark:border-slate-700">B-R</th>
                      <th className="px-2 py-1">R-N</th>
                      <th className="px-2 py-1">Y-N</th>
                      <th className="px-2 py-1">B-N</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono text-xs">
                    {proforma.openCircuitTest.map((row, idx) => {
                      const active = isTapActive(row.tapNo);
                      return (
                        <tr
                          key={row.tapNo}
                          className={`transition-colors ${
                            active
                              ? 'bg-blue-50/40 dark:bg-blue-950/20 font-bold'
                              : 'opacity-35 bg-slate-100/50 dark:bg-slate-800/30'
                          }`}
                        >
                          <td className="px-3 py-1.5 font-bold border-r border-slate-200 dark:border-slate-700">
                            {row.tapNo}
                          </td>
                          <td className="px-1 py-1">
                            <input
                              type="text"
                              disabled={!active}
                              value={active ? row.htVoltage.ry : ''}
                              onChange={(e) => updateField(`openCircuitTest.${idx}.htVoltage.ry`, e.target.value)}
                              placeholder={active ? 'R-Y' : '—'}
                              className={`w-16 px-1.5 py-1 text-center rounded border text-[11px] ${
                                active
                                  ? 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 font-bold'
                                  : 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 cursor-not-allowed text-slate-400'
                              }`}
                            />
                          </td>
                          <td className="px-1 py-1">
                            <input
                              type="text"
                              disabled={!active}
                              value={active ? row.htVoltage.yb : ''}
                              onChange={(e) => updateField(`openCircuitTest.${idx}.htVoltage.yb`, e.target.value)}
                              placeholder={active ? 'Y-B' : '—'}
                              className={`w-16 px-1.5 py-1 text-center rounded border text-[11px] ${
                                active
                                  ? 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 font-bold'
                                  : 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 cursor-not-allowed text-slate-400'
                              }`}
                            />
                          </td>
                          <td className="px-1 py-1 border-r border-slate-200 dark:border-slate-700">
                            <input
                              type="text"
                              disabled={!active}
                              value={active ? row.htVoltage.br : ''}
                              onChange={(e) => updateField(`openCircuitTest.${idx}.htVoltage.br`, e.target.value)}
                              placeholder={active ? 'B-R' : '—'}
                              className={`w-16 px-1.5 py-1 text-center rounded border text-[11px] ${
                                active
                                  ? 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 font-bold'
                                  : 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 cursor-not-allowed text-slate-400'
                              }`}
                            />
                          </td>
                          <td className="px-1 py-1">
                            <input
                              type="text"
                              disabled={!active}
                              value={active ? row.ltVoltage.ry : ''}
                              onChange={(e) => updateField(`openCircuitTest.${idx}.ltVoltage.ry`, e.target.value)}
                              placeholder={active ? 'R-Y' : '—'}
                              className={`w-16 px-1.5 py-1 text-center rounded border text-[11px] ${
                                active
                                  ? 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 font-bold'
                                  : 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 cursor-not-allowed text-slate-400'
                              }`}
                            />
                          </td>
                          <td className="px-1 py-1">
                            <input
                              type="text"
                              disabled={!active}
                              value={active ? row.ltVoltage.yb : ''}
                              onChange={(e) => updateField(`openCircuitTest.${idx}.ltVoltage.yb`, e.target.value)}
                              placeholder={active ? 'Y-B' : '—'}
                              className={`w-16 px-1.5 py-1 text-center rounded border text-[11px] ${
                                active
                                  ? 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 font-bold'
                                  : 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 cursor-not-allowed text-slate-400'
                              }`}
                            />
                          </td>
                          <td className="px-1 py-1 border-r border-slate-200 dark:border-slate-700">
                            <input
                              type="text"
                              disabled={!active}
                              value={active ? row.ltVoltage.br : ''}
                              onChange={(e) => updateField(`openCircuitTest.${idx}.ltVoltage.br`, e.target.value)}
                              placeholder={active ? 'B-R' : '—'}
                              className={`w-16 px-1.5 py-1 text-center rounded border text-[11px] ${
                                active
                                  ? 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 font-bold'
                                  : 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 cursor-not-allowed text-slate-400'
                              }`}
                            />
                          </td>
                          <td className="px-1 py-1">
                            <input
                              type="text"
                              disabled={!active}
                              value={active ? row.ltPhaseNeutralVoltage.rn : ''}
                              onChange={(e) => updateField(`openCircuitTest.${idx}.ltPhaseNeutralVoltage.rn`, e.target.value)}
                              placeholder={active ? 'R-N' : '—'}
                              className={`w-16 px-1.5 py-1 text-center rounded border text-[11px] ${
                                active
                                  ? 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 font-bold'
                                  : 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 cursor-not-allowed text-slate-400'
                              }`}
                            />
                          </td>
                          <td className="px-1 py-1">
                            <input
                              type="text"
                              disabled={!active}
                              value={active ? row.ltPhaseNeutralVoltage.yn : ''}
                              onChange={(e) => updateField(`openCircuitTest.${idx}.ltPhaseNeutralVoltage.yn`, e.target.value)}
                              placeholder={active ? 'Y-N' : '—'}
                              className={`w-16 px-1.5 py-1 text-center rounded border text-[11px] ${
                                active
                                  ? 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 font-bold'
                                  : 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 cursor-not-allowed text-slate-400'
                              }`}
                            />
                          </td>
                          <td className="px-1 py-1">
                            <input
                              type="text"
                              disabled={!active}
                              value={active ? row.ltPhaseNeutralVoltage.bn : ''}
                              onChange={(e) => updateField(`openCircuitTest.${idx}.ltPhaseNeutralVoltage.bn`, e.target.value)}
                              placeholder={active ? 'B-N' : '—'}
                              className={`w-16 px-1.5 py-1 text-center rounded border text-[11px] ${
                                active
                                  ? 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 font-bold'
                                  : 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 cursor-not-allowed text-slate-400'
                              }`}
                            />
                          </td>
                          <td className="px-2 py-1 border-l border-slate-200 dark:border-slate-700">
                            {active ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-sans">
                                ● Active
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-400 font-sans">
                                Untested
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* ========================================================
            SECTION 06: MAGNETIZATION TEST (4 SUB-TABLES: 2x2 GRID)
            ======================================================== */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-7 shadow-sm transition-all">
          <div
            className="flex items-center justify-between cursor-pointer select-none"
            onClick={() => toggleSection(6)}
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 font-bold flex items-center justify-center text-sm">
                06
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Magnetization Test (Magnetic Balance)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  4 Sub-Tables: Tap 1, Tap Normal, Tap 9, and Tap Current across R-OPEN, Y-OPEN, B-OPEN
                </p>
              </div>
            </div>
            <span className="text-slate-400 text-sm">
              {collapsedSections[6] ? '▼' : '▲'}
            </span>
          </div>

          {!collapsedSections[6] && (
            <div className="mt-6 pt-6 border-t border-slate-100 dark:border-slate-800/80 grid grid-cols-1 lg:grid-cols-2 gap-6">
              {[
                { key: 'tap1', title: 'TAP NO - 1', isHighlighted: proforma.typeOfTest !== 'TAP_CHANGE' },
                { key: 'tapNormal', title: 'TAP NO - NORMAL', isHighlighted: proforma.typeOfTest !== 'TAP_CHANGE' },
                { key: 'tap9', title: 'TAP NO - 9', isHighlighted: proforma.typeOfTest !== 'TAP_CHANGE' },
                { key: 'tapCurrent', title: `TAP NO - CURRENT (${proforma.tapDetails.currentTap || '5'})`, isHighlighted: true },
              ].map(({ key, title, isHighlighted }) => {
                const subTable = (proforma.magnetizationTest as any)[key];
                return (
                  <div
                    key={key}
                    className={`p-4 rounded-2xl border transition-all ${
                      isHighlighted
                        ? 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700/60'
                        : 'bg-slate-50/50 dark:bg-slate-800/20 border-slate-200/60 dark:border-slate-800/60 opacity-60'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold text-blue-600 dark:text-blue-400 font-mono tracking-wider">
                        {title}
                      </span>
                      {isHighlighted && (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 font-semibold">
                          Active Test
                        </span>
                      )}
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-center text-xs">
                        <thead className="bg-slate-200/60 dark:bg-slate-700/40 text-[10px] font-bold text-slate-700 dark:text-slate-300 uppercase">
                          <tr>
                            <th className="px-2 py-1.5 text-left">Phase Condition</th>
                            <th className="px-2 py-1.5">R-Y</th>
                            <th className="px-2 py-1.5">Y-B</th>
                            <th className="px-2 py-1.5">B-R</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-slate-700/60 font-mono text-xs">
                          <tr>
                            <td className="px-2 py-1 text-left font-bold text-slate-700 dark:text-slate-300">R - OPEN</td>
                            <td className="px-1 py-1">
                              <input
                                type="text"
                                value={subTable?.rOpen?.ry || ''}
                                onChange={(e) => updateField(`magnetizationTest.${key}.rOpen.ry`, e.target.value)}
                                className="w-16 px-1.5 py-1 text-center rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px]"
                              />
                            </td>
                            <td className="px-1 py-1">
                              <input
                                type="text"
                                value={subTable?.rOpen?.yb || ''}
                                onChange={(e) => updateField(`magnetizationTest.${key}.rOpen.yb`, e.target.value)}
                                className="w-16 px-1.5 py-1 text-center rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px]"
                              />
                            </td>
                            <td className="px-1 py-1">
                              <input
                                type="text"
                                value={subTable?.rOpen?.br || ''}
                                onChange={(e) => updateField(`magnetizationTest.${key}.rOpen.br`, e.target.value)}
                                className="w-16 px-1.5 py-1 text-center rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px]"
                              />
                            </td>
                          </tr>
                          <tr>
                            <td className="px-2 py-1 text-left font-bold text-slate-700 dark:text-slate-300">Y - OPEN</td>
                            <td className="px-1 py-1">
                              <input
                                type="text"
                                value={subTable?.yOpen?.ry || ''}
                                onChange={(e) => updateField(`magnetizationTest.${key}.yOpen.ry`, e.target.value)}
                                className="w-16 px-1.5 py-1 text-center rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px]"
                              />
                            </td>
                            <td className="px-1 py-1">
                              <input
                                type="text"
                                value={subTable?.yOpen?.yb || ''}
                                onChange={(e) => updateField(`magnetizationTest.${key}.yOpen.yb`, e.target.value)}
                                className="w-16 px-1.5 py-1 text-center rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px]"
                              />
                            </td>
                            <td className="px-1 py-1">
                              <input
                                type="text"
                                value={subTable?.yOpen?.br || ''}
                                onChange={(e) => updateField(`magnetizationTest.${key}.yOpen.br`, e.target.value)}
                                className="w-16 px-1.5 py-1 text-center rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px]"
                              />
                            </td>
                          </tr>
                          <tr>
                            <td className="px-2 py-1 text-left font-bold text-slate-700 dark:text-slate-300">B - OPEN</td>
                            <td className="px-1 py-1">
                              <input
                                type="text"
                                value={subTable?.bOpen?.ry || ''}
                                onChange={(e) => updateField(`magnetizationTest.${key}.bOpen.ry`, e.target.value)}
                                className="w-16 px-1.5 py-1 text-center rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px]"
                              />
                            </td>
                            <td className="px-1 py-1">
                              <input
                                type="text"
                                value={subTable?.bOpen?.yb || ''}
                                onChange={(e) => updateField(`magnetizationTest.${key}.bOpen.yb`, e.target.value)}
                                className="w-16 px-1.5 py-1 text-center rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px]"
                              />
                            </td>
                            <td className="px-1 py-1">
                              <input
                                type="text"
                                value={subTable?.bOpen?.br || ''}
                                onChange={(e) => updateField(`magnetizationTest.${key}.bOpen.br`, e.target.value)}
                                className="w-16 px-1.5 py-1 text-center rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px]"
                              />
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ========================================================
            SECTION 07: SHORT CIRCUIT TEST (TAPS 1 TO 9)
            ======================================================== */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-7 shadow-sm transition-all">
          <div
            className="flex items-center justify-between cursor-pointer select-none"
            onClick={() => toggleSection(7)}
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 font-bold flex items-center justify-center text-sm">
                07
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span>Short Circuit Test (Impedance &amp; Current Balance)</span>
                  {proforma.typeOfTest === 'TAP_CHANGE' && (
                    <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-mono font-bold">
                      Targeted Matrix Mode
                    </span>
                  )}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  HT Voltage (R-Y, Y-B, B-R), HT Current (R, Y, B Amp), and LT Current (R, Y, B, N Amp)
                </p>
              </div>
            </div>
            <span className="text-slate-400 text-sm">
              {collapsedSections[7] ? '▼' : '▲'}
            </span>
          </div>

          {!collapsedSections[7] && (
            <div className="mt-6 pt-6 border-t border-slate-100 dark:border-slate-800/80">
              {proforma.typeOfTest === 'TAP_CHANGE' && (
                <div className="mb-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-800 dark:text-emerald-300 flex items-center justify-between">
                  <span className="font-semibold">
                    ⚡ Targeted Testing Enabled for: {proforma.tapChangeOption === 'YES' ? `Tap ${proforma.oldTapPosition} (Old) & Tap ${proforma.newTapPosition} (New)` : `Tap ${proforma.currentRoutineTap || proforma.tapDetails?.currentTap || '5'} (Routine Operating Tap)`}
                  </span>
                  <span className="text-[10px] opacity-80">Untested tap rows are bypassed and disabled.</span>
                </div>
              )}

              <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-center text-xs">
                  <thead className="bg-slate-100 dark:bg-slate-800/80 text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    <tr className="border-b border-slate-200 dark:border-slate-700">
                      <th rowSpan={2} className="px-3 py-2 border-r border-slate-200 dark:border-slate-700">Tap</th>
                      <th colSpan={3} className="px-3 py-1.5 border-r border-slate-200 dark:border-slate-700 bg-red-500/10 text-red-600 dark:text-red-400">
                        HT VOLTAGE (V)
                      </th>
                      <th colSpan={3} className="px-3 py-1.5 border-r border-slate-200 dark:border-slate-700 bg-amber-500/10 text-amber-600 dark:text-amber-400">
                        HT AMP (CURRENT)
                      </th>
                      <th colSpan={4} className="px-3 py-1.5 bg-blue-500/10 text-blue-600 dark:text-blue-400">
                        LT AMP (CURRENT)
                      </th>
                      <th rowSpan={2} className="px-3 py-2 border-l border-slate-200 dark:border-slate-700">Status</th>
                    </tr>
                    <tr className="text-[10px] uppercase font-mono">
                      <th className="px-2 py-1">R-Y</th>
                      <th className="px-2 py-1">Y-B</th>
                      <th className="px-2 py-1 border-r border-slate-200 dark:border-slate-700">B-R</th>
                      <th className="px-2 py-1">R</th>
                      <th className="px-2 py-1">Y</th>
                      <th className="px-2 py-1 border-r border-slate-200 dark:border-slate-700">B</th>
                      <th className="px-2 py-1">R</th>
                      <th className="px-2 py-1">Y</th>
                      <th className="px-2 py-1">B</th>
                      <th className="px-2 py-1">N</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono text-xs">
                    {proforma.shortCircuitTest.map((row, idx) => {
                      const active = isTapActive(row.tapNo);
                      return (
                        <tr
                          key={row.tapNo}
                          className={`transition-colors ${
                            active
                              ? 'bg-red-50/40 dark:bg-red-950/20 font-bold'
                              : 'opacity-35 bg-slate-100/50 dark:bg-slate-800/30'
                          }`}
                        >
                          <td className="px-3 py-1.5 font-bold border-r border-slate-200 dark:border-slate-700">
                            {row.tapNo}
                          </td>
                          <td className="px-1 py-1">
                            <input
                              type="text"
                              disabled={!active}
                              value={active ? row.htVoltage.ry : ''}
                              onChange={(e) => updateField(`shortCircuitTest.${idx}.htVoltage.ry`, e.target.value)}
                              placeholder={active ? 'R-Y' : '—'}
                              className={`w-14 px-1 py-1 text-center rounded border text-[11px] ${
                                active
                                  ? 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 font-bold'
                                  : 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 cursor-not-allowed text-slate-400'
                              }`}
                            />
                          </td>
                          <td className="px-1 py-1">
                            <input
                              type="text"
                              disabled={!active}
                              value={active ? row.htVoltage.yb : ''}
                              onChange={(e) => updateField(`shortCircuitTest.${idx}.htVoltage.yb`, e.target.value)}
                              placeholder={active ? 'Y-B' : '—'}
                              className={`w-14 px-1 py-1 text-center rounded border text-[11px] ${
                                active
                                  ? 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 font-bold'
                                  : 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 cursor-not-allowed text-slate-400'
                              }`}
                            />
                          </td>
                          <td className="px-1 py-1 border-r border-slate-200 dark:border-slate-700">
                            <input
                              type="text"
                              disabled={!active}
                              value={active ? row.htVoltage.br : ''}
                              onChange={(e) => updateField(`shortCircuitTest.${idx}.htVoltage.br`, e.target.value)}
                              placeholder={active ? 'B-R' : '—'}
                              className={`w-14 px-1 py-1 text-center rounded border text-[11px] ${
                                active
                                  ? 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 font-bold'
                                  : 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 cursor-not-allowed text-slate-400'
                              }`}
                            />
                          </td>
                          <td className="px-1 py-1">
                            <input
                              type="text"
                              disabled={!active}
                              value={active ? row.htAmp.r : ''}
                              onChange={(e) => updateField(`shortCircuitTest.${idx}.htAmp.r`, e.target.value)}
                              placeholder={active ? 'R' : '—'}
                              className={`w-14 px-1 py-1 text-center rounded border text-[11px] ${
                                active
                                  ? 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 font-bold'
                                  : 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 cursor-not-allowed text-slate-400'
                              }`}
                            />
                          </td>
                          <td className="px-1 py-1">
                            <input
                              type="text"
                              disabled={!active}
                              value={active ? row.htAmp.y : ''}
                              onChange={(e) => updateField(`shortCircuitTest.${idx}.htAmp.y`, e.target.value)}
                              placeholder={active ? 'Y' : '—'}
                              className={`w-14 px-1 py-1 text-center rounded border text-[11px] ${
                                active
                                  ? 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 font-bold'
                                  : 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 cursor-not-allowed text-slate-400'
                              }`}
                            />
                          </td>
                          <td className="px-1 py-1 border-r border-slate-200 dark:border-slate-700">
                            <input
                              type="text"
                              disabled={!active}
                              value={active ? row.htAmp.b : ''}
                              onChange={(e) => updateField(`shortCircuitTest.${idx}.htAmp.b`, e.target.value)}
                              placeholder={active ? 'B' : '—'}
                              className={`w-14 px-1 py-1 text-center rounded border text-[11px] ${
                                active
                                  ? 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 font-bold'
                                  : 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 cursor-not-allowed text-slate-400'
                              }`}
                            />
                          </td>
                          <td className="px-1 py-1">
                            <input
                              type="text"
                              disabled={!active}
                              value={active ? row.ltAmp.r : ''}
                              onChange={(e) => updateField(`shortCircuitTest.${idx}.ltAmp.r`, e.target.value)}
                              placeholder={active ? 'R' : '—'}
                              className={`w-14 px-1 py-1 text-center rounded border text-[11px] ${
                                active
                                  ? 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 font-bold'
                                  : 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 cursor-not-allowed text-slate-400'
                              }`}
                            />
                          </td>
                          <td className="px-1 py-1">
                            <input
                              type="text"
                              disabled={!active}
                              value={active ? row.ltAmp.y : ''}
                              onChange={(e) => updateField(`shortCircuitTest.${idx}.ltAmp.y`, e.target.value)}
                              placeholder={active ? 'Y' : '—'}
                              className={`w-14 px-1 py-1 text-center rounded border text-[11px] ${
                                active
                                  ? 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 font-bold'
                                  : 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 cursor-not-allowed text-slate-400'
                              }`}
                            />
                          </td>
                          <td className="px-1 py-1">
                            <input
                              type="text"
                              disabled={!active}
                              value={active ? row.ltAmp.b : ''}
                              onChange={(e) => updateField(`shortCircuitTest.${idx}.ltAmp.b`, e.target.value)}
                              placeholder={active ? 'B' : '—'}
                              className={`w-14 px-1 py-1 text-center rounded border text-[11px] ${
                                active
                                  ? 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 font-bold'
                                  : 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 cursor-not-allowed text-slate-400'
                              }`}
                            />
                          </td>
                          <td className="px-1 py-1">
                            <input
                              type="text"
                              disabled={!active}
                              value={active ? row.ltAmp.n : ''}
                              onChange={(e) => updateField(`shortCircuitTest.${idx}.ltAmp.n`, e.target.value)}
                              placeholder={active ? 'N' : '—'}
                              className={`w-14 px-1 py-1 text-center rounded border text-[11px] ${
                                active
                                  ? 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 font-bold'
                                  : 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 cursor-not-allowed text-slate-400'
                              }`}
                            />
                          </td>
                          <td className="px-2 py-1 border-l border-slate-200 dark:border-slate-700">
                            {active ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-sans">
                                ● Active
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-400 font-sans">
                                Untested
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* ========================================================
            SECTION 08: PROTECTION & AUXILIARY INTERLOCKS + 33KV BREAKER
            ======================================================== */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-7 shadow-sm transition-all">
          <div
            className="flex items-center justify-between cursor-pointer select-none"
            onClick={() => toggleSection(8)}
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-orange-500/10 text-orange-600 dark:text-orange-400 font-bold flex items-center justify-center text-sm">
                08
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Protection &amp; Auxiliary Interlocks + 33 KV Breaker Settings
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Buchholz, WTI, OTI, MOG, PRV Status, and 33KV Breaker Relay Settings (Overcurrent &amp; Earth Fault)
                </p>
              </div>
            </div>
            <span className="text-slate-400 text-sm">
              {collapsedSections[8] ? '▼' : '▲'}
            </span>
          </div>

          {!collapsedSections[8] && (
            <div className="mt-6 pt-6 border-t border-slate-100 dark:border-slate-800/80 space-y-6">
              {/* Interlocks Status */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-3">
                  Protection and Auxiliary Interlocks (Rows 72 to 77)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  {/* Buchholz */}
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60">
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-2">BUCHHOLZ</p>
                    <div className="space-y-2">
                      <div>
                        <label className="block text-[10px] text-slate-500 font-semibold mb-0.5">TRIP</label>
                        <select
                          value={proforma.protectionInterlocks.buchholz.trip}
                          onChange={(e) => updateField('protectionInterlocks.buchholz.trip', e.target.value)}
                          className="w-full px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
                        >
                          <option value="OK">OK</option>
                          <option value="TRIPPED">TRIPPED</option>
                          <option value="NOT WORKING">NOT WORKING</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-500 font-semibold mb-0.5">ALARM</label>
                        <select
                          value={proforma.protectionInterlocks.buchholz.alarm}
                          onChange={(e) => updateField('protectionInterlocks.buchholz.alarm', e.target.value)}
                          className="w-full px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
                        >
                          <option value="OK">OK</option>
                          <option value="ALARM">ALARM</option>
                          <option value="NOT WORKING">NOT WORKING</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* WTI */}
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60">
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-2">W.T.I</p>
                    <div className="space-y-2">
                      <div>
                        <label className="block text-[10px] text-slate-500 font-semibold mb-0.5">TRIP</label>
                        <select
                          value={proforma.protectionInterlocks.wti.trip}
                          onChange={(e) => updateField('protectionInterlocks.wti.trip', e.target.value)}
                          className="w-full px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
                        >
                          <option value="OK">OK</option>
                          <option value="TRIPPED">TRIPPED</option>
                          <option value="NOT WORKING">NOT WORKING</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-500 font-semibold mb-0.5">ALARM</label>
                        <select
                          value={proforma.protectionInterlocks.wti.alarm}
                          onChange={(e) => updateField('protectionInterlocks.wti.alarm', e.target.value)}
                          className="w-full px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
                        >
                          <option value="OK">OK</option>
                          <option value="ALARM">ALARM</option>
                          <option value="NOT WORKING">NOT WORKING</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* OTI */}
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60">
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-2">O.T.I</p>
                    <div className="space-y-2">
                      <div>
                        <label className="block text-[10px] text-slate-500 font-semibold mb-0.5">TRIP</label>
                        <select
                          value={proforma.protectionInterlocks.oti.trip}
                          onChange={(e) => updateField('protectionInterlocks.oti.trip', e.target.value)}
                          className="w-full px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
                        >
                          <option value="OK">OK</option>
                          <option value="TRIPPED">TRIPPED</option>
                          <option value="NOT WORKING">NOT WORKING</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-500 font-semibold mb-0.5">ALARM</label>
                        <select
                          value={proforma.protectionInterlocks.oti.alarm}
                          onChange={(e) => updateField('protectionInterlocks.oti.alarm', e.target.value)}
                          className="w-full px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
                        >
                          <option value="OK">OK</option>
                          <option value="ALARM">ALARM</option>
                          <option value="NOT WORKING">NOT WORKING</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* MOG */}
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60">
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-2">M.O.G</p>
                    <div className="space-y-2">
                      <div>
                        <label className="block text-[10px] text-slate-500 font-semibold mb-0.5">TRIP</label>
                        <div className="px-2 py-1 text-xs text-slate-400 font-mono">N/A</div>
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-500 font-semibold mb-0.5">ALARM</label>
                        <select
                          value={proforma.protectionInterlocks.mog.alarm}
                          onChange={(e) => updateField('protectionInterlocks.mog.alarm', e.target.value)}
                          className="w-full px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
                        >
                          <option value="OK">OK</option>
                          <option value="ALARM">ALARM</option>
                          <option value="NOT WORKING">NOT WORKING</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* PRV */}
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60">
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-2">P.R.V</p>
                    <div className="space-y-2">
                      <div>
                        <label className="block text-[10px] text-slate-500 font-semibold mb-0.5">TRIP</label>
                        <select
                          value={proforma.protectionInterlocks.prv.trip}
                          onChange={(e) => updateField('protectionInterlocks.prv.trip', e.target.value)}
                          className="w-full px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
                        >
                          <option value="OK">OK</option>
                          <option value="TRIPPED">TRIPPED</option>
                          <option value="NOT WORKING">NOT WORKING</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-500 font-semibold mb-0.5">ALARM</label>
                        <div className="px-2 py-1 text-xs text-slate-400 font-mono">N/A</div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 33 KV Breaker Protection Settings */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-3">
                  33 KV Breaker Protection Settings (Rows 78 to 83)
                </h4>
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 space-y-4">
                  {/* CTR & Max Current */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">CTR</label>
                      <input
                        type="text"
                        value={proforma.breaker33kv.ctr}
                        onChange={(e) => updateField('breaker33kv.ctr', e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono"
                        placeholder="e.g. 200/5"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Max Phase Current</label>
                      <input
                        type="text"
                        value={proforma.breaker33kv.maxPhaseCurrent}
                        onChange={(e) => updateField('breaker33kv.maxPhaseCurrent', e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono"
                        placeholder="e.g. 180 A"
                      />
                    </div>
                  </div>

                  {/* Overcurrent & Earth Fault Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Phase Over Current */}
                    <div className="p-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-2">Phase Over Current</p>
                      <div className="grid grid-cols-4 gap-2 text-center text-xs">
                        <div>
                          <label className="block text-[10px] text-slate-500 font-mono mb-1">I&gt;</label>
                          <input
                            type="text"
                            value={proforma.breaker33kv.phaseOverCurrent.i_gt}
                            onChange={(e) => updateField('breaker33kv.phaseOverCurrent.i_gt', e.target.value)}
                            className="w-full px-1.5 py-1 text-center rounded border border-slate-200 dark:border-slate-700 font-mono text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-500 font-mono mb-1">t&gt;</label>
                          <input
                            type="text"
                            value={proforma.breaker33kv.phaseOverCurrent.t_gt}
                            onChange={(e) => updateField('breaker33kv.phaseOverCurrent.t_gt', e.target.value)}
                            className="w-full px-1.5 py-1 text-center rounded border border-slate-200 dark:border-slate-700 font-mono text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-500 font-mono mb-1">I&gt;&gt;</label>
                          <input
                            type="text"
                            value={proforma.breaker33kv.phaseOverCurrent.i_gtgt}
                            onChange={(e) => updateField('breaker33kv.phaseOverCurrent.i_gtgt', e.target.value)}
                            className="w-full px-1.5 py-1 text-center rounded border border-slate-200 dark:border-slate-700 font-mono text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-500 font-mono mb-1">t&gt;&gt;</label>
                          <input
                            type="text"
                            value={proforma.breaker33kv.phaseOverCurrent.t_gtgt}
                            onChange={(e) => updateField('breaker33kv.phaseOverCurrent.t_gtgt', e.target.value)}
                            className="w-full px-1.5 py-1 text-center rounded border border-slate-200 dark:border-slate-700 font-mono text-xs"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Earth Fault Current */}
                    <div className="p-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-2">Earth Fault Current</p>
                      <div className="grid grid-cols-4 gap-2 text-center text-xs">
                        <div>
                          <label className="block text-[10px] text-slate-500 font-mono mb-1">Io&gt;</label>
                          <input
                            type="text"
                            value={proforma.breaker33kv.earthFaultCurrent.io_gt}
                            onChange={(e) => updateField('breaker33kv.earthFaultCurrent.io_gt', e.target.value)}
                            className="w-full px-1.5 py-1 text-center rounded border border-slate-200 dark:border-slate-700 font-mono text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-500 font-mono mb-1">to&gt;</label>
                          <input
                            type="text"
                            value={proforma.breaker33kv.earthFaultCurrent.to_gt}
                            onChange={(e) => updateField('breaker33kv.earthFaultCurrent.to_gt', e.target.value)}
                            className="w-full px-1.5 py-1 text-center rounded border border-slate-200 dark:border-slate-700 font-mono text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-500 font-mono mb-1">Io&gt;&gt;</label>
                          <input
                            type="text"
                            value={proforma.breaker33kv.earthFaultCurrent.io_gtgt}
                            onChange={(e) => updateField('breaker33kv.earthFaultCurrent.io_gtgt', e.target.value)}
                            className="w-full px-1.5 py-1 text-center rounded border border-slate-200 dark:border-slate-700 font-mono text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-500 font-mono mb-1">to&gt;&gt;</label>
                          <input
                            type="text"
                            value={proforma.breaker33kv.earthFaultCurrent.to_gtgt}
                            onChange={(e) => updateField('breaker33kv.earthFaultCurrent.to_gtgt', e.target.value)}
                            className="w-full px-1.5 py-1 text-center rounded border border-slate-200 dark:border-slate-700 font-mono text-xs"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ========================================================
            SECTION 09: REMARKS & OFFICIAL SIGNATORIES
            ======================================================== */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-7 shadow-sm transition-all">
          <div
            className="flex items-center justify-between cursor-pointer select-none"
            onClick={() => toggleSection(9)}
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400 font-bold flex items-center justify-center text-sm">
                09
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Remarks &amp; Official Signatories
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Engineer Remarks and Hierarchy Sign-off (SSO, JE-D, SDO, JE-M, AE-M, EE-D, EE-T)
                </p>
              </div>
            </div>
            <span className="text-slate-400 text-sm">
              {collapsedSections[9] ? '▼' : '▲'}
            </span>
          </div>

          {!collapsedSections[9] && (
            <div className="mt-6 pt-6 border-t border-slate-100 dark:border-slate-800/80 space-y-5">
              {/* General Remark */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                  General Testing Remark / Diagnostic Observation
                </label>
                <textarea
                  rows={3}
                  value={proforma.remark}
                  onChange={(e) => updateField('remark', e.target.value)}
                  className="w-full p-3.5 rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs leading-relaxed focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                  placeholder="Enter overall test remarks, e.g. 'Power Transformer tested healthy in all parameters...'"
                />
              </div>

              {/* Signatories Row 1 */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
                  Official Signatories (Row 1: Line Staff &amp; Operational Officers)
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">SSO ON DUTY</label>
                    <input
                      type="text"
                      value={proforma.signatories.ssoOnDuty}
                      onChange={(e) => updateField('signatories.ssoOnDuty', e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                      placeholder="Name"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">JE (D)</label>
                    <input
                      type="text"
                      value={proforma.signatories.jeD}
                      onChange={(e) => updateField('signatories.jeD', e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                      placeholder="Name"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">SDO</label>
                    <input
                      type="text"
                      value={proforma.signatories.sdo}
                      onChange={(e) => updateField('signatories.sdo', e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                      placeholder="Name"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">JE (M)</label>
                    <input
                      type="text"
                      value={proforma.signatories.jeM}
                      onChange={(e) => updateField('signatories.jeM', e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                      placeholder="Name"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">AE (M)</label>
                    <input
                      type="text"
                      value={proforma.signatories.aeM}
                      onChange={(e) => updateField('signatories.aeM', e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                      placeholder="Name"
                    />
                  </div>
                </div>
              </div>

              {/* Signatories Row 2 */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
                  Executive Approvals (Row 2: Executive Engineers)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">EE (DISTRIBUTION)</label>
                    <input
                      type="text"
                      value={proforma.signatories.eeD}
                      onChange={(e) => updateField('signatories.eeD', e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                      placeholder="Executive Engineer (Distribution) Name"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">EE (TEST)</label>
                    <input
                      type="text"
                      value={proforma.signatories.eeT}
                      onChange={(e) => updateField('signatories.eeT', e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                      placeholder="Executive Engineer (Test) Name"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Submit Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 p-5 rounded-3xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500 dark:text-slate-400 space-y-1">
            {isAuthorizedToFill && isSubmitBlockedByMasterData && proforma.typeOfTest !== 'NEW_TF' && (
              <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                ⚠️ Submission disabled: {hasZeroMasterTransformers
                  ? `No active transformer in Master Data for ${proforma.substation}. Switch to 🆕 New T/F Mode first.`
                  : 'Select an active transformer from the Master Data Sheet.'}
              </p>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => exportTransformerProformaExcel(proforma)}
              className="px-4 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1.5 shadow"
            >
              <span>📗 Export Excel (.xlsx)</span>
            </button>

            <button
              type="button"
              onClick={() => exportTransformerProformaPDF(proforma)}
              className="px-4 py-2.5 rounded-xl text-xs font-bold bg-red-600 hover:bg-red-500 text-white flex items-center gap-1.5 shadow"
            >
              <span>📕 Download PDF</span>
            </button>

            {isAuthorizedToFill && (
              <button
                type="submit"
                disabled={isSubmitting || isSubmitBlockedByMasterData}
                title={
                  isSubmitBlockedByMasterData
                    ? 'Select an active transformer from Master Data or switch to New T/F Mode'
                    : 'Save and submit Proforma'
                }
                className="px-6 py-2.5 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-500 disabled:bg-slate-400 dark:disabled:bg-slate-700 disabled:cursor-not-allowed text-white flex items-center gap-2 shadow-lg transition-all active:scale-95"
              >
                {isSubmitting ? (
                  <>
                    <span className="animate-spin text-sm">🔄</span>
                    <span>Saving &amp; Syncing Master...</span>
                  </>
                ) : (
                  <>
                    <span>💾</span>
                    <span>Save &amp; Submit Proforma</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </form>

      {/* ========================================================
          PAST PROFORMA SUBMISSIONS & SUPERVISORY REVIEW
          ======================================================== */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span>📋 Logged Power Transformer Testing Records</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              History of transformer testing reports from Google Sheets tab: &quot;POWER TRANSFORMER TESTING SHEET&quot;
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadHistory}
              disabled={isLoadingHistory}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-all flex items-center gap-1"
            >
              <span>{isLoadingHistory ? '🔄...' : '🔄 Refresh'}</span>
            </button>
          </div>
        </div>

        {/* Filter Bar with Cascading Hierarchy */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3 bg-slate-50 dark:bg-slate-800/40 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/60 text-xs">
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Division</label>
            <select
              value={historyDivisionFilter}
              onChange={(e) => {
                setHistoryDivisionFilter(e.target.value);
                setHistorySubDivisionFilter('');
                setHistorySubstationFilter('');
              }}
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
            >
              <option value="">All Divisions</option>
              {historyAvailableDivisions.map((div) => (
                <option key={div} value={div}>
                  {div}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Sub-Division</label>
            <select
              value={historySubDivisionFilter}
              onChange={(e) => {
                setHistorySubDivisionFilter(e.target.value);
                setHistorySubstationFilter('');
              }}
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
            >
              <option value="">All Sub-Divisions</option>
              {historyAvailableSubDivisions.map((sd) => (
                <option key={sd} value={sd}>
                  {sd}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Substation</label>
            <select
              value={historySubstationFilter}
              onChange={(e) => setHistorySubstationFilter(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
            >
              <option value="">All Substations</option>
              {historyAvailableSubstations.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Date Filter</label>
            <input
              type="text"
              value={historyDateFilter}
              onChange={(e) => setHistoryDateFilter(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              placeholder="DD/MM/YYYY or YYYY"
            />
          </div>

          <div className="flex items-end">
            <button
              type="button"
              onClick={() => {
                setHistoryDivisionFilter('');
                setHistorySubDivisionFilter('');
                setHistorySubstationFilter('');
                setHistoryDateFilter('');
              }}
              className="w-full py-1.5 rounded-lg text-xs font-semibold bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-600 transition-all"
            >
              Clear Filters
            </button>
          </div>
        </div>

        {/* History Table */}
        <div className="w-full overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
          <table className="w-full table-fixed border-collapse text-left text-xs">
            <thead className="bg-slate-100 dark:bg-slate-800/80 text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase">
              <tr>
                <th className="w-[22%] pl-4 pr-3 py-3">Date, Sub-Station &amp; Transformer</th>
                <th className="w-[15%] px-3 py-3">Tested By</th>
                <th className="w-[30%] px-3 py-3">Test Summary &amp; Action</th>
                <th className="w-[21%] px-3 py-3">Testing Officer Remarks</th>
                <th className="w-[12%] pl-3 pr-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredHistory.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                    {isLoadingHistory ? 'Loading records...' : 'No transformer testing records found matching criteria.'}
                  </td>
                </tr>
              ) : (
                filteredHistory.map((rec, idx) => {
                  const recPData = getProformaDataForRecord(rec);
                  return (
                    <tr key={rec.id || idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="pl-4 pr-3 py-3 align-top break-words whitespace-normal">
                        <div className="space-y-1">
                          <div className="font-bold text-slate-900 dark:text-white leading-snug">
                            {rec.substation || recPData.substation || '—'}
                            {(rec.division || recPData.division) ? (
                              <span className="font-normal text-[11px] text-slate-500"> ({rec.division || recPData.division})</span>
                            ) : null}
                          </div>
                          <div className="font-bold text-blue-600 dark:text-blue-400 break-words">
                            {rec.transformerName || recPData.transformerName || '—'}
                            {recPData.capacity ? ` (${recPData.capacity})` : ''}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500">
                            #{idx + 1} • {rec.date || recPData.testingDate || '—'} {rec.time || ''}
                          </div>
                          <div>
                            <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-mono bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border border-cyan-500/20 font-semibold">
                              {rec.testingType || recPData.typeOfTest || 'Routine'}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 align-top break-words whitespace-normal text-slate-600 dark:text-slate-300">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {rec.officerName || recPData.submittedBy || 'Testing Officer'}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          {rec.role || recPData.submittedRole}
                        </div>
                        {(rec.authority || recPData.submittedAuthority) && (
                          <span className="inline-block mt-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30">
                            {rec.authority || recPData.submittedAuthority}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 align-top break-words whitespace-normal text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                        <div className="line-clamp-4" title={recPData.remark || rec.remarks}>
                          {recPData.remark || rec.remarks || <span className="text-slate-400 italic">No summary logged</span>}
                        </div>
                      </td>
                      <td className="px-3 py-3 align-top break-words whitespace-normal text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                        {recPData.supervisoryRemarks || rec.supervisoryRemarks ? (
                          <div className="text-emerald-600 dark:text-emerald-400 line-clamp-4 text-[11px]" title={recPData.supervisoryRemarks || rec.supervisoryRemarks}>
                            {recPData.supervisoryRemarks || rec.supervisoryRemarks}
                          </div>
                        ) : (
                          <span className="text-slate-400 italic">No remarks yet</span>
                        )}
                      </td>
                      <td className="pl-3 pr-4 py-3 text-right align-top">
                        <div className="flex flex-col items-end gap-1.5">
                          <div className="w-full flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => setViewingProformaRecord(rec)}
                              className="flex-1 px-2 py-1 rounded-lg text-[11px] font-semibold bg-blue-600 hover:bg-blue-500 text-white shadow-xs transition-all text-center"
                              title="View Full Test Proforma & Download PDF"
                            >
                              🔍 View
                            </button>
                            {rec.proformaData && (
                              <button
                                type="button"
                                onClick={() => {
                                  setProforma(rec.proformaData);
                                  window.scrollTo({ top: 0, behavior: 'smooth' });
                                }}
                                className="flex-1 px-2 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 text-center"
                                title="Load this proforma into form above"
                              >
                                Load
                              </button>
                            )}
                          </div>
                          <div className="w-full flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => exportTransformerProformaPDF(recPData, `TF_Testing_${rec.substation}_${rec.date}`)}
                              className="flex-1 px-1.5 py-1 rounded-lg text-[11px] font-semibold bg-red-50 hover:bg-red-100 text-red-700 dark:bg-red-950 dark:hover:bg-red-900 dark:text-red-300 text-center"
                              title="Download PDF"
                            >
                              📄 PDF
                            </button>
                            {isAuthorizedExcel && (
                              <button
                                type="button"
                                onClick={() => exportTransformerProformaExcel(recPData, `TF_Testing_${rec.substation}_${rec.date}`)}
                                className="flex-1 px-1.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:hover:bg-emerald-900 dark:text-emerald-300 text-center"
                                title="Export Excel (.xlsx)"
                              >
                                📊 XLS
                              </button>
                            )}
                          </div>
                          {isAuthorizedToReview && (
                            <button
                              type="button"
                              onClick={() => {
                                setActiveRemarkRecord(rec);
                                setSupervisoryRemarkText('');
                              }}
                              className="w-full px-2 py-1 rounded-lg text-[11px] font-semibold bg-amber-500 hover:bg-amber-600 text-white shadow-xs text-center"
                              title="Add supervisory remark"
                            >
                              ✍️ Remark
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Supervisory Remark Modal */}
      {activeRemarkRecord && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 max-w-lg w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h4 className="text-base font-bold text-slate-900 dark:text-white">
                  Add Supervisory Remark
                </h4>
                <p className="text-xs text-slate-500">
                  {activeRemarkRecord.transformerName} • {activeRemarkRecord.substation} ({activeRemarkRecord.date})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveRemarkRecord(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white"
              >
                ✕
              </button>
            </div>

            {activeRemarkRecord.supervisoryRemarks && (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
                <span className="font-bold text-slate-500 block mb-1">Previous Remarks:</span>
                <p className="text-slate-700 dark:text-slate-300 whitespace-pre-line font-mono text-[11px]">
                  {activeRemarkRecord.supervisoryRemarks}
                </p>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                New Supervisory Remark ({user.role}, {user.authority})
              </label>
              <textarea
                rows={4}
                value={supervisoryRemarkText}
                onChange={(e) => setSupervisoryRemarkText(e.target.value)}
                placeholder="Enter supervisory instructions, recommendations, or sign-off remarks..."
                className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActiveRemarkRecord(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveRemark}
                disabled={isSavingRemark || !supervisoryRemarkText.trim()}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-500 disabled:bg-blue-400 text-white flex items-center gap-2 shadow"
              >
                {isSavingRemark ? 'Saving...' : 'Save Remark'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Proforma Inspection Modal */}
      {viewingProformaRecord && renderProformaModal()}
    </div>
  );
}
