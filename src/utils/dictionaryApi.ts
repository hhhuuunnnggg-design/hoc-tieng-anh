import { PartOfSpeech } from '../types';

export interface DictionaryLookupResult {
  phonetic: string;
  pos: PartOfSpeech;
  example: string;
}

function mapPos(raw?: string): PartOfSpeech {
  const s = (raw ?? '').toLowerCase();
  if (s === 'noun') return 'noun';
  if (s === 'verb') return 'verb';
  if (s === 'adjective') return 'adj';
  if (s === 'adverb') return 'adv';
  return 'other';
}

export async function lookupEnglishWord(word: string): Promise<DictionaryLookupResult | null> {
  const clean = word.trim().toLowerCase();
  if (!clean) return null;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(clean)}`,
      { signal: controller.signal },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as Array<{
      phonetic?: string;
      phonetics?: Array<{ text?: string }>;
      meanings?: Array<{
        partOfSpeech?: string;
        definitions?: Array<{ example?: string }>;
      }>;
    }>;

    const first = data[0];
    if (!first) return null;

    const phonetic =
      first.phonetic || first.phonetics?.find((p) => p.text && p.text.trim())?.text || '';
    const firstMeaning = first.meanings?.[0];
    const pos = mapPos(firstMeaning?.partOfSpeech);
    let example = '';
    for (const m of first.meanings ?? []) {
      const found = m.definitions?.find((d) => d.example && d.example.trim());
      if (found?.example) {
        example = found.example.trim();
        break;
      }
    }

    return { phonetic, pos, example };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeout);
  }
}
