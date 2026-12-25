import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Flame,
  Keyboard,
  MousePointerClick,
  Pause,
  Play,
  Shield,
  Sparkles,
} from 'lucide-react';
import { AppSettings, GameResultPayload, SrsQuality, VocabWord } from '../../types';
import { shuffleArray } from '../../utils/srs';
import { sfx, speakEnglish } from '../../utils/sound';

interface WordMeteorGameProps {
  queue: VocabWord[];
  allWords: VocabWord[];
  settings: AppSettings;
  onWordResult: (wordId: string, quality: SrsQuality) => void;
  onFinish: (result: GameResultPayload) => void;
  onExit: () => void;
}

interface ActiveMeteor {
  uid: string;
  word: VocabWord;
  x: number; // percentage 14..86
  y: number; // percentage 0..100
  speed: number; // % per second
}

interface LaserEffect {
  id: string;
  targetX: number;
  targetY: number;
}

export const WordMeteorGame: React.FC<WordMeteorGameProps> = ({
  queue,
  allWords,
  settings,
  onWordResult,
  onFinish,
  onExit,
}) => {
  const [controlMode, setControlMode] = useState<'type' | 'tap'>('type');
  const [started, setStarted] = useState(false);
  const [paused, setPaused] = useState(false);

  const [meteors, setMeteors] = useState<ActiveMeteor[]>([]);
  const [lasers, setLasers] = useState<LaserEffect[]>([]);
  const [input, setInput] = useState('');
  const [shields, setShields] = useState(5);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [destroyedCount, setDestroyedCount] = useState(0);
  const [lastAlert, setLastAlert] = useState<string>('');

  const inputRef = useRef<HTMLInputElement>(null);
  const deckRef = useRef<VocabWord[]>([]);
  const nextSpawnIndexRef = useRef(0);
  const spawnTimerRef = useRef(0);
  const startTimeRef = useRef(Date.now());
  const finishedRef = useRef(false);

  const statsRef = useRef({
    score: 0,
    combo: 0,
    maxCombo: 0,
    destroyed: 0,
    wrong: 0,
    shields: 5,
    missed: [] as string[],
  });

  const targetTotal = Math.min(Math.max(queue.length, 8), 20);
  const choicePool = useMemo(
    () => (allWords.length >= 4 ? allWords : queue),
    [allWords, queue],
  );

  const triggerFinish = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    const st = statsRef.current;
    sfx.victory(settings.soundEnabled);
    onFinish({
      gameId: 'meteor',
      score: st.score,
      xpGained: Math.max(15, st.destroyed * 14 + st.maxCombo * 4),
      correctCount: st.destroyed,
      wrongCount: st.wrong,
      maxCombo: st.maxCombo,
      missedWordIds: st.missed,
      durationSec: Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000)),
    });
  }, [onFinish, settings.soundEnabled]);

  const startGame = (mode: 'type' | 'tap') => {
    setControlMode(mode);
    const expanded: VocabWord[] = [];
    while (expanded.length < targetTotal) {
      expanded.push(...shuffleArray(queue));
    }
    deckRef.current = expanded.slice(0, targetTotal);
    nextSpawnIndexRef.current = 0;
    spawnTimerRef.current = 0;
    finishedRef.current = false;
    startTimeRef.current = Date.now();
    statsRef.current = {
      score: 0,
      combo: 0,
      maxCombo: 0,
      destroyed: 0,
      wrong: 0,
      shields: 5,
      missed: [],
    };
    setMeteors([]);
    setLasers([]);
    setInput('');
    setShields(5);
    setScore(0);
    setCombo(0);
    setDestroyedCount(0);
    setLastAlert('');
    setPaused(false);
    setStarted(true);
    window.setTimeout(() => inputRef.current?.focus(), 80);
  };

  const spawnMeteor = useCallback((existing: ActiveMeteor[]): ActiveMeteor | null => {
    if (nextSpawnIndexRef.current >= deckRef.current.length) return null;
    const word = deckRef.current[nextSpawnIndexRef.current];
    nextSpawnIndexRef.current += 1;

    // Pick X spaced away from top meteors
    let x = 18 + Math.random() * 64;
    for (let attempt = 0; attempt < 6; attempt++) {
      const candidate = 16 + Math.random() * 68;
      const tooClose = existing.some((m) => m.y < 30 && Math.abs(m.x - candidate) < 20);
      if (!tooClose) {
        x = candidate;
        break;
      }
    }

    const waveBoost = Math.min(5, Math.floor(nextSpawnIndexRef.current / 5) * 1.1);
    return {
      uid: `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      word,
      x,
      y: 4,
      speed: 7.5 + waveBoost + Math.random() * 2.2,
    };
  }, []);

  const destroyMeteor = useCallback(
    (meteor: ActiveMeteor) => {
      setMeteors((prev) => prev.filter((m) => m.uid !== meteor.uid));
      const laserId = `l_${Date.now()}_${Math.random()}`;
      setLasers((prev) => [...prev, { id: laserId, targetX: meteor.x, targetY: meteor.y }]);
      window.setTimeout(() => {
        setLasers((prev) => prev.filter((l) => l.id !== laserId));
      }, 360);

      const st = statsRef.current;
      st.combo += 1;
      st.maxCombo = Math.max(st.maxCombo, st.combo);
      st.destroyed += 1;
      const altitudeBonus = Math.round((100 - meteor.y) * 1.2);
      st.score += 120 + altitudeBonus + st.combo * 20;

      setCombo(st.combo);
      setDestroyedCount(st.destroyed);
      setScore(st.score);
      setLastAlert(`+${meteor.word.word}`);

      sfx.laser(settings.soundEnabled);
      if (settings.autoSpeak) {
        speakEnglish(meteor.word.word, settings.accent, settings.speechRate);
      }
      onWordResult(meteor.word.id, 'good');
    },
    [onWordResult, settings.soundEnabled, settings.autoSpeak, settings.accent, settings.speechRate],
  );

  // Game loop
  useEffect(() => {
    if (!started || paused) return;
    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;
      spawnTimerRef.current -= dt;

      setMeteors((prev) => {
        const next: ActiveMeteor[] = [];
        let hitCount = 0;
        const hitWords: VocabWord[] = [];

        for (const m of prev) {
          const ny = m.y + m.speed * dt;
          if (ny >= 89) {
            hitCount += 1;
            hitWords.push(m.word);
          } else {
            next.push({ ...m, y: ny });
          }
        }

        if (hitCount > 0) {
          const st = statsRef.current;
          st.shields = Math.max(0, st.shields - hitCount);
          st.combo = 0;
          st.wrong += hitCount;
          hitWords.forEach((hw) => {
            st.missed.push(hw.id);
            onWordResult(hw.id, 'again');
          });
          setShields(st.shields);
          setCombo(0);
          setLastAlert(`Bỏ lỡ: ${hitWords[0].word} (${hitWords[0].meaning})`);
          sfx.wrong(settings.soundEnabled);

          if (st.shields <= 0) {
            window.setTimeout(triggerFinish, 120);
          }
        }

        // Spawn logic: maintain 1-3 active meteors on screen
        const shouldSpawn =
          nextSpawnIndexRef.current < deckRef.current.length &&
          (next.length === 0 || (spawnTimerRef.current <= 0 && next.length < 3));

        if (shouldSpawn) {
          const created = spawnMeteor(next);
          if (created) {
            next.push(created);
            spawnTimerRef.current = controlMode === 'type' ? 3.2 : 2.6;
          }
        }

        if (
          next.length === 0 &&
          nextSpawnIndexRef.current >= deckRef.current.length &&
          statsRef.current.shields > 0
        ) {
          window.setTimeout(triggerFinish, 250);
        }

        return next;
      });

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [started, paused, controlMode, spawnMeteor, onWordResult, settings.soundEnabled, triggerFinish]);

  // Lowest meteor (primary target for Tap mode & visual lock-on)
  const lockedMeteor = useMemo(() => {
    if (meteors.length === 0) return null;
    return meteors.reduce((lowest, cur) => (cur.y > lowest.y ? cur : lowest), meteors[0]);
  }, [meteors]);

  // Options for Tap Mode based on lockedMeteor
  const tapOptions = useMemo(() => {
    if (!lockedMeteor) return [];
    const others = shuffleArray(
      choicePool.filter((w) => w.id !== lockedMeteor.word.id),
    ).slice(0, 3);
    return shuffleArray([lockedMeteor.word, ...others]);
  }, [lockedMeteor?.uid, choicePool]);

  const handleTypingChange = (val: string) => {
    setInput(val);
    const clean = val.trim().toLowerCase();
    if (!clean) return;
    const match = meteors.find((m) => m.word.word.trim().toLowerCase() === clean);
    if (match) {
      destroyMeteor(match);
      setInput('');
    }
  };

  const handleTypingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = input.trim().toLowerCase();
    if (!clean) return;
    const match = meteors.find((m) => m.word.word.trim().toLowerCase() === clean);
    if (match) {
      destroyMeteor(match);
      setInput('');
    } else {
      sfx.wrong(settings.soundEnabled);
      setInput('');
    }
  };

  const handleTapChoice = (wordId: string) => {
    if (!lockedMeteor || paused) return;
    if (wordId === lockedMeteor.word.id) {
      destroyMeteor(lockedMeteor);
    } else {
      const st = statsRef.current;
      st.combo = 0;
      st.wrong += 1;
      st.missed.push(lockedMeteor.word.id);
      setCombo(0);
      sfx.wrong(settings.soundEnabled);
      onWordResult(lockedMeteor.word.id, 'again');
    }
  };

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
          Mưa Từ Vựng (Word Meteor)
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Bảo vệ lá chắn bằng cách bắn hạ thiên thạch nghĩa tiếng Việt trước khi rơi xuống đất!
        </p>

        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            onClick={() => startGame('type')}
            className="flex flex-col items-start rounded-2xl border-2 border-indigo-500/40 bg-indigo-500/10 p-5 text-left transition hover:border-indigo-500 hover:bg-indigo-500/15"
          >
            <Keyboard className="h-7 w-7 text-indigo-500" />
            <div className="mt-3 text-base font-extrabold text-slate-900 dark:text-white">
              Gõ phím bắn Laser
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Dành cho máy tính. Gõ đúng từ tiếng Anh — tự động khóa mục tiêu & khai hỏa!
            </p>
          </button>

          <button
            onClick={() => startGame('tap')}
            className="flex flex-col items-start rounded-2xl border-2 border-emerald-500/40 bg-emerald-500/10 p-5 text-left transition hover:border-emerald-500 hover:bg-emerald-500/15"
          >
            <MousePointerClick className="h-7 w-7 text-emerald-500" />
            <div className="mt-3 text-base font-extrabold text-slate-900 dark:text-white">
              Chọn nhanh bắn Laser
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Dành cho điện thoại hoặc phản xạ nhanh. Bấm đúng đáp án để hạ thiên thạch gần nhất!
            </p>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      {/* HUD */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900/90">
        <div className="flex items-center gap-3">
          <button
            onClick={onExit}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-rose-500 dark:text-slate-400"
          >
            <ArrowLeft className="h-4 w-4" /> Thoát
          </button>
          <button
            onClick={() => setPaused((p) => !p)}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
          >
            {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            {paused ? 'Tiếp tục' : 'Tạm dừng'}
          </button>
        </div>

        <div className="flex items-center gap-1">
          {[0, 1, 2, 3, 4].map((i) => (
            <Shield
              key={i}
              className={`h-4 w-4 transition ${
                i < shields
                  ? 'fill-sky-400 text-sky-400'
                  : 'text-slate-300 dark:text-slate-700'
              }`}
            />
          ))}
        </div>

        <div className="flex items-center gap-3 text-xs font-bold">
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-1 text-amber-500">
            <Flame className="h-3.5 w-3.5" /> x{combo}
          </span>
          <span className="text-slate-500 dark:text-slate-400">
            Hạ {destroyedCount}/{targetTotal}
          </span>
          <span className="font-mono text-sm text-indigo-500">{score.toLocaleString()}</span>
        </div>
      </div>

      {/* Space Arena */}
      <div className="relative h-[380px] overflow-hidden rounded-3xl border border-indigo-500/30 bg-gradient-to-b from-slate-950 via-indigo-950/90 to-slate-950 shadow-2xl sm:h-[420px]">
        {/* Decorative grid */}
        <div
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'radial-gradient(circle at 2px 2px, rgba(165, 180, 252, 0.45) 1px, transparent 0)',
            backgroundSize: '36px 36px',
          }}
        />

        {/* Laser Beams SVG */}
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
          {lasers.map((l) => (
            <line
              key={l.id}
              x1="50"
              y1="94"
              x2={l.targetX}
              y2={l.targetY}
              stroke="#34d399"
              className="animate-laser"
            />
          ))}
        </svg>

        {/* Falling Meteors */}
        {meteors.map((m) => {
          const isLocked = lockedMeteor?.uid === m.uid;
          const isDanger = m.y > 68;
          const firstLetter = m.word.word[0] ?? '';
          const maskedRest = '•'.repeat(Math.max(1, Math.min(8, m.word.word.length - 1)));

          return (
            <div
              key={m.uid}
              style={{
                left: `${m.x}%`,
                top: `${m.y}%`,
                transform: 'translate(-50%, -50%)',
              }}
              className={`absolute max-w-[190px] rounded-2xl border px-3.5 py-2 text-center shadow-lg backdrop-blur-md transition-colors ${
                isDanger
                  ? 'border-rose-400 bg-rose-950/85 text-rose-100 shadow-rose-500/30'
                  : isLocked
                    ? 'border-amber-400 bg-indigo-950/90 text-white shadow-amber-400/20 ring-2 ring-amber-400/40'
                    : 'border-indigo-400/50 bg-slate-900/85 text-slate-100'
              }`}
            >
              <div className="text-xs font-bold leading-snug sm:text-sm">{m.word.meaning}</div>
              <div className="mt-0.5 font-mono text-[10px] tracking-widest text-indigo-300">
                {firstLetter}
                {maskedRest} ({m.word.word.length})
              </div>
            </div>
          );
        })}

        {/* Status Toast inside Arena */}
        {lastAlert && (
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 rounded-full bg-slate-900/80 px-3 py-1 text-xs font-bold text-emerald-300 ring-1 ring-emerald-400/30">
            {lastAlert}
          </div>
        )}

        {/* Base Shield & Turret */}
        <div className="absolute right-0 bottom-0 left-0 flex items-center justify-center border-t-2 border-sky-400/40 bg-sky-500/10 py-2">
          <div className="flex items-center gap-1.5 rounded-full bg-slate-900/90 px-4 py-1 text-xs font-bold text-sky-300 ring-1 ring-sky-400/40">
            <Sparkles className="h-3.5 w-3.5" /> Lá chắn phòng thủ ({shields}/5)
          </div>
        </div>

        {paused && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm">
            <button
              onClick={() => setPaused(false)}
              className="inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-6 py-3 text-sm font-extrabold text-white shadow-lg"
            >
              <Play className="h-4 w-4" /> Tiếp tục chiến đấu
            </button>
          </div>
        )}
      </div>

      {/* Controls */}
      {controlMode === 'type' ? (
        <form onSubmit={handleTypingSubmit} className="flex gap-2.5">
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => handleTypingChange(e.target.value)}
            disabled={paused}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="Gõ từ tiếng Anh để bắn hạ thiên thạch..."
            className="flex-1 rounded-2xl border-2 border-indigo-500/40 bg-white px-5 py-3.5 font-mono text-base font-bold text-slate-900 outline-none focus:border-indigo-500 dark:bg-slate-900 dark:text-white"
          />
          <button
            type="submit"
            className="rounded-2xl bg-indigo-600 px-6 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-indigo-600/25 hover:bg-indigo-500"
          >
            Bắn!
          </button>
        </form>
      ) : (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {tapOptions.map((opt) => (
            <button
              key={opt.id}
              onClick={() => handleTapChoice(opt.id)}
              className="rounded-2xl border border-slate-200 bg-white px-4 py-3.5 text-sm font-extrabold text-slate-900 shadow-sm transition hover:border-indigo-500 hover:bg-indigo-500/10 active:scale-95 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
            >
              {opt.word}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
