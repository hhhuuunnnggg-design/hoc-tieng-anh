import type { QueueFilter, SrsQuality, VocabWord } from '../types';

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export function createWordRecord(
  input: {
    word: string;
    meaning: string;
    phonetic?: string;
    pos?: VocabWord['pos'];
    example?: string;
    exampleVi?: string;
    deck?: string;
    note?: string;
    starred?: boolean;
  },
  now = Date.now(),
): VocabWord {
  return {
    id: `w_${now.toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    word: input.word.trim(),
    meaning: input.meaning.trim(),
    phonetic: (input.phonetic ?? '').trim(),
    pos: input.pos ?? 'other',
    example: (input.example ?? '').trim(),
    exampleVi: (input.exampleVi ?? '').trim(),
    deck: (input.deck ?? '').trim() || 'Chung',
    note: (input.note ?? '').trim(),
    starred: Boolean(input.starred),
    createdAt: now,
    mastery: 0,
    ease: 2.5,
    intervalDays: 0,
    repetitions: 0,
    nextReview: now, // Due immediately for first active recall
    lastReviewed: null,
    correctCount: 0,
    wrongCount: 0,
  };
}

/**
 * SM-2 Spaced Repetition update.
 * - 'again': resets repetition, schedules in 1 minute (keeps forgetting curve tight!)
 * - 'hard': small step, reduces ease slightly
 * - 'good': standard SM-2 progression (1d -> 6d -> interval * ease)
 * - 'easy': accelerated progression, bumps ease
 */
export function applySrsReview(
  word: VocabWord,
  quality: SrsQuality,
  now = Date.now(),
): VocabWord {
  let ease = word.ease || 2.5;
  let repetitions = word.repetitions || 0;
  let intervalDays = word.intervalDays || 0;
  let mastery = word.mastery || 0;
  let nextReview = now;
  let correctCount = word.correctCount || 0;
  let wrongCount = word.wrongCount || 0;

  if (quality === 'again') {
    repetitions = 0;
    intervalDays = 0;
    ease = Math.max(1.3, ease - 0.2);
    mastery = Math.max(1, Math.min(mastery, 1)); // Marked "Hay quên / Dễ quên"
    nextReview = now + 1 * MINUTE_MS;
    wrongCount += 1;
  } else if (quality === 'hard') {
    correctCount += 1;
    ease = Math.max(1.3, ease - 0.14);
    if (repetitions === 0) {
      intervalDays = 0.01; // ~15 minutes
      nextReview = now + 15 * MINUTE_MS;
      repetitions = 1;
      mastery = Math.max(mastery, 1);
    } else {
      intervalDays = Math.max(1, Math.round(intervalDays * 1.2 * 10) / 10);
      nextReview = now + intervalDays * DAY_MS;
      repetitions += 1;
      mastery = Math.min(5, Math.max(mastery, 2));
    }
  } else if (quality === 'good') {
    correctCount += 1;
    if (repetitions === 0) {
      intervalDays = 1;
    } else if (repetitions === 1) {
      intervalDays = 4;
    } else {
      intervalDays = Math.max(1, Math.round(intervalDays * ease));
    }
    repetitions += 1;
    nextReview = now + intervalDays * DAY_MS;
    mastery = Math.min(5, mastery + 1);
  } else {
    // easy
    correctCount += 1;
    ease = Math.min(3.2, ease + 0.15);
    if (repetitions === 0) {
      intervalDays = 3;
    } else if (repetitions === 1) {
      intervalDays = 8;
    } else {
      intervalDays = Math.max(2, Math.round(intervalDays * ease * 1.3));
    }
    repetitions += 1;
    nextReview = now + intervalDays * DAY_MS;
    mastery = Math.min(5, mastery + (mastery < 3 ? 2 : 1));
  }

  return {
    ...word,
    ease: Math.round(ease * 100) / 100,
    intervalDays,
    repetitions,
    mastery,
    nextReview,
    lastReviewed: now,
    correctCount,
    wrongCount,
  };
}

export function previewIntervals(word: VocabWord): Record<SrsQuality, string> {
  const now = Date.now();
  const formatDelta = (target: number) => {
    const diffMs = Math.max(0, target - now);
    const mins = Math.round(diffMs / MINUTE_MS);
    if (mins < 60) return `${Math.max(1, mins)} phút`;
    const hours = Math.round(mins / 60);
    if (hours < 24) return `${hours} giờ`;
    const days = Math.round(diffMs / DAY_MS);
    return `${days} ngày`;
  };
  return {
    again: formatDelta(applySrsReview(word, 'again', now).nextReview),
    hard: formatDelta(applySrsReview(word, 'hard', now).nextReview),
    good: formatDelta(applySrsReview(word, 'good', now).nextReview),
    easy: formatDelta(applySrsReview(word, 'easy', now).nextReview),
  };
}

export function isWordDue(word: VocabWord, now = Date.now()): boolean {
  return word.nextReview <= now;
}

export function isWordWeak(word: VocabWord): boolean {
  if (word.wrongCount === 0 && word.correctCount === 0) return false;
  const total = word.correctCount + word.wrongCount;
  const accuracy = total > 0 ? word.correctCount / total : 0;
  return word.wrongCount > 0 && (word.mastery <= 2 || accuracy < 0.72);
}

export function getMasteryLabel(word: VocabWord): {
  label: string;
  tone: 'slate' | 'rose' | 'amber' | 'sky' | 'emerald' | 'violet';
} {
  if (word.lastReviewed === null && word.mastery === 0) {
    return { label: 'Từ mới', tone: 'slate' };
  }
  if (isWordWeak(word) || word.mastery <= 1) {
    return { label: 'Dễ quên', tone: 'rose' };
  }
  if (word.mastery === 2) {
    return { label: 'Đang nhớ', tone: 'amber' };
  }
  if (word.mastery === 3) {
    return { label: 'Khá chắc', tone: 'sky' };
  }
  if (word.mastery === 4) {
    return { label: 'Thành thạo', tone: 'emerald' };
  }
  return { label: 'Ghi sâu', tone: 'violet' };
}

export function formatNextReview(word: VocabWord, now = Date.now()): string {
  if (word.lastReviewed === null) return 'Chưa ôn';
  const diff = word.nextReview - now;
  if (diff <= 0) return 'Cần ôn ngay';
  const mins = Math.round(diff / MINUTE_MS);
  if (mins < 60) return `Sau ${Math.max(1, mins)} phút`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `Sau ${hours} giờ`;
  const days = Math.round(diff / DAY_MS);
  return `Sau ${days} ngày`;
}

/**
 * Selects words prioritized by forgetting-curve urgency:
 * 1. Weak + overdue words
 * 2. Overdue words (most overdue first)
 * 3. New words (never reviewed)
 * 4. Remaining words (lowest mastery first)
 */
export function filterWordsByScope(
  words: VocabWord[],
  scope: QueueFilter,
  now = Date.now(),
): VocabWord[] {
  if (scope === 'all' || scope === 'smart') return [...words];
  if (scope === 'due') {
    const due = words.filter((w) => isWordDue(w, now));
    return due.length > 0 ? due : [...words];
  }
  if (scope === 'weak') {
    const weak = words.filter((w) => isWordWeak(w) || w.mastery <= 1);
    return weak.length > 0 ? weak : [...words];
  }
  if (scope === 'starred') {
    const starred = words.filter((w) => w.starred);
    return starred.length > 0 ? starred : [...words];
  }
  if (scope.startsWith('deck:')) {
    const deckName = scope.slice(5);
    return words.filter((w) => w.deck === deckName);
  }
  return [...words];
}

export function buildReviewQueue(
  words: VocabWord[],
  scope: QueueFilter,
  limit = 15,
  now = Date.now(),
): VocabWord[] {
  const pool = filterWordsByScope(words, scope, now);
  if (pool.length === 0) return [];

  // Score each word by urgency + tiny random jitter so sessions feel fresh
  const scored = pool.map((w) => {
    let priority = 0;
    const overdue = w.nextReview <= now;
    if (isWordWeak(w)) priority += 60;
    if (overdue && w.lastReviewed !== null) {
      const overdueDays = Math.min(14, (now - w.nextReview) / DAY_MS);
      priority += 45 + overdueDays * 3;
    }
    if (w.lastReviewed === null) priority += 30;
    if (w.starred) priority += 18;
    priority += (5 - w.mastery) * 6;
    priority += Math.random() * 14;
    return { w, priority };
  });

  scored.sort((a, b) => b.priority - a.priority);
  return scored.slice(0, Math.min(limit, scored.length)).map((item) => item.w);
}

export function calcLevelFromXp(xp: number): {
  level: number;
  currentXpInLevel: number;
  xpForNextLevel: number;
  progressPct: number;
  rankTitle: string;
} {
  let level = 1;
  let remaining = Math.max(0, xp);
  let needed = 120;
  while (remaining >= needed) {
    remaining -= needed;
    level += 1;
    needed = Math.round(120 + (level - 1) * 55);
  }
  const titles = [
    'Tân Binh',
    'Người Khám Phá',
    'Thợ Săn Từ Vựng',
    'Chiến Binh Ngôn Ngữ',
    'Bậc Thầy Trí Nhớ',
    'Huyền Thoại Lexicon',
  ];
  const rankTitle = titles[Math.min(titles.length - 1, Math.floor((level - 1) / 2))];
  return {
    level,
    currentXpInLevel: remaining,
    xpForNextLevel: needed,
    progressPct: Math.min(100, Math.round((remaining / needed) * 100)),
    rankTitle,
  };
}

export function getTodayDateKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
