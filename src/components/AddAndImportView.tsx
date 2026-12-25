import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Layers,
  Link2,
  Loader2,
  PackagePlus,
  Plus,
  Sparkles,
  Upload,
  Volume2,
  Wand2,
} from 'lucide-react';
import {
  AppSettings,
  NewWordInput,
  ParsedImportRow,
  PartOfSpeech,
  VocabWord,
} from '../types';
import { STARTER_PACKS } from '../data/starterDecks';
import {
  downloadTextFile,
  fetchGoogleSheetRows,
  getSampleCsvTemplate,
  parseCsvVocab,
  parseJsonVocab,
  parsePastedVocab,
} from '../utils/importer';
import { lookupEnglishWord } from '../utils/dictionaryApi';
import { speakEnglish } from '../utils/sound';

interface AddAndImportViewProps {
  existingWords: VocabWord[];
  decks: string[];
  settings: AppSettings;
  onAddWord: (input: NewWordInput, overwriteIfExists?: boolean) => 'added' | 'updated' | 'duplicate';
  onBulkImport: (rows: NewWordInput[], skipDuplicates: boolean) => { added: number; skipped: number };
  onToast: (message: string) => void;
}

type SubTab = 'manual' | 'import' | 'packs';

const POS_OPTIONS: Array<{ value: PartOfSpeech; label: string }> = [
  { value: 'noun', label: 'Danh từ (noun)' },
  { value: 'verb', label: 'Động từ (verb)' },
  { value: 'adj', label: 'Tính từ (adj)' },
  { value: 'adv', label: 'Trạng từ (adv)' },
  { value: 'phrase', label: 'Cụm từ / Phrasal Verb' },
  { value: 'idiom', label: 'Thành ngữ (idiom)' },
  { value: 'other', label: 'Khác' },
];

