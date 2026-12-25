import React from 'react';
import {
  ArrowLeft,
  Flame,
  RotateCcw,
  Sparkles,
  Target,
  Trophy,
  Volume2,
  AlertTriangle,
} from 'lucide-react';
import { AppSettings, GameResultPayload, VocabWord } from '../types';
import { speakEnglish } from '../utils/sound';

interface GameSummaryProps {
  result: GameResultPayload;
  previousBest: number;
  allWords: VocabWord[];
  settings: AppSettings;
  onPlayAgain: () => void;
  onRetryMissed: (missedWords: VocabWord[]) => void;
  onBack: () => void;
}

export const GameSummary: React.FC<GameSummaryProps> = ({
  result,
  previousBest,
  allWords,
  settings,
  onPlayAgain,
  onRetryMissed,
  onBack,
}) => {
  const total = result.correctCount + result.wrongCount;
  const accuracy = total > 0 ? Math.round((result.correctCount / total) * 100) : 100;
  const isNewRecord = result.score > 0 && result.score > previousBest;

  const uniqueMissedIds = Array.from(new Set(result.missedWordIds));
  const missedWords = uniqueMissedIds
    .map((id) => allWords.find((w) => w.id === id))
    .filter((w): w is VocabWord => Boolean(w));

  return (
    <div className="mx-auto max-w-2xl animate-pop space-y-6">
      <div className="relative overflow-hidden rounded-3xl border border-indigo-500/25 bg-white p-6 shadow-xl dark:bg-slate-900/90 sm:p-8">
        <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-indigo-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-emerald-500/15 blur-3xl" />

        <div className="relative text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/30">
            <Trophy className="h-8 w-8" />
          </div>

          {isNewRecord && (
            <span className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-500 ring-1 ring-amber-500/30">
              <Sparkles className="h-3.5 w-3.5" /> KỶ LỤC MỚI!
            </span>
          )}

          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            {accuracy >= 90
              ? 'Quá đỉnh! Trí nhớ bén ngót!'
              : accuracy >= 70
                ? 'Rất tốt! Đang vào guồng rồi!'
                : 'Hoàn thành vòng ôn! Càng sai càng nhớ lâu!'}
          </h2>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
            Lịch lặp lại ngắt quãng (SRS) đã tự động cập nhật cho toàn bộ từ vừa ôn.
          </p>

          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Điểm số</div>
              <div className="mt-1 text-2xl font-extrabold text-indigo-600 dark:text-indigo-400">
                {result.score.toLocaleString()}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="flex items-center justify-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                <Target className="h-3.5 w-3.5 text-emerald-500" /> Chính xác
              </div>
              <div className="mt-1 text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
                {accuracy}%
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="flex items-center justify-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                <Flame className="h-3.5 w-3.5 text-amber-500" /> Max Combo
              </div>
              <div className="mt-1 text-2xl font-extrabold text-amber-500">x{result.maxCombo}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="flex items-center justify-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                <Sparkles className="h-3.5 w-3.5 text-violet-500" /> XP nhận
              </div>
              <div className="mt-1 text-2xl font-extrabold text-violet-600 dark:text-violet-400">
                +{result.xpGained}
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {missedWords.length > 0 && (
              <button
                onClick={() => onRetryMissed(missedWords)}
                className="inline-flex items-center gap-2 rounded-xl bg-rose-500 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-rose-500/25 transition hover:bg-rose-600 active:scale-[0.98]"
              >
                <RotateCcw className="h-4 w-4" />
                Ôn gấp {missedWords.length} từ vừa sai
              </button>
            )}
            <button
              onClick={onPlayAgain}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500 active:scale-[0.98]"
            >
              <RotateCcw className="h-4 w-4" />
              Chơi ván mới
            </button>
            <button
              onClick={onBack}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <ArrowLeft className="h-4 w-4" />
              Chọn game khác
            </button>
          </div>
        </div>
      </div>

      {missedWords.length > 0 && (
        <div className="rounded-3xl border border-rose-500/25 bg-white p-5 shadow-sm dark:bg-slate-900/90 sm:p-6">
          <div className="mb-3 flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-rose-500" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Từ vừa nhầm ({missedWords.length}) — Đã ưu tiên lịch ôn sớm
            </h3>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {missedWords.map((w) => (
              <div key={w.id} className="flex items-start justify-between gap-3 py-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-900 dark:text-white">{w.word}</span>
                    {w.phonetic && (
                      <span className="font-mono text-xs text-indigo-500 dark:text-indigo-400">
                        {w.phonetic}
                      </span>
                    )}
                    <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {w.deck}
                    </span>
                  </div>
                  <p className="mt-0.5 text-sm font-medium text-emerald-600 dark:text-emerald-400">
                    {w.meaning}
                  </p>
                  {w.example && (
                    <p className="mt-0.5 text-xs italic text-slate-500 dark:text-slate-400">
                      "{w.example}"
                    </p>
                  )}
                </div>
                <button
                  onClick={() => speakEnglish(w.word, settings.accent, settings.speechRate)}
                  className="shrink-0 rounded-xl border border-slate-200 p-2 text-slate-500 transition hover:border-indigo-400 hover:text-indigo-500 dark:border-slate-700 dark:text-slate-400 dark:hover:text-indigo-400"
                  title="Nghe phát âm"
                >
                  <Volume2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
