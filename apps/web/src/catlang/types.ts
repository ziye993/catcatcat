export type CatEmotion =
  | 'neutral'
  | 'happy'
  | 'angry'
  | 'sad'
  | 'afraid'
  | 'question';

export type CatSound = 'meow' | 'meowMeow' | 'miaoWu' | 'purr';

export type WaveShape =
  | 'rise'
  | 'fall'
  | 'peak'
  | 'trough'
  | 'doublePeak'
  | 'endRise'
  | 'decay';

export interface WaveComponent {
  type: 'sin' | 'cos';
  amplitude: number;
  frequency: number;
  phase: number;
  baseline: number;
  duration: number;
  shape: WaveShape;
}

export interface CatSpeechSegment {
  sound: CatSound;
  semanticTokens: string[];
  waves: WaveComponent[];
  pauseAfter: number;
  intensity: number;
}

export interface CatSentence {
  id: string;
  translation: string;
  emotion: CatEmotion;
  speakerProfile: string;
  seed: number;
  variantIndex: number;
  segments: CatSpeechSegment[];
}

export interface TranslationResult {
  sentenceId: string;
  original: CatSentence;
  translated: string;
  confidence: number;
  missingTokens: string[];
  warnings: string[];
  recognized: string[];
}

export interface ParsedChinese {
  text: string;
  tokens: string[];
  emotion: CatEmotion;
  intensity: number;
  warnings: string[];
}
