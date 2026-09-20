import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { fetchHomeStars } from '../api';
import {
  lobbyBg,
  lobbyBrand,
  lobbyCta,
  lobbyInput,
  lobbyParticles,
  lobbyStars,
  resting,
  type Entrance,
} from '../motion/figmaEntrance';

type StarCat = { src: string; name: string; stat: string };

const FALLBACK_STARS: StarCat[] = [
  { src: 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/cat-avatar-1.png', name: '虚位以待', stat: '🏆 昨日榜加载中' },
];

const NICK_POOL = [
  '摸鱼刺客',
  '橘子汽水',
  '年糕糯米',
  '芝麻糊',
  '棉花糖',
  '芝士片',
  '黑炭',
  '午睡大王',
];

const CAROUSEL_MS = 3200;
const SCALE_STEP = 0.88;
const MAX_ABS = 2;

export function Lobby() {
  const [nickname, setNickname] = useState(() => localStorage.getItem('cat_nick') ?? '');
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(false);
  const [diceShake, setDiceShake] = useState(false);
  const [slide, setSlide] = useState(0);
  const [starCats, setStarCats] = useState<StarCat[]>(FALLBACK_STARS);
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const reduced = useReducedMotion();
  const total = starCats.length;
  const paused = starting;

  useEffect(() => {
    fetchHomeStars(6)
      .then((res) => {
        if (!res.stars.length) return;
        setStarCats(
          res.stars.map((s, i) => ({
            src: s.avatarUrl || `https://ziye993.cn:40014/static/share/CatCatCat/media/design/cat-avatar-${(i % 2) + 1}.png`,
            name: s.catName || s.nickname,
            stat: i === 0 ? `🏆 昨日积分王 · ${s.score}分` : `🐟 昨日 ${s.score} 分`,
          })),
        );
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const msg = params.get('msg');
    if (msg) setError(decodeURIComponent(msg));
  }, [params]);

  useEffect(() => {
    if (total <= 1 || paused) return;
    const id = window.setInterval(() => {
      setSlide((s) => (s + 1) % total);
    }, CAROUSEL_MS);
    return () => window.clearInterval(id);
  }, [total, paused]);

  function rollNickname() {
    const pool = NICK_POOL.filter((n) => n !== nickname.trim());
    const next = pool[Math.floor(Math.random() * pool.length)] ?? NICK_POOL[0];
    setNickname(next);
    setError('');
    setDiceShake(true);
    window.setTimeout(() => setDiceShake(false), 450);
  }

  async function startMatch() {
    const nick = nickname.trim();
    if (!nick) {
      setError('先给自己起个猫名喵~');
      inputRef.current?.focus();
      return;
    }
    setStarting(true);
    setError('');
    try {
      localStorage.setItem('cat_nick', nick);
      // Home → hero-select is the new flow; Lobby kept for legacy links.
      navigate('/hero-select');
    } catch (e) {
      setError(e instanceof Error ? e.message : '开始失败');
      setStarting(false);
    }
  }

  function offsetOf(index: number) {
    let d = index - slide;
    if (d > total / 2) d -= total;
    if (d < -total / 2) d += total;
    return d;
  }

  function enter(e: Entrance) {
    if (reduced) return { initial: false as const, animate: resting(e) };
    return { initial: e.initial, animate: e.animate, transition: e.transition };
  }

  return (
    <div className={`cozy-screen lobby-screen lobby-screen--motion${starting ? ' is-starting' : ''}`}>
      <motion.div className="lobby-bg" aria-hidden {...enter(lobbyBg)}>
        <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/bg-meadow.png" alt="" />
        <div className="lobby-bg-veil" />
      </motion.div>

      <motion.div className="lobby-particles" aria-hidden {...enter(lobbyParticles)}>
        <img className="lobby-p lobby-p--1" src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/paw-float.svg" alt="" />
        <img className="lobby-p lobby-p--2" src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/fish.svg" alt="" />
        <img className="lobby-p lobby-p--3" src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/paw-muted.svg" alt="" />
        <img className="lobby-p lobby-p--4" src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/fish-2.svg" alt="" />
      </motion.div>

      <div className="lobby-shell">
        <div className="lobby-top">
          <motion.div className="lobby-brand" {...enter(lobbyBrand)}>
            <div className="lobby-brand-row">
              <img className="lobby-brand-paw" src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/paw.svg" alt="" />
              <h1>
                <span className="hero-mark">猫</span>猫来了
              </h1>
              <img className="lobby-brand-paw" src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/paw.svg" alt="" />
            </div>
            <p className="lobby-brand-sub">COZY CAT RACING PARTY</p>
          </motion.div>
          <Link className="lobby-admin-link" to="/admin">
            管理
          </Link>
        </div>
      </div>

      <motion.section
        className="lobby-stars"
        aria-roledescription="carousel"
        aria-label="昨日明星猫猫"
        {...enter(lobbyStars)}
      >
        <div className="lobby-stars-head lobby-stars-head--bleed">
          <h2>昨日明星猫猫 ✨</h2>
          <span className="lobby-stars-more">今日轮播</span>
        </div>

        <div className="star-wall">
          <div className="star-wall-track">
            {starCats.map((cat, i) => {
              const offset = offsetOf(i);
              const abs = Math.abs(offset);
              if (abs > MAX_ABS) return null;
              return (
                <button
                  key={`${cat.name}-${i}`}
                  type="button"
                  className={`star-wall-card${offset === 0 ? ' is-active' : ''}`}
                  style={{
                    ['--offset' as string]: offset,
                    ['--abs' as string]: abs,
                    ['--scale' as string]: Math.pow(SCALE_STEP, abs),
                    zIndex: 40 - abs,
                  }}
                  onClick={() => setSlide(i)}
                  aria-label={`${cat.name}`}
                  aria-current={offset === 0}
                >
                  <span className="star-wall-media">
                    <img src={cat.src} alt="" draggable={false} />
                  </span>
                  <span className="star-wall-info">
                    <strong>{cat.name}</strong>
                    <span>{cat.stat}</span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="star-wall-dots" role="tablist" aria-label="轮播进度">
            {starCats.map((cat, i) => (
              <button
                key={cat.name}
                type="button"
                role="tab"
                className={`star-wall-dot${i === slide ? ' is-active' : ''}`}
                aria-selected={i === slide}
                aria-label={`第 ${i + 1} 张`}
                onClick={() => setSlide(i)}
              />
            ))}
          </div>
        </div>
      </motion.section>

      <div className="lobby-shell lobby-shell--dock">
        <div className="lobby-actions">
          <motion.div className="lobby-input" {...enter(lobbyInput)}>
            <img className="lobby-input-paw" src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/paw-input.svg" alt="" />
            <input
              ref={inputRef}
              id="nick"
              value={nickname}
              maxLength={16}
              placeholder="起个萌萌的猫咪代号..."
              onChange={(e) => setNickname(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void startMatch();
              }}
            />
            <button
              type="button"
              className={`lobby-dice${diceShake ? ' is-shake' : ''}`}
              onClick={rollNickname}
              aria-label="随机猫名"
              title="随机猫名"
            >
              <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/dices.svg" alt="" />
            </button>
          </motion.div>
          {error && <div className="error lobby-error">{error}</div>}
          <motion.button
            type="button"
            className="cozy-cta lobby-cta"
            disabled={starting}
            onClick={() => void startMatch()}
            {...enter(lobbyCta)}
          >
            {starting ? '出发中…' : '开始游戏 🐾'}
          </motion.button>
        </div>
      </div>
    </div>
  );
}
