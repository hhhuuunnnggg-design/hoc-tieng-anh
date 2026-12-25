import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Flame,
  Gamepad2,
  Moon,
  PlusCircle,
  Settings,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ActiveTab,
  AppSettings,
  GameId,
  GameResultPayload,
  NewWordInput,
  QueueFilter,
  SrsQuality,
  UserStats,
  VocabWord,
} from './types';
import {
  DEFAULT_STATS,
  loadSettings,
  loadStats,
  loadWords,
  recordActivityInStats,
  saveSettings,
  saveStats,
  saveWords,
} from './utils/storage';
import {
  applySrsReview,
  buildReviewQueue,
  calcLevelFromXp,
  createWordRecord,
} from './utils/srs';
import { getInitialStarterWords } from './data/starterDecks';
import { DashboardView } from './components/DashboardView';
import { AddAndImportView } from './components/AddAndImportView';
import { WordBankView } from './components/WordBankView';
import { SettingsModal } from './components/SettingsModal';
import { GameSummary } from './components/GameSummary';
import { BlitzQuizGame } from './components/games/BlitzQuizGame';
import { MemoryMatchGame } from './components/games/MemoryMatchGame';
import { TypingSpellGame } from './components/games/TypingSpellGame';
import { FlashcardSrsGame } from './components/games/FlashcardSrsGame';
import { WordMeteorGame } from './components/games/WordMeteorGame';

