import { EMOTION_BY_ID, SOUND_LABEL, SPEAKER_BY_ID, TOKEN_BY_ID } from './lexicon';
import { hashString, mulberry32, pickWeighted } from './rng';
import type {
  CatEmotion,
  CatSentence,
  CatSound,
  CatSpeechSegment,
  WaveComponent,
  WaveShape,
} from './types';
import { parseChinese, splitClauses } from './parseChinese';

const SUBJECT = new Set(['SELF', 'YOU', 'OTHER', 'OWNER', 'GREETING']);
const TRAIL = new Set(['CURRENT_STATE', 'QUESTION', 'MANY']);
const PURR_TOKENS = new Set(['SLEEP', 'AFFECTION', 'TIRED']);

export interface EncodeOptions {
  emotion?: CatEmotion | 'auto';
  speakerId?: string;
  seed?: number;
  variantIndex?: number;
}

export interface EncodeResult {
  variants: CatSentence[];
  active: CatSentence;
}

function packTokens(tokens: string[]): string[][] {
  const groups: string[][] = [];
  const used = tokens.map(() => false);

  for (let i = 0; i < tokens.length; i++) {
    if (used[i]) continue;
    const group = [tokens[i]];
    used[i] = true;

    if (tokens[i] === 'NEGATION' && i + 1 < tokens.length && !used[i + 1] && !SUBJECT.has(tokens[i + 1])) {
      group.push(tokens[i + 1]);
      used[i + 1] = true;
    }

    let cursor = i + group.length;
    while (cursor < tokens.length && !used[cursor] && TRAIL.has(tokens[cursor])) {
      group.push(tokens[cursor]);
      used[cursor] = true;
      cursor += 1;
    }

    groups.push(group);
  }

  return groups.length ? groups : [['ATTENTION']];
}

function primaryShape(tokens: string[], emotion: CatEmotion, isLast: boolean): WaveShape {
  if (tokens.includes('QUESTION') || (emotion === 'question' && isLast)) return 'endRise';
  const lead = tokens.find((id) => !TRAIL.has(id)) ?? tokens[0];
  return TOKEN_BY_ID[lead]?.shape ?? 'peak';
}

function waveType(shape: WaveShape): 'sin' | 'cos' {
  return shape === 'fall' || shape === 'decay' ? 'cos' : 'sin';
}

function makeWaves(
  shape: WaveShape,
  emotion: CatEmotion,
  intensity: number,
  speakerId: string,
  rng: () => number,
  variant: number,
): WaveComponent[] {
  const emo = EMOTION_BY_ID[emotion];
  const speaker = SPEAKER_BY_ID[speakerId];
  const duration =
    (0.72 + rng() * 0.18 + (shape === 'doublePeak' || shape === 'decay' ? 0.28 : 0)) *
    speaker.durationMul *
    (emotion === 'sad' ? 1.18 : emotion === 'angry' || emotion === 'afraid' ? 0.88 : 1);

  const amplitude = emo.amplitude * (0.72 + intensity * 0.45) * (0.94 + rng() * 0.12);
  const frequency = emo.frequency * speaker.freqMul * (0.92 + variant * 0.05 + rng() * 0.08);
  const phase = speaker.phaseOffset + variant * 0.31 + rng() * 0.4;
  const baseline = emo.baseline + speaker.baselineBias + (emotion === 'question' && shape === 'endRise' ? 0.18 : 0);

  const primary: WaveComponent = {
    type: waveType(shape),
    amplitude,
    frequency,
    phase,
    baseline,
    duration,
    shape,
  };

  const overlay: WaveComponent = {
    type: 'cos',
    amplitude: amplitude * (0.14 + rng() * 0.08),
    frequency: frequency * (0.32 + rng() * 0.12),
    phase: phase * 0.5 + 0.7,
    baseline: 0,
    duration,
    shape,
  };

  return [primary, overlay];
}

function pickSound(
  tokens: string[],
  speakerId: string,
  rng: () => number,
  variant: number,
  index: number,
): CatSound {
  if (tokens.some((id) => PURR_TOKENS.has(id)) && variant !== 1) return 'purr';
  const speaker = SPEAKER_BY_ID[speakerId];
  const bias = { ...speaker.soundBias };
  if (tokens.length > 1) bias.meowMeow += 0.85;
  if (index === 0 && speakerId === 'orange-cat') bias.meow += 0.4;
  if (index > 0) bias.meowMeow += 0.28;
  if (variant === 2) bias.miaoWu += 0.2;
  return pickWeighted(rng, bias);
}

function encodeClause(
  text: string,
  emotion: CatEmotion,
  speakerId: string,
  seed: number,
  variantIndex: number,
): CatSentence {
  const parsed = parseChinese(text);
  const emo = emotion;
  const rng = mulberry32(seed + variantIndex * 97 + hashString(speakerId));
  const groups = packTokens(parsed.tokens);
  const intensity = parsed.intensity;

  const segments: CatSpeechSegment[] = groups.map((tokens, index) => {
    const isLast = index === groups.length - 1;
    const shape = primaryShape(tokens, emo, isLast);
    const pauseAfter = isLast
      ? 0
      : (0.16 + rng() * 0.1) * SPEAKER_BY_ID[speakerId].pauseMul * (emo === 'angry' ? 0.7 : 1);
    return {
      sound: pickSound(tokens, speakerId, rng, variantIndex, index),
      semanticTokens: tokens,
      waves: makeWaves(shape, emo, intensity, speakerId, rng, variantIndex),
      pauseAfter,
      intensity,
    };
  });

  return {
    id: `${speakerId}-${seed.toString(16)}-v${variantIndex}`,
    translation: text,
    emotion: emo,
    speakerProfile: speakerId,
    seed,
    variantIndex,
    segments,
  };
}

export function encodeChineseToCat(text: string, options: EncodeOptions = {}): EncodeResult {
  const speakerId = options.speakerId && SPEAKER_BY_ID[options.speakerId] ? options.speakerId : 'orange-cat';
  const clauses = splitClauses(text);
  const joined = clauses.length ? clauses.join('。') : text.trim();
  const parsed = parseChinese(clauses[0] ?? text);
  const emotion = options.emotion && options.emotion !== 'auto' ? options.emotion : parsed.emotion;
  const seed = options.seed ?? hashString(`${joined}::${speakerId}::${emotion}`);
  const variantIndex = Math.max(0, Math.min(2, options.variantIndex ?? 0));

  const sourceParts = clauses.length ? clauses : [text.trim()];
  const variants = [0, 1, 2].map((variant) => {
    const parts = sourceParts.map((clause, clauseIndex) =>
      encodeClause(clause, emotion, speakerId, seed + clauseIndex * 131, variant),
    );
    if (parts.length === 1) return parts[0];
    return {
      ...parts[0],
      id: `${speakerId}-${seed.toString(16)}-v${variant}`,
      translation: sourceParts.join('。'),
      seed,
      variantIndex: variant,
      segments: parts.flatMap((part, index) => {
        if (index === parts.length - 1) return part.segments;
        const segs = part.segments.map((seg, i) =>
          i === part.segments.length - 1 ? { ...seg, pauseAfter: Math.max(seg.pauseAfter, 0.42) } : seg,
        );
        return segs;
      }),
    };
  });

  return {
    variants,
    active: variants[variantIndex],
  };
}

export function sentencePreview(sentence: CatSentence): string {
  return sentence.segments
    .map((seg) => SOUND_LABEL[seg.sound])
    .join('　');
}
