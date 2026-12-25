import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Flame,
  Heart,
  Headphones,
  Timer,
  Volume2,
  XCircle,
} from 'lucide-react';
import { AppSettings, GameResultPayload, SrsQuality, VocabWord } from '../../types';
import { shuffleArray } from '../../utils/srs';
import { sfx, speakEnglish } from '../../utils/sound';

type QuizDirection = 'mixed' | 'en-vi' | 'vi-en' | 'listen';

interface BlitzQuizGameProps {
  queue: VocabWord[];
  allWords: VocabWord[];
  settings: AppSettings;
  onWordResult: (wordId: string, quality: SrsQuality) => void;
  onFinish: (result: GameResultPayload) => void;
  onExit: () => void;
}

interface QuestionItem {
  target: VocabWord;
  mode: 'en-vi' | 'vi-en' | 'listen';
  options: VocabWord[];
}

export const BlitzQuizGame: React.FC<BlitzQuizGameProps> = ({
  queue,
  allWords,
  settings,
  onWordResult,
  onFinish,
  onExit,
}) => {
  const [direction, setDirection] = useState<QuizDirection>('mixed');
  const [secondsLimit, setSecondsLimit] = useState<number>(15); // 0 = relaxed
  const [started, setStarted] = useState(false);

  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [index, setIndex] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [timeLeft, setTimeLeft] = useState(15);

  const [hearts, setHearts] = useState(3);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [missedIds, setMissedIds] = useState<string[]>([]);
  const startTimeRef = useRef<number>(Date.now());
  const finishedRef = useRef(false);

  const distractorPool = useMemo(
    () => (allWords.length >= 4 ? allWords : queue),
    [allWords, queue],
  );

  const buildQuestions = useCallback(
    (dir: QuizDirection): QuestionItem[] => {
      const modes: Array<'en-vi' | 'vi-en' | 'listen'> = ['en-vi', 'vi-en', 'listen'];
      return queue.map((target, idx) => {
        const others = shuffleArray(distractorPool.filter((w) => w.id !== target.id)).slice(0, 3);
        const options = shuffleArray([target, ...others]);
        const mode = dir === 'mixed' ? modes[idx % modes.length] : dir;
        return { target, mode, options };
      });
    },
    [queue, distractorPool],
  );

  const startRound = (dir = direction, limit = secondsLimit) => {
    const built = buildQuestions(dir);
    setQuestions(built);
    setIndex(0);
    setSelectedId(null);
    setTimedOut(false);
    setTimeLeft(limit);
    setHearts(3);
    setScore(0);
    setCombo(0);
    setMaxCombo(0);
    setCorrectCount(0);
    setWrongCount(0);
    setMissedIds([]);
    finishedRef.current = false;
    startTimeRef.current = Date.now();
    setStarted(true);
  };

  const current = questions[index];
  const isAnswered = selectedId !== null || timedOut;

  // Speak automatically when question loads if English prompt or listening mode
  useEffect(() => {
    if (!started || !current) return;
    if (current.mode === 'listen' || (current.mode === 'en-vi' && settings.autoSpeak)) {
      const t = window.setTimeout(() => {
        speakEnglish(current.target.word, settings.accent, settings.speechRate);
      }, 120);
      return () => window.clearTimeout(t);
    }
  }, [started, index, current, settings.autoSpeak, settings.accent, settings.speechRate]);

  const finishGame = useCallback(
    (finalStats?: {
      score: number;
      correct: number;
      wrong: number;
      maxCombo: number;
      missed: string[];
    }) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      const s = finalStats ?? {
        score,
        correct: correctCount,
        wrong: wrongCount,
        maxCombo,
        missed: missedIds,
      };
      sfx.victory(settings.soundEnabled);
      onFinish({
        gameId: 'blitz',
        score: s.score,
        xpGained: Math.max(10, s.correct * 12 + s.maxCombo * 4),
        correctCount: s.correct,
        wrongCount: s.wrong,
        maxCombo: s.maxCombo,
        missedWordIds: s.missed,
        durationSec: Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000)),
      });
    },
    [score, correctCount, wrongCount, maxCombo, missedIds, onFinish, settings.soundEnabled],
  );

  const handleAnswer = useCallback(
    (optionId: string | null) => {
      if (!current || isAnswered) return;
      const isTimeout = optionId === null;
      const isCorrect = !isTimeout && optionId === current.target.id;

      if (isTimeout) {
        setTimedOut(true);
      } else {
        setSelectedId(optionId);
      }

      if (isCorrect) {
        const nextCombo = combo + 1;
        const multiplier = nextCombo >= 10 ? 5 : nextCombo >= 6 ? 3 : nextCombo >= 3 ? 2 : 1;
        const timeBonus = secondsLimit > 0 ? Math.round((timeLeft / secondsLimit) * 50) : 20;
        const gained = (100 + timeBonus) * multiplier;
        setCombo(nextCombo);
        setMaxCombo((prev) => Math.max(prev, nextCombo));
        setScore((prev) => prev + gained);
        setCorrectCount((prev) => prev + 1);
        sfx.correct(settings.soundEnabled, nextCombo);

        const quality: SrsQuality =
          secondsLimit > 0 && timeLeft >= secondsLimit * 0.65 ? 'easy' : 'good';
        onWordResult(current.target.id, quality);
      } else {
        setCombo(0);
        setWrongCount((prev) => prev + 1);
        setMissedIds((prev) => [...prev, current.target.id]);
        setHearts((prev) => Math.max(0, prev - 1));
        sfx.wrong(settings.soundEnabled);
        onWordResult(current.target.id, 'again');
      }

      if (current.mode === 'vi-en' && settings.autoSpeak) {
        speakEnglish(current.target.word, settings.accent, settings.speechRate);
      }
    },
    [
      current,
      isAnswered,
      combo,
      secondsLimit,
      timeLeft,
      settings.soundEnabled,
      settings.autoSpeak,
      settings.accent,
      settings.speechRate,
      onWordResult,
    ],
  );

  const handleNext = useCallback(() => {
    if (!isAnswered) return;
    const outOfHearts = hearts <= 0;
    const isLast = index >= questions.length - 1;
    if (outOfHearts || isLast) {
      finishGame();
      return;
    }
    setIndex((prev) => prev + 1);
    setSelectedId(null);
    setTimedOut(false);
    setTimeLeft(secondsLimit);
  }, [isAnswered, hearts, index, questions.length, finishGame, secondsLimit]);

  // Countdown timer
  useEffect(() => {
    if (!started || secondsLimit <= 0 || isAnswered) return;
    const interval = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 0.1) {
          window.clearInterval(interval);
          handleAnswer(null);
          return 0;
        }
        return Math.max(0, Math.round((prev - 0.1) * 10) / 10);
      });
    }, 100);
    return () => window.clearInterval(interval);
  }, [started, secondsLimit, isAnswered, handleAnswer]);

  // Keyboard shortcuts: 1-4 answer, Space speak, Enter next
  useEffect(() => {
    if (!started || !current) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (!isAnswered && ['1', '2', '3', '4'].includes(e.key)) {
        const opt = current.options[Number(e.key) - 1];
        if (opt) handleAnswer(opt.id);
      } else if (e.key === 'Enter' && isAnswered) {
        e.preventDefault();
        handleNext();
      } else if (e.code === 'Space') {
        e.preventDefault();
        speakEnglish(current.target.word, settings.accent, settings.speechRate);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [started, current, isAnswered, handleAnswer, handleNext, settings.accent, settings.speechRate]);

  if (!started) {
    return (
      <div className="mx-auto max-w-xl animate-pop rounded-3xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900/90 sm:p-8">
        <button
          onClick={onExit}
          className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-indigo-500 dark:text-slate-400"
        >
          <ArrowLeft className="h-4 w-4" /> Quay lại
        </button>

        <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">
          Trắc Nghiệm Tốc Độ (Blitz Quiz)
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Phản xạ nhanh {queue.length} từ — giữ chuỗi combo để nhân điểm tới x5!
        </p>

        <div className="mt-6 space-y-5">
          <div>
            <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Chế độ hỏi
            </label>
            <div className="mt-2 grid grid-cols-2 gap-2.5">
              {[
                { id: 'mixed', label: 'Trộn đa giác quan', desc: 'Anh-Việt + Việt-Anh + Nghe' },
                { id: 'en-vi', label: 'Anh → Việt', desc: 'Nhìn từ, chọn nghĩa đúng' },
                { id: 'vi-en', label: 'Việt → Anh', desc: 'Nhìn nghĩa, chọn từ tiếng Anh' },
                { id: 'listen', label: 'Nghe → Chọn nghĩa', desc: 'Luyện phản xạ tai nghe' },
              ].map((item) => (
                <button
                  key={item.id}
                  onClick={() => setDirection(item.id as QuizDirection)}
                  className={`rounded-2xl border p-3.5 text-left transition ${
                    direction === item.id
                      ? 'border-indigo-500 bg-indigo-500/10 ring-2 ring-indigo-500/20'
                      : 'border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    {item.label}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {item.desc}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Thời gian mỗi câu
            </label>
            <div className="mt-2 grid grid-cols-3 gap-2.5">
              {[
                { val: 10, label: '10 giây (Gắt)' },
                { val: 15, label: '15 giây (Chuẩn)' },
                { val: 0, label: 'Thư giãn' },
              ].map((t) => (
                <button
                  key={t.val}
                  onClick={() => setSecondsLimit(t.val)}
                  className={`rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                    secondsLimit === t.val
                      ? 'border-indigo-500 bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <button
            onClick={() => startRound(direction, secondsLimit)}
            className="w-full rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-indigo-600/25 transition hover:brightness-110 active:scale-[0.99]"
          >
            Bắt đầu ngay ({queue.length} câu)
          </button>
        </div>
      </div>
    );
  }

  if (!current) return null;

  const multiplier = combo >= 10 ? 5 : combo >= 6 ? 3 : combo >= 3 ? 2 : 1;
  const pctTime = secondsLimit > 0 ? Math.max(0, (timeLeft / secondsLimit) * 100) : 100;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      {/* Top HUD */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900/90">
        <button
          onClick={onExit}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-rose-500 dark:text-slate-400"
        >
          <ArrowLeft className="h-4 w-4" /> Thoát
        </button>

        <div className="flex items-center gap-1">
          {[0, 1, 2].map((i) => (
            <Heart
              key={i}
              className={`h-5 w-5 transition ${
                i < hearts
                  ? 'fill-rose-500 text-rose-500'
                  : 'text-slate-300 dark:text-slate-700'
              }`}
            />
          ))}
        </div>

        <div className="flex items-center gap-3 text-xs font-bold">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${
              combo >= 3
                ? 'bg-amber-500/20 text-amber-500 ring-1 ring-amber-500/40'
                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            <Flame className="h-3.5 w-3.5" /> x{multiplier} ({combo})
          </span>
          <span className="font-mono text-sm text-indigo-600 dark:text-indigo-400">
            {score.toLocaleString()} pts
          </span>
          <span className="text-slate-400">
            {index + 1}/{questions.length}
          </span>
        </div>
      </div>

      {/* Timer Bar */}
      {secondsLimit > 0 && (
        <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
          <div
            className={`h-full transition-all duration-100 ${
              pctTime < 30
                ? 'bg-rose-500'
                : pctTime < 60
                  ? 'bg-amber-500'
                  : 'bg-gradient-to-r from-indigo-500 to-emerald-400'
            }`}
            style={{ width: `${pctTime}%` }}
          />
        </div>
      )}

      {/* Question Card */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900/90 sm:p-8">
        <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
          <span className="rounded-full bg-indigo-500/10 px-3 py-1 text-indigo-600 dark:text-indigo-300">
            {current.mode === 'en-vi'
              ? 'Chọn nghĩa tiếng Việt'
              : current.mode === 'vi-en'
                ? 'Chọn từ tiếng Anh'
                : 'Nghe phát âm và chọn nghĩa đúng'}
          </span>
          {secondsLimit > 0 && (
            <span className="inline-flex items-center gap-1 font-mono">
              <Timer className="h-3.5 w-3.5" /> {Math.ceil(timeLeft)}s
            </span>
          )}
        </div>

        <div className="my-7 text-center">
          {current.mode === 'listen' ? (
            <div className="flex flex-col items-center gap-3">
              <button
                onClick={() =>
                  speakEnglish(current.target.word, settings.accent, settings.speechRate)
                }
                className="flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/30 transition hover:scale-105 active:scale-95"
              >
                <Headphones className="h-9 w-9" />
              </button>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Bấm vào loa hoặc nhấn <kbd className="rounded bg-slate-200 px-1.5 py-0.5 dark:bg-slate-800">Space</kbd> để nghe lại
              </span>
              {isAnswered && (
                <div className="mt-1 text-xl font-extrabold text-indigo-500">
                  {current.target.word}{' '}
                  <span className="font-mono text-sm font-normal text-slate-400">
                    {current.target.phonetic}
                  </span>
                </div>
              )}
            </div>
          ) : current.mode === 'en-vi' ? (
            <div>
              <div className="flex items-center justify-center gap-3">
                <h3 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-4xl">
                  {current.target.word}
                </h3>
                <button
                  onClick={() =>
                    speakEnglish(current.target.word, settings.accent, settings.speechRate)
                  }
                  className="rounded-xl bg-slate-100 p-2.5 text-indigo-600 transition hover:bg-indigo-500 hover:text-white dark:bg-slate-800 dark:text-indigo-400"
                  title="Phát âm (Space)"
                >
                  <Volume2 className="h-5 w-5" />
                </button>
              </div>
              <div className="mt-2 flex items-center justify-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                {current.target.phonetic && (
                  <span className="font-mono text-indigo-500 dark:text-indigo-400">
                    {current.target.phonetic}
                  </span>
                )}
                {current.target.pos !== 'other' && (
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold dark:bg-slate-800">
                    {current.target.pos}
                  </span>
                )}
              </div>
            </div>
          ) : (
            <div>
              <h3 className="text-2xl font-extrabold text-slate-900 dark:text-white sm:text-3xl">
                {current.target.meaning}
              </h3>
              {current.target.pos !== 'other' && (
                <span className="mt-2 inline-block rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                  Loại từ: {current.target.pos}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Options */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {current.options.map((opt, idx) => {
            const isTarget = opt.id === current.target.id;
            const isPicked = selectedId === opt.id;
            let stateStyle =
              'border-slate-200 bg-slate-50/70 hover:border-indigo-400 hover:bg-indigo-50/50 dark:border-slate-800 dark:bg-slate-950/60 dark:hover:border-indigo-500/70 dark:hover:bg-slate-800/80';

            if (isAnswered) {
              if (isTarget) {
                stateStyle =
                  'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 ring-2 ring-emerald-500/30';
              } else if (isPicked) {
                stateStyle =
                  'border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-300 animate-shake';
              } else {
                stateStyle = 'border-slate-200/60 opacity-45 dark:border-slate-800/60';
              }
            }

            const label = current.mode === 'vi-en' ? opt.word : opt.meaning;

            return (
              <button
                key={opt.id}
                disabled={isAnswered}
                onClick={() => handleAnswer(opt.id)}
                className={`group flex items-center gap-3 rounded-2xl border p-4 text-left transition ${stateStyle}`}
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-200/80 font-mono text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {idx + 1}
                </span>
                <span className="flex-1 text-sm font-bold sm:text-base">{label}</span>
                {isAnswered && isTarget && (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />
                )}
                {isAnswered && isPicked && !isTarget && (
                  <XCircle className="h-5 w-5 shrink-0 text-rose-500" />
                )}
              </button>
            );
          })}
        </div>

        {/* Feedback & Context Panel */}
        {isAnswered && (
          <div className="mt-5 animate-pop rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/70">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-bold">
                {selectedId === current.target.id ? (
                  <span className="text-emerald-600 dark:text-emerald-400">
                    Chuẩn xác! +Lên cấp ghi nhớ
                  </span>
                ) : timedOut ? (
                  <span className="text-rose-500">
                    Hết giờ! Đáp án: {current.target.word} — {current.target.meaning}
                  </span>
                ) : (
                  <span className="text-rose-500">
                    Chưa đúng — Đã đánh dấu ôn lại sớm!
                  </span>
                )}
              </div>
              <button
                onClick={handleNext}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-indigo-500"
              >
                {hearts <= 0 || index >= questions.length - 1 ? 'Xem kết quả' : 'Câu tiếp (Enter)'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
            {current.target.example && (
              <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                <span className="font-semibold text-indigo-500">Ví dụ:</span> {current.target.example}
                {current.target.exampleVi ? ` — ${current.target.exampleVi}` : ''}
              </p>
            )}
            {current.target.note && (
              <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">
                Mẹo nhớ: {current.target.note}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
