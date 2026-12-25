import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  RotateCw,
  Star,
  Volume2,
} from 'lucide-react';
import { AppSettings, GameResultPayload, SrsQuality, VocabWord } from '../../types';
import { previewIntervals } from '../../utils/srs';
import { sfx, speakEnglish } from '../../utils/sound';

interface FlashcardSrsGameProps {
  queue: VocabWord[];
  settings: AppSettings;
  onWordResult: (wordId: string, quality: SrsQuality) => void;
  onToggleStar: (wordId: string) => void;
  onFinish: (result: GameResultPayload) => void;
  onExit: () => void;
}

export const FlashcardSrsGame: React.FC<FlashcardSrsGameProps> = ({
  queue,
  settings,
  onWordResult,
  onToggleStar,
  onFinish,
  onExit,
}) => {
  const [deck, setDeck] = useState<VocabWord[]>(() => [...queue]);
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [reverseSide, setReverseSide] = useState(false); // false = EN front, true = VI front

  const [correctCount, setCorrectCount] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [missedIds, setMissedIds] = useState<string[]>([]);
  const [requeuedCount, setRequeuedCount] = useState(0);

  const startRef = useRef(Date.now());
  const current = deck[idx];

  useEffect(() => {
    if (!current || reverseSide || !settings.autoSpeak) return;
    const t = window.setTimeout(() => {
      speakEnglish(current.word, settings.accent, settings.speechRate);
    }, 120);
    return () => window.clearTimeout(t);
  }, [idx, current, reverseSide, settings.autoSpeak, settings.accent, settings.speechRate]);

  const handleFlip = useCallback(() => {
    setFlipped((prev) => {
      const next = !prev;
      sfx.flip(settings.soundEnabled);
      if (next && current && reverseSide && settings.autoSpeak) {
        speakEnglish(current.word, settings.accent, settings.speechRate);
      }
      return next;
    });
  }, [current, reverseSide, settings.soundEnabled, settings.autoSpeak, settings.accent, settings.speechRate]);

  const handleRate = useCallback(
    (quality: SrsQuality) => {
      if (!current || !flipped) return;
      onWordResult(current.id, quality);

      let nextCorrect = correctCount;
      let nextWrong = wrongCount;
      let nextCombo = combo;
      let nextMaxCombo = maxCombo;
      let nextMissed = missedIds;
      let nextDeck = deck;

      if (quality === 'again') {
        nextWrong += 1;
        nextCombo = 0;
        nextMissed = [...missedIds, current.id];
        sfx.wrong(settings.soundEnabled);
        // Re-insert this forgotten word 2 cards later inside the SAME session!
        if (requeuedCount < 10) {
          const insertPos = Math.min(deck.length, idx + 3);
          nextDeck = [...deck.slice(0, insertPos), current, ...deck.slice(insertPos)];
          setDeck(nextDeck);
          setRequeuedCount((c) => c + 1);
        }
      } else {
        nextCorrect += 1;
        nextCombo += 1;
        nextMaxCombo = Math.max(maxCombo, nextCombo);
        sfx.correct(settings.soundEnabled, nextCombo);
      }

      setCorrectCount(nextCorrect);
      setWrongCount(nextWrong);
      setCombo(nextCombo);
      setMaxCombo(nextMaxCombo);
      setMissedIds(nextMissed);

      if (idx >= nextDeck.length - 1) {
        sfx.victory(settings.soundEnabled);
        onFinish({
          gameId: 'flashcard',
          score: nextCorrect * 100 + nextMaxCombo * 25,
          xpGained: Math.max(12, nextCorrect * 10 + nextMaxCombo * 3),
          correctCount: nextCorrect,
          wrongCount: nextWrong,
          maxCombo: nextMaxCombo,
          missedWordIds: nextMissed,
          durationSec: Math.max(1, Math.round((Date.now() - startRef.current) / 1000)),
        });
      } else {
        setFlipped(false);
        setIdx((prev) => prev + 1);
      }
    },
    [
      current,
      flipped,
      onWordResult,
      correctCount,
      wrongCount,
      combo,
      maxCombo,
      missedIds,
      deck,
      idx,
      requeuedCount,
      settings.soundEnabled,
      onFinish,
    ],
  );

  // Keyboard controls: Space flip, R speak, 1-4 rate
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        handleFlip();
      } else if (e.key.toLowerCase() === 'r' && current) {
        speakEnglish(current.word, settings.accent, settings.speechRate);
      } else if (flipped) {
        if (e.key === '1') handleRate('again');
        else if (e.key === '2') handleRate('hard');
        else if (e.key === '3') handleRate('good');
        else if (e.key === '4') handleRate('easy');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleFlip, handleRate, flipped, current, settings.accent, settings.speechRate]);

  if (!current) return null;

  const intervals = previewIntervals(current);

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
          onClick={() => {
            setReverseSide((v) => !v);
            setFlipped(false);
          }}
          className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700 hover:bg-indigo-500/15 hover:text-indigo-500 dark:bg-slate-800 dark:text-slate-200"
        >
          <ArrowLeftRight className="h-3.5 w-3.5" />
          {reverseSide ? 'Mặt trước: Tiếng Việt' : 'Mặt trước: Tiếng Anh'}
        </button>

        <span className="font-mono text-xs font-bold text-slate-500 dark:text-slate-400">
          Thẻ {idx + 1} / {deck.length}
        </span>
      </div>

      {/* Progress */}
      <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
        <div
          className="h-full bg-gradient-to-r from-emerald-400 to-indigo-500 transition-all duration-300"
          style={{ width: `${((idx + (flipped ? 0.5 : 0)) / deck.length) * 100}%` }}
        />
      </div>

      {/* 3D Flip Card */}
      <div className="perspective-1000">
        <div
          onClick={handleFlip}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleFlip();
          }}
          className={`preserve-3d relative min-h-[340px] w-full cursor-pointer transition-transform duration-500 ${
            flipped ? 'rotate-y-180' : ''
          }`}
        >
          {/* FRONT */}
          <div className="backface-hidden absolute inset-0 flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900 sm:p-8">
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-indigo-500/10 px-3 py-1 text-xs font-bold text-indigo-600 dark:text-indigo-300">
                {current.deck}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleStar(current.id);
                }}
                className="rounded-xl p-2 text-slate-400 hover:bg-amber-500/10 hover:text-amber-500"
                title="Ghim từ hay quên"
              >
                <Star
                  className={`h-5 w-5 ${current.starred ? 'fill-amber-400 text-amber-400' : ''}`}
                />
              </button>
            </div>

            <div className="my-auto py-6 text-center">
              {!reverseSide ? (
                <>
                  <h3 className="text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-5xl">
                    {current.word}
                  </h3>
                  <div className="mt-3 flex items-center justify-center gap-2">
                    {current.phonetic && (
                      <span className="font-mono text-base text-indigo-500 dark:text-indigo-400">
                        {current.phonetic}
                      </span>
                    )}
                    {current.pos !== 'other' && (
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-300">
                        {current.pos}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      speakEnglish(current.word, settings.accent, settings.speechRate);
                    }}
                    className="mt-5 inline-flex items-center gap-2 rounded-full bg-indigo-500/10 px-4 py-2 text-xs font-bold text-indigo-600 transition hover:bg-indigo-500 hover:text-white dark:text-indigo-300"
                  >
                    <Volume2 className="h-4 w-4" /> Phát âm (R)
                  </button>
                </>
              ) : (
                <>
                  <h3 className="text-3xl font-extrabold text-slate-900 dark:text-white">
                    {current.meaning}
                  </h3>
                  {current.pos !== 'other' && (
                    <span className="mt-3 inline-block rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-500 dark:bg-slate-800">
                      {current.pos}
                    </span>
                  )}
                </>
              )}
            </div>

            <div className="flex items-center justify-center gap-1.5 text-xs font-medium text-slate-400">
              <RotateCw className="h-3.5 w-3.5" /> Nhấn vào thẻ hoặc phím{' '}
              <kbd className="rounded bg-slate-200 px-1.5 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                Space
              </kbd>{' '}
              để lật xem đáp án
            </div>
          </div>

          {/* BACK */}
          <div className="backface-hidden rotate-y-180 absolute inset-0 flex flex-col justify-between rounded-3xl border border-indigo-500/40 bg-gradient-to-b from-white to-indigo-50/40 p-6 shadow-xl dark:from-slate-900 dark:to-indigo-950/30 sm:p-8">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-lg font-extrabold text-indigo-600 dark:text-indigo-400">
                  {current.word}
                </span>
                {current.phonetic && (
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                    {current.phonetic}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  speakEnglish(current.word, settings.accent, settings.speechRate);
                }}
                className="rounded-xl bg-indigo-500/15 p-2 text-indigo-600 hover:bg-indigo-500 hover:text-white dark:text-indigo-300"
              >
                <Volume2 className="h-4 w-4" />
              </button>
            </div>

            <div className="my-auto space-y-4 py-4 text-center">
              <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 sm:text-3xl">
                {current.meaning}
              </div>

              {current.example && (
                <div className="mx-auto max-w-lg rounded-2xl bg-white/80 p-3.5 text-left text-sm shadow-sm dark:bg-slate-950/70">
                  <div className="flex items-start justify-between gap-2">
                    <p className="italic text-slate-700 dark:text-slate-200">
                      "{current.example}"
                    </p>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        speakEnglish(current.example, settings.accent, settings.speechRate);
                      }}
                      className="shrink-0 rounded-lg p-1 text-slate-400 hover:text-indigo-500"
                      title="Đọc câu ví dụ"
                    >
                      <Volume2 className="h-4 w-4" />
                    </button>
                  </div>
                  {current.exampleVi && (
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      → {current.exampleVi}
                    </p>
                  )}
                </div>
              )}

              {current.note && (
                <p className="text-xs font-medium text-amber-600 dark:text-amber-400">
                  Mẹo nhớ: {current.note}
                </p>
              )}
            </div>

            <div className="text-center text-xs text-slate-400">
              Chọn mức độ nhớ của bạn bên dưới (phím 1 → 4)
            </div>
          </div>
        </div>
      </div>

      {/* SRS Rating Bar */}
      <div
        className={`grid grid-cols-2 gap-2.5 transition-opacity sm:grid-cols-4 ${
          flipped ? 'opacity-100' : 'pointer-events-none opacity-35'
        }`}
      >
        {[
          {
            q: 'again' as SrsQuality,
            key: '1',
            label: 'Quên sạch',
            sub: `Ôn lại ngay (${intervals.again})`,
            cls: 'border-rose-500/40 bg-rose-500/10 text-rose-600 hover:bg-rose-500 hover:text-white dark:text-rose-400',
          },
          {
            q: 'hard' as SrsQuality,
            key: '2',
            label: 'Hơi mơ hồ',
            sub: intervals.hard,
            cls: 'border-amber-500/40 bg-amber-500/10 text-amber-600 hover:bg-amber-500 hover:text-white dark:text-amber-400',
          },
          {
            q: 'good' as SrsQuality,
            key: '3',
            label: 'Nhớ được',
            sub: intervals.good,
            cls: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500 hover:text-white dark:text-emerald-400',
          },
          {
            q: 'easy' as SrsQuality,
            key: '4',
            label: 'Quá dễ!',
            sub: intervals.easy,
            cls: 'border-indigo-500/40 bg-indigo-500/10 text-indigo-600 hover:bg-indigo-500 hover:text-white dark:text-indigo-400',
          },
        ].map((btn) => (
          <button
            key={btn.q}
            disabled={!flipped}
            onClick={() => handleRate(btn.q)}
            className={`rounded-2xl border p-3 text-center transition active:scale-[0.98] ${btn.cls}`}
          >
            <div className="text-sm font-extrabold">
              <span className="mr-1 font-mono text-xs opacity-70">[{btn.key}]</span>
              {btn.label}
            </div>
            <div className="mt-0.5 text-[11px] font-medium opacity-80">{btn.sub}</div>
          </button>
        ))}
      </div>
    </div>
  );
};
