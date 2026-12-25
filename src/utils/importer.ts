import type { ParsedImportRow, PartOfSpeech, VocabWord } from '../types';

const VALID_POS: Set<PartOfSpeech> = new Set([
  'noun',
  'verb',
  'adj',
  'adv',
  'phrase',
  'idiom',
  'other',
]);

function normalizePos(raw?: string): PartOfSpeech {
  const s = (raw ?? '').trim().toLowerCase().replace(/[().]/g, '');
  if (!s) return 'other';
  if (s === 'n' || s.startsWith('noun') || s === 'danh từ') return 'noun';
  if (s === 'v' || s.startsWith('verb') || s === 'động từ') return 'verb';
  if (s === 'adj' || s.startsWith('adjective') || s === 'tính từ') return 'adj';
  if (s === 'adv' || s.startsWith('adverb') || s === 'trạng từ') return 'adv';
  if (s.startsWith('phr') || s === 'cụm từ' || s === 'cụm động từ') return 'phrase';
  if (s.startsWith('idiom') || s === 'thành ngữ') return 'idiom';
  return VALID_POS.has(s as PartOfSpeech) ? (s as PartOfSpeech) : 'other';
}

function parseCsvLine(line: string, delimiter = ','): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

/**
 * Extracts Google Spreadsheet ID and optional gid from any docs.google.com/spreadsheets URL.
 */
export function extractGoogleSheetIds(url: string): { sheetId: string; gid: string | null } | null {
  const clean = url.trim();
  const idMatch = clean.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (!idMatch) return null;
  const gidMatch = clean.match(/[?#&]gid=(\d+)/);
  return {
    sheetId: idMatch[1],
    gid: gidMatch ? gidMatch[1] : null,
  };
}

interface GvizTable {
  cols?: Array<{ label?: string }>;
  rows?: Array<{ c?: Array<{ v?: unknown; f?: string } | null> }>;
}

/**
 * Loads a public Google Sheet directly in the browser via CORS-free JSONP (gviz/tq).
 * Automatically handles both English-first and Vietnamese-first sheet layouts.
 */
export async function fetchGoogleSheetRows(
  sheetUrl: string,
  defaultDeck: string,
  existingWords: VocabWord[],
): Promise<ParsedImportRow[]> {
  const ids = extractGoogleSheetIds(sheetUrl);
  if (!ids) {
    throw new Error('Link không đúng định dạng Google Sheets (thiếu /spreadsheets/d/...).');
  }

  const gidParam = ids.gid ? `&gid=${ids.gid}` : '';
  const cbName = `__lexiSheet_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  const payload = await new Promise<{ status?: string; table?: GvizTable }>((resolve, reject) => {
    const win = window as unknown as Record<string, unknown>;
    const script = document.createElement('script');
    let settled = false;

    const cleanup = () => {
      delete win[cbName];
      script.remove();
    };

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(
        new Error(
          'Hết thời gian tải Google Sheet. Kiểm tra quyền chia sẻ ("Bất kỳ ai có đường liên kết đều có thể xem").',
        ),
      );
    }, 12000);

    win[cbName] = (data: { status?: string; table?: GvizTable }) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      cleanup();
      resolve(data);
    };

    script.onerror = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      cleanup();
      reject(
        new Error(
          'Không kết nối được tới Google Sheet. Đảm bảo sheet đang mở công khai ("Bất kỳ ai có liên kết đều có thể xem").',
        ),
      );
    };

    script.src = `https://docs.google.com/spreadsheets/d/${ids.sheetId}/gviz/tq?tqx=responseHandler:${cbName}${gidParam}`;
    document.head.appendChild(script);
  });

  if (payload.status !== 'ok' || !payload.table) {
    throw new Error('Google Sheet không trả về dữ liệu hợp lệ (có thể đang ở chế độ riêng tư).');
  }

  const colLabels = (payload.table.cols ?? []).map((c) => (c.label ?? '').trim());
  const rawRows = (payload.table.rows ?? []).map((r) =>
    (r.c ?? []).map((cell) => {
      if (!cell || cell.v === null || cell.v === undefined) return '';
      return String(cell.f ?? cell.v).trim();
    }),
  );

  const csvLines = [colLabels, ...rawRows]
    .filter((row) => row.some((cell) => cell.length > 0))
    .map((row) => row.map((cell) => escapeCsvCell(cell)).join(','));

  return parseCsvVocab(csvLines.join('\n'), defaultDeck, existingWords);
}