export const AddAndImportView: React.FC<AddAndImportViewProps> = ({
  existingWords,
  decks,
  settings,
  onAddWord,
  onBulkImport,
  onToast,
}) => {
  const [subTab, setSubTab] = useState<SubTab>('manual');

  // Manual form state
  const [word, setWord] = useState('');
  const [meaning, setMeaning] = useState('');
  const [phonetic, setPhonetic] = useState('');
  const [pos, setPos] = useState<PartOfSpeech>('other');
  const [deck, setDeck] = useState(decks[0] || 'Từ của tôi');
  const [example, setExample] = useState('');
  const [exampleVi, setExampleVi] = useState('');
  const [note, setNote] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [recentAdded, setRecentAdded] = useState<Array<{ word: string; meaning: string }>>([]);
  const wordInputRef = useRef<HTMLInputElement>(null);

  // Import state
  const [importMode, setImportMode] = useState<'paste' | 'file' | 'gsheet'>('paste');
  const [pasteText, setPasteText] = useState('');
  const [sheetUrl, setSheetUrl] = useState('');
  const [loadingSheet, setLoadingSheet] = useState(false);
  const [importDeck, setImportDeck] = useState('Google Sheet');
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [fileParsedRows, setFileParsedRows] = useState<ParsedImportRow[]>([]);
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [importError, setImportError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const duplicateMatch = useMemo(() => {
    const clean = word.trim().toLowerCase();
    if (!clean) return null;
    return existingWords.find((w) => w.word.trim().toLowerCase() === clean) ?? null;
  }, [word, existingWords]);

  const pastedPreview = useMemo(() => {
    if (!pasteText.trim()) return [];
    return parsePastedVocab(pasteText, importDeck, existingWords);
  }, [pasteText, importDeck, existingWords]);

  const activeImportRows = importMode === 'paste' ? pastedPreview : fileParsedRows;
  const newImportCount = activeImportRows.filter((r) => !r.isDuplicate).length;

  const handleAutoLookup = async () => {
    if (!word.trim()) {
      onToast('Gõ từ tiếng Anh trước để tra IPA & ví dụ nhé!');
      return;
    }
    setLookingUp(true);
    const info = await lookupEnglishWord(word);
    setLookingUp(false);
    if (!info) {
      onToast('Không tìm thấy tự động từ này (hoặc đang offline) — bạn có thể điền tay.');
      return;
    }
    if (info.phonetic) setPhonetic(info.phonetic);
    if (info.pos !== 'other') setPos(info.pos);
    if (info.example && !example.trim()) setExample(info.example);
    onToast('Đã tự động điền phiên âm IPA & ví dụ!');
  };

  const handleManualSubmit = (e: React.FormEvent, overwrite = false) => {
    e.preventDefault();
    if (!word.trim() || !meaning.trim()) {
      onToast('Vui lòng nhập đủ Từ tiếng Anh và Nghĩa tiếng Việt!');
      return;
    }
    const status = onAddWord(
      {
        word: word.trim(),
        meaning: meaning.trim(),
        phonetic: phonetic.trim(),
        pos,
        deck: deck.trim() || 'Từ của tôi',
        example: example.trim(),
        exampleVi: exampleVi.trim(),
        note: note.trim(),
      },
      overwrite,
    );

    if (status === 'duplicate') {
      onToast('Từ này đã có trong kho — nhấn "Cập nhật từ cũ" nếu muốn ghi đè.');
      return;
    }

    setRecentAdded((prev) => [{ word: word.trim(), meaning: meaning.trim() }, ...prev].slice(0, 6));
    setWord('');
    setMeaning('');
    setPhonetic('');
    setExample('');
    setExampleVi('');
    setNote('');
    onToast(status === 'updated' ? `Đã cập nhật từ "${word.trim()}"` : `Đã thêm từ "${word.trim()}" vào kho!`);
    window.setTimeout(() => wordInputRef.current?.focus(), 40);
  };

  const handleFilePicked = async (file: File | undefined) => {
    if (!file) return;
    setImportError('');
    setUploadedFileName(file.name);
    try {
      const content = await file.text();
      const lower = file.name.toLowerCase();
      let parsed: ParsedImportRow[] = [];
      if (lower.endsWith('.json')) {
        parsed = parseJsonVocab(content, importDeck, existingWords);
      } else if (lower.endsWith('.csv')) {
        parsed = parseCsvVocab(content, importDeck, existingWords);
      } else {
        parsed = parsePastedVocab(content, importDeck, existingWords);
      }
      if (parsed.length === 0) {
        setImportError('Không đọc được dòng từ vựng hợp lệ nào từ file này. Hãy kiểm tra định dạng.');
      }
      setFileParsedRows(parsed);
    } catch {
      setImportError('File không đúng định dạng hoặc bị lỗi JSON/CSV.');
      setFileParsedRows([]);
    }
  };

  const handleFetchGoogleSheet = async () => {
    if (!sheetUrl.trim()) {
      setImportError('Hãy dán đường dẫn Google Sheets trước.');
      return;
    }
    setImportError('');
    setLoadingSheet(true);
    try {
      const parsed = await fetchGoogleSheetRows(sheetUrl, importDeck, existingWords);
      if (parsed.length === 0) {
        setImportError('Không đọc được dòng từ vựng hợp lệ nào từ Google Sheet này.');
      } else {
        onToast(`Đã đọc ${parsed.length} từ từ Google Sheets!`);
      }
      setFileParsedRows(parsed);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Lỗi khi tải Google Sheets.');
      setFileParsedRows([]);
    } finally {
      setLoadingSheet(false);
    }
  };

  const handleConfirmImport = () => {
    if (activeImportRows.length === 0) return;
    const { added, skipped } = onBulkImport(activeImportRows, skipDuplicates);
    onToast(
      `Import thành công ${added} từ mới${skipped > 0 ? ` (bỏ qua ${skipped} từ trùng)` : ''}!`,
    );
    if (importMode === 'paste') {
      setPasteText('');
    } else {
      setFileParsedRows([]);
      setUploadedFileName('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const existingWordSet = useMemo(
    () => new Set(existingWords.map((w) => w.word.toLowerCase().trim())),
    [existingWords],
  );

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Header + Tabs */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            Thêm & Import Từ Mới
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Gõ tay nhanh từng từ, dán danh sách, tải file CSV/TXT/JSON hoặc đồng bộ trực tiếp từ Google Sheets
          </p>
        </div>

        <div className="inline-flex rounded-2xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
          {[
            { id: 'manual', label: 'Gõ tay', icon: Plus },
            { id: 'import', label: 'Import / Sheets', icon: Upload },
            { id: 'packs', label: 'Bộ từ của bạn', icon: PackagePlus },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setSubTab(t.id as SubTab)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  subTab === t.id
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-indigo-500 dark:text-slate-300'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: MANUAL ADD */}
      {subTab === 'manual' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <form
            onSubmit={(e) => handleManualSubmit(e, false)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                handleManualSubmit(e, Boolean(duplicateMatch));
              }
            }}
            className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/90 lg:col-span-2"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Từ tiếng Anh <span className="text-rose-500">*</span>
                </label>
                <div className="flex gap-1.5">
                  <input
                    ref={wordInputRef}
                    type="text"
                    value={word}
                    onChange={(e) => setWord(e.target.value)}
                    placeholder="vd: resilient"
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-bold text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => speakEnglish(word, settings.accent, settings.speechRate)}
                    disabled={!word.trim()}
                    className="shrink-0 rounded-xl border border-slate-300 px-2.5 text-slate-500 hover:border-indigo-500 hover:text-indigo-500 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300"
                    title="Nghe phát âm thử"
                  >
                    <Volume2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Nghĩa tiếng Việt <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={meaning}
                  onChange={(e) => setMeaning(e.target.value)}
                  placeholder="vd: kiên cường, mau hồi phục"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  required
                />
              </div>
            </div>

            {/* Auto-lookup bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-indigo-500/8 px-3.5 py-2.5 text-xs">
              <span className="text-slate-600 dark:text-slate-300">
                Lười gõ phiên âm & câu ví dụ? Bấm tự động tra từ điển Anh-Anh:
              </span>
              <button
                type="button"
                onClick={handleAutoLookup}
                disabled={lookingUp || !word.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-indigo-500 disabled:opacity-50"
              >
                {lookingUp ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Wand2 className="h-3.5 w-3.5" />
                )}
                Tự điền IPA & Ví dụ
              </button>
            </div>

            {duplicateMatch && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-700 dark:text-amber-300">
                <span>
                  Từ <strong>"{duplicateMatch.word}"</strong> đã tồn tại (nghĩa hiện tại: "{duplicateMatch.meaning}").
                </span>
                <button
                  type="button"
                  onClick={(e) => handleManualSubmit(e, true)}
                  className="rounded-lg bg-amber-500 px-3 py-1 font-bold text-slate-950 hover:bg-amber-400"
                >
                  Cập nhật từ cũ
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Phiên âm (IPA)
                </label>
                <input
                  type="text"
                  value={phonetic}
                  onChange={(e) => setPhonetic(e.target.value)}
                  placeholder="/rɪˈzɪl.jənt/"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Loại từ
                </label>
                <select
                  value={pos}
                  onChange={(e) => setPos(e.target.value as PartOfSpeech)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  {POS_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Bộ từ / Chủ đề
                </label>
                <input
                  list="existing-decks-list"
                  value={deck}
                  onChange={(e) => setDeck(e.target.value)}
                  placeholder="vd: Nhóm 1, Cụm từ..."
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
                <datalist id="existing-decks-list">
                  {decks.map((d) => (
                    <option key={d} value={d} />
                  ))}
                </datalist>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Câu ví dụ tiếng Anh (giúp nhớ ngữ cảnh)
                </label>
                <input
                  type="text"
                  value={example}
                  onChange={(e) => setExample(e.target.value)}
                  placeholder="vd: Daily practice builds proficiency."
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Mẹo nhớ / Ghi chú cá nhân
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="vd: ghi chú cách dùng..."
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <span className="text-[11px] text-slate-400">
                Mẹo: Nhấn <kbd className="rounded bg-slate-200 px-1.5 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-300">Ctrl + Enter</kbd> để lưu nhanh và nhập từ tiếp theo
              </span>
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-3 text-sm font-extrabold text-white shadow-lg shadow-indigo-600/25 transition hover:brightness-110 active:scale-[0.98]"
              >
                <Plus className="h-4 w-4" />
                Lưu & Thêm tiếp
              </button>
            </div>
          </form>

          {/* Recently Added Sidebar */}
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
            <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
              <Sparkles className="h-4 w-4 text-emerald-500" /> Vừa thêm trong phiên
            </h3>
            {recentAdded.length === 0 ? (
              <p className="mt-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Những từ bạn vừa gõ tay sẽ hiện tại đây để dễ kiểm tra. Tất cả từ mới tự động được đưa vào hàng đợi ôn tập ngay!
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {recentAdded.map((item, idx) => (
                  <li
                    key={`${item.word}-${idx}`}
                    className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-slate-950/70"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-bold text-slate-900 dark:text-white">
                        {item.word}
                      </div>
                      <div className="truncate text-emerald-600 dark:text-emerald-400">
                        {item.meaning}
                      </div>
                    </div>
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: BULK IMPORT */}
      {subTab === 'import' && (
        <div className="space-y-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex flex-wrap rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
              <button
                onClick={() => {
                  setImportMode('paste');
                  setImportError('');
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                  importMode === 'paste'
                    ? 'bg-white text-indigo-600 shadow-sm dark:bg-slate-900 dark:text-indigo-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <FileText className="h-3.5 w-3.5" /> Dán văn bản / Excel
              </button>
              <button
                onClick={() => {
                  setImportMode('file');
                  setImportError('');
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                  importMode === 'file'
                    ? 'bg-white text-indigo-600 shadow-sm dark:bg-slate-900 dark:text-indigo-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <FileSpreadsheet className="h-3.5 w-3.5" /> Tải file (.CSV, .TXT, .JSON)
              </button>
              <button
                onClick={() => {
                  setImportMode('gsheet');
                  setImportError('');
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                  importMode === 'gsheet'
                    ? 'bg-white text-indigo-600 shadow-sm dark:bg-slate-900 dark:text-indigo-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Link2 className="h-3.5 w-3.5" /> Link Google Sheets
              </button>
            </div>

            <button
              type="button"
              onClick={() =>
                downloadTextFile('lexirush-mau-import.csv', getSampleCsvTemplate(), 'text/csv;charset=utf-8')
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700 hover:border-indigo-500 hover:text-indigo-500 dark:border-slate-700 dark:text-slate-300"
            >
              <Download className="h-3.5 w-3.5" /> Tải file CSV mẫu
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                Đưa vào bộ từ (Deck) mặc định
              </label>
              <input
                list="import-decks-list"
                value={importDeck}
                onChange={(e) => setImportDeck(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <datalist id="import-decks-list">
                {decks.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
            </div>

            <div className="flex items-end">
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:border-slate-800 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={skipDuplicates}
                  onChange={(e) => setSkipDuplicates(e.target.checked)}
                  className="h-4 w-4 rounded accent-indigo-600"
                />
                Tự động bỏ qua các từ đã có sẵn trong kho
              </label>
            </div>
          </div>

          {importMode === 'paste' && (
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">
                Dán mỗi từ một dòng — hỗ trợ dấu <code className="text-indigo-500">-</code>,{' '}
                <code className="text-indigo-500">:</code>, <code className="text-indigo-500">|</code>,{' '}
                <code className="text-indigo-500">Tab</code> (copy thẳng từ Excel / Google Sheets / Quizlet)
              </label>
              <textarea
                rows={7}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder={`serendipity - sự tình cờ may mắn\nephemeral : phù du, ngắn ngủi\nresilient (adj) /rɪˈzɪl.jənt/ - kiên cường`}
                className="w-full rounded-2xl border border-slate-300 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          )}

          {importMode === 'file' && (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleFilePicked(e.dataTransfer.files[0]);
              }}
              onClick={() => fileInputRef.current?.click()}
              className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-indigo-400/50 bg-indigo-500/5 p-8 text-center transition hover:bg-indigo-500/10"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.txt,.json"
                onChange={(e) => handleFilePicked(e.target.files?.[0])}
                className="hidden"
              />
              <Upload className="h-9 w-9 text-indigo-500" />
              <div className="mt-3 text-sm font-bold text-slate-900 dark:text-white">
                {uploadedFileName
                  ? `Đã chọn: ${uploadedFileName}`
                  : 'Kéo thả file .CSV / .TXT / .JSON vào đây hoặc bấm để chọn'}
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Hỗ trợ bảng CSV (kể cả file tải từ Google Sheets cột Việt-Anh) hoặc file JSON sao lưu
              </p>
              {importError && (
                <p className="mt-2 text-xs font-bold text-rose-500">{importError}</p>
              )}
            </div>
          )}

          {importMode === 'gsheet' && (
            <div className="space-y-3 rounded-2xl border border-indigo-400/40 bg-indigo-500/5 p-5">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                Dán link Google Sheets công khai (hỗ trợ cả cột Việt–Anh hoặc Anh–Việt):
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="url"
                  value={sheetUrl}
                  onChange={(e) => setSheetUrl(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/.../edit?gid=..."
                  className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
                <button
                  type="button"
                  onClick={handleFetchGoogleSheet}
                  disabled={loadingSheet || !sheetUrl.trim()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  {loadingSheet ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Link2 className="h-4 w-4" />
                  )}
                  Tải từ Sheet
                </button>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Mẹo: Khi bạn thêm từ mới vào Google Sheet, chỉ cần dán lại link vào đây — web sẽ tự bỏ qua từ đã có và chỉ nạp thêm từ mới!
              </p>
              {importError && (
                <p className="text-xs font-bold text-rose-500">{importError}</p>
              )}
            </div>
          )}

          {/* Live Preview */}
          {activeImportRows.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Xem trước: <span className="text-indigo-500">{activeImportRows.length}</span> dòng đọc được ·{' '}
                  <span className="text-emerald-500">{newImportCount} từ mới</span>
                  {activeImportRows.length - newImportCount > 0 && (
                    <span className="text-amber-500">
                      {' '}
                      · {activeImportRows.length - newImportCount} trùng lặp
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleConfirmImport}
                  disabled={skipDuplicates && newImportCount === 0}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-md shadow-emerald-600/25 transition hover:bg-emerald-500 disabled:opacity-40"
                >
                  <Upload className="h-4 w-4" />
                  Import {skipDuplicates ? newImportCount : activeImportRows.length} từ vào kho
                </button>
              </div>

              <div className="max-h-64 overflow-auto rounded-2xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    <tr>
                      <th className="px-3 py-2">Tiếng Anh</th>
                      <th className="px-3 py-2">Nghĩa Tiếng Việt</th>
                      <th className="px-3 py-2">IPA / Bộ từ</th>
                      <th className="px-3 py-2">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {activeImportRows.slice(0, 80).map((row, i) => (
                      <tr key={`${row.word}-${i}`} className={row.isDuplicate ? 'opacity-55' : ''}>
                        <td className="px-3 py-2 font-bold text-slate-900 dark:text-white">
                          {row.word}
                        </td>
                        <td className="px-3 py-2 text-emerald-600 dark:text-emerald-400">
                          {row.meaning}
                        </td>
                        <td className="px-3 py-2 font-mono text-[11px] text-slate-500">
                          {row.phonetic ? `${row.phonetic} · ` : ''}
                          {row.deck}
                        </td>
                        <td className="px-3 py-2">
                          {row.isDuplicate ? (
                            <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                              Trùng
                            </span>
                          ) : (
                            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                              Mới
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: STARTER PACKS */}
      {subTab === 'packs' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {STARTER_PACKS.map((pack) => {
            const missingWords = pack.words.filter(
              (w) => !existingWordSet.has(w.word.toLowerCase().trim()),
            );
            const allAdded = missingWords.length === 0;

            return (
              <div
                key={pack.id}
                className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/10 px-2.5 py-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-300">
                      <Layers className="h-3 w-3" /> {pack.badge}
                    </span>
                    <span className="text-xs font-bold text-slate-400">
                      {pack.words.length} từ
                    </span>
                  </div>

                  <h3 className="mt-3 text-lg font-extrabold text-slate-900 dark:text-white">
                    {pack.name}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {pack.description}
                  </p>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {pack.words.slice(0, 6).map((w) => (
                      <span
                        key={w.word}
                        className="rounded-lg bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                      >
                        {w.word}
                      </span>
                    ))}
                    {pack.words.length > 6 && (
                      <span className="px-1 text-[11px] text-slate-400">
                        +{pack.words.length - 6} từ nữa
                      </span>
                    )}
                  </div>
                </div>

                <button
                  disabled={allAdded}
                  onClick={() => {
                    const { added } = onBulkImport(pack.words, true);
                    onToast(`Đã nạp ${added} từ từ "${pack.name}"!`);
                  }}
                  className={`mt-5 w-full rounded-xl py-2.5 text-xs font-extrabold transition ${
                    allAdded
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                      : 'bg-indigo-600 text-white hover:bg-indigo-500'
                  }`}
                >
                  {allAdded
                    ? '✓ Đã có đầy đủ trong kho của bạn'
                    : `Nạp thêm ${missingWords.length} từ vào kho`}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
