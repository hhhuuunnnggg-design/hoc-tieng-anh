import { AppSettings, UserStats, VocabWord } from '../types';
import { getInitialStarterWords } from '../data/starterDecks';
import { createWordRecord, getTodayDateKey } from './srs';

const KEYS = {
  WORDS: 'lexirush_words_v2',
  STATS: 'lexirush_stats_v2',
  SETTINGS: 'lexirush_settings_v1',
  INIT: 'lexirush_initialized_v2',
  LEGACY_WORDS_V1: 'lexirush_words_v1',
  LEGACY_INIT_V1: 'lexirush_initialized_v1',
} as const;

export const DEFAULT_SETTINGS: AppSettings = {
  soundEnabled: true,
  autoSpeak: true,
  accent: 'en-US',
  speechRate: 0.95,
  dailyGoal: 20,
  theme: 'dark',
};

export const DEFAULT_STATS: UserStats = {
  xp: 0,
  streak: 0,
  lastActiveDate: null,
  totalReviews: 0,
  totalCorrect: 0,
  bestCombo: 0,
  highScores: {
    blitz: 0,
    match: 0,
    typing: 0,
    flashcard: 0,
    meteor: 0,
  },
  dailyHistory: {},
};

export function loadWords(): VocabWord[] {
  try {
    const initialized = localStorage.getItem(KEYS.INIT);
    const raw = localStorage.getItem(KEYS.WORDS);
    if (initialized && raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed as VocabWord[];
      }
    }

    // Clear old v1 sample dataset so the Google Sheet dataset takes over cleanly
    localStorage.removeItem(KEYS.LEGACY_WORDS_V1);
    localStorage.removeItem(KEYS.LEGACY_INIT_V1);

    const now = Date.now();
    const seeded = getInitialStarterWords().map((item, idx) =>
      createWordRecord(item, now - idx * 1000),
    );
    localStorage.setItem(KEYS.INIT, '1');
    localStorage.setItem(KEYS.WORDS, JSON.stringify(seeded));
    return seeded;
  } catch {
    return [];
  }
}

export function saveWords(words: VocabWord[]): void {
  try {
    localStorage.setItem(KEYS.INIT, '1');
    localStorage.setItem(KEYS.WORDS, JSON.stringify(words));
  } catch {
    // Storage quota exceeded or restricted
  }
}

export function loadStats(): UserStats {
  try {
    const raw = localStorage.getItem(KEYS.STATS);
    if (!raw) return { ...DEFAULT_STATS, highScores: { ...DEFAULT_STATS.highScores }, dailyHistory: {} };
    const parsed = JSON.parse(raw) as Partial<UserStats>;
    return {
      ...DEFAULT_STATS,
      ...parsed,
      highScores: {
        ...DEFAULT_STATS.highScores,
        ...(parsed.highScores ?? {}),
      },
      dailyHistory: parsed.dailyHistory ?? {},
    };
  } catch {
    return { ...DEFAULT_STATS, highScores: { ...DEFAULT_STATS.highScores }, dailyHistory: {} };
  }
}

export function saveStats(stats: UserStats): void {
  try {
    localStorage.setItem(KEYS.STATS, JSON.stringify(stats));
  } catch {
    // Ignore
  }
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(KEYS.SETTINGS);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<AppSettings>) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(KEYS.SETTINGS, JSON.stringify(settings));
  } catch {
    // Ignore
  }
}

export function recordActivityInStats(
  prev: UserStats,
  delta: {
    reviewed?: number;
    correct?: number;
    xp?: number;
    combo?: number;
    gameId?: keyof UserStats['highScores'];
    score?: number;
  },
): UserStats {
  const today = getTodayDateKey();
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = getTodayDateKey(yesterdayDate);

  let streak = prev.streak;
  if (prev.lastActiveDate !== today) {
    if (prev.lastActiveDate === yesterday) {
      streak = prev.streak + 1;
    } else {
      streak = 1;
    }
  }

  const prevDay = prev.dailyHistory[today] ?? {
    date: today,
    reviewed: 0,
    correct: 0,
    xpEarned: 0,
  };

  const reviewedAdd = delta.reviewed ?? 0;
  const correctAdd = delta.correct ?? 0;
  const xpAdd = delta.xp ?? 0;

  const highScores = { ...prev.highScores };
  if (delta.gameId && typeof delta.score === 'number') {
    highScores[delta.gameId] = Math.max(highScores[delta.gameId] ?? 0, delta.score);
  }

  return {
    ...prev,
    xp: prev.xp + xpAdd,
    streak,
    lastActiveDate: today,
    totalReviews: prev.totalReviews + reviewedAdd,
    totalCorrect: prev.totalCorrect + correctAdd,
    bestCombo: Math.max(prev.bestCombo, delta.combo ?? 0),
    highScores,
    dailyHistory: {
      ...prev.dailyHistory,
      [today]: {
        date: today,
        reviewed: prevDay.reviewed + reviewedAdd,
        correct: prevDay.correct + correctAdd,
        xpEarned: prevDay.xpEarned + xpAdd,
      },
    },
  };
}
