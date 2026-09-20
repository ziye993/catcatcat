import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, useReducedMotion, type TargetAndTransition } from 'motion/react';
import { fetchHeroes, type HeroDto } from '../api';
import { pickRandomMapId } from '../matchRandom';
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

function isVideoSource(src: string): boolean {
  return /\.(mp4|webm)(?:$|[?#])/i.test(src);
}

function LoopingMedia({ src, fallback }: { src: string; fallback: string }) {
  if (!src) return <img src={fallback} alt="" />;
  return isVideoSource(src) ? (
    <video key={src} src={src} autoPlay muted playsInline loop preload="auto" poster={fallback} />
  ) : (
    <img key={src} src={src} alt="" />
  );
}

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
  const bgVideo = useRef<HTMLVideoElement>(null);
  const [showIdle, setShowIdle] = useState(false);

  useEffect(() => {
    fetchHeroes()
      .then((res) => {
        setHeroes(res.heroes);
        setSelectedId((prev) => prev || res.heroes[0]?.id || '');
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const selected = useMemo(
    () => heroes.find((h) => h.id === selectedId) ?? heroes[0] ?? null,
    [selectedId, heroes],
  );
  const entranceUrl = selected?.fixedAnims.entrance || '';
  const idleUrl = selected?.fixedAnims.idle || '';
  const posterUrl = selected?.avatar || '';

  useEffect(() => {
    if (reduced || !entranceUrl) {
      setShowIdle(true);
      return;
    }
    setShowIdle(false);
    if (!isVideoSource(entranceUrl)) return;
    const id = window.requestAnimationFrame(() => {
      const video = bgVideo.current;
      if (!video) return;
      video.currentTime = 0;
      void video.play().catch(() => setShowIdle(true));
    });
    return () => window.cancelAnimationFrame(id);
  }, [entranceUrl, reduced, selected?.id]);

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
    try {
      localStorage.setItem('cat_hero', selected.id);
      const nick = localStorage.getItem('cat_nick')?.trim() || '小喵';
      const partyMap = localStorage.getItem('cat_party_map');
      const mapId = partyMap || (await pickRandomMapId());
      if (partyMap) localStorage.removeItem('cat_party_map');
      navigate(`/match/${mapId}?nick=${encodeURIComponent(nick)}`);
    } catch (e) {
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
    <div className="hero-select" data-name="hero-select-screen">
      <motion.div className="hero-select__bg" aria-hidden {...enter(heroBgEnter)}>
        {reduced ? (
          posterUrl ? <img src={posterUrl} alt="" /> : null
        ) : showIdle ? (
          idleUrl ? <LoopingMedia src={idleUrl} fallback={posterUrl} /> : posterUrl ? <img src={posterUrl} alt="" /> : null
        ) : !isVideoSource(entranceUrl) ? (
          <img src={entranceUrl || posterUrl} alt="" />
        ) : (
          <video
            key={`${selected?.id ?? 'none'}:${entranceUrl}`}
            ref={bgVideo}
            autoPlay
            muted
            playsInline
            preload="auto"
            poster={posterUrl}
            onEnded={() => setShowIdle(true)}
            onError={() => setShowIdle(true)}
          >
            <source src={entranceUrl} type={entranceUrl.toLowerCase().includes('.webm') ? 'video/webm' : 'video/mp4'} />
          </video>
        )}
      </motion.div>
      <div className="hero-select__veil" aria-hidden />

      <motion.header className="hero-select__header" {...enter(heroHeaderEnter)}>
        <h1>选择你的猫咪伙伴</h1>
        <p>每只猫咪都有独特的能力哦~ 🐾</p>
      </motion.header>

      <div className="hero-select__main">
        <div className="hero-select__left">
          <div className="hero-select__name">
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
                  aria-pressed={hero.id === selectedId}
                  {...enter(heroGridItemEnter(i))}
                >
                  <span className="hero-grid__avatar">
                    {hero.avatar ? (
                      <img src={hero.avatar} alt="" width={48} height={48} />
                    ) : (
                      <span className="hero-grid__avatar-empty" aria-hidden>
                        {hero.name.slice(0, 1)}
                      </span>
                    )}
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
          <span>💡 最后3秒时字体变大变红，更醒目，位置不变</span>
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
