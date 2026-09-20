import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useReducedMotion } from 'motion/react';
import {
  EMOTION_PARAMS,
  SOUND_LABEL,
  SPEAKER_PROFILES,
  TOKEN_BY_ID,
  TRANSLATOR_LEVELS,
  encodeChineseToCat,
  parseChinese,
  translateCatLanguage,
  type CatEmotion,
  type TranslatorLevel,
} from '../catlang';
import { CatSpeechWave } from '../catlang/CatSpeechWave';
import './cat-lang.css';

const EXAMPLES = ['本喵饿了', '要一起玩吗', '不许碰本喵的鱼', '好困，想回家睡觉', '你好，过来贴贴'];

export function CatLangPage() {
  const reduced = useReducedMotion();
  const [text, setText] = useState('本喵饿了');
  const [emotion, setEmotion] = useState<CatEmotion | 'auto'>('auto');
  const [speakerId, setSpeakerId] = useState('orange-cat');
  const [variantIndex, setVariantIndex] = useState(0);
  const [level, setLevel] = useState<TranslatorLevel>(3);
  const [playKey, setPlayKey] = useState(0);
  const [draft, setDraft] = useState('本喵饿了');

  useEffect(() => {
    const id = window.setTimeout(() => setText(draft), 280);
    return () => window.clearTimeout(id);
  }, [draft]);

  const parsed = useMemo(() => parseChinese(text), [text]);
  const encoded = useMemo(
    () => encodeChineseToCat(text, { emotion, speakerId, variantIndex }),
    [text, emotion, speakerId, variantIndex],
  );
  const sentence = encoded.active;
  const speaker = SPEAKER_PROFILES.find((item) => item.id === speakerId) ?? SPEAKER_PROFILES[0];
  const translation = useMemo(() => translateCatLanguage(sentence, level), [sentence, level]);
  const resolvedEmotion = emotion === 'auto' ? sentence.emotion : emotion;

  useEffect(() => {
    setPlayKey((n) => n + 1);
  }, [sentence.id, reduced]);

  return (
    <div className="catlang-page">
      <div className="catlang-page__bg" aria-hidden>
        <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/hall-background.png" alt="" />
      </div>

      <header className="settings-top">
        <Link className="meta-back" to="/">
          <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-arrow-left.svg" alt="" width={16} height={16} />
          返回大厅
        </Link>
        <h1>
          <span aria-hidden>🐾</span> 猫语波形
        </h1>
        <span className="meta-spacer-wide" aria-hidden />
      </header>

      <div className="catlang-workspace">
        <section className="catlang-card">
          <label className="catlang-label" htmlFor="catlang-input">
            输入中文
          </label>
          <textarea
            id="catlang-input"
            className="catlang-input"
            rows={2}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="写一句猫会说的话，例如：本喵饿了"
          />
          <div className="catlang-examples">
            {EXAMPLES.map((example) => (
              <button
                key={example}
                type="button"
                className={`catlang-chip${draft === example ? ' is-on' : ''}`}
                onClick={() => setDraft(example)}
              >
                {example}
              </button>
            ))}
          </div>

          <div className="catlang-dialog" aria-live="polite">
            <div className="catlang-dialog__head">
              <strong>{speaker.name}</strong>
              <span>
                {EMOTION_PARAMS.find((item) => item.id === resolvedEmotion)?.label} · 种子 {sentence.seed.toString(16)}
              </span>
            </div>

            {text.trim() ? (
              <div className="catlang-speech">
                {sentence.segments.map((segment, index) => (
                  <span key={`${sentence.id}-${index}`} className="catlang-chunk">
                    <span
                      className="catlang-meow"
                      style={{ animationDelay: reduced ? '0s' : `${delayBefore(sentence.segments, index)}s` }}
                    >
                      {SOUND_LABEL[segment.sound]}
                    </span>
                    <CatSpeechWave
                      waves={segment.waves}
                      emotion={resolvedEmotion}
                      delay={delayBefore(sentence.segments, index)}
                      playKey={playKey}
                      reducedMotion={Boolean(reduced)}
                    />
                    {segment.pauseAfter > 0 ? (
                      <span className="catlang-pause" style={{ width: Math.max(18, segment.pauseAfter * 42) }} />
                    ) : null}
                  </span>
                ))}
              </div>
            ) : (
              <p className="catlang-empty">先输入一句中文，就会变成喵声和平滑波形。</p>
            )}

            <div className="catlang-tokens">
              {(parsed.tokens.length ? parsed.tokens : ['ATTENTION']).map((id, index) => (
                <span key={`${id}-${index}`} className="catlang-token" title={TOKEN_BY_ID[id]?.range}>
                  {id}
                  <small>{TOKEN_BY_ID[id]?.label ?? '未知'}</small>
                </span>
              ))}
            </div>
            {parsed.warnings.map((warning) => (
              <p key={warning} className="catlang-warn">
                {warning}
              </p>
            ))}

            <div className="catlang-translate">
              {level === 0 ? (
                <p>翻译模块未解锁，只能观察语气和波形。</p>
              ) : (
                <>
                  <p className="catlang-translate__label">
                    {TRANSLATOR_LEVELS.find((item) => item.id === level)?.hint} · 可信度{' '}
                    {Math.round(translation.confidence * 100)}%
                  </p>
                  {translation.recognized.length ? (
                    <p className="catlang-translate__ids">识别到：{translation.recognized.join(' / ')}</p>
                  ) : null}
                  {translation.missingTokens.length ? (
                    <p className="catlang-translate__ids">未知：{translation.missingTokens.join(' / ')}</p>
                  ) : null}
                  <p className="catlang-translate__result">{translation.translated}</p>
                </>
              )}
            </div>
          </div>

          <div className="catlang-controls">
            <label>
              说话者
              <select value={speakerId} onChange={(e) => setSpeakerId(e.target.value)}>
                {SPEAKER_PROFILES.map((profile) => (
                  <option key={profile.id} value={profile.id}>
                    {profile.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              情绪
              <select value={emotion} onChange={(e) => setEmotion(e.target.value as CatEmotion | 'auto')}>
                <option value="auto">自动识别</option>
                {EMOTION_PARAMS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              说法变体
              <select value={variantIndex} onChange={(e) => setVariantIndex(Number(e.target.value))}>
                <option value={0}>说法 1</option>
                <option value={1}>说法 2</option>
                <option value={2}>说法 3</option>
              </select>
            </label>
            <label>
              翻译器
              <select value={level} onChange={(e) => setLevel(Number(e.target.value) as TranslatorLevel)}>
                {TRANSLATOR_LEVELS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="catlang-hint">{speaker.blurb}</p>
        </section>
      </div>
    </div>
  );
}

function delayBefore(
  segments: { waves: { duration: number }[]; pauseAfter: number }[],
  index: number,
): number {
  let delay = 0;
  for (let i = 0; i < index; i++) {
    delay += Math.max(...segments[i].waves.map((wave) => wave.duration), 0.7) + segments[i].pauseAfter;
  }
  return delay;
}