/**
 * Parses pasted text in Quizlet / Excel / plain note formats:
 *   word - meaning
 *   word : meaning
 *   word \t meaning
 *   word | meaning | phonetic | example | deck
 *   word = meaning
 *   word -> meaning
 */
export function parsePastedVocab(
  rawText: string,
  defaultDeck: string,
  existingWords: VocabWord[],
): ParsedImportRow[] {
  const existingSet = new Set(existingWords.map((w) => w.word.toLowerCase().trim()));
  const seenInBatch = new Set<string>();
  const lines = rawText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#') && !l.startsWith('//'));

  const results: ParsedImportRow[] = [];

  for (const line of lines) {
    let parts: string[] = [];

    if (line.includes('\t')) {
      parts = line.split('\t').map((p) => p.trim());
    } else if (line.includes('|')) {
      parts = line.split('|').map((p) => p.trim());
    } else if (/\s+->\s+/.test(line)) {
      parts = line.split(/\s+->\s+/).map((p) => p.trim());
    } else if (/\s+[-–—]\s+/.test(line)) {
      const idx = line.search(/\s+[-–—]\s+/);
      const first = line.slice(0, idx).trim();
      const rest = line.slice(idx).replace(/^\s+[-–—]\s+/, '').trim();
      parts = [first, rest];
    } else if (line.includes(':')) {
      const idx = line.indexOf(':');
      parts = [line.slice(0, idx).trim(), line.slice(idx + 1).trim()];
    } else if (line.includes('=')) {
      const idx = line.indexOf('=');
      parts = [line.slice(0, idx).trim(), line.slice(idx + 1).trim()];
    } else if (line.includes(';')) {
      parts = line.split(';').map((p) => p.trim());
    } else if (line.includes(',')) {
      parts = parseCsvLine(line, ',');
    }

    if (parts.length < 2) continue;

    // Strip optional numbering like "1. resilient"
    let word = parts[0].replace(/^\d+[.)]\s*/, '').trim();
    let phonetic = '';
    let pos: PartOfSpeech = 'other';

    // Extract inline phonetic like "resilient /rɪˈzɪl.jənt/"
    const ipaMatch = word.match(/(\/[^/]+\/)/);
    if (ipaMatch) {
      phonetic = ipaMatch[1];
      word = word.replace(ipaMatch[1], '').trim();
    }

    // Extract inline POS like "resilient (adj)"
    const posMatch = word.match(/\(([^)]+)\)\s*$/);
    if (posMatch) {
      pos = normalizePos(posMatch[1]);
      word = word.replace(posMatch[0], '').trim();
    }

    const meaning = (parts[1] ?? '').trim();
    if (!word || !meaning) continue;

    if (!phonetic && parts[2]) {
      if (parts[2].startsWith('/')) {
        phonetic = parts[2];
      } else if (/^(n|v|adj|adv|noun|verb|phrase|idiom)$/i.test(parts[2])) {
        pos = normalizePos(parts[2]);
      } else {
        phonetic = parts[2].length <= 28 ? parts[2] : '';
      }
    }

    const example =
      parts[3] ??
      (parts[2] && !parts[2].startsWith('/') && parts[2].length > 28 ? parts[2] : '');
    const deck = (parts[4] || defaultDeck || 'Import').trim();
    const note = (parts[5] || '').trim();

    const key = word.toLowerCase();
    const isDuplicate = existingSet.has(key) || seenInBatch.has(key);
    seenInBatch.add(key);

    results.push({
      word,
      meaning,
      phonetic,
      pos,
      example,
      exampleVi: '',
      deck,
      note,
      isDuplicate,
    });
  }

  return results;
}

