import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Clock, Flame, Sparkles, Volume2 } from 'lucide-react';
import { AppSettings, GameResultPayload, SrsQuality, VocabWord } from '../../types';
import { shuffleArray } from '../../utils/srs';
import { sfx, speakEnglish } from '../../utils/sound';

interface MemoryMatchGameProps {
  queue: VocabWord[];
  settings: AppSettings;
  onWordResult: (wordId: string, quality: SrsQuality) => void;
  onFinish: (result: GameResultPayload) => void;
  onExit: () => void;
}

const WAVE_SIZE = 6;

export const MemoryMatchGame: React.FC<MemoryMatchGameProps> = ({
  queue,
  settings,
  onWordResult,
  onFinish,
  onExit,
}) => {
  const waves = useMemo(() => {
    const chunks: VocabWord[][] = [];
    for (let i = 0; i < queue.length; i += WAVE_SIZE) {
      chunks.push(queue.slice(i, i + WAVE_SIZE));
    }
    return chunks.length > 0 ? chunks : [queue];
  }, [queue]);

  const [waveIdx, setWaveIdx] = useState(0);
  const currentWave = waves[waveIdx] ?? [];

  const [leftCards, setLeftCards] = useState<VocabWord[]>([]);
  const [rightCards, setRightCards] = useState<VocabWord[]>([]);
  const [matchedIds, setMatchedIds] = useState<Set<string>>(new Set());
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [selectedRight, setSelectedRight] = useState<string | null>(null);
  const [wrongPair, setWrongPair] = useState<{ left: string; right: string } | null>(null);

  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [missedIds, setMissedIds] = useState<string[]>([]);
  const [elapsedSec, setElapsedSec] = useState(0);

  const startRef = useRef(Date.now());
  const failedThisRoundRef = useRef<Set<string>>(new Set());
  const finishedRef = useRef(false);

  useEffect(() => {
    setLeftCards(shuffleArray(currentWave));
    setRightCards(shuffleArray(currentWave));
    setMatchedIds(new Set());
    setSelectedLeft(null);
    setSelectedRight(null);
    setWrongPair(null);
  }, [waveIdx, currentWave]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startRef.current) / 1000));
    }, 500);
    return () => window.clearInterval(id);
  }, []);

  const evaluatePair = (leftId: string, rightId: string) => {
    if (leftId === rightId) {
      const nextMatched = new Set(matchedIds);
      nextMatched.add(leftId);
      setMatchedIds(nextMatched);
      setSelectedLeft(null);
      setSelectedRight(null);

      const nextCombo = combo + 1;
      setCombo(nextCombo);
      setMaxCombo((prev) => Math.max(prev, nextCombo));
      const gained = 100 + nextCombo * 25;
      const nextScore = score + gained;
      setScore(nextScore);
      const nextCorrect = correctCount + 1;
      setCorrectCount(nextCorrect);
      sfx.match(settings.soundEnabled, nextCombo);

      if (!failedThisRoundRef.current.has(leftId)) {
        onWordResult(leftId, 'good');
      }

      if (nextMatched.size === currentWave.length) {
        if (waveIdx < waves.length - 1) {
          window.setTimeout(() => setWaveIdx((prev) => prev + 1), 420);
        } else if (!finishedRef.current) {
          finishedRef.current = true;
          const durationSec = Math.max(1, Math.round((Date.now() - startRef.current) / 1000));
          const speedBonus = Math.max(0, 300 - durationSec * 3);
          const finalScore = nextScore + speedBonus;
          window.setTimeout(() => {
            sfx.victory(settings.soundEnabled);
            onFinish({
              gameId: 'match',
              score: finalScore,
              xpGained: Math.max(15, nextCorrect * 10 + Math.max(maxCombo, nextCombo) * 3),
              correctCount: nextCorrect,
              wrongCount,
              maxCombo: Math.max(maxCombo, nextCombo),
              missedWordIds: missedIds,
              durationSec,
            });
          }, 420);
        }
      }
    } else {
      setWrongPair({ left: leftId, right: rightId });
      setCombo(0);
      setWrongCount((prev) => prev + 1);
      failedThisRoundRef.current.add(leftId);
      setMissedIds((prev) => [...prev, leftId]);
      sfx.wrong(settings.soundEnabled);
      onWordResult(leftId, 'again');

      window.setTimeout(() => {
        setWrongPair(null);
        setSelectedLeft(null);
        setSelectedRight(null);
      }, 480);
    }
  };

  const handlePickLeft = (word: VocabWord) => {
    if (matchedIds.has(word.id) || wrongPair) return;
    if (settings.autoSpeak) {
      speakEnglish(word.word, settings.accent, settings.speechRate);
    }
    if (selectedLeft === word.id) {
      setSelectedLeft(null);
      return;
    }
    setSelectedLeft(word.id);
    if (selectedRight) {
      evaluatePair(word.id, selectedRight);
    }
  };

  const handlePickRight = (word: VocabWord) => {
    if (matchedIds.has(word.id) || wrongPair) return;
    if (selectedRight === word.id) {
      setSelectedRight(null);
      return;
    }
    setSelectedRight(word.id);
    if (selectedLeft) {
      evaluatePair(selectedLeft, word.id);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      {/* Top HUD */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900/90">
        <button
          onClick={onExit}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-rose-500 dark:text-slate-400"
        >
          <ArrowLeft className="h-4 w-4" /> Thoát
        </button>

        <div className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
          <Sparkles className="h-4 w-4 text-indigo-500" />
          Đợt {waveIdx + 1}/{waves.length} · Đã nối {matchedIds.size}/{currentWave.length}
        </div>

        <div className="flex items-center gap-3 text-xs font-bold">
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-1 text-amber-500">
            <Flame className="h-3.5 w-3.5" /> Combo x{combo}
          </span>
          <span className="inline-flex items-center gap-1 font-mono text-slate-500 dark:text-slate-400">
            <Clock className="h-3.5 w-3.5" /> {elapsedSec}s
          </span>
          <span className="font-mono text-sm text-indigo-600 dark:text-indigo-400">
            {score.toLocaleString()} pts
          </span>
        </div>
      </div>

      {/* Board */}
      <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-xl dark:border-slate-800 dark:bg-slate-900/90 sm:p-6">
        <p className="mb-4 text-center text-xs font-medium text-slate-500 dark:text-slate-400">
          Chọn 1 thẻ <span className="font-bold text-indigo-500">Tiếng Anh</span> bên trái và ghép với{' '}
          <span className="font-bold text-emerald-500">Nghĩa Tiếng Việt</span> tương ứng bên phải
        </p>

        <div className="grid grid-cols-2 gap-3 sm:gap-5">
          {/* English Column */}
          <div className="space-y-3">
            {leftCards.map((w) => {
              const isMatched = matchedIds.has(w.id);
              const isSelected = selectedLeft === w.id;
              const isWrong = wrongPair?.left === w.id;

              return (
                <div
                  key={w.id}
                  onClick={() => handlePickLeft(w)}
                  role="button"
                  tabIndex={isMatched ? -1 : 0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handlePickLeft(w);
                    }
                  }}
                  className={`flex min-h-[72px] cursor-pointer items-center justify-between gap-2 rounded-2xl border p-3.5 transition-all select-none sm:p-4 ${
                    isMatched
                      ? 'scale-95 border-emerald-500/30 bg-emerald-500/10 opacity-30 pointer-events-none'
                      : isWrong
                        ? 'animate-shake border-rose-500 bg-rose-500/15 ring-2 ring-rose-500/30'
                        : isSelected
                          ? 'scale-[1.02] border-indigo-500 bg-indigo-500/15 ring-2 ring-indigo-500/30'
                          : 'border-slate-200 bg-slate-50 hover:border-indigo-400 dark:border-slate-800 dark:bg-slate-950/70 dark:hover:border-indigo-500/70'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-extrabold text-slate-900 dark:text-white sm:text-base">
                      {w.word}
                    </div>
                    {w.phonetic && (
                      <div className="truncate font-mono text-[11px] text-indigo-500 dark:text-indigo-400">
                        {w.phonetic}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      speakEnglish(w.word, settings.accent, settings.speechRate);
                    }}
                    className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-indigo-500/15 hover:text-indigo-500"
                    title="Nghe phát âm"
                  >
                    <Volume2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Vietnamese Column */}
          <div className="space-y-3">
            {rightCards.map((w) => {
              const isMatched = matchedIds.has(w.id);
              const isSelected = selectedRight === w.id;
              const isWrong = wrongPair?.right === w.id;

              return (
                <button
                  key={w.id}
                  disabled={isMatched}
                  onClick={() => handlePickRight(w)}
                  className={`flex min-h-[72px] w-full items-center rounded-2xl border p-3.5 text-left transition-all sm:p-4 ${
                    isMatched
                      ? 'scale-95 border-emerald-500/30 bg-emerald-500/10 opacity-30'
                      : isWrong
                        ? 'animate-shake border-rose-500 bg-rose-500/15 ring-2 ring-rose-500/30'
                        : isSelected
                          ? 'scale-[1.02] border-emerald-500 bg-emerald-500/15 ring-2 ring-emerald-500/30'
                          : 'border-slate-200 bg-slate-50 hover:border-emerald-400 dark:border-slate-800 dark:bg-slate-950/70 dark:hover:border-emerald-500/70'
                  }`}
                >
                  <span className="text-xs font-semibold leading-snug text-slate-800 dark:text-slate-100 sm:text-sm">
                    {w.meaning}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
