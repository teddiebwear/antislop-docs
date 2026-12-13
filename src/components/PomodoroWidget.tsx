import React, { useEffect, useState } from 'react';
import { Play, Pause, RotateCcw, Target } from 'lucide-react';

interface PomodoroWidgetProps {
  wordsToday: number;
  dailyTarget: number;
  onChangeTarget: (newTarget: number) => void;
}

export const PomodoroWidget: React.FC<PomodoroWidgetProps> = ({
  wordsToday,
  dailyTarget,
  onChangeTarget,
}) => {
  const [mode, setMode] = useState<'focus' | 'break'>('focus');
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  useEffect(() => {
    if (running && secondsLeft === 0) {
      const nextMode = mode === 'focus' ? 'break' : 'focus';
      setMode(nextMode);
      setRunning(false);
      setSecondsLeft(nextMode === 'focus' ? 25 * 60 : 5 * 60);
    }
  }, [running, secondsLeft, mode]);

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');
  const pct = Math.min(100, Math.max(0, Math.round((wordsToday / Math.max(1, dailyTarget)) * 100)));

  return (
    <div className="flex items-center gap-2">
      {/* Daily Word Target Pill */}
      <button
        type="button"
        onClick={() => {
          const next = dailyTarget === 500 ? 1000 : dailyTarget === 1000 ? 300 : 500;
          onChangeTarget(next);
        }}
        title="Klik untuk ganti target kata harian (300 / 500 / 1000)"
        className="hidden lg:inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-white border border-stone-200 text-[11px] text-stone-700 hover:border-stone-300 cursor-pointer"
      >
        <Target className="w-3 h-3 text-emerald-600" />
        <span className="font-mono">
          {wordsToday >= 0 ? `+${wordsToday}` : wordsToday}/{dailyTarget}
        </span>
        <span className="w-10 h-1.5 bg-stone-200 rounded-full overflow-hidden">
          <span
            className="block h-full bg-emerald-500 rounded-full transition-all"
            style={{ width: `${pct}%` }}
          />
        </span>
      </button>

      {/* Compact Pomodoro */}
      <div className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white border border-stone-200 text-[11px]">
        <span
          className={`w-1.5 h-1.5 rounded-full ${
            running
              ? mode === 'focus'
                ? 'bg-red-500 animate-pulse'
                : 'bg-emerald-500 animate-pulse'
              : 'bg-stone-300'
          }`}
        />
        <span className="font-mono font-semibold text-stone-800 w-10 text-center">
          {mins}:{secs}
        </span>
        <button
          type="button"
          onClick={() => setRunning((r) => !r)}
          title={running ? 'Jeda Pomodoro' : 'Mulai Fokus 25 Menit'}
          className="p-0.5 text-stone-600 hover:text-stone-900 cursor-pointer"
        >
          {running ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
        </button>
        <button
          type="button"
          onClick={() => {
            setRunning(false);
            setMode('focus');
            setSecondsLeft(25 * 60);
          }}
          title="Reset Timer"
          className="p-0.5 text-stone-400 hover:text-stone-800 cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
};
