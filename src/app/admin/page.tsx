"use client";

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { Navbar } from '@/components/Navbar';

type MasterDataRow = {
  id: number;
  division: string;
  subDivision: string;
  substation: string;
  incomingFeeder: string;
  powerTransformer: string;
  capacity: string;
  outgoingFeeder: string;
  feederNature: string;
  meterNumber: string;
  meterMake: string;
};

type TG2Reading = {
  id: number;
  date: string;
  time: string;
  clerkName: string;
  substation: string;
  incomingFeeder: string;
  outgoingFeeder: string;
  meterNumber?: string;
  meterMake?: string;
  vr: string;
  vy: string;
  vb: string;
  ir: string;
  iy: string;
  ib: string;
  sir: string;
};

// Check if current reading is out of CT secondary range (< 0 or > 5A)
const isOutOfRange = (val: string | number | undefined | null): boolean => {
  if (val === undefined || val === null || val === '') return false;
  const cleaned = val.toString().trim().replace(/[^\d.-]/g, '');
  if (!cleaned) return false;
  const num = parseFloat(cleaned);
  if (isNaN(num)) return false;
  return num < 0 || num > 5;
};

const getCurrentValueClass = (val: string | number | undefined | null): string => {
  return isOutOfRange(val) ? 'text-red-500 font-bold' : 'text-white font-medium';
};

