export type { CatEmotion, CatSentence, CatSound, TranslationResult } from './types';
export { encodeChineseToCat, sentencePreview } from './encode';
export { parseChinese } from './parseChinese';
export { translateCatLanguage, TRANSLATOR_LEVELS, type TranslatorLevel } from './translate';
export {
  EMOTION_PARAMS,
  SOUND_LABEL,
  SPEAKER_PROFILES,
  TOKEN_DEFS,
  TOKEN_BY_ID,
} from './lexicon';
