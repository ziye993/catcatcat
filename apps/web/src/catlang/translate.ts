import { TOKEN_BY_ID, EMOTION_BY_ID } from './lexicon';
import { mulberry32 } from './rng';
import type { CatSentence, TranslationResult } from './types';

export type TranslatorLevel = 0 | 1 | 2 | 3 | 4;

export const TRANSLATOR_LEVELS: { id: TranslatorLevel; label: string; hint: string }[] = [
  { id: 0, label: '未解锁', hint: '只能看见喵声和波形' },
  { id: 1, label: '初级', hint: '缺词、易把相近语义认错' },
  { id: 2, label: '中级', hint: '意思大致对，语气还软' },
  { id: 3, label: '高级', hint: '完整译出核心意思' },
  { id: 4, label: '精通', hint: '附带情绪标注' },
];

function flattenTokens(sentence: CatSentence): string[] {
  return sentence.segments.flatMap((seg) => seg.semanticTokens);
}

function compose(tokens: string[], loose: boolean): string {
  const words = tokens.map((id) => {
    const def = TOKEN_BY_ID[id];
    if (!def) return '……';
    return loose ? def.partial : def.gloss;
  });
  return loose ? words.join('……') : words.join('');
}

export function translateCatLanguage(
  sentence: CatSentence,
  translatorLevel: TranslatorLevel,
): TranslationResult {
  const tokens = flattenTokens(sentence);
  const rng = mulberry32(sentence.seed ^ (translatorLevel * 7919));
  const warnings: string[] = [];
  const missing: string[] = [];
  const recognized: string[] = [];

  if (translatorLevel === 0) {
    return {
      sentenceId: sentence.id,
      original: sentence,
      translated: '',
      confidence: 0,
      missingTokens: tokens,
      warnings: ['翻译模块尚未安装'],
      recognized: [],
    };
  }

  const known = tokens.filter((id) => {
    const chance =
      translatorLevel >= 3 ? 1 : translatorLevel === 2 ? 0.82 : 0.55;
    const ok = rng() < chance;
    if (ok) recognized.push(id);
    else missing.push(id);
    return ok;
  });

  const confused = known.map((id) => {
    if (translatorLevel === 1 && rng() < 0.45) {
      const relatedId = TOKEN_BY_ID[id]?.relatedId;
      if (relatedId && relatedId !== id) {
        warnings.push(`${id} 被认成相近概念 ${relatedId}`);
        return relatedId;
      }
    }
    return id;
  });

  let translated: string;
  let confidence: number;

  if (translatorLevel >= 3) {
    translated = sentence.translation;
    confidence = translatorLevel === 4 ? 0.96 : 0.9;
    if (translatorLevel === 4) {
      translated = `「${translated}」［${EMOTION_BY_ID[sentence.emotion].label}］`;
    } else {
      translated = `「${translated}」`;
    }
  } else if (translatorLevel === 2) {
    translated = `「${compose(confused.length ? confused : ['ATTENTION'], false)}」`;
    confidence = 0.68;
  } else {
    translated = `「${compose(confused.length ? confused : ['ATTENTION'], true)}」`;
    confidence = 0.38 + recognized.length * 0.04;
  }

  const coverage = tokens.length ? recognized.length / tokens.length : 0;
  confidence = Math.max(0.12, Math.min(0.99, confidence * (0.55 + coverage * 0.5)));

  return {
    sentenceId: sentence.id,
    original: sentence,
    translated,
    confidence,
    missingTokens: missing,
    warnings,
    recognized,
  };
}