export function parseCsvVocab(
  rawCsv: string,
  defaultDeck: string,
  existingWords: VocabWord[],
): ParsedImportRow[] {
  const cleaned = rawCsv.replace(/^\uFEFF/, '');
  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length === 0) return [];

  const sampleLine = lines.find((l) => l.includes(',') || l.includes(';') || l.includes('\t')) ?? lines[0];
  const delimiter =
    (sampleLine.match(/;/g)?.length ?? 0) > (sampleLine.match(/,/g)?.length ?? 0)
      ? ';'
      : sampleLine.includes('\t')
        ? '\t'
        : ',';

  // Scan top 5 lines to detect real header row (handles title rows like "HỌC TỪ VỰNG TIẾNG ANH" above headers)
  const WORD_HEADERS = ['word', 'english', 'term', 'vocab', 'từ', 'tu', 'từ tiếng anh', 'tiếng anh'];
  const MEANING_HEADERS = [
    'meaning',
    'vietnamese',
    'definition',
    'nghĩa',
    'nghia',
    'nghĩa tiếng việt',
    'tiếng việt',
    'nhập tiếng việt',
  ];
  const PHONETIC_HEADERS = ['phonetic', 'ipa', 'pronunciation', 'phiên âm', 'phien am'];

  let headerRowIdx = -1;
  let headerCells: string[] = [];

  const matchesAny = (cell: string, list: string[]) =>
    list.some((k) => cell === k || (k.length >= 4 && cell.includes(k)));

  for (let i = 0; i < Math.min(5, lines.length); i++) {
    const cells = parseCsvLine(lines[i], delimiter).map((h) => h.toLowerCase().trim());
    const hasKnownHeader = cells.some(
      (h) =>
        matchesAny(h, WORD_HEADERS) ||
        matchesAny(h, MEANING_HEADERS) ||
        matchesAny(h, PHONETIC_HEADERS),
    );
    if (hasKnownHeader) {
      headerRowIdx = i;
      headerCells = cells;
      break;
    }
  }

  let colWord = 0;
  let colMeaning = 1;
  let colPhonetic = 2;
  let colPos = 3;
  let colExample = 4;
  let colDeck = 5;
  let colNote = 6;
  let startIndex = 0;

  if (headerRowIdx >= 0) {
    startIndex = headerRowIdx + 1;
    const findIdx = (names: string[]) => headerCells.findIndex((h) => matchesAny(h, names));
    const iw = findIdx(WORD_HEADERS);
    const im = findIdx(MEANING_HEADERS);
    const ip = findIdx(PHONETIC_HEADERS);
    const ipos = findIdx(['pos', 'type', 'part_of_speech', 'loại từ', 'loai tu']);
    const iex = findIdx(['example', 'sentence', 'ví dụ', 'vi du']);
    const ideck = findIdx(['deck', 'topic', 'category', 'bộ từ', 'chủ đề']);
    const inote = findIdx(['note', 'mnemonic', 'tip', 'ghi chú', 'mẹo nhớ']);

    if (im >= 0 && (iw < 0 || iw === im)) {
      // Vietnamese-first Google Sheet (e.g. col B = Nhập tiếng việt, col C = English / #REF!, col D = Phiên âm)
      colMeaning = im;
      colWord = im + 1;
    } else {
      colWord = iw >= 0 ? iw : 0;
      colMeaning = im >= 0 ? im : 1;
    }
    colPhonetic = ip;
    colPos = ipos;
    colExample = iex;
    colDeck = ideck;
    colNote = inote;
  }

  const existingSet = new Set(existingWords.map((w) => w.word.toLowerCase().trim()));
  const seen = new Set<string>();
  const rows: ParsedImportRow[] = [];

  for (let i = startIndex; i < lines.length; i++) {
    const cells = parseCsvLine(lines[i], delimiter);
    const word = (cells[colWord] ?? '').trim();
    const meaning = (cells[colMeaning] ?? '').trim();
    if (!word || !meaning) continue;
    if (word.startsWith('#') || meaning.startsWith('#')) continue; // Skip spreadsheet error cells like #REF!, #N/A

    const key = word.toLowerCase();
    const isDuplicate = existingSet.has(key) || seen.has(key);
    seen.add(key);

    rows.push({
      word,
      meaning,
      phonetic: colPhonetic >= 0 ? (cells[colPhonetic] ?? '').trim() : '',
      pos: colPos >= 0 ? normalizePos(cells[colPos]) : 'other',
      example: colExample >= 0 ? (cells[colExample] ?? '').trim() : '',
      exampleVi: '',
      deck: (colDeck >= 0 ? (cells[colDeck] ?? '').trim() : '') || defaultDeck || 'Import',
      note: colNote >= 0 ? (cells[colNote] ?? '').trim() : '',
      isDuplicate,
    });
  }

  return rows;
}

