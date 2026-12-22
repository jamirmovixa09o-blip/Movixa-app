import React, { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';

interface SplashScreenProps {
  onFinish: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onFinish }) => {
  const [fade, setFade] = useState(false);

  useEffect(() => {
    const timer1 = setTimeout(() => {
      setFade(true);
    }, 1600);

    const timer2 = setTimeout(() => {
      onFinish();
    }, 2000);

    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
    };
  }, [onFinish]);

  return (
    <div
      className={`fixed inset-0 z-50 bg-black flex flex-col items-center justify-between py-12 px-6 select-none transition-opacity duration-500 ${
        fade ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="w-full flex justify-end" />

      {/* CENTER LOGO */}
      <div className="flex flex-col items-center gap-3.5 animate-in zoom-in-90 duration-700">
        <div className="relative">
          <div className="w-20 h-20 rounded-3xl bg-gradient-to-tr from-yellow-400 via-pink-500 to-purple-600 flex items-center justify-center text-white shadow-2xl shadow-pink-500/40 animate-pulse">
            <Sparkles size={42} strokeWidth={2.2} />
          </div>
          <span className="absolute -top-1.5 -right-1.5 flex h-4 w-4">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-4 w-4 bg-emerald-500 border-2 border-black"></span>
          </span>
        </div>

        {/* Online Status Pill */}
        <div className="flex items-center gap-2 px-3 py-1 bg-zinc-900/90 border border-emerald-500/40 rounded-full shadow-lg shadow-emerald-500/10">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
          </span>
          <span className="text-[10px] font-bold text-emerald-400 tracking-widest uppercase">Online</span>
        </div>

        {/* Designed Online Movixa Typing */}
        <h1 className="font-instagram text-6xl font-bold tracking-wide bg-gradient-to-r from-pink-400 via-rose-300 to-amber-200 bg-clip-text text-transparent drop-shadow-[0_0_25px_rgba(236,72,153,0.45)]">
          Movixa
        </h1>

        {/* Subtitle text below */}
        <div className="flex flex-col items-center gap-1 text-center">
          <div className="flex items-center gap-1.5 text-xs text-zinc-300 font-medium tracking-wide">
            <Sparkles size={13} className="text-pink-400 animate-pulse" />
            <span>Today Vibe ✨ • Reels • Chat • Social</span>
          </div>
          <p className="text-[11px] text-zinc-500">
            Connect with friends & share your vibe
          </p>
        </div>
      </div>

      {/* BOTTOM BRANDING: MOVIXA ONLY */}
      <div className="flex flex-col items-center gap-1.5 pb-2">
        <span className="text-[11px] text-zinc-500 tracking-widest uppercase font-medium">welcome to</span>
        <div className="flex items-center gap-2 px-4 py-1.5 rounded-2xl bg-zinc-950/80 border border-zinc-800/80 shadow-md">
          <span className="font-instagram text-3xl font-bold tracking-wider bg-gradient-to-r from-pink-400 via-rose-300 to-amber-200 bg-clip-text text-transparent drop-shadow-[0_0_15px_rgba(236,72,153,0.35)]">
            Movixa
          </span>
          <Sparkles size={14} className="text-pink-400 animate-pulse" />
        </div>
      </div>
    </div>
  );
};
