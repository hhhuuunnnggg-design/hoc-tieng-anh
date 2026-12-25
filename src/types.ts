export type PartOfSpeech =
  | 'noun'
  | 'verb'
  | 'adj'
  | 'adv'
  | 'phrase'
  | 'idiom'
  | 'other';

export interface VocabWord {
  id: string;
  word: string;
  meaning: string;
  phonetic: string;
  pos: PartOfSpeech;
  example: string;
  exampleVi: string;
  deck: string;
  note: string;
  starred: boolean;
  createdAt: number;
  // SRS (SM-2) fields
  mastery: number; // 0 (New) -> 5 (Mastered)
  ease: number; // starts at 2.5
  intervalDays: number; // days until next review
  repetitions: number;
  nextReview: number; // epoch ms
  lastReviewed: number | null;
  correctCount: number;
  wrongCount: number;
}

export type NewWordInput = {
  word: string;
  meaning: string;
  phonetic?: string;
  pos?: PartOfSpeech;
  example?: string;
  exampleVi?: string;
  deck?: string;
  note?: string;
  starred?: boolean;
};

export type SrsQuality = 'again' | 'hard' | 'good' | 'easy';

export type GameId = 'blitz' | 'match' | 'typing' | 'flashcard' | 'meteor';

export type ActiveTab = 'home' | 'play' | 'words' | 'add';

export type QueueFilter = 'smart' | 'due' | 'weak' | 'starred' | 'all' | `deck:${string}`;

export interface AppSettings {
  soundEnabled: boolean;
  autoSpeak: boolean;
  accent: 'en-US' | 'en-GB';
  speechRate: number;
  dailyGoal: number;
  theme: 'dark' | 'light';
}

export interface DailyActivity {
  date: string; // YYYY-MM-DD
  reviewed: number;
  correct: number;
  xpEarned: number;
}

export interface UserStats {
  xp: number;
  streak: number;
  lastActiveDate: string | null; // YYYY-MM-DD
  totalReviews: number;
  totalCorrect: number;
  bestCombo: number;
  highScores: Record<GameId, number>;
  dailyHistory: Record<string, DailyActivity>;
}

export interface ParsedImportRow {
  word: string;
  meaning: string;
  phonetic: string;
  pos: PartOfSpeech;
  example: string;
  exampleVi: string;
  deck: string;
  note: string;
  isDuplicate: boolean;
}

export interface GameResultPayload {
  gameId: GameId;
  score: number;
  xpGained: number;
  correctCount: number;
  wrongCount: number;
  maxCombo: number;
  missedWordIds: string[];
  durationSec: number;
}
