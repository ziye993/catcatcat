import { INTENSITY_MARKS, PHRASES, SKIP_CHARS, TOKEN_DEFS } from './lexicon';
import type { CatEmotion, ParsedChinese } from './types';

const KEYWORDS = TOKEN_DEFS.flatMap((def) =>
  def.keywords.map((word) => ({ word, token: def.id })),
).sort((a, b) => b.word.length - a.word.length);

const PHRASE_LIST = [...PHRASES].sort((a, b) => b.pattern.length - a.pattern.length);

function inferEmotion(text: string, tokens: string[]): CatEmotion {
  if (/怕|吓|不敢|恐怖/.test(text)) return 'afraid';
  if (/生气|讨厌|滚|哼|不许|咬|烦/.test(text)) return 'angry';
  if (/开心|喜欢|嘿嘿|哈哈|耶|爱你|贴贴/.test(text)) return 'happy';
  if (/饿|困|累|难过|委屈|伤心|冷/.test(text)) return 'sad';
  if (/[?？]|吗|呢|怎么|为什么|什么/.test(text) || tokens.includes('QUESTION')) return 'question';
  return 'neutral';
}

function intensityOf(text: string): number {
  let score = 0.5;
  for (const ch of text) {
    if (INTENSITY_MARKS.has(ch)) score += 0.12;
  }
  if (/饿|讨厌|爱|超级/.test(text)) score += 0.08;
  return Math.max(0.35, Math.min(1, score));
}

function pushUniqueRun(tokens: string[], next: string[]) {
  for (const token of next) {
    if (tokens[tokens.length - 1] === token) continue;
    tokens.push(token);
  }
}

export function parseChinese(raw: string): ParsedChinese {
  const text = raw.trim();
  const warnings: string[] = [];
  if (!text) {
    return { text, tokens: [], emotion: 'neutral', intensity: 0.5, warnings: ['请输入一句中文'] };
  }

  const tokens: string[] = [];
  let i = 0;
  while (i < text.length) {
    const rest = text.slice(i);
    const phrase = PHRASE_LIST.find((item) => rest.startsWith(item.pattern));
    if (phrase) {
      pushUniqueRun(tokens, phrase.tokens);
      i += phrase.pattern.length;
      continue;
    }
    const kw = KEYWORDS.find((item) => rest.startsWith(item.word));
    if (kw) {
      pushUniqueRun(tokens, [kw.token]);
      i += kw.word.length;
      continue;
    }
    const ch = text[i];
    if (SKIP_CHARS.has(ch) || INTENSITY_MARKS.has(ch)) {
      i += 1;
      continue;
    }
    i += 1;
  }

  if (tokens.length === 0) {
    tokens.push('ATTENTION');
    warnings.push('词库没有覆盖这句话，先用含混的「注意」语气表达。');
  }

  return {
    text,
    tokens,
    emotion: inferEmotion(text, tokens),
    intensity: intensityOf(text),
    warnings,
  };
}

export function splitClauses(text: string): string[] {
  return text
    .split(/[。！？!?；;\n]+/)
    .map((part) => part.trim())
    .filter(Boolean);
}
