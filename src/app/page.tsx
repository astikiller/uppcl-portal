"use client";

import React, { useState, useEffect } from 'react';
import Link from 'next/link';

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

export default function Home() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<'admin' | 'clerk'>('clerk');
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [fullName, setFullName] = useState('');
  const [showCredentialsHint, setShowCredentialsHint] = useState(false);
  
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  
  const [feeders, setFeeders] = useState<MasterDataRow[]>([]);
  const [isLoadingFeeders, setIsLoadingFeeders] = useState(false);

  // Cascading Selection State
  const [selectedDivision, setSelectedDivision] = useState('');
  const [selectedSubDivision, setSelectedSubDivision] = useState('');
  const [selectedSubstation, setSelectedSubstation] = useState('');
  const [selectedIncomingFeeder, setSelectedIncomingFeeder] = useState('');
  const [selectedFeederId, setSelectedFeederId] = useState<number | null>(null);

  // Restore login session from localStorage
  useEffect(() => {
    try {
      const savedUser = localStorage.getItem('uppcl_user');
      const savedRole = localStorage.getItem('uppcl_role') as 'admin' | 'clerk' | null;
      const savedName = localStorage.getItem('uppcl_name');
      if (savedUser && savedRole) {
        setUsername(savedUser);
        setRole(savedRole);
        if (savedName) setFullName(savedName);
        setIsLoggedIn(true);
      }
    } catch (e) {}
  }, []);

  // Fetch feeders when clerk logs in
  useEffect(() => {
    if (isLoggedIn && role === 'clerk') {
      setIsLoadingFeeders(true);
      fetch('/api/master')
        .then(res => res.json())
        .then(data => {
          if (data.success) {
            setFeeders(data.data);
          } else {
            console.error(data.error);
            alert("Could not load Master Data. Ensure you created the 'Master_Data' tab in Google Sheets.");
          }
        })
        .catch(err => console.error(err))
        .finally(() => setIsLoadingFeeders(false));
    }
  }, [isLoggedIn, role]);

  // Unique Divisions
  const divisions = React.useMemo(() => {
    return Array.from(new Set(feeders.map(f => f.division).filter(Boolean)));
  }, [feeders]);

  // Auto-select division if only 1 exists
  useEffect(() => {
    if (divisions.length === 1 && !selectedDivision) {
      setSelectedDivision(divisions[0]);
    }
  }, [divisions, selectedDivision]);

  // Sub-Divisions filtered by selected Division
  const subDivisions = React.useMemo(() => {
    if (!selectedDivision) return [];
    return Array.from(new Set(
      feeders
        .filter(f => f.division === selectedDivision)
        .map(f => f.subDivision)
        .filter(Boolean)
    ));
  }, [feeders, selectedDivision]);

  // Substations filtered by Division and Sub-Division
  const substations = React.useMemo(() => {
    if (!selectedDivision || !selectedSubDivision) return [];
    return Array.from(new Set(
      feeders
        .filter(f => f.division === selectedDivision && f.subDivision === selectedSubDivision)
        .map(f => f.substation)
        .filter(Boolean)
    ));
  }, [feeders, selectedDivision, selectedSubDivision]);

  // Incoming Feeders filtered by Substation
  const incomingFeeders = React.useMemo(() => {
    if (!selectedDivision || !selectedSubDivision || !selectedSubstation) return [];
    return Array.from(new Set(
      feeders
        .filter(f => f.division === selectedDivision && f.subDivision === selectedSubDivision && f.substation === selectedSubstation)
        .map(f => f.incomingFeeder)
        .filter(Boolean)
    ));
  }, [feeders, selectedDivision, selectedSubDivision, selectedSubstation]);

  // Matching Feeders (outgoing or main incomer)
  const availableFeeders = React.useMemo(() => {
    if (!selectedDivision || !selectedSubDivision || !selectedSubstation || !selectedIncomingFeeder) return [];
    return feeders.filter(f => 
      f.division === selectedDivision && 
      f.subDivision === selectedSubDivision && 
      f.substation === selectedSubstation && 
      f.incomingFeeder === selectedIncomingFeeder
    );
  }, [feeders, selectedDivision, selectedSubDivision, selectedSubstation, selectedIncomingFeeder]);

  // Currently selected feeder object
  const currentFeeder = React.useMemo(() => {
    if (selectedFeederId === null) return null;
    return feeders.find(f => f.id === selectedFeederId) || null;
  }, [feeders, selectedFeederId]);

  // Reset cascade handlers
  const handleDivisionChange = (div: string) => {
    setSelectedDivision(div);
    setSelectedSubDivision('');
    setSelectedSubstation('');
    setSelectedIncomingFeeder('');
    setSelectedFeederId(null);
  };

  const handleSubDivisionChange = (subDiv: string) => {
    setSelectedSubDivision(subDiv);
    setSelectedSubstation('');
    setSelectedIncomingFeeder('');
    setSelectedFeederId(null);
  };

  const handleSubstationChange = (sub: string) => {
    setSelectedSubstation(sub);
    setSelectedIncomingFeeder('');
    setSelectedFeederId(null);
  };

  const handleIncomingFeederChange = (inc: string) => {
    setSelectedIncomingFeeder(inc);
    setSelectedFeederId(null);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      setLoginError('Please enter both username and password.');
      return;
    }

    setIsLoggingIn(true);
    setLoginError('');

    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim(),
          password: password.trim(),
          role: role || undefined,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Authentication failed');
      }

      const user = data.user;
      setIsLoggedIn(true);
      setRole(user.role);
      setUsername(user.username);
      setFullName(user.fullName || user.username);
      setPassword('');

      try {
        localStorage.setItem('uppcl_user', user.username);
        localStorage.setItem('uppcl_role', user.role);
        localStorage.setItem('uppcl_name', user.fullName || user.username);
      } catch (e) {}

    } catch (err: any) {
      setLoginError(err.message || 'Invalid credentials');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = () => {
    setIsLoggedIn(false);
    setUsername('');
    setPassword('');
    setFullName('');
    setLoginError('');
    setSelectedDivision('');
    setSelectedSubDivision('');
    setSelectedSubstation('');
    setSelectedIncomingFeeder('');
    setSelectedFeederId(null);
    try {
      localStorage.removeItem('uppcl_user');
      localStorage.removeItem('uppcl_role');
      localStorage.removeItem('uppcl_name');
    } catch (e) {}
  };

  const handleQuickFill = (u: string, p: string, r: 'admin' | 'clerk') => {
    setUsername(u);
    setPassword(p);
    setRole(r);
    setLoginError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    
    const target = e.target as HTMLFormElement;
    const formData = new FormData(target);
    const data = Object.fromEntries(formData.entries());
    
    // Add context to the payload
    data.role = role || '';
    data.username = username;

    if (role === 'clerk') {
      if (selectedFeederId === null) {
        alert("Please complete the hierarchy selection and select a target feeder.");
        setIsSubmitting(false);
        return;
      }
      data.target_feeder = String(selectedFeederId);
      data.division = selectedDivision;
      data.sub_division = selectedSubDivision;
      data.substation = selectedSubstation;
      data.incoming_feeder = selectedIncomingFeeder;
      data.outgoing_feeder = currentFeeder?.outgoingFeeder || '';
    }

    try {
      const endpoint = role === 'admin' ? '/api/master' : '/api/sync';
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Failed to sync data');
      }
      
      setSuccess(true);
      if (role === 'admin') {
        target.reset();
      } else {
        // Reset voltage, current, and SIR remark input fields to speed up next reading entry
        const inputsToReset = target.querySelectorAll<HTMLInputElement>('input[type="number"], input[name="sir"]');
        inputsToReset.forEach(input => { input.value = ''; });
      }
      
      setTimeout(() => setSuccess(false), 4000);
    } catch (error: any) {
      console.error(error);
      alert(`Error saving data to Google Sheets: ${error.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 font-sans selection:bg-blue-500/30">
      {/* Premium Header */}
      {/* Premium Responsive Header */}
      <header className="border-b border-white/10 bg-black/40 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-3.5 sm:px-6 py-2.5 sm:py-4 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center space-x-2.5 sm:space-x-3">
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-[0_0_15px_rgba(59,130,246,0.5)] shrink-0">
              <svg className="w-4 h-4 sm:w-6 sm:h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
            </div>
            <div>
              <h1 className="text-base sm:text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-indigo-300 leading-tight">
                UPPCL Portal
              </h1>
              <p className="text-[10px] sm:text-xs text-slate-400 leading-none">Data Entry System</p>
            </div>
          </div>
          
          {isLoggedIn && (
            <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
              {role === 'admin' && (
                <Link
                  href="/admin"
                  className="text-xs px-2.5 sm:px-3 py-1.5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 text-white font-medium shadow-[0_0_15px_rgba(6,182,212,0.3)] hover:from-cyan-500 hover:to-blue-500 transition-all flex items-center gap-1.5"
                >
                  <span>🛡️</span>
                  <span className="hidden sm:inline">Relay Protection Portal</span>
                  <span className="sm:hidden text-[11px]">Relay</span>
                  <span>→</span>
                </Link>
              )}
              <div className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-xs sm:text-sm flex items-center space-x-2 max-w-[130px] sm:max-w-none">
                <div className={`w-2 h-2 rounded-full shrink-0 ${role === 'admin' ? 'bg-cyan-400' : 'bg-emerald-400'}`}></div>
                <span className="capitalize truncate text-slate-200">{username}</span>
              </div>
              <button 
                onClick={handleLogout}
                className="text-xs sm:text-sm text-slate-400 hover:text-white px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 transition-colors"
              >
                Logout
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-10">
        {/* LOGIN STATE */}
        {/* LOGIN STATE */}
        {!isLoggedIn && (
          <div className="flex flex-col items-center justify-center py-4 sm:py-6 animate-in fade-in slide-in-from-bottom-4 duration-700">
            <div className="bg-white/[0.03] border border-white/10 rounded-2xl sm:rounded-3xl p-5 sm:p-8 md:p-10 shadow-2xl relative overflow-hidden w-full max-w-lg backdrop-blur-xl">
              {/* Dynamic Role Glow */}
              <div className={`absolute -top-32 -right-32 w-80 h-80 rounded-full blur-3xl opacity-25 pointer-events-none transition-all duration-500 ${role === 'admin' ? 'bg-cyan-500' : 'bg-emerald-500'}`}></div>
              <div className={`absolute -bottom-32 -left-32 w-80 h-80 rounded-full blur-3xl opacity-20 pointer-events-none transition-all duration-500 ${role === 'admin' ? 'bg-blue-600' : 'bg-teal-500'}`}></div>

              {/* Portal Header */}
              <div className="relative z-10 mb-5 sm:mb-6">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></span>
                    <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">UPPCL Authentication</span>
                  </div>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-cyan-300">
                    Sheets DB
                  </span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                  {role === 'admin' ? 'Administrator Login' : 'TG2 Clerk Login'}
                </h2>
                <p className="text-slate-400 text-xs mt-1">
                  {role === 'admin'
                    ? 'Enter administrator credentials to access Relay Protection & Master Data.'
                    : 'Enter TG2 clerk credentials to log daily feeder voltage & current entries.'}
                </p>
              </div>

              {/* Portal Switcher Tabs */}
              <div className="relative z-10 mb-5 sm:mb-6">
                <label className="text-[11px] font-semibold text-slate-400 block mb-2 uppercase tracking-wider">
                  Select Access Portal
                </label>
                <div className="grid grid-cols-2 gap-2 sm:gap-3 p-1 bg-black/40 border border-white/10 rounded-2xl">
                  <button
                    type="button"
                    onClick={() => { setRole('clerk'); setLoginError(''); }}
                    className={`py-2.5 sm:py-3 px-3 sm:px-4 rounded-xl text-xs font-semibold transition-all flex flex-col items-center gap-1 ${
                      role !== 'admin'
                        ? 'bg-gradient-to-r from-emerald-600/30 to-teal-600/30 border border-emerald-500/50 text-white shadow-[0_0_15px_rgba(16,185,129,0.25)]'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-bold">
                      <span className="text-emerald-400 text-sm">⚡</span>
                      <span>TG2 Clerk</span>
                    </div>
                    <span className="text-[10px] text-slate-400 font-normal">Daily Readings Log</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => { setRole('admin'); setLoginError(''); }}
                    className={`py-2.5 sm:py-3 px-3 sm:px-4 rounded-xl text-xs font-semibold transition-all flex flex-col items-center gap-1 ${
                      role === 'admin'
                        ? 'bg-gradient-to-r from-cyan-600/30 to-blue-600/30 border border-cyan-500/50 text-white shadow-[0_0_15px_rgba(6,182,212,0.25)]'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-bold">
                      <span className="text-cyan-400 text-sm">🛡️</span>
                      <span>Administrator</span>
                    </div>
                    <span className="text-[10px] text-slate-400 font-normal">Relay & Master Data</span>
                  </button>
                </div>
              </div>

              {/* Error Message Alert */}
              {loginError && (
                <div className="relative z-10 mb-5 p-3.5 sm:p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-start gap-3 animate-in fade-in zoom-in-95 duration-200">
                  <svg className="w-5 h-5 text-red-400 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                  <div className="flex-1">
                    <p className="font-semibold text-red-200">Authentication Failed</p>
                    <p className="mt-0.5 text-red-300/90">{loginError}</p>
                  </div>
                </div>
              )}

              {/* Login Form */}
              <form onSubmit={handleLogin} className="space-y-4 relative z-10">
                {/* Username Input */}
                <div className="space-y-1.5">
                  <label htmlFor="login-username" className="text-xs font-semibold uppercase tracking-wider text-slate-300 block">
                    Username
                  </label>
                  <div className="relative">
                    <input
                      id="login-username"
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      required
                      autoComplete="username"
                      placeholder={role === 'admin' ? "e.g. admin" : "e.g. Astikiller"}
                      className="w-full bg-black/50 border border-white/10 rounded-xl px-3.5 sm:px-4 py-3 sm:py-3.5 text-white text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50 transition-all pl-10"
                    />
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                      </svg>
                    </div>
                  </div>
                </div>

                {/* Password Input with Toggle */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="login-password" className="text-xs font-semibold uppercase tracking-wider text-slate-300 block">
                      Password
                    </label>
                    <span className="text-[10px] text-slate-500 font-mono">Saved in Sheets</span>
                  </div>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      autoComplete="current-password"
                      placeholder="Enter account password"
                      className="w-full bg-black/50 border border-white/10 rounded-xl px-3.5 sm:px-4 py-3 sm:py-3.5 text-white text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50 transition-all pl-10 pr-12 font-mono"
                    />
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                      </svg>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute inset-y-0 right-0 pr-3.5 pl-3 flex items-center text-slate-400 hover:text-slate-200 transition-colors"
                      title={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? (
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
                        </svg>
                      ) : (
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                        </svg>
                      )}
                    </button>
                  </div>
                </div>

                {/* Sign In Button */}
                <button
                  type="submit"
                  disabled={isLoggingIn || !username.trim() || !password.trim()}
                  className={`w-full mt-2 text-white font-semibold py-3.5 rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg flex items-center justify-center gap-2 text-sm sm:text-base ${
                    role === 'admin'
                      ? 'bg-gradient-to-r from-cyan-600 via-blue-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 shadow-[0_0_20px_rgba(6,182,212,0.3)]'
                      : 'bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-500 hover:from-emerald-500 hover:to-teal-500 shadow-[0_0_20px_rgba(16,185,129,0.3)]'
                  }`}
                >
                  {isLoggingIn ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                      <span>Verifying with Google Sheets...</span>
                    </>
                  ) : (
                    <>
                      <span>Sign In to {role === 'admin' ? 'Administrator' : 'TG2 Clerk'}</span>
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" />
                      </svg>
                    </>
                  )}
                </button>
              </form>

              {/* Quick Fill / Sheet Accounts Reference Drawer */}
              <div className="relative z-10 mt-6 pt-5 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setShowCredentialsHint(!showCredentialsHint)}
                  className="w-full flex items-center justify-between text-xs text-slate-400 hover:text-slate-200 transition-colors"
                >
                  <span className="flex items-center gap-1.5 font-medium">
                    <span>🔑</span>
                    <span>Configured Accounts in &quot;Users&quot; Sheet</span>
                  </span>
                  <span className="font-mono text-[10px] text-cyan-400">
                    {showCredentialsHint ? 'Hide ▲' : 'Quick Fill ▼'}
                  </span>
                </button>

                {showCredentialsHint && (
                  <div className="mt-3 p-3 rounded-2xl bg-black/50 border border-white/10 space-y-2 animate-in fade-in duration-200 text-xs">
                    <p className="text-[11px] text-slate-400">
                      Click an account below to pre-fill credentials verified against your spreadsheet:
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleQuickFill('Astikiller', 'clerk123', 'clerk')}
                        className="p-2.5 rounded-xl bg-white/5 hover:bg-emerald-500/10 border border-white/10 hover:border-emerald-500/30 text-left transition-all group"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-white group-hover:text-emerald-400">Astikiller</span>
                          <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-400">Clerk</span>
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono mt-0.5">Password: clerk123</div>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleQuickFill('admin', 'admin123', 'admin')}
                        className="p-2.5 rounded-xl bg-white/5 hover:bg-cyan-500/10 border border-white/10 hover:border-cyan-500/30 text-left transition-all group"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-white group-hover:text-cyan-400">admin</span>
                          <span className="text-[10px] px-1.5 py-0.2 rounded bg-cyan-500/20 text-cyan-400">Admin</span>
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono mt-0.5">Password: admin123</div>
                      </button>
                    </div>
                    <p className="text-[10px] text-slate-500 italic pt-1">
                      💡 Tip: You can manage, add, or change passwords anytime in the <strong>Users</strong> sheet tab.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* DATA ENTRY STATE */}
        {isLoggedIn && (
          <div className="max-w-4xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="bg-white/[0.02] border border-white/10 rounded-2xl sm:rounded-3xl p-4 sm:p-7 md:p-10 shadow-2xl relative overflow-hidden">
              <div className={`absolute -top-40 -right-40 w-96 h-96 rounded-full blur-3xl opacity-20 pointer-events-none ${role === 'admin' ? 'bg-blue-500' : 'bg-emerald-500'}`}></div>

              <div className="mb-6 sm:mb-8">
                <h2 className="text-xl sm:text-2xl font-semibold text-white mb-1.5">
                  {role === 'admin' ? 'Master Data Configuration' : 'Daily Readings Entry'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-400">
                  {role === 'admin' 
                    ? 'Submit a new Substation/Feeder configuration.'
                    : 'Select a Feeder and enter phase readings. Master data will be attached automatically.'}
                </p>
              </div>

              {success && (
                <div className="mb-6 sm:mb-8 p-3.5 sm:p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-start space-x-3 text-emerald-400 animate-in fade-in zoom-in-95 duration-300">
                  <svg className="w-5 h-5 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <div>
                    <p className="font-medium text-sm sm:text-base">
                      {role === 'admin' ? 'Master Data Saved Successfully' : 'Daily Reading Synced Successfully'}
                    </p>
                    <p className="text-xs sm:text-sm opacity-80 mt-0.5">
                      {role === 'admin'
                        ? 'New feeder configuration has been appended to the Master_Data sheet in Google Sheets.'
                        : 'The record has been saved to today\'s date sheet in Google Sheets.'}
                    </p>
                  </div>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-6 sm:space-y-8 relative z-10">
                
                {/* Admin Fields */}
                {role === 'admin' && (
                  <div className="space-y-6">
                    <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-cyan-950/40 via-blue-950/30 to-black/40 border border-cyan-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4">
                      <div>
                        <h3 className="text-white font-semibold text-sm sm:text-base flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-pulse"></span>
                          Relay Protection Entry Module
                        </h3>
                        <p className="text-xs text-slate-400 mt-1">
                          Inspect TG2 entries by Date, Substation &amp; Feeder to configure CTR, Overcurrent, Earth Fault &amp; Remarks.
                        </p>
                      </div>
                      <Link
                        href="/admin"
                        className="w-full sm:w-auto text-center px-4 sm:px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white text-xs font-semibold shadow-[0_0_20px_rgba(6,182,212,0.4)] transition-all whitespace-nowrap flex items-center justify-center gap-2"
                      >
                        <span>Open Relay Protection</span>
                        <span>→</span>
                      </Link>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                      <InputField label="Division Name" id="division" placeholder="e.g. EDD 2" />
                      <InputField label="Sub-Division Name" id="sub_division" placeholder="e.g. EDSD 2" />
                      <InputField label="Substation Name" id="substation" placeholder="e.g. FARIDPUR RURAL_341922" />
                      <InputField label="Incoming Feeder" id="incoming_feeder" placeholder="e.g. INC-1" />
                      <InputField label="Power Transformer" id="power_transformer" placeholder="e.g. T-1" />
                      <InputField label="Capacity" id="capacity" placeholder="e.g. 5 MVA" />
                      <InputField label="Outgoing Feeder" id="outgoing_feeder" placeholder="e.g. WARD BANK-1..." />
                      <InputField label="Feeder Nature" id="feeder_nature" placeholder="e.g. OTHER, AGRICULTURE" />
                      <InputField label="Meter Number" id="meter_number" placeholder="e.g. HP6000217" />
                      <InputField label="Meter Make" id="meter_make" placeholder="e.g. HPL, SECURE, KIMBAL" />
                    </div>
                  </div>
                )}

                {/* Clerk Fields */}
                {role === 'clerk' && (
                  <>
                    {/* Cascading Feeder Selection */}
                    <div className="bg-black/30 border border-white/10 rounded-2xl p-4 sm:p-6 space-y-4 sm:space-y-6 mb-6 sm:mb-8 backdrop-blur-sm">
                      <div className="flex items-center justify-between border-b border-white/10 pb-3 sm:pb-4 gap-2">
                        <div>
                          <h3 className="text-sm sm:text-base font-semibold text-white flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></span>
                            Feeder Selection Hierarchy
                          </h3>
                          <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5">
                            Select Division → Sub-Division → Sub-Station → Incoming → Outgoing
                          </p>
                        </div>
                        {selectedDivision && (
                          <button
                            type="button"
                            onClick={() => handleDivisionChange('')}
                            className="text-xs text-slate-400 hover:text-red-400 transition-colors px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/10 shrink-0"
                          >
                            Reset
                          </button>
                        )}
                      </div>

                      {isLoadingFeeders ? (
                        <div className="py-8 text-sm text-emerald-400 animate-pulse flex items-center justify-center gap-3">
                          <div className="w-5 h-5 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin"></div>
                          Loading Feeder Hierarchy from Google Sheets...
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
                          {/* 1. DIVISION NAME */}
                          <div className="space-y-1.5">
                            <label className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                              <span className="w-4 h-4 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-[10px]">1</span>
                              DIVISION NAME
                            </label>
                            <select
                              value={selectedDivision}
                              onChange={(e) => handleDivisionChange(e.target.value)}
                              required
                              className="w-full bg-black/60 border border-white/10 rounded-xl px-3.5 sm:px-4 py-3 sm:py-3.5 text-base sm:text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all cursor-pointer"
                            >
                              <option value="">-- Select Division --</option>
                              {divisions.map((d) => (
                                <option key={d} value={d}>
                                  {d}
                                </option>
                              ))}
                            </select>
                          </div>

                          {/* 2. SUB-DIVISION NAME */}
                          {selectedDivision && (
                            <div className="space-y-1.5 animate-in fade-in slide-in-from-top-2 duration-300">
                              <label className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                                <span className="w-4 h-4 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-[10px]">2</span>
                                SUB-DIVISION NAME
                              </label>
                              <select
                                value={selectedSubDivision}
                                onChange={(e) => handleSubDivisionChange(e.target.value)}
                                required
                                className="w-full bg-black/60 border border-white/10 rounded-xl px-3.5 sm:px-4 py-3 sm:py-3.5 text-base sm:text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all cursor-pointer"
                              >
                                <option value="">-- Select Sub-Division --</option>
                                {subDivisions.map((s) => (
                                  <option key={s} value={s}>
                                    {s}
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}

                          {/* 3. SUB-STATION NAME */}
                          {selectedSubDivision && (
                            <div className="space-y-1.5 animate-in fade-in slide-in-from-top-2 duration-300">
                              <label className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                                <span className="w-4 h-4 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-[10px]">3</span>
                                SUB-STATION NAME
                              </label>
                              <select
                                value={selectedSubstation}
                                onChange={(e) => handleSubstationChange(e.target.value)}
                                required
                                className="w-full bg-black/60 border border-white/10 rounded-xl px-3.5 sm:px-4 py-3 sm:py-3.5 text-base sm:text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all cursor-pointer"
                              >
                                <option value="">-- Select Sub-Station --</option>
                                {substations.map((s) => (
                                  <option key={s} value={s}>
                                    {s}
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}

                          {/* 4. INCOMING FEEDER */}
                          {selectedSubstation && (
                            <div className="space-y-1.5 animate-in fade-in slide-in-from-top-2 duration-300">
                              <label className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                                <span className="w-4 h-4 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-[10px]">4</span>
                                Incoming Feeder
                              </label>
                              <select
                                value={selectedIncomingFeeder}
                                onChange={(e) => handleIncomingFeederChange(e.target.value)}
                                required
                                className="w-full bg-black/60 border border-white/10 rounded-xl px-3.5 sm:px-4 py-3 sm:py-3.5 text-base sm:text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all cursor-pointer"
                              >
                                <option value="">-- Select Incoming Feeder --</option>
                                {incomingFeeders.map((i) => (
                                  <option key={i} value={i}>
                                    {i}
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}

                          {/* 5. OUTGOING FEEDER */}
                          {selectedIncomingFeeder && (
                            <div className="space-y-1.5 md:col-span-2 animate-in fade-in slide-in-from-top-2 duration-300">
                              <label className="text-xs font-semibold uppercase tracking-wider text-emerald-300 flex items-center gap-2">
                                <span className="w-4 h-4 rounded-full bg-emerald-500/30 text-emerald-300 flex items-center justify-center text-[10px]">5</span>
                                Outgoing Feeder
                              </label>
                              <select
                                value={selectedFeederId ?? ''}
                                onChange={(e) => setSelectedFeederId(e.target.value ? Number(e.target.value) : null)}
                                required
                                className="w-full bg-black/60 border border-emerald-500/40 rounded-xl px-3.5 sm:px-4 py-3 sm:py-3.5 text-base sm:text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all cursor-pointer shadow-[0_0_15px_rgba(16,185,129,0.15)]"
                              >
                                <option value="">-- Select Outgoing Feeder --</option>
                                {availableFeeders.map((f) => (
                                  <option key={f.id} value={f.id}>
                                    {f.outgoingFeeder 
                                      ? `${f.outgoingFeeder}${f.feederNature ? ` (${f.feederNature})` : ''}` 
                                      : `Main Incomer (${f.incomingFeeder}) - Meter: ${f.meterNumber || 'N/A'}`
                                    }
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Selected Feeder Badge Info Card */}
                      {currentFeeder && (
                        <div className="p-3.5 sm:p-4 rounded-xl bg-gradient-to-r from-emerald-950/40 via-black/40 to-emerald-950/20 border border-emerald-500/30 text-xs text-slate-300 flex flex-col sm:flex-row flex-wrap gap-2 sm:gap-x-6 sm:gap-y-2 sm:items-center animate-in fade-in zoom-in-95 duration-300">
                          <div className="flex items-center gap-2 text-white font-medium">
                            <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0"></span>
                            <span className="truncate">{currentFeeder.outgoingFeeder || `Main Incomer (${currentFeeder.incomingFeeder})`}</span>
                          </div>
                          <div>
                            <span className="text-slate-500">Substation:</span> <span className="text-slate-300 font-medium">{currentFeeder.substation}</span>
                          </div>
                          {currentFeeder.meterNumber && (
                            <div>
                              <span className="text-slate-500">Meter No:</span> <span className="text-emerald-400 font-mono font-medium">{currentFeeder.meterNumber}</span>
                            </div>
                          )}
                          {currentFeeder.meterMake && (
                            <div>
                              <span className="text-slate-500">Make:</span> <span className="text-slate-300 font-medium">{currentFeeder.meterMake}</span>
                            </div>
                          )}
                          {currentFeeder.feederNature && (
                            <div>
                              <span className="text-slate-500">Nature:</span> <span className="text-amber-400/90 font-medium">{currentFeeder.feederNature}</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                      {/* Voltages */}
                      <div className="space-y-4 sm:space-y-5 bg-black/20 p-4 sm:p-6 rounded-2xl border border-white/5 relative overflow-hidden">
                        <div className="absolute top-0 left-0 w-1 h-full bg-red-500/50"></div>
                        <h3 className="text-xs sm:text-sm font-semibold text-slate-300 uppercase tracking-widest flex items-center gap-2">
                          Phase Voltage (V)
                        </h3>
                        <InputField label="Vr (Red Phase)" id="vr" type="number" step="0.01" inputMode="decimal" placeholder="Volts" icon="V" highlight="red" />
                        <InputField label="Vy (Yellow Phase)" id="vy" type="number" step="0.01" inputMode="decimal" placeholder="Volts" icon="V" highlight="yellow" />
                        <InputField label="Vb (Blue Phase)" id="vb" type="number" step="0.01" inputMode="decimal" placeholder="Volts" icon="V" highlight="blue" />
                      </div>
                      
                      {/* Currents */}
                      <div className="space-y-4 sm:space-y-5 bg-black/20 p-4 sm:p-6 rounded-2xl border border-white/5 relative overflow-hidden">
                        <div className="absolute top-0 left-0 w-1 h-full bg-blue-500/50"></div>
                        <h3 className="text-xs sm:text-sm font-semibold text-slate-300 uppercase tracking-widest flex items-center gap-2">
                          Phase Current (I)
                        </h3>
                        <InputField label="Ir (Red Phase)" id="ir" type="number" step="0.01" inputMode="decimal" placeholder="Amps" icon="A" highlight="red" />
                        <InputField label="Iy (Yellow Phase)" id="iy" type="number" step="0.01" inputMode="decimal" placeholder="Amps" icon="A" highlight="yellow" />
                        <InputField label="Ib (Blue Phase)" id="ib" type="number" step="0.01" inputMode="decimal" placeholder="Amps" icon="A" highlight="blue" />
                      </div>
                    </div>

                    {/* Feeder Remark / SIR */}
                    <div className="bg-black/20 p-4 sm:p-6 rounded-2xl border border-white/5 relative overflow-hidden space-y-2.5 sm:space-y-3">
                      <div className="absolute top-0 left-0 w-1 h-full bg-emerald-500/50"></div>
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs sm:text-sm font-semibold text-slate-300 uppercase tracking-widest flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                          SIR (Special Inspection Report / Feeder Remark)
                        </h3>
                        <span className="text-[10px] sm:text-xs text-slate-500 font-mono">Optional</span>
                      </div>
                      <input
                        type="text"
                        id="sir"
                        name="sir"
                        placeholder="Enter remark (e.g. Normal, Meter display faulty, Load shedding, Breakdown, etc.)"
                        className="w-full bg-black/50 border border-white/10 rounded-xl px-3.5 sm:px-4 py-3 sm:py-3.5 text-white transition-all outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 text-base sm:text-sm placeholder:text-slate-500"
                      />
                    </div>
                  </>
                )}

                <div className="pt-4 sm:pt-6 border-t border-white/10 flex justify-end">
                  <button 
                    type="submit" 
                    disabled={isSubmitting || (role === 'clerk' && selectedFeederId === null)}
                    className={`
                      w-full sm:w-auto relative overflow-hidden rounded-xl px-6 sm:px-8 py-3.5 sm:py-4 font-semibold text-white transition-all flex items-center justify-center gap-2 text-sm sm:text-base
                      ${(isSubmitting || (role === 'clerk' && selectedFeederId === null)) ? 'bg-slate-700 cursor-not-allowed opacity-80' : 
                        role === 'admin' 
                          ? 'bg-blue-600 hover:bg-blue-500 hover:shadow-[0_0_25px_rgba(37,99,235,0.5)]' 
                          : 'bg-emerald-600 hover:bg-emerald-500 hover:shadow-[0_0_25px_rgba(5,150,105,0.5)]'
                      }
                    `}
                  >
                    <span className={`flex items-center gap-2 ${isSubmitting ? 'opacity-0' : 'opacity-100'}`}>
                      Sync to Google Sheets
                      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                      </svg>
                    </span>
                    {isSubmitting && (
                      <div className="absolute inset-0 flex items-center justify-center">
                        <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                      </div>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

// Reusable Input Component with Mobile Optimizations
function InputField({ 
  label, 
  id, 
  type = "text", 
  placeholder, 
  step,
  inputMode,
  icon,
  highlight,
  value,
  onChange
}: { 
  label: string, 
  id: string, 
  type?: string, 
  placeholder?: string, 
  step?: string,
  inputMode?: 'none' | 'text' | 'decimal' | 'numeric' | 'tel' | 'search' | 'email' | 'url',
  icon?: string,
  highlight?: 'red' | 'yellow' | 'blue',
  value?: string,
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void
}) {
  
  let highlightClass = "focus:ring-white/30 focus:border-white/50";
  if (highlight === 'red') highlightClass = "focus:ring-red-500/30 focus:border-red-500";
  if (highlight === 'yellow') highlightClass = "focus:ring-amber-500/30 focus:border-amber-500";
  if (highlight === 'blue') highlightClass = "focus:ring-blue-500/30 focus:border-blue-500";

  return (
    <div className="space-y-1.5 sm:space-y-2 relative group">
      <label htmlFor={id} className="text-xs sm:text-sm font-medium text-slate-300 block">{label}</label>
      <div className="relative">
        <input 
          type={type} 
          id={id} 
          name={id}
          step={step}
          inputMode={inputMode}
          value={value}
          onChange={onChange}
          required={!value && !onChange}
          placeholder={placeholder}
          className={`w-full bg-black/50 border border-white/10 rounded-xl px-3.5 sm:px-4 py-3 sm:py-3.5 text-base sm:text-sm text-white transition-all outline-none focus:ring-2 ${highlightClass} ${icon ? 'pr-10' : ''}`}
        />
        {icon && (
          <div className="absolute inset-y-0 right-0 pr-4 flex items-center pointer-events-none text-slate-500 group-focus-within:text-slate-300 font-mono text-xs sm:text-sm">
            {icon}
          </div>
        )}
      </div>
    </div>
  );
}
