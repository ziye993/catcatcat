import { memo, useEffect, useRef, useState } from 'react';
import styles from './HighFive.module.css';

type Props = {
  done: boolean;
  onRequest: () => void;
  onCancel: () => void;
  readyCount: number;
  total: number;
  etaSec: number;
};

const AVATARS = ['https://ziye993.cn:40014/static/share/CatCatCat/media/design/av-1.png', 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/av-2.png', 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/av-3.png'];
const MAX_VISIBLE = 22;

/** Warm faces + CJK unicode-range subsets used on this screen before any enter animation. */
const FONT_WARM_TEXT =
  '契约达成！准备出发⏱剩余秒大家准备好了吗？已击掌和猫猫击掌！等待伙伴中…再点可取消超时也会继续开局；正式上线后未确认将被送回大厅全员准备完毕后自动进入游戏共名玩家参战';

async function warmHighFiveFonts(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts?.load) return;
  await Promise.all([
    document.fonts.load('700 24px "Noto Sans SC"', FONT_WARM_TEXT),
    document.fonts.load('400 22px "Bagel Fat One"', FONT_WARM_TEXT),
    document.fonts.load('700 14px Rubik', FONT_WARM_TEXT),
    document.fonts.ready,
  ]);
}

/**
 * 击掌确认 → Figma pc-readycheck (57:56)。
 * 入场用 CSS @keyframes（对齐 Figma 时序），不用 Motion：
 * 全屏 backdrop-filter + JPG scale 上的 JS spring 会每帧重算，掉帧。
 */
export const HighFivePrep = memo(function HighFivePrep({
  done,
  onRequest,
  onCancel,
  readyCount,
  total,
  etaSec,
}: Props) {
  const [playing, setPlaying] = useState(false);
  const [entered, setEntered] = useState(false);
  /** Fonts locked — only then attach enter keyframes (avoids glyph-by-glyph swap mid-anim). */
  const [fontsReady, setFontsReady] = useState(false);
  const onRequestRef = useRef(onRequest);
  onRequestRef.current = onRequest;

  useEffect(() => {
    let cancelled = false;
    let enterTimer = 0;

    void (async () => {
      try {
        await warmHighFiveFonts();
      } catch {
        /* still animate with whatever is available */
      }
      if (cancelled) return;
      setFontsReady(true);

      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduce) {
        setEntered(true);
        return;
      }
      enterTimer = window.setTimeout(() => setEntered(true), 900);
    })();

    return () => {
      cancelled = true;
      if (enterTimer) clearTimeout(enterTimer);
    };
  }, []);

  useEffect(() => {
    if (!playing) return;
    const t = window.setTimeout(() => {
      setPlaying(false);
      onRequestRef.current();
    }, 780);
    return () => clearTimeout(t);
  }, [playing]);

  function handleClick() {
    if (playing) return;
    if (done) {
      onCancel();
      return;
    }
    setPlaying(true);
  }

  const slots = Math.max(total, 1);
  const visible = Math.min(slots, MAX_VISIBLE);
  const overflow = Math.max(0, slots - MAX_VISIBLE);
  const enter = fontsReady;

  return (
    <div className={`${styles.overlay}${entered ? ` ${styles.isEntered}` : ''}`}>
      <div className={styles.bg} aria-hidden>
        <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/bg-meadow.png" alt="" />
        <div className={styles.bgVeil} />
      </div>

      <header className={styles.header}>
        <div className={styles.brand}>
          <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-paw.svg" alt="" width={28} height={28} />
          <span className={styles.brandName}>猫猫来了</span>
          <span className={styles.brandDiv} />
          <span className={styles.brandTag}>CONTRACT CHECK</span>
        </div>
      </header>

      <div className={styles.center}>
        <div
          className={`${styles.card}${enter ? ` ${styles.hfEnter} ${styles.hfEnterCard}` : ` ${styles.hfWait}`}`}
        >
          <div
            className={`${styles.titleArea}${enter ? ` ${styles.hfEnter} ${styles.hfEnterTitle}` : ` ${styles.hfWait}`}`}
          >
            <h2>契约达成！准备出发</h2>
            <div className={styles.timer}>⏱ 剩余 {etaSec} 秒</div>
          </div>

          <div
            className={`${styles.visual}${enter ? ` ${styles.hfEnter} ${styles.hfEnterVisual}` : ` ${styles.hfWait}`}`}
          >
            <div className={styles.art}>
              <img
                src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/highfive-sm.jpg"
                alt=""
                width={320}
                height={210}
                decoding="async"
                fetchPriority="high"
              />
            </div>
            <img className={styles.spark} src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/sparkles.svg" alt="" aria-hidden />
          </div>

          <div
            className={`${styles.confirmed}${enter ? ` ${styles.hfEnter} ${styles.hfEnterConfirmed}` : ` ${styles.hfWait}`}`}
          >
            <p>
              大家准备好了吗？ ({readyCount}/{total})
            </p>
            <div className={styles.avatars} aria-hidden>
              {Array.from({ length: visible }, (_, i) => {
                const ready = i < readyCount;
                return (
                  <span
                    key={i}
                    className={`${styles.av}${ready ? ` ${styles.avReady}` : ''}${enter ? ` ${styles.avPop}` : ''}`}
                    style={{ animationDelay: enter ? `${300 + i * 80}ms` : undefined }}
                  >
                    {ready ? (
                      <>
                        <img src={AVATARS[i % AVATARS.length]} alt="" />
                        <span className={styles.check}>
                          <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-check.svg" alt="" width={9} height={9} />
                        </span>
                      </>
                    ) : (
                      '?'
                    )}
                  </span>
                );
              })}
              {overflow > 0 ? (
                <span className={`${styles.avMore}${enter ? ` ${styles.avPop}` : ''}`}>+{overflow}</span>
              ) : null}
            </div>
            <div className={styles.totalRow}>
              <span className={styles.totalLine} />
              <span>共 {total} 名玩家参战</span>
              <span className={styles.totalLine} />
            </div>
          </div>

          <button
            type="button"
            className={`cozy-cta ${styles.cta}${enter ? ` ${styles.hfEnter} ${styles.hfEnterCta}` : ` ${styles.hfWait}`}${done || playing ? ` ${styles.isOn}` : ''}${playing ? ` ${styles.isPlaying}` : ''}`}
            onClick={handleClick}
            disabled={playing}
          >
            <span className={styles.btnLabel}>
              {playing ? '击掌中…' : done ? '已击掌！等待伙伴…' : '和猫猫击掌！🐾'}
            </span>
            {done && !playing && <span className={styles.btnHint}>再点可取消</span>}
          </button>

          <div
            className={`${styles.hint}${enter ? ` ${styles.hfEnter} ${styles.hfEnterWarn}` : ` ${styles.hfWait}`}`}
          >
            <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-zap.svg" alt="" width={14} height={14} />
            <span>全员准备完毕后自动进入游戏...</span>
          </div>
        </div>
      </div>
    </div>
  );
});
