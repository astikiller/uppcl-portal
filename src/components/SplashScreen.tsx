"use client";

import React, { useEffect, useState } from 'react';

interface SplashScreenProps {
  onComplete: () => void;
  userFullName?: string;
  userRole?: string;
}

export default function SplashScreen({ onComplete, userFullName, userRole }: SplashScreenProps) {
  const [progress, setProgress] = useState(0);
  const [isFadingOut, setIsFadingOut] = useState(false);

  useEffect(() => {
    // Smooth progress bar from 0 to 100 over 2200ms
    const intervalTime = 20; // 20ms steps
    const totalDuration = 2200; // 2.2 seconds
    const increment = 100 / (totalDuration / intervalTime);

    const timer = setInterval(() => {
      setProgress((prev) => {
        const next = prev + increment;
        if (next >= 100) {
          clearInterval(timer);
          return 100;
        }
        return next;
      });
    }, intervalTime);

    // Trigger fade-out at 2000ms
    const fadeTimer = setTimeout(() => {
      setIsFadingOut(true);
    }, 1950);

    // Complete splash screen at 2200ms
    const completeTimer = setTimeout(() => {
      onComplete();
    }, totalDuration);

    return () => {
      clearInterval(timer);
      clearTimeout(fadeTimer);
      clearTimeout(completeTimer);
    };
  }, [onComplete]);

  const handleSkip = () => {
    setIsFadingOut(true);
    setTimeout(onComplete, 200);
  };

  return (
    <div
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-slate-950 text-white select-none overflow-hidden transition-opacity duration-300 ${
        isFadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Subtle radial electric background */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_70%_at_50%_45%,rgba(30,58,138,0.28)_0%,rgba(2,6,23,0.95)_70%,#020617_100%)] pointer-events-none" />

      {/* Decorative background grid pattern */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.02)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.02)_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_60%_at_50%_50%,#000_70%,transparent_100%)] pointer-events-none" />

      {/* Skip Button in Top Right */}
      <div className="absolute top-6 right-6 sm:top-8 sm:right-8 z-20">
        <button
          type="button"
          onClick={handleSkip}
          className="text-xs font-medium text-slate-400 hover:text-white px-3.5 py-1.5 rounded-full border border-slate-800 hover:border-slate-700 bg-white/5 hover:bg-white/10 backdrop-blur transition-all flex items-center gap-1.5 shadow-sm group"
        >
          <span>Skip</span>
          <span className="group-hover:translate-x-0.5 transition-transform">➔</span>
        </button>
      </div>

      {/* Center Animated Content */}
      <div className="relative z-10 max-w-2xl mx-auto px-6 text-center space-y-6 animate-fadeIn">
        {/* Animated Glowing Electric Emblem */}
        <div className="inline-flex items-center justify-center relative">
          <div className="absolute inset-0 rounded-full bg-blue-500/30 blur-2xl animate-pulse" />
          <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-white p-1 shadow-[0_0_40px_rgba(59,130,246,0.6)] overflow-hidden flex items-center justify-center">
            <img
              src="/uppcl-logo.jpg"
              alt="UPPCL Official Logo"
              className="w-full h-full object-contain rounded-full"
            />
          </div>
        </div>

        {/* Animated Typography */}
        <div className="space-y-2.5">
          <h1 className="text-xl sm:text-2xl md:text-3xl font-extrabold tracking-wider uppercase text-slate-100 font-sans">
            UTTAR PRADESH POWER CORPORATION LIMITED
          </h1>
          <p className="text-xs sm:text-sm md:text-base text-slate-400 font-medium max-w-xl mx-auto leading-relaxed">
            Sub-Station Operations &amp; Maintenance Department • Distribution &amp; Transmission Wings
          </p>
        </div>

        {/* Personalization welcome pill if user logged in */}
        {(userFullName || userRole) && (
          <div className="pt-2 flex justify-center">
            <span className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-xs font-semibold bg-blue-500/10 text-blue-300 border border-blue-500/20 backdrop-blur-sm">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
              <span>Welcome, {userFullName || 'Officer'}</span>
              {userRole && <span className="opacity-60">• {userRole}</span>}
            </span>
          </div>
        )}
      </div>

      {/* Signature / Creator Credit in Bottom-Right Corner */}
      <div className="absolute bottom-6 right-6 sm:bottom-8 sm:right-8 z-20">
        <span className="font-mono text-[11px] sm:text-xs text-slate-500 tracking-wider select-none bg-slate-950/60 px-2.5 py-1 rounded-lg border border-slate-900">
          Created by - &quot;Syntax_Glitch&quot;
        </span>
      </div>

      {/* System Status in Bottom-Left */}
      <div className="absolute bottom-6 left-6 sm:bottom-8 sm:left-8 z-20 hidden sm:block">
        <div className="flex items-center gap-2 text-[11px] text-slate-500 font-mono">
          <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
          <span>UPPCL Grid Core v2.4 • Secure Session Active</span>
        </div>
      </div>

      {/* Thin Smooth Progress Indicator at Bottom */}
      <div className="absolute bottom-0 left-0 right-0 h-[3px] bg-slate-900 overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-blue-500 via-cyan-400 to-indigo-500 transition-all duration-75 ease-out shadow-[0_0_10px_rgba(56,189,248,0.7)]"
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
}

