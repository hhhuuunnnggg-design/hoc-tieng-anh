import React, { useMemo, useState } from 'react';
import {
  Download,
  Edit3,
  Play,
  Plus,
  RotateCcw,
  Search,
  Star,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { AppSettings, GameId, PartOfSpeech, VocabWord } from '../types';
import {
  formatNextReview,
  getMasteryLabel,
  isWordDue,
  isWordWeak,
} from '../utils/srs';
import { downloadTextFile, exportWordsToCsv } from '../utils/importer';
import { speakEnglish } from '../utils/sound';

interface WordBankViewProps {
  words: VocabWord[];
  decks: string[];
  settings: AppSettings;
  onUpdateWord: (id: string, patch: Partial<VocabWord>) => void;
  onDeleteWord: (id: string) => void;
  onResetWordSrs: (id: string) => void;
  onToggleStar: (id: string) => void;
  onPlayCustomWords: (gameId: GameId, customQueue: VocabWord[]) => void;
  onGoAdd: () => void;
  onToast: (msg: string) => void;
}

type StatusFilter = 'all' | 'due' | 'weak' | 'starred' | 'mastered';
type SortKey = 'newest' | 'weakest' | 'due' | 'alpha';

const TONE_BADGE: Record<string, string> = {
  slate: 'bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  rose: 'bg-rose-500/15 text-rose-600 dark:text-rose-400',
  amber: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
  sky: 'bg-sky-500/15 text-sky-600 dark:text-sky-400',
  emerald: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
  violet: 'bg-violet-500/15 text-violet-600 dark:text-violet-400',
};

export const WordBankView: React.FC<WordBankViewProps> = ({
  words,
  decks,
  settings,
  onUpdateWord,
  onDeleteWord,
  onResetWordSrs,
  onToggleStar,
  onPlayCustomWords,
  onGoAdd,
  onToast,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [deckFilter, setDeckFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<SortKey>('newest');
  const [editing, setEditing] = useState<VocabWord | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = Date.now();
    const list = words.filter((w) => {
      if (deckFilter !== 'ALL' && w.deck !== deckFilter) return false;
      if (statusFilter === 'due' && !isWordDue(w, now)) return false;
      if (statusFilter === 'weak' && !isWordWeak(w)) return false;
      if (statusFilter === 'starred' && !w.starred) return false;
      if (statusFilter === 'mastered' && w.mastery < 4) return false;
      if (q) {
        const hay = `${w.word} ${w.meaning} ${w.phonetic} ${w.example} ${w.note} ${w.deck}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'alpha') return a.word.localeCompare(b.word);
      if (sortBy === 'weakest') return b.wrongCount - a.wrongCount || a.mastery - b.mastery;
      if (sortBy === 'due') return a.nextReview - b.nextReview;
      return b.createdAt - a.createdAt;
    });
    return list;
  }, [words, search, statusFilter, deckFilter, sortBy]);

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.word.trim() || !editing.meaning.trim()) return;
    onUpdateWord(editing.id, {
      word: editing.word.trim(),
      meaning: editing.meaning.trim(),
      phonetic: editing.phonetic.trim(),
      pos: editing.pos,
      deck: editing.deck.trim() || 'Chung',
      example: editing.example.trim(),
      exampleVi: editing.exampleVi.trim(),
      note: editing.note.trim(),
    });
    setEditing(null);
    onToast('Đã lưu chỉnh sửa từ vựng!');
  };

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            Kho Từ Vựng ({words.length})
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Quản lý, tìm kiếm, sửa từ, nghe phát âm và xuất sao lưu Excel CSV / JSON
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              downloadTextFile(
                `lexirush-words-${new Date().toISOString().slice(0, 10)}.csv`,
                exportWordsToCsv(filtered),
                'text/csv;charset=utf-8',
              );
              onToast(`Đã xuất ${filtered.length} từ ra file CSV!`);
            }}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:border-indigo-500 hover:text-indigo-500 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Download className="h-3.5 w-3.5" /> Xuất CSV
          </button>
          <button
            onClick={() => {
              downloadTextFile(
                `lexirush-backup-${new Date().toISOString().slice(0, 10)}.json`,
                JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), words }, null, 2),
                'application/json',
              );
              onToast('Đã tải file sao lưu JSON (kèm tiến độ SRS)!');
            }}
            disabled={words.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:border-indigo-500 hover:text-indigo-500 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Download className="h-3.5 w-3.5" /> Sao lưu JSON
          </button>
          <button
            onClick={onGoAdd}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-indigo-500"
          >
            <Plus className="h-4 w-4" /> Thêm từ
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="space-y-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm từ tiếng Anh, nghĩa tiếng Việt, ví dụ..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-4 pl-10 text-xs font-medium text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          <select
            value={deckFilter}
            onChange={(e) => setDeckFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-700 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="ALL">Tất cả bộ từ</option>
            {decks.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-700 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="newest">Mới thêm nhất</option>
            <option value="weakest">Hay sai nhất trước</option>
            <option value="due">Đến hạn ôn sớm nhất</option>
            <option value="alpha">A → Z</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'all', label: 'Tất cả' },
              { id: 'due', label: 'Cần ôn ngay' },
              { id: 'weak', label: 'Dễ quên' },
              { id: 'starred', label: 'Đã ghim ★' },
              { id: 'mastered', label: 'Thành thạo' },
            ].map((chip) => (
              <button
                key={chip.id}
                onClick={() => setStatusFilter(chip.id as StatusFilter)}
                className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                  statusFilter === chip.id
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>

          {filtered.length >= 1 && (
            <button
              onClick={() =>
                onPlayCustomWords(
                  filtered.length >= 4 ? 'blitz' : 'flashcard',
                  filtered.slice(0, 20),
                )
              }
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3.5 py-1.5 text-xs font-extrabold text-emerald-600 transition hover:bg-emerald-500 hover:text-white dark:text-emerald-400"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Ôn ngay {Math.min(20, filtered.length)} từ đang lọc
            </button>
          )}
        </div>
      </div>

      {/* Word Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 p-12 text-center dark:border-slate-700">
          <p className="text-sm font-bold text-slate-600 dark:text-slate-300">
            Không tìm thấy từ nào khớp bộ lọc hiện tại.
          </p>
          <button
            onClick={onGoAdd}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white"
          >
            <Plus className="h-4 w-4" /> Thêm từ mới ngay
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filtered.map((w) => {
            const badge = getMasteryLabel(w);
            const totalAttempts = w.correctCount + w.wrongCount;
            const acc =
              totalAttempts > 0 ? Math.round((w.correctCount / totalAttempts) * 100) : null;

            return (
              <div
                key={w.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-indigo-400/60 dark:border-slate-800 dark:bg-slate-900/90"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-extrabold text-slate-900 dark:text-white">
                          {w.word}
                        </span>
                        {w.phonetic && (
                          <span className="font-mono text-xs text-indigo-500 dark:text-indigo-400">
                            {w.phonetic}
                          </span>
                        )}
                        {w.pos !== 'other' && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                            {w.pos}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-sm font-bold text-emerald-600 dark:text-emerald-400">
                        {w.meaning}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        onClick={() => speakEnglish(w.word, settings.accent, settings.speechRate)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-indigo-500/15 hover:text-indigo-500"
                        title="Nghe phát âm"
                      >
                        <Volume2 className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => onToggleStar(w.id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-amber-500/15 hover:text-amber-500"
                        title="Ghim từ hay quên"
                      >
                        <Star
                          className={`h-4 w-4 ${w.starred ? 'fill-amber-400 text-amber-400' : ''}`}
                        />
                      </button>
                      <button
                        onClick={() => setEditing(w)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-500 dark:hover:bg-slate-800"
                        title="Chỉnh sửa"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => {
                          if (window.confirm(`Xóa từ "${w.word}" khỏi kho?`)) {
                            onDeleteWord(w.id);
                          }
                        }}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-500"
                        title="Xóa từ"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {w.example && (
                    <p className="mt-2 text-xs italic text-slate-500 dark:text-slate-400">
                      "{w.example}"
                    </p>
                  )}
                  {w.note && (
                    <p className="mt-1 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                      Mẹo: {w.note}
                    </p>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px] dark:border-slate-800">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`rounded-full px-2 py-0.5 font-bold ${TONE_BADGE[badge.tone]}`}>
                      {badge.label}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                      {w.deck}
                    </span>
                    <span className="text-slate-400">{formatNextReview(w)}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    {acc !== null && (
                      <span className="font-mono font-bold text-slate-500 dark:text-slate-400">
                        {acc}% ({w.correctCount}/{totalAttempts})
                      </span>
                    )}
                    <div className="flex gap-0.5" title={`Độ thành thạo: ${w.mastery}/5`}>
                      {[1, 2, 3, 4, 5].map((lvl) => (
                        <span
                          key={lvl}
                          className={`h-1.5 w-3 rounded-full ${
                            lvl <= w.mastery
                              ? 'bg-emerald-500'
                              : 'bg-slate-200 dark:bg-slate-700'
                          }`}
                        />
                      ))}
                    </div>
                    {w.lastReviewed !== null && (
                      <button
                        onClick={() => {
                          onResetWordSrs(w.id);
                          onToast(`Đã reset tiến độ nhớ của "${w.word}"`);
                        }}
                        className="text-slate-400 hover:text-indigo-500"
                        title="Reset tiến độ SRS để học lại từ đầu"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-lg animate-pop space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                Chỉnh sửa từ vựng
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-500">Tiếng Anh</label>
                <input
                  value={editing.word}
                  onChange={(e) => setEditing({ ...editing, word: e.target.value })}
                  required
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-500">Nghĩa Tiếng Việt</label>
                <input
                  value={editing.meaning}
                  onChange={(e) => setEditing({ ...editing, meaning: e.target.value })}
                  required
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-500">Phiên âm IPA</label>
                <input
                  value={editing.phonetic}
                  onChange={(e) => setEditing({ ...editing, phonetic: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-500">Loại từ</label>
                <select
                  value={editing.pos}
                  onChange={(e) => setEditing({ ...editing, pos: e.target.value as PartOfSpeech })}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  <option value="noun">noun</option>
                  <option value="verb">verb</option>
                  <option value="adj">adj</option>
                  <option value="adv">adv</option>
                  <option value="phrase">phrase</option>
                  <option value="idiom">idiom</option>
                  <option value="other">other</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-500">Bộ từ / Chủ đề</label>
              <input
                value={editing.deck}
                onChange={(e) => setEditing({ ...editing, deck: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-500">Câu ví dụ</label>
              <input
                value={editing.example}
                onChange={(e) => setEditing({ ...editing, example: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-500">Mẹo nhớ / Ghi chú</label>
              <input
                value={editing.note}
                onChange={(e) => setEditing({ ...editing, note: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-extrabold text-white hover:bg-indigo-500"
              >
                Lưu thay đổi
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
