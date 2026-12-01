import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, useReducedMotion, type TargetAndTransition } from 'motion/react';
import { fetchHeroes, type HeroDto } from '../api';
import { pickRandomMapId } from '../matchRandom';
import { HeroPortrait } from './HeroPortrait';
import { CAT_HERO_IDS, getCatAsset, preloadCatAssets } from '../core/catAssets';
import './hero-selection.css';
import {
  heroBgEnter,
  heroBottomEnter,
  heroGridItemEnter,
  heroHeaderEnter,
  heroPanelEnter,
} from '../motion/pageTransitions';

type MotionPreset = {
  initial: TargetAndTransition;
  animate: TargetAndTransition;
  transition?: object;
};

function StatBar({ label, value }: { label: string; value: number }) {
  return (
    <div className="hero-stat-row">
      <span className="hero-stat-row__label">{label}</span>
      <div className="hero-stat-row__bars" aria-hidden>
        {Array.from({ length: 10 }, (_, i) => (
          <span key={i} className={`hero-stat-row__seg${i < value ? ' is-on' : ''}`} />
        ))}
      </div>
      <span className="hero-stat-row__val">{value}/10</span>
    </div>
  );
}

export function HeroSelect() {
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const [heroes, setHeroes] = useState<HeroDto[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [seconds, setSeconds] = useState(30);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const selectedAnimationDone = useRef<(() => void) | null>(null);
  const navigationRevision = useRef(0);

  useEffect(() => () => {
    navigationRevision.current += 1;
    selectedAnimationDone.current?.();
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchHeroes()
      .then((res) => {
        if (cancelled) return;
        const available = res.heroes.filter((hero) => CAT_HERO_IDS.some((id) => id === hero.id));
        setHeroes(available);
        const saved = localStorage.getItem('cat_hero');
        setSelectedId((prev) => available.find((hero) => hero.id === (prev || saved))?.id || available[0]?.id || '');
        if (!available.length) setError('猫咪伙伴暂时未就绪，请稍后重试');
        void preloadCatAssets(available.map((hero) => hero.id), 'hero');
      })
      .catch((e: Error) => { if (!cancelled) setError(e.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const selected = useMemo(
    () => heroes.find((h) => h.id === selectedId) ?? heroes[0] ?? null,
    [selectedId, heroes],
  );

  useEffect(() => {
    if (confirming || loading || !selected) return;
    const id = window.setInterval(() => {
      setSeconds((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [confirming, loading, selected]);

  useEffect(() => {
    if (seconds === 0 && !confirming && selected) {
      void confirmHero();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fire once when timer hits 0
  }, [seconds]);

  async function confirmHero() {
    if (confirming || !selected) return;
    setConfirming(true);
    setError('');
    const revision = ++navigationRevision.current;
    const selectedAnimation = reduced ? Promise.resolve() : new Promise<void>((resolve) => {
      // Complete from the authored clip; a failed image must not trap navigation.
      const finish = () => {
        window.clearTimeout(timeout);
        selectedAnimationDone.current = null;
        resolve();
      };
      const timeout = window.setTimeout(finish, 2200);
      selectedAnimationDone.current = finish;
    });
    try {
      localStorage.setItem('cat_hero', selected.id);
      const nick = localStorage.getItem('cat_nick')?.trim() || '小喵';
      const partyMap = localStorage.getItem('cat_party_map');
      const [mapId] = await Promise.all([
        partyMap ? Promise.resolve(partyMap) : pickRandomMapId(),
        selectedAnimation,
        preloadCatAssets([selected.id], 'game'),
      ]);
      if (navigationRevision.current !== revision) return;
      if (partyMap) localStorage.removeItem('cat_party_map');
      navigate(`/match/${mapId}?nick=${encodeURIComponent(nick)}`);
    } catch (e) {
      selectedAnimationDone.current?.();
      if (navigationRevision.current !== revision) return;
      setError(e instanceof Error ? e.message : '出发失败');
      setConfirming(false);
      setSeconds(30);
    }
  }

  function enter(props: MotionPreset) {
    if (reduced) return { initial: false as const, animate: props.animate };
    return props;
  }

  return (
    <div className="hero-select hero-select--storybook" data-name="hero-select-screen">
      <motion.div className="hero-select__bg" aria-hidden {...enter(heroBgEnter)}>
        <div className="hero-select__default-bg">
          <span className="hero-select__bokeh hero-select__bokeh--1" />
          <span className="hero-select__bokeh hero-select__bokeh--2" />
          <span className="hero-select__bokeh hero-select__bokeh--3" />
          <span className="hero-select__bokeh hero-select__bokeh--4" />
          <span className="hero-select__bokeh hero-select__bokeh--5" />
          <span className="hero-select__bokeh hero-select__bokeh--6" />
        </div>
      </motion.div>
      <div className="hero-select__veil" aria-hidden />

      <motion.header className="hero-select__header" {...enter(heroHeaderEnter)}>
        <h1>选择你的猫咪伙伴</h1>
        <p>每只猫咪都有独特的能力哦~ 🐾</p>
      </motion.header>

      <div className="hero-select__main">
        <div className="hero-select__left">
          {selected && <HeroPortrait key={selected.id} heroId={selected.id}
            action={confirming ? 'Selected' : 'Idle'} entrance label={`${selected.name}，${selected.breed}`}
            onComplete={(completed) => { if (completed === 'Selected') selectedAnimationDone.current?.(); }} />}
          <div className="hero-select__name" aria-live="polite">
            <strong>{selected?.name || (loading ? '加载中…' : '—')}</strong>
            <span>{selected?.breed || ''}</span>
          </div>
        </div>

        <motion.div className="hero-select__panel" {...enter(heroPanelEnter)}>
          <div>
            <h2 className="hero-select__panel-title">选择参赛选手</h2>
            <div className="hero-grid">
              {heroes.map((hero, i) => (
                <motion.button
                  key={hero.id}
                  type="button"
                  className={`hero-grid__item${hero.id === selectedId ? ' is-selected' : ''}`}
                  onClick={() => setSelectedId(hero.id)}
                  onPointerEnter={() => { void preloadCatAssets([hero.id], 'hero'); }}
                  onFocus={() => { void preloadCatAssets([hero.id], 'hero'); }}
                  disabled={confirming}
                  aria-pressed={hero.id === selectedId}
                  {...enter(heroGridItemEnter(i))}
                >
                  <span className="hero-grid__avatar">
                    <img src={getCatAsset(hero.id).portrait} alt="" width={64} height={64}
                      onError={(event) => {
                        if (event.currentTarget.dataset.fallback) return;
                        event.currentTarget.dataset.fallback = 'true';
                        event.currentTarget.src = getCatAsset(hero.id).silhouette;
                      }} />
                  </span>
                  <span>{hero.name}</span>
                </motion.button>
              ))}
            </div>
          </div>

          <div className="hero-select__divider" />

          {selected ? (
            <div className="hero-stats">
              <div className="hero-stats__head">
                <h3>猫咪属性 (Stats)</h3>
                <p className="hero-stats__talent">天赋: {selected.talent}</p>
              </div>
              <div className="hero-stats__bars">
                <StatBar label="速度" value={selected.speed} />
                <StatBar label="敏捷" value={selected.agility} />
                <StatBar label="耐力" value={selected.stamina} />
                <StatBar label="幸运" value={selected.luck} />
              </div>
            </div>
          ) : null}
        </motion.div>
      </div>

      <motion.div className="hero-select__bottom" {...enter(heroBottomEnter)}>
        <div className="hero-timer">
          <strong className={seconds <= 3 ? 'is-urgent' : ''}>倒计时 {seconds} 秒</strong>
          <span>选一位伙伴，一起出发去小镇吧</span>
        </div>
        {error && (
          <p className="home-error" style={{ position: 'static', transform: 'none' }}>
            {error}
          </p>
        )}
        <button
          type="button"
          className="hero-confirm-btn"
          disabled={confirming || !selected}
          onClick={() => void confirmHero()}
        >
          {confirming ? '出发中…' : '准备就绪，出发! 🐾'}
        </button>
        <p className="hero-select__hint">选择后将进入游戏场地 (Enter Game Arena)</p>
      </motion.div>
    </div>
  );
}
