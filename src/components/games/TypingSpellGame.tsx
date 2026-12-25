import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Flame,
  Headphones,
  Lightbulb,
  Volume2,
  XCircle,
} from 'lucide-react';
import { AppSettings, GameResultPayload, SrsQuality, VocabWord } from '../../types';
import { sfx, speakEnglish } from '../../utils/sound';

interface TypingSpellGameProps {
  queue: VocabWord[];
  settings: AppSettings;
  onWordResult: (wordId: string, quality: SrsQuality) => void;
  onFinish: (result: GameResultPayload) => void;
  onExit: () => void;
}

function maskWordInExample(example: string, word: string): string {
  if (!example || !word) return '';
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return example.replace(new RegExp(escaped, 'ig'), '_______');
}

export const TypingSpellGame: React.FC<TypingSpellGameProps> = ({
  queue,
  settings,
  onWordResult,
  onFinish,
  onExit,
}) => {
  const [dictationMode, setDictationMode] = useState(false);
  const [index, setIndex] = useState(0);
  const [input, setInput] = useState('');
  const [revealedCount, setRevealedCount] = useState(0);
  const [status, setStatus] = useState<'idle' | 'correct' | 'wrong'>('idle');

  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [missedIds, setMissedIds] = useState<string[]>([]);

  const inputRef = useRef<HTMLInputElement>(null);
  const startRef = useRef(Date.now());
  const current = queue[index];

  useEffect(() => {
    if (!current) return;
    setInput('');
    setRevealedCount(0);
    setStatus('idle');
    window.setTimeout(() => inputRef.current?.focus(), 60);

    if (dictationMode) {
      window.setTimeout(() => {
        speakEnglish(current.word, settings.accent, settings.speechRate);
      }, 150);
    }
  }, [index, current, dictationMode, settings.accent, settings.speechRate]);

  if (!current) return null;

  const normalizedTarget = current.word.trim().toLowerCase().replace(/\s+/g, ' ');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (status !== 'idle') {
      handleNext();
      return;
    }

    const attempt = input.trim().toLowerCase().replace(/\s+/g, ' ');
    if (!attempt) return;

    if (attempt === normalizedTarget) {
      setStatus('correct');
      const nextCombo = combo + 1;
      setCombo(nextCombo);
      setMaxCombo((prev) => Math.max(prev, nextCombo));
      const noHintBonus = revealedCount === 0 ? 60 : 0;
      setScore((prev) => prev + 120 + noHintBonus + nextCombo * 20);
      setCorrectCount((prev) => prev + 1);
      sfx.correct(settings.soundEnabled, nextCombo);
      speakEnglish(current.word, settings.accent, settings.speechRate);
      onWordResult(current.id, revealedCount === 0 ? 'easy' : 'good');
    } else {
      setStatus('wrong');
      setCombo(0);
      setWrongCount((prev) => prev + 1);
      setMissedIds((prev) => [...prev, current.id]);
      sfx.wrong(settings.soundEnabled);
      speakEnglish(current.word, settings.accent, settings.speechRate);
      onWordResult(current.id, 'again');
    }
  };

  const handleGiveUp = () => {
    if (status !== 'idle') return;
    setStatus('wrong');
    setCombo(0);
    setWrongCount((prev) => prev + 1);
    setMissedIds((prev) => [...prev, current.id]);
    sfx.wrong(settings.soundEnabled);
    speakEnglish(current.word, settings.accent, settings.speechRate);
    onWordResult(current.id, 'again');
  };

  const handleHint = () => {
    if (status !== 'idle') return;
    const nextReveal = Math.min(current.word.length, revealedCount + 1);
    setRevealedCount(nextReveal);
    const prefix = current.word.slice(0, nextReveal);
    if (!input.toLowerCase().startsWith(prefix.toLowerCase())) {
      setInput(prefix);
    }
    sfx.click(settings.soundEnabled);
    inputRef.current?.focus();
  };

  const handleNext = () => {
    if (index >= queue.length - 1) {
      sfx.victory(settings.soundEnabled);
      onFinish({
        gameId: 'typing',
        score,
        xpGained: Math.max(15, correctCount * 15 + maxCombo * 5),
        correctCount,
        wrongCount,
        maxCombo,
        missedWordIds: missedIds,
        durationSec: Math.max(1, Math.round((Date.now() - startRef.current) / 1000)),
      });
      return;
    }
    setIndex((prev) => prev + 1);
  };

  const hintPattern = current.word
    .split('')
    .map((ch, i) => {
      if (ch === ' ') return '  ';
      if (i < revealedCount) return ch;
      return '•';
    })
    .join('');

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      {/* HUD */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900/90">
        <button
          onClick={onExit}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-rose-500 dark:text-slate-400"
        >
          <ArrowLeft className="h-4 w-4" /> Thoát
        </button>

        <button
          onClick={() => setDictationMode((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold transition ${
            dictationMode
              ? 'bg-violet-500/20 text-violet-500 ring-1 ring-violet-500/40'
              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
          }`}
        >
          <Headphones className="h-3.5 w-3.5" />
          {dictationMode ? 'Đang bật: Nghe Viết' : 'Chuyển sang Nghe Viết'}
        </button>

        <div className="flex items-center gap-3 text-xs font-bold">
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-1 text-amber-500">
            <Flame className="h-3.5 w-3.5" /> x{combo}
          </span>
          <span className="font-mono text-sm text-indigo-600 dark:text-indigo-400">
            {score.toLocaleString()}
          </span>
          <span className="text-slate-400">
            {index + 1}/{queue.length}
          </span>
        </div>
      </div>

      {/* Progress */}
      <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
        <div
          className="h-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all duration-300"
          style={{ width: `${((index + (status !== 'idle' ? 1 : 0)) / queue.length) * 100}%` }}
        />
      </div>

      {/* Main Card */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900/90 sm:p-8">
        <div className="text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/10 px-3 py-1 text-xs font-bold text-indigo-600 dark:text-indigo-300">
            {dictationMode ? 'Nghe phát âm và gõ lại từ tiếng Anh' : 'Chủ động nhớ lại — Gõ từ tiếng Anh'}
          </span>

          {dictationMode ? (
            <div className="mt-5 flex flex-col items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  speakEnglish(current.word, settings.accent, settings.speechRate)
                }
                className="flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-indigo-600 text-white shadow-lg shadow-violet-500/30 transition hover:scale-105"
              >
                <Volume2 className="h-9 w-9" />
              </button>
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                Nghĩa gợi ý: <span className="text-slate-800 dark:text-slate-200">{current.meaning}</span>
              </p>
            </div>
          ) : (
            <div className="mt-5">
              <h3 className="text-2xl font-extrabold text-slate-900 dark:text-white sm:text-3xl">
                {current.meaning}
              </h3>
              <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                {current.pos !== 'other' && (
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {current.pos}
                  </span>
                )}
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                  {current.deck}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    speakEnglish(current.word, settings.accent, settings.speechRate)
                  }
                  className="inline-flex items-center gap-1 rounded-md bg-indigo-500/10 px-2 py-0.5 text-xs font-semibold text-indigo-600 hover:bg-indigo-500/20 dark:text-indigo-400"
                >
                  <Volume2 className="h-3.5 w-3.5" /> Nghe gợi ý
                </button>
              </div>
            </div>
          )}

          {current.example && (
            <p className="mt-4 rounded-2xl bg-slate-50 px-4 py-3 text-sm italic text-slate-600 dark:bg-slate-950/60 dark:text-slate-300">
              "{status === 'idle' ? maskWordInExample(current.example, current.word) : current.example}"
            </p>
          )}

          <div className="mt-4 font-mono text-lg tracking-[0.22em] text-indigo-500/80 dark:text-indigo-400/80">
            {status === 'idle' ? hintPattern : current.word}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={status !== 'idle'}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="Gõ từ tiếng Anh rồi nhấn Enter..."
            className={`w-full rounded-2xl border-2 px-5 py-4 text-center font-mono text-xl font-bold outline-none transition ${
              status === 'correct'
                ? 'border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
                : status === 'wrong'
                  ? 'animate-shake border-rose-500 bg-rose-500/10 text-rose-600 dark:text-rose-300'
                  : 'border-slate-200 bg-slate-50 text-slate-900 focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white'
            }`}
          />

          {status === 'idle' ? (
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleHint}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs font-bold text-amber-600 transition hover:bg-amber-500/20 dark:text-amber-400"
                >
                  <Lightbulb className="h-4 w-4" /> Gợi ý 1 chữ ({revealedCount}/{current.word.length})
                </button>
                <button
                  type="button"
                  onClick={handleGiveUp}
                  className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs font-semibold text-slate-500 transition hover:border-rose-400 hover:text-rose-500 dark:border-slate-700 dark:text-slate-400"
                >
                  Quên mất rồi
                </button>
              </div>
              <button
                type="submit"
                className="rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-bold text-white shadow-md shadow-indigo-600/25 transition hover:bg-indigo-500"
              >
                Kiểm tra (Enter)
              </button>
            </div>
          ) : (
            <div className="animate-pop rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/70">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  {status === 'correct' ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                  ) : (
                    <XCircle className="h-5 w-5 text-rose-500" />
                  )}
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      {status === 'correct' ? 'Tuyệt vời! Chính xác từng chữ cái!' : 'Đáp án đúng là:'}{' '}
                      <span className="font-mono text-indigo-600 dark:text-indigo-400">
                        {current.word}
                      </span>{' '}
                      <span className="font-mono text-xs font-normal text-slate-400">
                        {current.phonetic}
                      </span>
                    </div>
                    {current.note && (
                      <div className="text-xs text-amber-600 dark:text-amber-400">
                        Mẹo nhớ: {current.note}
                      </div>
                    )}
                  </div>
                </div>
                <button
                  type="submit"
                  autoFocus
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-indigo-500"
                >
                  {index >= queue.length - 1 ? 'Xem kết quả' : 'Từ tiếp theo'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
};