export default function AdminPage() {
  const { user, isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const adminName = user?.fullName || user?.username || 'Admin';
  const [activeTab, setActiveTab] = useState<'relay' | 'master'>('relay');

  // Master data for cascading dropdowns
  const [masterData, setMasterData] = useState<MasterDataRow[]>([]);
  const [isLoadingMaster, setIsLoadingMaster] = useState(false);

  // Available dates from sheets
  const [availableDates, setAvailableDates] = useState<string[]>([]);

  // Relay Protection Filter Hierarchy
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [selectedDivision, setSelectedDivision] = useState<string>('');
  const [selectedSubDivision, setSelectedSubDivision] = useState<string>('');
  const [selectedSubstation, setSelectedSubstation] = useState<string>('');
  const [selectedIncomingFeeder, setSelectedIncomingFeeder] = useState<string>('');
  const [selectedOutgoingFeeder, setSelectedOutgoingFeeder] = useState<string>('');

  // TG2 Readings fetched for selected filter
  const [tg2Readings, setTg2Readings] = useState<TG2Reading[]>([]);
  const [isLoadingReadings, setIsLoadingReadings] = useState<boolean>(false);
  const [selectedReading, setSelectedReading] = useState<TG2Reading | null>(null);

  // Relay Protection Form State
  const [ctr, setCtr] = useState('');
  const [iPickup, setIPickup] = useState('');
  const [tDelay, setTDelay] = useState('');
  const [iHighset, setIHighset] = useState('');
  const [tHighset, setTHighset] = useState('');
  const [ioPickup, setIoPickup] = useState('');
  const [toDelay, setToDelay] = useState('');
  const [ioHighset, setIoHighset] = useState('');
  const [toHighset, setToHighset] = useState('');
  const [relayRemark, setRelayRemark] = useState('');
  const [adminSir, setAdminSir] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  // Master Data Sub-tabs: Feeders vs Transformers
  const [masterSubTab, setMasterSubTab] = useState<'feeders' | 'transformers'>('feeders');
  const [transformersList, setTransformersList] = useState<any[]>([]);
  const [isLoadingTransformers, setIsLoadingTransformers] = useState(false);
  const [transformerSuccessMsg, setTransformerSuccessMsg] = useState('');

  // 1. Fetch Master Data & Available Dates on mount
  useEffect(() => {
    if (!isAuthenticated || user?.role !== 'ADMIN') return;

    setIsLoadingMaster(true);
    fetch('/api/master')
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          setMasterData(data.data);
        }
      })
      .catch(err => console.error('Failed to load master data:', err))
      .finally(() => setIsLoadingMaster(false));

    fetch('/api/admin/tg2-readings?action=dates')
      .then(res => res.json())
      .then(data => {
        if (data.success && data.dates) {
          setAvailableDates(data.dates);
          if (data.dates.length > 0) {
            setSelectedDate(data.dates[data.dates.length - 1]); // Default to latest sheet date
          }
        }
      })
      .catch(err => console.error('Failed to load dates:', err));
  }, [isAuthenticated, user]);

  // Filtered dropdown lists
  const divisions = useMemo(() => {
    return Array.from(new Set(masterData.map(f => f.division).filter(Boolean)));
  }, [masterData]);

  useEffect(() => {
    if (divisions.length === 1 && !selectedDivision) {
      setSelectedDivision(divisions[0]);
    }
  }, [divisions, selectedDivision]);

  const subDivisions = useMemo(() => {
    if (!selectedDivision) return [];
    return Array.from(new Set(
      masterData
        .filter(f => f.division === selectedDivision)
        .map(f => f.subDivision)
        .filter(Boolean)
    ));
  }, [masterData, selectedDivision]);

  const substations = useMemo(() => {
    if (!selectedDivision || !selectedSubDivision) return [];
    return Array.from(new Set(
      masterData
        .filter(f => f.division === selectedDivision && f.subDivision === selectedSubDivision)
        .map(f => f.substation)
        .filter(Boolean)
    ));
  }, [masterData, selectedDivision, selectedSubDivision]);

  const incomingFeeders = useMemo(() => {
    if (!selectedDivision || !selectedSubDivision || !selectedSubstation) return [];
    return Array.from(new Set(
      masterData
        .filter(f => f.division === selectedDivision && f.subDivision === selectedSubDivision && f.substation === selectedSubstation)
        .map(f => f.incomingFeeder)
        .filter(Boolean)
    ));
  }, [masterData, selectedDivision, selectedSubDivision, selectedSubstation]);

  const availableOutgoingFeeders = useMemo(() => {
    if (!selectedDivision || !selectedSubDivision || !selectedSubstation || !selectedIncomingFeeder) return [];
    return masterData.filter(
      (f) =>
        f.division === selectedDivision &&
        f.subDivision === selectedSubDivision &&
        f.substation === selectedSubstation &&
        f.incomingFeeder === selectedIncomingFeeder
    );
  }, [masterData, selectedDivision, selectedSubDivision, selectedSubstation, selectedIncomingFeeder]);

  // 2. Fetch TG2 readings whenever Date + Substation + Incoming Feeder are chosen
  useEffect(() => {
    if (selectedDate && selectedSubstation && selectedIncomingFeeder) {
      setIsLoadingReadings(true);
      setSelectedReading(null);

      const params = new URLSearchParams({
        date: selectedDate,
        substation: selectedSubstation,
        incoming: selectedIncomingFeeder,
      });

      fetch(`/api/admin/tg2-readings?${params.toString()}`)
        .then(res => res.json())
        .then(data => {
          if (data.success) {
            setTg2Readings(data.readings || []);
            // Auto select if only 1 reading exists
            if (data.readings && data.readings.length === 1) {
              setSelectedReading(data.readings[0]);
            }
          }
        })
        .catch(err => console.error('Failed to load TG2 readings:', err))
        .finally(() => setIsLoadingReadings(false));
    } else {
      setTg2Readings([]);
      setSelectedReading(null);
    }
  }, [selectedDate, selectedSubstation, selectedIncomingFeeder]);

  // Handle Relay Form Submit (Decoupled: supports direct submission without requiring TG2 reading)
  const handleRelaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetOutgoing = selectedReading?.outgoingFeeder || selectedOutgoingFeeder;
    if (!targetOutgoing) {
      alert("Please select an Outgoing Feeder or click a TG2 entry to configure relay settings.");
      return;
    }

    setIsSubmitting(true);
    setSuccessMsg('');

    const matchedMaster = masterData.find(
      (m) =>
        m.division === selectedDivision &&
        m.substation === selectedSubstation &&
        m.incomingFeeder === selectedIncomingFeeder &&
        m.outgoingFeeder === targetOutgoing
    );

    const payload = {
      adminName,
      userRole: 'ADMIN',
      authority: 'ADMIN',
      date: selectedReading?.date || selectedDate,
      time: selectedReading?.time || '',
      clerkName: selectedReading?.clerkName || '',
      division: selectedDivision,
      subDivision: selectedSubDivision,
      substation: selectedSubstation,
      incomingFeeder: selectedIncomingFeeder,
      outgoingFeeder: targetOutgoing,
      meterNumber: selectedReading?.meterNumber || matchedMaster?.meterNumber || '',
      meterMake: selectedReading?.meterMake || matchedMaster?.meterMake || '',
      vr: selectedReading?.vr || '',
      vy: selectedReading?.vy || '',
      vb: selectedReading?.vb || '',
      ir: selectedReading?.ir || '',
      iy: selectedReading?.iy || '',
      ib: selectedReading?.ib || '',
      tg2Sir: selectedReading?.sir || '',
      ctr,
      i_pickup: iPickup,
      t_delay: tDelay,
      i_highset: iHighset,
      t_highset: tHighset,
      io_pickup: ioPickup,
      to_delay: toDelay,
      io_highset: ioHighset,
      to_highset: toHighset,
      relayRemark,
      adminSir,
    };

    try {
      const res = await fetch('/api/admin/relay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save Relay Protection entry');
      }

      setSuccessMsg(`Relay Protection successfully synced to Google Sheets for ${targetOutgoing}!`);
      // Reset form fields
      setCtr('');
      setIPickup('');
      setTDelay('');
      setIHighset('');
      setTHighset('');
      setIoPickup('');
      setToDelay('');
      setIoHighset('');
      setToHighset('');
      setRelayRemark('');
      setAdminSir('');

      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (err: any) {
      alert(`Error saving relay entry: ${err.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Master Data Submit
  const handleMasterSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSubmitting(true);
    const form = e.currentTarget;
    const formData = new FormData(form);
    const data = Object.fromEntries(formData.entries());
    data.role = 'admin';
    data.username = adminName;

    try {
      const res = await fetch('/api/master', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Failed to sync');
      setSuccessMsg('New feeder configuration added to Master_Data tab successfully!');
      form.reset();
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err: any) {
      alert(`Error: ${err.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const loadTransformersList = () => {
    setIsLoadingTransformers(true);
    fetch('/api/master/transformers')
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.transformers) {
          setTransformersList(data.transformers);
        }
      })
      .catch((err) => console.error('Failed to load transformers catalog:', err))
      .finally(() => setIsLoadingTransformers(false));
  };

  useEffect(() => {
    if (activeTab === 'master' && masterSubTab === 'transformers') {
      loadTransformersList();
    }
  }, [activeTab, masterSubTab]);

  const handleTransformerMasterSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSubmitting(true);
    const form = e.currentTarget;
    const formData = new FormData(form);
    const data = Object.fromEntries(formData.entries());

    try {
      const res = await fetch('/api/master/transformers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const result = await res.json();
      if (!res.ok || !result.success) throw new Error(result.error || 'Failed to add transformer');
      setTransformerSuccessMsg(`Power Transformer "${data.transformerName}" added to Transformer_Master catalog successfully!`);
      form.reset();
      loadTransformersList();
      setTimeout(() => setTransformerSuccessMsg(''), 5000);
    } catch (err: any) {
      alert(`Error: ${err.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isAuthLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  // If user is not authenticated, show login prompt
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col justify-between">
        <Navbar />
        <div className="max-w-md mx-auto my-auto p-8 bg-white dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 rounded-3xl shadow-xl text-center">
          <span className="text-4xl block mb-3">🔒</span>
          <h2 className="text-xl font-bold mb-2 text-slate-900 dark:text-white">Authentication Required</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-6 leading-relaxed">
            Please log in with Administrator credentials to access this area.
          </p>
          <Link
            href="/"
            className="w-full inline-block py-3 px-6 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs uppercase tracking-wider transition-all shadow-[0_0_20px_rgba(59,130,246,0.3)]"
          >
            Go to Portal Sign In
          </Link>
        </div>
      </div>
    );
  }

  // If authenticated but not Admin, show Access Restricted
  if (user?.role !== 'ADMIN') {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col justify-between">
        <Navbar />
        <div className="max-w-md mx-auto my-auto p-8 bg-white dark:bg-white/[0.03] border border-red-500/20 rounded-3xl shadow-xl text-center">
          <span className="text-4xl block mb-3">🚫</span>
          <h2 className="text-xl font-bold text-red-600 dark:text-red-400 mb-2">Access Restricted</h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mb-6 leading-relaxed">
            Your account is authenticated as <strong>{user?.roleTitle} ({user?.authority} Authority)</strong>. The dedicated /admin route is restricted to System Administrators.
          </p>
          <Link
            href="/"
            className="w-full inline-block py-3 px-6 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs uppercase tracking-wider transition-all"
          >
            Return to Operations Portal
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans selection:bg-blue-500/30">
      <Navbar />

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-3.5 sm:px-6 py-4 sm:py-8">
        {/* Navigation Tabs */}
        <div className="grid grid-cols-2 gap-2 border-b border-white/10 mb-6 sm:mb-8 pb-3 sm:flex sm:items-center sm:space-x-2 sm:grid-cols-none">
          <button
            onClick={() => setActiveTab('relay')}
            className={`flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-5 py-2.5 sm:py-3 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
              activeTab === 'relay'
                ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-[0_0_20px_rgba(6,182,212,0.4)]'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
            <span className="truncate">Relay Protection</span>
          </button>

          <button
            onClick={() => setActiveTab('master')}
            className={`flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-5 py-2.5 sm:py-3 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
              activeTab === 'master'
                ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-[0_0_20px_rgba(59,130,246,0.4)]'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
            </svg>
            <span className="truncate">Master Data</span>
          </button>
        </div>

        {/* Success Alert */}
        {successMsg && (
          <div className="mb-8 p-4 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-start space-x-3 text-cyan-300 animate-in fade-in zoom-in-95 duration-300">
            <svg className="w-5 h-5 shrink-0 mt-0.5 text-cyan-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <div>
              <p className="font-semibold text-white">Relay Protection Synchronized</p>
              <p className="text-sm opacity-90">{successMsg}</p>
            </div>
          </div>
        )}

        {/* TAB 1: RELAY PROTECTION ENTRY */}
        {activeTab === 'relay' && (
          <div className="space-y-8 animate-in fade-in duration-300">
            {/* 1. Hierarchy Filter Card */}
            <div className="bg-white/[0.02] border border-white/10 rounded-2xl sm:rounded-3xl p-4 sm:p-6 md:p-8 shadow-xl relative overflow-hidden">
              <div className="flex items-center justify-between border-b border-white/10 pb-3 sm:pb-4 mb-4 sm:mb-6 gap-2">
                <div>
                  <h2 className="text-base sm:text-lg font-semibold text-white flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-pulse"></span>
                    Select Inspection Target
                  </h2>
                  <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5">
                    Select Date → Division → Sub-Division → Substation → Incomer
                  </p>
                </div>
                {(selectedSubstation || selectedIncomingFeeder || selectedOutgoingFeeder) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSubstation('');
                      setSelectedIncomingFeeder('');
                      setSelectedOutgoingFeeder('');
                      setTg2Readings([]);
                      setSelectedReading(null);
                    }}
                    className="text-xs text-slate-400 hover:text-red-400 px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/10 transition-colors shrink-0"
                  >
                    Reset Target
                  </button>
                )}
              </div>

              {isLoadingMaster ? (
                <div className="py-6 text-sm text-cyan-400 animate-pulse flex items-center justify-center gap-3">
                  <div className="w-5 h-5 border-2 border-cyan-400 border-t-transparent rounded-full animate-spin"></div>
                  Loading Master Data hierarchy...
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3 sm:gap-4">
                  {/* 1. DATE */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                      <span className="w-4 h-4 rounded-full bg-cyan-500/20 text-cyan-400 flex items-center justify-center text-[10px]">1</span>
                      DATE
                    </label>
                    <select
                      value={selectedDate}
                      onChange={(e) => setSelectedDate(e.target.value)}
                      className="w-full bg-black/60 border border-white/10 rounded-xl px-3.5 sm:px-3 py-3 sm:py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-cyan-500 text-base sm:text-sm cursor-pointer"
                    >
                      <option value="">-- Select Date --</option>
                      {availableDates.map(d => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* 2. DIVISION NAME */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                      <span className="w-4 h-4 rounded-full bg-cyan-500/20 text-cyan-400 flex items-center justify-center text-[10px]">2</span>
                      DIVISION NAME
                    </label>
                    <select
                      value={selectedDivision}
                      onChange={(e) => {
                        setSelectedDivision(e.target.value);
                        setSelectedSubDivision('');
                        setSelectedSubstation('');
                        setSelectedIncomingFeeder('');
                      }}
                      className="w-full bg-black/60 border border-white/10 rounded-xl px-3.5 sm:px-3 py-3 sm:py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-cyan-500 text-base sm:text-sm cursor-pointer"
                    >
                      <option value="">-- Select Division --</option>
                      {divisions.map(d => (
                        <option key={d} value={d}>{d}</option>
                      ))}
                    </select>
                  </div>

                  {/* 3. SUB-DIVISION NAME */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                      <span className="w-4 h-4 rounded-full bg-cyan-500/20 text-cyan-400 flex items-center justify-center text-[10px]">3</span>
                      SUB-DIVISION NAME
                    </label>
                    <select
                      value={selectedSubDivision}
                      disabled={!selectedDivision}
                      onChange={(e) => {
                        setSelectedSubDivision(e.target.value);
                        setSelectedSubstation('');
                        setSelectedIncomingFeeder('');
                      }}
                      className="w-full bg-black/60 border border-white/10 rounded-xl px-3.5 sm:px-3 py-3 sm:py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-cyan-500 text-base sm:text-sm cursor-pointer disabled:opacity-40"
                    >
                      <option value="">-- Select Sub-Division --</option>
                      {subDivisions.map(s => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>

                  {/* 4. SUB-STATION NAME */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                      <span className="w-4 h-4 rounded-full bg-cyan-500/20 text-cyan-400 flex items-center justify-center text-[10px]">4</span>
                      SUB-STATION NAME
                    </label>
                    <select
                      value={selectedSubstation}
                      disabled={!selectedSubDivision}
                      onChange={(e) => {
                        setSelectedSubstation(e.target.value);
                        setSelectedIncomingFeeder('');
                      }}
                      className="w-full bg-black/60 border border-white/10 rounded-xl px-3.5 sm:px-3 py-3 sm:py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-cyan-500 text-base sm:text-sm cursor-pointer disabled:opacity-40"
                    >
                      <option value="">-- Select Sub-Station --</option>
                      {substations.map(s => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>

                  {/* 5. Incoming Feeder */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                      <span className="w-4 h-4 rounded-full bg-cyan-500/20 text-cyan-400 flex items-center justify-center text-[10px]">5</span>
                      Incoming Feeder
                    </label>
                    <select
                      value={selectedIncomingFeeder}
                      disabled={!selectedSubstation}
                      onChange={(e) => setSelectedIncomingFeeder(e.target.value)}
                      className="w-full bg-black/60 border border-white/10 rounded-xl px-3.5 sm:px-3 py-3 sm:py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-cyan-500 text-base sm:text-sm cursor-pointer disabled:opacity-40"
                    >
                      <option value="">-- Select Incomer --</option>
                      {incomingFeeders.map(i => (
                        <option key={i} value={i}>{i}</option>
                      ))}
                    </select>
                  </div>

                  {/* 6. Target Outgoing Feeder (Decoupled direct selection) */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                      <span className="w-4 h-4 rounded-full bg-cyan-500/20 text-cyan-400 flex items-center justify-center text-[10px]">6</span>
                      TARGET FEEDER
                    </label>
                    <select
                      value={selectedOutgoingFeeder}
                      disabled={!selectedIncomingFeeder}
                      onChange={(e) => {
                        setSelectedOutgoingFeeder(e.target.value);
                        if (selectedReading && selectedReading.outgoingFeeder !== e.target.value) {
                          setSelectedReading(null);
                        }
                      }}
                      className="w-full bg-black/60 border border-white/10 rounded-xl px-3.5 sm:px-3 py-3 sm:py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-cyan-500 text-base sm:text-sm cursor-pointer disabled:opacity-40"
                    >
                      <option value="">-- Select Feeder --</option>
                      {availableOutgoingFeeders.map((f) => (
                        <option key={f.id} value={f.outgoingFeeder}>
                          {f.outgoingFeeder} {f.meterNumber ? `(${f.meterNumber})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </div>

            {/* 2. Display TG2 Readings */}
            {selectedDate && selectedSubstation && selectedIncomingFeeder && (
              <div className="bg-white/[0.02] border border-white/10 rounded-2xl sm:rounded-3xl p-4 sm:p-6 md:p-8 shadow-xl space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
                <div className="flex flex-wrap items-center justify-between border-b border-white/10 pb-3 gap-2">
                  <div>
                    <h3 className="text-sm sm:text-base font-semibold text-white flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-400"></span>
                      TG2 Clerk Entries for Selected Target
                    </h3>
                    <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5">
                      Date: {selectedDate} | Substation: {selectedSubstation} | Incomer: {selectedIncomingFeeder}
                    </p>
                  </div>
                  <span className="text-xs font-mono px-3 py-1 rounded-full bg-white/5 border border-white/10 text-slate-300">
                    {tg2Readings.length} reading{tg2Readings.length === 1 ? '' : 's'} found
                  </span>
                </div>

                {isLoadingReadings ? (
                  <div className="py-12 flex items-center justify-center gap-3 text-cyan-400 animate-pulse text-sm">
                    <div className="w-5 h-5 border-2 border-cyan-400 border-t-transparent rounded-full animate-spin"></div>
                    Querying TG2 field measurements from Google Sheet...
                  </div>
                ) : tg2Readings.length === 0 ? (
                  <div className="py-12 text-center text-slate-400 space-y-2">
                    <p className="text-sm sm:text-base font-medium text-slate-300">No TG2 readings found for this date & feeder.</p>
                    <p className="text-xs text-slate-500">Ensure the TG2 clerk has submitted their daily voltage/current log for {selectedDate}.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4 pt-2">
                    {tg2Readings.map(r => {
                      const isSelected = selectedReading?.id === r.id;
                      const hasCurrentWarning = isOutOfRange(r.ir) || isOutOfRange(r.iy) || isOutOfRange(r.ib);

                      return (
                        <div
                          key={r.id}
                          onClick={() => setSelectedReading(r)}
                          className={`p-4 sm:p-5 rounded-2xl border transition-all cursor-pointer relative overflow-hidden ${
                            isSelected
                              ? 'bg-cyan-950/40 border-cyan-500 shadow-[0_0_25px_rgba(6,182,212,0.25)] ring-1 ring-cyan-500'
                              : hasCurrentWarning
                                ? 'bg-red-950/20 border-red-500/40 hover:border-red-500/70 hover:bg-red-950/30'
                                : 'bg-black/30 border-white/10 hover:border-white/30 hover:bg-white/[0.04]'
                          }`}
                        >
                          <div className={`absolute top-0 left-0 w-1.5 h-full ${
                            isSelected ? 'bg-cyan-400' : hasCurrentWarning ? 'bg-red-500' : 'bg-slate-600'
                          }`}></div>
                          
                          <div className="flex items-start justify-between mb-2">
                            <h4 className="text-sm font-bold text-white tracking-wide truncate pr-2">
                              {r.outgoingFeeder}
                            </h4>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {hasCurrentWarning && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-500/20 text-red-400 border border-red-500/30">
                                  ! Current
                                </span>
                              )}
                              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-white/10 text-slate-300">
                                {r.time}
                              </span>
                            </div>
                          </div>

                          {/* Clerk & Feeder Meter Number */}
                          <div className="flex items-center justify-between text-xs mb-3 gap-2 flex-wrap">
                            <div className="flex items-center gap-1.5 text-slate-400 truncate">
                              <span className="text-slate-500">Clerk:</span>
                              <span className="text-slate-200 font-medium truncate">{r.clerkName || 'TG2 Clerk'}</span>
                            </div>
                            <div className="shrink-0 flex items-center gap-1.5 font-mono text-[11px] bg-cyan-950/50 border border-cyan-500/30 text-cyan-300 px-2 py-0.5 rounded-md">
                              <span className="text-[10px] text-cyan-400/80 font-sans font-semibold uppercase">Meter:</span>
                              <span className="font-bold tracking-wider text-white">{r.meterNumber || 'N/A'}</span>
                              {r.meterMake && <span className="text-cyan-400/80 text-[10px] font-sans">({r.meterMake})</span>}
                            </div>
                          </div>

                          {/* Phase Voltages & Currents Preview */}
                          <div className="grid grid-cols-2 gap-2 text-xs bg-black/40 p-2.5 rounded-xl border border-white/5 mb-3 font-mono">
                            <div>
                              <span className="text-red-400 font-semibold">Vr:</span> <span className="text-white">{r.vr || '-'}V</span> | <span className="text-amber-300 font-semibold">Vy:</span> <span className="text-white">{r.vy || '-'}V</span>
                            </div>
                            <div>
                              <span className="text-blue-400 font-semibold">Vb:</span> <span className="text-white">{r.vb || '-'}V</span>
                            </div>
                            <div>
                              <span className="text-red-400 font-semibold">Ir:</span> <span className={getCurrentValueClass(r.ir)}>{r.ir ? `${r.ir}A` : '-'}</span> | <span className="text-amber-300 font-semibold">Iy:</span> <span className={getCurrentValueClass(r.iy)}>{r.iy ? `${r.iy}A` : '-'}</span>
                            </div>
                            <div>
                              <span className="text-blue-400 font-semibold">Ib:</span> <span className={getCurrentValueClass(r.ib)}>{r.ib ? `${r.ib}A` : '-'}</span>
                            </div>
                          </div>

                          {/* SIR / Remark Badge */}
                          {r.sir ? (
                            <div className="text-xs flex items-center gap-1.5 text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-lg border border-emerald-500/20">
                              <span className="text-slate-400 text-[10px] uppercase font-bold">TG2 SIR:</span>
                              <span className="truncate">{r.sir}</span>
                            </div>
                          ) : (
                            <div className="text-[11px] text-slate-500 italic">No TG2 remark entered</div>
                          )}

                          <div className="mt-3 pt-2 border-t border-white/5 flex justify-end">
                            <span className={`text-xs font-semibold ${isSelected ? 'text-cyan-400' : 'text-slate-400'}`}>
                              {isSelected ? '✓ Selected for Relay Action' : 'Click to Configure Relay →'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* 3. Relay Protection Entry Form (Decoupled: active whenever reading OR feeder is chosen) */}
            {(selectedReading || selectedOutgoingFeeder) && (
              <form onSubmit={handleRelaySubmit} className="bg-white/[0.02] border border-cyan-500/30 rounded-2xl sm:rounded-3xl p-4 sm:p-7 md:p-10 shadow-2xl space-y-6 sm:space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500 relative overflow-hidden">
                <div className="absolute -top-40 -right-40 w-96 h-96 rounded-full blur-3xl opacity-20 pointer-events-none bg-cyan-500"></div>

                <div className="border-b border-white/10 pb-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
                    <div>
                      <h3 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2">
                        <span className="w-3 h-3 rounded-full bg-cyan-400 shrink-0"></span>
                        Relay Protection Parameters
                      </h3>
                      <p className="text-xs text-slate-400 mt-1">
                        Configure Settings for <strong className="text-cyan-300">{selectedReading?.outgoingFeeder || selectedOutgoingFeeder}</strong>
                      </p>

                      {/* Prominent Meter Number Display */}
                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <div className="inline-flex items-center gap-2 text-xs bg-cyan-950/60 border border-cyan-500/40 text-cyan-300 px-3 py-1.5 rounded-xl font-mono shadow-[0_0_15px_rgba(6,182,212,0.15)]">
                          <span className="text-slate-400 text-[10px] font-sans uppercase font-bold tracking-wider">Meter:</span>
                          <span className="text-white font-bold text-sm tracking-wider">
                            {selectedReading?.meterNumber ||
                              masterData.find((m) => m.outgoingFeeder === selectedOutgoingFeeder)?.meterNumber ||
                              'Direct Configuration'}
                          </span>
                          {(selectedReading?.meterMake || masterData.find((m) => m.outgoingFeeder === selectedOutgoingFeeder)?.meterMake) && (
                            <span className="text-cyan-300 font-sans text-xs bg-cyan-500/20 px-1.5 py-0.5 rounded border border-cyan-500/30">
                              {selectedReading?.meterMake || masterData.find((m) => m.outgoingFeeder === selectedOutgoingFeeder)?.meterMake}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 text-xs bg-black/40 border border-white/10 px-3.5 sm:px-4 py-3 rounded-2xl font-mono">
                      {selectedReading ? (
                        <>
                          <div className="space-y-1">
                            <div className="text-[11px] text-slate-400">
                              <span className="text-slate-500">Voltages:</span> <span className="text-red-400 font-semibold">Vr:</span> <span className="text-white">{selectedReading.vr || '-'}V</span> | <span className="text-amber-300 font-semibold">Vy:</span> <span className="text-white">{selectedReading.vy || '-'}V</span> | <span className="text-blue-400 font-semibold">Vb:</span> <span className="text-white">{selectedReading.vb || '-'}V</span>
                            </div>
                            <div className="text-[11px] text-slate-400">
                              <span className="text-slate-500">Currents:</span> <span className="text-red-400 font-semibold">Ir:</span> <span className={getCurrentValueClass(selectedReading.ir)}>{selectedReading.ir ? `${selectedReading.ir}A` : '-'}</span> | <span className="text-amber-300 font-semibold">Iy:</span> <span className={getCurrentValueClass(selectedReading.iy)}>{selectedReading.iy ? `${selectedReading.iy}A` : '-'}</span> | <span className="text-blue-400 font-semibold">Ib:</span> <span className={getCurrentValueClass(selectedReading.ib)}>{selectedReading.ib ? `${selectedReading.ib}A` : '-'}</span>
                            </div>
                          </div>
                          <div className="border-t sm:border-t-0 sm:border-l border-white/10 pt-2 sm:pt-0 sm:pl-3 font-sans text-xs text-slate-300 space-y-0.5">
                            <div>Logged by <strong className="text-white">{selectedReading.clerkName}</strong> at {selectedReading.time}</div>
                            {selectedReading.sir && (
                              <div className="text-emerald-400 text-[11px] truncate max-w-[200px]">
                                SIR: &quot;{selectedReading.sir}&quot;
                              </div>
                            )}
                          </div>
                        </>
                      ) : (
                        <div className="text-xs text-slate-400 font-sans py-1">
                          No prior field V/I reading linked. Relay protection will be saved with V/I fields blank.
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Light Blue Styled Relay Parameters Grid (Matches user sheet layout) */}
                <div className="space-y-3 sm:space-y-4">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-cyan-300 flex items-center gap-2">
                    <span>⚡</span> Protection Setting Stages (Cyan Section)
                  </h4>

                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5 sm:gap-4">
                    {/* 1. CTR */}
                    <div className="space-y-1 sm:space-y-1.5 bg-[#b0e0e6]/10 p-3 sm:p-4 rounded-xl sm:rounded-2xl border border-[#b0e0e6]/30">
                      <label className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-[#9be3ec] block">
                        CTR
                      </label>
                      <input
                        type="text"
                        inputMode="text"
                        value={ctr}
                        onChange={(e) => setCtr(e.target.value)}
                        placeholder="e.g. 200/5"
                        required
                        className="w-full bg-black/60 border border-white/10 rounded-lg sm:rounded-xl px-3 py-2 sm:py-2.5 text-white font-mono text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
                      />
                      <span className="text-[10px] text-slate-400 block">CT Ratio</span>
                    </div>

                    {/* 2. I> */}
                    <div className="space-y-1 sm:space-y-1.5 bg-[#b0e0e6]/10 p-3 sm:p-4 rounded-xl sm:rounded-2xl border border-[#b0e0e6]/30">
                      <label className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-[#9be3ec] block">
                        I&gt;
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={iPickup}
                        onChange={(e) => setIPickup(e.target.value)}
                        placeholder="e.g. 1.2"
                        required
                        className="w-full bg-black/60 border border-white/10 rounded-lg sm:rounded-xl px-3 py-2 sm:py-2.5 text-white font-mono text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
                      />
                      <span className="text-[10px] text-slate-400 block">O/C Pickup</span>
                    </div>

                    {/* 3. t> */}
                    <div className="space-y-1 sm:space-y-1.5 bg-[#b0e0e6]/10 p-3 sm:p-4 rounded-xl sm:rounded-2xl border border-[#b0e0e6]/30">
                      <label className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-[#9be3ec] block">
                        t&gt;
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={tDelay}
                        onChange={(e) => setTDelay(e.target.value)}
                        placeholder="e.g. 0.2s"
                        required
                        className="w-full bg-black/60 border border-white/10 rounded-lg sm:rounded-xl px-3 py-2 sm:py-2.5 text-white font-mono text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
                      />
                      <span className="text-[10px] text-slate-400 block">O/C Time Delay</span>
                    </div>

                    {/* 4. I>> */}
                    <div className="space-y-1 sm:space-y-1.5 bg-[#b0e0e6]/10 p-3 sm:p-4 rounded-xl sm:rounded-2xl border border-[#b0e0e6]/30">
                      <label className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-[#9be3ec] block">
                        I&gt;&gt;
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={iHighset}
                        onChange={(e) => setIHighset(e.target.value)}
                        placeholder="e.g. 5.0"
                        className="w-full bg-black/60 border border-white/10 rounded-lg sm:rounded-xl px-3 py-2 sm:py-2.5 text-white font-mono text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
                      />
                      <span className="text-[10px] text-slate-400 block">O/C Highset</span>
                    </div>

                    {/* 5. t>> */}
                    <div className="space-y-1 sm:space-y-1.5 bg-[#b0e0e6]/10 p-3 sm:p-4 rounded-xl sm:rounded-2xl border border-[#b0e0e6]/30">
                      <label className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-[#9be3ec] block">
                        t&gt;&gt;
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={tHighset}
                        onChange={(e) => setTHighset(e.target.value)}
                        placeholder="e.g. 0.05s"
                        className="w-full bg-black/60 border border-white/10 rounded-lg sm:rounded-xl px-3 py-2 sm:py-2.5 text-white font-mono text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
                      />
                      <span className="text-[10px] text-slate-400 block">Highset Time</span>
                    </div>

                    {/* 6. Io> */}
                    <div className="space-y-1 sm:space-y-1.5 bg-[#b0e0e6]/10 p-3 sm:p-4 rounded-xl sm:rounded-2xl border border-[#b0e0e6]/30">
                      <label className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-[#9be3ec] block">
                        Io&gt;
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={ioPickup}
                        onChange={(e) => setIoPickup(e.target.value)}
                        placeholder="e.g. 0.2"
                        required
                        className="w-full bg-black/60 border border-white/10 rounded-lg sm:rounded-xl px-3 py-2 sm:py-2.5 text-white font-mono text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
                      />
                      <span className="text-[10px] text-slate-400 block">E/F Pickup</span>
                    </div>

                    {/* 7. to> */}
                    <div className="space-y-1 sm:space-y-1.5 bg-[#b0e0e6]/10 p-3 sm:p-4 rounded-xl sm:rounded-2xl border border-[#b0e0e6]/30">
                      <label className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-[#9be3ec] block">
                        to&gt;
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={toDelay}
                        onChange={(e) => setToDelay(e.target.value)}
                        placeholder="e.g. 0.2s"
                        required
                        className="w-full bg-black/60 border border-white/10 rounded-lg sm:rounded-xl px-3 py-2 sm:py-2.5 text-white font-mono text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
                      />
                      <span className="text-[10px] text-slate-400 block">E/F Time Delay</span>
                    </div>

                    {/* 8. Io>> */}
                    <div className="space-y-1 sm:space-y-1.5 bg-[#b0e0e6]/10 p-3 sm:p-4 rounded-xl sm:rounded-2xl border border-[#b0e0e6]/30">
                      <label className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-[#9be3ec] block">
                        Io&gt;&gt;
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={ioHighset}
                        onChange={(e) => setIoHighset(e.target.value)}
                        placeholder="e.g. 2.0"
                        className="w-full bg-black/60 border border-white/10 rounded-lg sm:rounded-xl px-3 py-2 sm:py-2.5 text-white font-mono text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
                      />
                      <span className="text-[10px] text-slate-400 block">E/F Highset</span>
                    </div>

                    {/* 9. to>> */}
                    <div className="space-y-1 sm:space-y-1.5 bg-[#b0e0e6]/10 p-3 sm:p-4 rounded-xl sm:rounded-2xl border border-[#b0e0e6]/30">
                      <label className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-[#9be3ec] block">
                        to&gt;&gt;
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={toHighset}
                        onChange={(e) => setToHighset(e.target.value)}
                        placeholder="e.g. 0.05s"
                        className="w-full bg-black/60 border border-white/10 rounded-lg sm:rounded-xl px-3 py-2 sm:py-2.5 text-white font-mono text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
                      />
                      <span className="text-[10px] text-slate-400 block">E/F Highset Time</span>
                    </div>
                  </div>
                </div>

                {/* Remarks & Admin SIR */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 pt-2">
                  {/* RELAY REMARK */}
                  <div className="space-y-2 bg-black/20 p-4 sm:p-5 rounded-2xl border border-white/10">
                    <label className="text-xs font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-cyan-400"></span>
                      RELAY REMARK
                    </label>
                    <textarea
                      rows={3}
                      value={relayRemark}
                      onChange={(e) => setRelayRemark(e.target.value)}
                      placeholder="Enter relay status, calibration notes, or trip testing remarks..."
                      className="w-full bg-black/50 border border-white/10 rounded-xl p-3 text-white text-base sm:text-sm outline-none focus:ring-2 focus:ring-cyan-500/40"
                    />
                  </div>

                  {/* ADMIN SIR */}
                  <div className="space-y-2 bg-black/20 p-4 sm:p-5 rounded-2xl border border-white/10">
                    <label className="text-xs font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                      ADMIN SIR (Special Inspection Remark)
                    </label>
                    <textarea
                      rows={3}
                      value={adminSir}
                      onChange={(e) => setAdminSir(e.target.value)}
                      placeholder="Enter administrator observation, inspection report, or instructions..."
                      className="w-full bg-black/50 border border-white/10 rounded-xl p-3 text-white text-base sm:text-sm outline-none focus:ring-2 focus:ring-emerald-500/40"
                    />
                  </div>
                </div>

                <div className="pt-4 border-t border-white/10 flex justify-end">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full sm:w-auto bg-gradient-to-r from-cyan-600 via-blue-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white font-semibold px-6 sm:px-8 py-3.5 sm:py-4 rounded-xl transition-all shadow-[0_0_25px_rgba(6,182,212,0.4)] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 text-sm sm:text-base"
                  >
                    {isSubmitting ? (
                      <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                    ) : (
                      <>
                        <span>Sync Relay Protection to Google Sheets</span>
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* TAB 2: MASTER DATA CONFIGURATION */}
        {activeTab === 'master' && (
          <div className="bg-white/[0.02] border border-white/10 rounded-2xl sm:rounded-3xl p-4 sm:p-7 md:p-10 shadow-xl max-w-4xl mx-auto animate-in fade-in duration-300">
            <div className="mb-6 sm:mb-8 border-b border-white/10 pb-4">
              <h2 className="text-xl font-bold text-white">Add Feeder to Master Data</h2>
              <p className="text-xs text-slate-400 mt-1">
                Configure a new Substation, Incoming Feeder, or Outgoing Feeder in the master database.
              </p>
            </div>

            <form onSubmit={handleMasterSubmit} className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
                <InputField label="Division Name" id="division" placeholder="e.g. EDD 2" required />
                <InputField label="Sub-Division Name" id="sub_division" placeholder="e.g. EDSD 2" required />
                <InputField label="Substation Name" id="substation" placeholder="e.g. FARIDPUR RURAL_341922" required />
                <InputField label="Incoming Feeder" id="incoming_feeder" placeholder="e.g. INC-1" required />
                <InputField label="Power Transformer" id="power_transformer" placeholder="e.g. T-1" />
                <InputField label="Capacity" id="capacity" placeholder="e.g. 5 MVA" />
                <InputField label="Outgoing Feeder" id="outgoing_feeder" placeholder="e.g. WARD BANK-1_..." />
                <InputField label="Feeder Nature" id="feeder_nature" placeholder="e.g. OTHER, AGRICULTURE" />
                <InputField label="Meter Number" id="meter_number" placeholder="e.g. HP6000217" />
                <InputField label="Meter Make" id="meter_make" placeholder="e.g. HPL, SECURE, KIMBAL" />
              </div>

              <div className="pt-4 border-t border-white/10 flex justify-end">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full sm:w-auto bg-blue-600 hover:bg-blue-500 text-white font-semibold px-8 py-3.5 sm:py-4 rounded-xl transition-all shadow-[0_0_20px_rgba(59,130,246,0.3)] disabled:opacity-50 text-sm sm:text-base flex items-center justify-center"
                >
                  Save to Master Data
                </button>
              </div>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}

function InputField({
  label,
  id,
  type = 'text',
  placeholder,
  required = false,
  inputMode,
}: {
  label: string;
  id: string;
  type?: string;
  placeholder?: string;
  required?: boolean;
  inputMode?: 'none' | 'text' | 'decimal' | 'numeric' | 'tel' | 'search' | 'email' | 'url';
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-xs font-semibold uppercase tracking-wider text-slate-300 block">
        {label}
      </label>
      <input
        type={type}
        id={id}
        name={id}
        required={required}
        inputMode={inputMode}
        placeholder={placeholder}
        className="w-full bg-black/50 border border-white/10 rounded-xl px-3.5 sm:px-4 py-3 sm:py-2.5 text-white text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50"
      />
    </div>
  );
}