export default function App() {
  const [words, setWords] = useState<VocabWord[]>(() => loadWords());
  const [stats, setStats] = useState<UserStats>(() => loadStats());
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());

  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [selectedScope, setSelectedScope] = useState<QueueFilter>('smart');
  const [showSettings, setShowSettings] = useState(false);

  // Active game session state
  const [activeGame, setActiveGame] = useState<{
    gameId: GameId;
    queue: VocabWord[];
    sessionKey: number;
  } | null>(null);
  const [lastResult, setLastResult] = useState<{
    payload: GameResultPayload;
    previousBest: number;
  } | null>(null);

  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Persist changes
  useEffect(() => saveWords(words), [words]);
  useEffect(() => saveStats(stats), [stats]);
  useEffect(() => {
    saveSettings(settings);
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings]);

  const decks = useMemo(() => {
    const set = new Set<string>();
    words.forEach((w) => {
      if (w.deck.trim()) set.add(w.deck.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [words]);

  const levelInfo = useMemo(() => calcLevelFromXp(stats.xp), [stats.xp]);

  // SRS word update from any game
  const handleWordResult = useCallback((wordId: string, quality: SrsQuality) => {
    setWords((prev) =>
      prev.map((w) => (w.id === wordId ? applySrsReview(w, quality) : w)),
    );
    setStats((prev) =>
      recordActivityInStats(prev, {
        reviewed: 1,
        correct: quality === 'again' ? 0 : 1,
        xp: quality === 'again' ? 2 : quality === 'easy' ? 12 : 8,
      }),
    );
  }, []);

  const handleToggleStar = useCallback((wordId: string) => {
    setWords((prev) =>
      prev.map((w) => (w.id === wordId ? { ...w, starred: !w.starred } : w)),
    );
  }, []);

  const handleAddWord = useCallback(
    (input: NewWordInput, overwriteIfExists = false): 'added' | 'updated' | 'duplicate' => {
      const cleanWord = input.word.trim().toLowerCase();
      const existing = words.find((w) => w.word.trim().toLowerCase() === cleanWord);
      if (existing) {
        if (!overwriteIfExists) return 'duplicate';
        setWords((prev) =>
          prev.map((w) =>
            w.id === existing.id
              ? {
                  ...w,
                  meaning: input.meaning.trim(),
                  phonetic: input.phonetic?.trim() || w.phonetic,
                  pos: input.pos && input.pos !== 'other' ? input.pos : w.pos,
                  deck: input.deck?.trim() || w.deck,
                  example: input.example?.trim() || w.example,
                  exampleVi: input.exampleVi?.trim() || w.exampleVi,
                  note: input.note?.trim() || w.note,
                }
              : w,
          ),
        );
        return 'updated';
      }
      const created = createWordRecord(input);
      setWords((prev) => [created, ...prev]);
      return 'added';
    },
    [words],
  );

  const handleBulkImport = useCallback(
    (rows: NewWordInput[], skipDuplicates: boolean): { added: number; skipped: number } => {
      const existingSet = new Set(words.map((w) => w.word.trim().toLowerCase()));
      const seenBatch = new Set<string>();
      const toAdd: VocabWord[] = [];
      let skipped = 0;
      const now = Date.now();

      rows.forEach((r, idx) => {
        const key = r.word.trim().toLowerCase();
        if (!key || !r.meaning.trim()) return;
        if (skipDuplicates && (existingSet.has(key) || seenBatch.has(key))) {
          skipped += 1;
          return;
        }
        seenBatch.add(key);
        toAdd.push(createWordRecord(r, now + idx));
      });

      if (toAdd.length > 0) {
        setWords((prev) => [...toAdd, ...prev]);
      }
      return { added: toAdd.length, skipped };
    },
    [words],
  );

  const handleUpdateWord = useCallback((id: string, patch: Partial<VocabWord>) => {
    setWords((prev) => prev.map((w) => (w.id === id ? { ...w, ...patch } : w)));
  }, []);

  const handleDeleteWord = useCallback((id: string) => {
    setWords((prev) => prev.filter((w) => w.id !== id));
    showToast('Đã xóa từ khỏi kho');
  }, [showToast]);

  const handleResetWordSrs = useCallback((id: string) => {
    setWords((prev) =>
      prev.map((w) =>
        w.id === id
          ? {
              ...w,
              mastery: 0,
              ease: 2.5,
              intervalDays: 0,
              repetitions: 0,
              nextReview: Date.now(),
              lastReviewed: null,
              correctCount: 0,
              wrongCount: 0,
            }
          : w,
      ),
    );
  }, []);

  const startGameWithScope = useCallback(
    (gameId: GameId, overrideScope?: QueueFilter) => {
      const scope = overrideScope ?? selectedScope;
      const limit = gameId === 'match' ? 12 : gameId === 'meteor' ? 16 : 15;
      const queue = buildReviewQueue(words, scope, limit);
      const minNeeded = gameId === 'blitz' || gameId === 'meteor' ? 4 : gameId === 'match' ? 2 : 1;
      if (queue.length < minNeeded) {
        showToast(`Cần ít nhất ${minNeeded} từ trong nhóm này để chơi!`);
        return;
      }
      setLastResult(null);
      setActiveGame({ gameId, queue, sessionKey: Date.now() });
      setActiveTab('play');
    },
    [words, selectedScope, showToast],
  );

  const startGameWithCustomQueue = useCallback(
    (gameId: GameId, customQueue: VocabWord[]) => {
      if (customQueue.length === 0) return;
      setLastResult(null);
      setActiveGame({ gameId, queue: customQueue, sessionKey: Date.now() });
      setActiveTab('play');
    },
    [],
  );

  const handleGameFinish = useCallback(
    (result: GameResultPayload) => {
      const prevBest = stats.highScores[result.gameId] ?? 0;
      setStats((prev) =>
        recordActivityInStats(prev, {
          xp: result.xpGained,
          combo: result.maxCombo,
          gameId: result.gameId,
          score: result.score,
        }),
      );
      setLastResult({ payload: result, previousBest: prevBest });
    },
    [stats.highScores],
  );

  const handleResetAllData = useCallback(() => {
    const now = Date.now();
    const seeded = getInitialStarterWords().map((item, idx) =>
      createWordRecord(item, now - idx * 1000),
    );
    setWords(seeded);
    setStats({ ...DEFAULT_STATS, highScores: { ...DEFAULT_STATS.highScores }, dailyHistory: {} });
    setActiveGame(null);
    setLastResult(null);
    setActiveTab('home');
    showToast('Đã khôi phục dữ liệu về bộ từ khởi đầu!');
  }, [showToast]);

  const exitGame = () => {
    setActiveGame(null);
    setLastResult(null);
    setActiveTab('home');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/85 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-950/85">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <button
            onClick={exitGame}
            className="flex items-center gap-2.5 text-left"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 via-violet-500 to-emerald-500 text-base font-black text-white shadow-md shadow-indigo-500/25">
              L
            </div>
            <div>
              <div className="text-base font-extrabold leading-none tracking-tight text-slate-900 dark:text-white">
                LexiRush
              </div>
              <div className="text-[10px] font-semibold text-slate-400">
                Ôn từ vựng · SRS Game
              </div>
            </div>
          </button>

          {/* Desktop Navigation */}
          <nav className="hidden items-center gap-1 rounded-2xl border border-slate-200 bg-slate-100/70 p-1 dark:border-slate-800 dark:bg-slate-900 sm:flex">
            {[
              { id: 'home', label: 'Đấu trường', icon: Gamepad2 },
              { id: 'words', label: `Kho từ (${words.length})`, icon: BookOpen },
              { id: 'add', label: 'Thêm / Import', icon: PlusCircle },
            ].map((item) => {
              const Icon = item.icon;
              const isActive =
                activeTab === item.id || (activeTab === 'play' && item.id === 'home');
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveGame(null);
                    setLastResult(null);
                    setActiveTab(item.id as ActiveTab);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
                    isActive
                      ? 'bg-white text-indigo-600 shadow-sm dark:bg-slate-800 dark:text-indigo-400'
                      : 'text-slate-600 hover:text-indigo-500 dark:text-slate-300'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Right Utilities */}
          <div className="flex items-center gap-2">
            <div className="hidden items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-bold dark:border-slate-800 dark:bg-slate-900 md:flex">
              <span className="inline-flex items-center gap-1 text-amber-500">
                <Flame className="h-3.5 w-3.5" /> {stats.streak}
              </span>
              <span className="text-slate-300 dark:text-slate-700">|</span>
              <span className="inline-flex items-center gap-1 text-indigo-500">
                <Sparkles className="h-3.5 w-3.5" /> Lv.{levelInfo.level}
              </span>
            </div>

            <button
              onClick={() =>
                setSettings((s) => ({ ...s, soundEnabled: !s.soundEnabled }))
              }
              className="rounded-xl border border-slate-200 p-2 text-slate-500 transition hover:border-indigo-400 hover:text-indigo-500 dark:border-slate-800 dark:text-slate-400"
              title={settings.soundEnabled ? 'Tắt âm thanh game' : 'Bật âm thanh game'}
            >
              {settings.soundEnabled ? (
                <Volume2 className="h-4 w-4" />
              ) : (
                <VolumeX className="h-4 w-4" />
              )}
            </button>

            <button
              onClick={() =>
                setSettings((s) => ({
                  ...s,
                  theme: s.theme === 'dark' ? 'light' : 'dark',
                }))
              }
              className="rounded-xl border border-slate-200 p-2 text-slate-500 transition hover:border-indigo-400 hover:text-indigo-500 dark:border-slate-800 dark:text-slate-400"
              title="Đổi giao diện Sáng / Tối"
            >
              {settings.theme === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            <button
              onClick={() => setShowSettings(true)}
              className="rounded-xl border border-slate-200 p-2 text-slate-500 transition hover:border-indigo-400 hover:text-indigo-500 dark:border-slate-800 dark:text-slate-400"
              title="Cài đặt"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-4 pt-6 pb-24 sm:pb-12">
        {activeTab === 'home' && (
          <DashboardView
            words={words}
            stats={stats}
            dailyGoal={settings.dailyGoal}
            selectedScope={selectedScope}
            decks={decks}
            onScopeChange={setSelectedScope}
            onStartGame={startGameWithScope}
            onGoAdd={() => setActiveTab('add')}
            onGoWords={() => setActiveTab('words')}
          />
        )}

        {activeTab === 'words' && (
          <WordBankView
            words={words}
            decks={decks}
            settings={settings}
            onUpdateWord={handleUpdateWord}
            onDeleteWord={handleDeleteWord}
            onResetWordSrs={handleResetWordSrs}
            onToggleStar={handleToggleStar}
            onPlayCustomWords={startGameWithCustomQueue}
            onGoAdd={() => setActiveTab('add')}
            onToast={showToast}
          />
        )}

        {activeTab === 'add' && (
          <AddAndImportView
            existingWords={words}
            decks={decks}
            settings={settings}
            onAddWord={handleAddWord}
            onBulkImport={handleBulkImport}
            onToast={showToast}
          />
        )}

        {activeTab === 'play' && activeGame && (
          <>
            {lastResult ? (
              <GameSummary
                result={lastResult.payload}
                previousBest={lastResult.previousBest}
                allWords={words}
                settings={settings}
                onPlayAgain={() => startGameWithScope(activeGame.gameId)}
                onRetryMissed={(missedWords) => {
                  const targetGame =
                    missedWords.length < 4 &&
                    (activeGame.gameId === 'blitz' || activeGame.gameId === 'meteor')
                      ? 'typing'
                      : activeGame.gameId;
                  startGameWithCustomQueue(targetGame, missedWords);
                }}
                onBack={exitGame}
              />
            ) : (
              <div key={activeGame.sessionKey}>
                {activeGame.gameId === 'blitz' && (
                  <BlitzQuizGame
                    queue={activeGame.queue}
                    allWords={words}
                    settings={settings}
                    onWordResult={handleWordResult}
                    onFinish={handleGameFinish}
                    onExit={exitGame}
                  />
                )}
                {activeGame.gameId === 'match' && (
                  <MemoryMatchGame
                    queue={activeGame.queue}
                    settings={settings}
                    onWordResult={handleWordResult}
                    onFinish={handleGameFinish}
                    onExit={exitGame}
                  />
                )}
                {activeGame.gameId === 'typing' && (
                  <TypingSpellGame
                    queue={activeGame.queue}
                    settings={settings}
                    onWordResult={handleWordResult}
                    onFinish={handleGameFinish}
                    onExit={exitGame}
                  />
                )}
                {activeGame.gameId === 'flashcard' && (
                  <FlashcardSrsGame
                    queue={activeGame.queue}
                    settings={settings}
                    onWordResult={handleWordResult}
                    onToggleStar={handleToggleStar}
                    onFinish={handleGameFinish}
                    onExit={exitGame}
                  />
                )}
                {activeGame.gameId === 'meteor' && (
                  <WordMeteorGame
                    queue={activeGame.queue}
                    allWords={words}
                    settings={settings}
                    onWordResult={handleWordResult}
                    onFinish={handleGameFinish}
                    onExit={exitGame}
                  />
                )}
              </div>
            )}
          </>
        )}
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="fixed right-0 bottom-0 left-0 z-40 flex items-center justify-around border-t border-slate-200 bg-white/95 py-2 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/95 sm:hidden">
        {[
          { id: 'home', label: 'Đấu trường', icon: Gamepad2 },
          { id: 'words', label: 'Kho từ', icon: BookOpen },
          { id: 'add', label: 'Thêm/Import', icon: PlusCircle },
        ].map((item) => {
          const Icon = item.icon;
          const isActive =
            activeTab === item.id || (activeTab === 'play' && item.id === 'home');
          return (
            <button
              key={item.id}
              onClick={() => {
                setActiveGame(null);
                setLastResult(null);
                setActiveTab(item.id as ActiveTab);
              }}
              className={`flex flex-col items-center gap-0.5 px-4 py-1 text-[11px] font-bold ${
                isActive ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-500'
              }`}
            >
              <Icon className="h-5 w-5" />
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Settings Modal */}
      {showSettings && (
        <SettingsModal
          settings={settings}
          onChange={setSettings}
          onResetAllData={handleResetAllData}
          onClose={() => setShowSettings(false)}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed right-4 bottom-20 z-50 animate-pop rounded-2xl border border-indigo-500/30 bg-slate-900 px-4 py-3 text-xs font-bold text-white shadow-xl sm:bottom-6">
          {toast}
        </div>
      )}
    </div>
  );
}