export function parseJsonVocab(
  rawJson: string,
  defaultDeck: string,
  existingWords: VocabWord[],
): ParsedImportRow[] {
  const parsed = JSON.parse(rawJson) as unknown;
  const list: unknown[] = Array.isArray(parsed)
    ? parsed
    : typeof parsed === 'object' && parsed !== null && Array.isArray((parsed as { words?: unknown[] }).words)
      ? (parsed as { words: unknown[] }).words
      : [];

  const existingSet = new Set(existingWords.map((w) => w.word.toLowerCase().trim()));
  const seen = new Set<string>();
  const rows: ParsedImportRow[] = [];

  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const word = String(obj.word ?? obj.english ?? obj.term ?? '').trim();
    const meaning = String(obj.meaning ?? obj.vietnamese ?? obj.definition ?? '').trim();
    if (!word || !meaning) continue;

    const key = word.toLowerCase();
    const isDuplicate = existingSet.has(key) || seen.has(key);
    seen.add(key);

    rows.push({
      word,
      meaning,
      phonetic: String(obj.phonetic ?? obj.ipa ?? '').trim(),
      pos: normalizePos(String(obj.pos ?? obj.type ?? '')),
      example: String(obj.example ?? '').trim(),
      exampleVi: String(obj.exampleVi ?? '').trim(),
      deck: String(obj.deck ?? obj.topic ?? defaultDeck ?? 'Import').trim() || 'Import',
      note: String(obj.note ?? '').trim(),
      isDuplicate,
    });
  }

  return rows;
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function exportWordsToCsv(words: VocabWord[]): string {
  const header = ['word', 'meaning', 'phonetic', 'pos', 'example', 'deck', 'note'];
  const lines = [header.join(',')];
  for (const w of words) {
    lines.push(
      [w.word, w.meaning, w.phonetic, w.pos, w.example, w.deck, w.note]
        .map((c) => escapeCsvCell(c || ''))
        .join(','),
    );
  }
  return '\uFEFF' + lines.join('\r\n');
}

export function getSampleCsvTemplate(): string {
  return (
    '\uFEFF' +
    [
      'word,meaning,phonetic,pos,example,deck,note',
      'resilient,"kiên cường, nhanh hồi phục",/rɪˈzɪl.jənt/,adj,She proved remarkably resilient after the setback.,IELTS,Nhớ re-silient = bật dậy lại',
      'procrastinate,"trì hoãn, chần chừ",/prəˈkræs.tɪ.neɪt/,verb,Stop procrastinating and review 10 words now!,Giao tiếp,pro + crastinus (ngày mai)',
      'bottleneck,"nút thắt cổ chai, điểm nghẽn",/ˈbɒt.əl.nek/,noun,Database queries became our main performance bottleneck.,Công việc & IT,Cổ chai (bottle + neck)',
    ].join('\r\n')
  );
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
