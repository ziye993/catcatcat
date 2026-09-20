import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { motion, useReducedMotion, type TargetAndTransition, type Transition } from 'motion/react';
import type { RoomState } from '@catcatcat/shared';
import { getSocket, identifyLobby } from '../socket';
import { cancelScheduledLeave } from '../leaveGuard';
import {
  matchBgEnter,
  matchCardEnter,
  matchHeaderEnter,
  matchParticleVariants,
} from '../motion/pageTransitions';

/**
 * 匹配等待页 → Figma pc-matchmaking (57:5)。
 * 类名用 mm-*，避开 styles.css 里 .match-*；socket 逻辑保持不变。
 */
export function Match() {
  const { mapId = '' } = useParams();
  const [params] = useSearchParams();
  const nickname = params.get('nick') ?? localStorage.getItem('cat_nick') ?? '';
  const navigate = useNavigate();
  const [have, setHave] = useState(0);
  const [need, setNeed] = useState(1);
  const [eta, setEta] = useState(60);
  const [max, setMax] = useState(0);
  const [mapName, setMapName] = useState('匹配中');
  const [error, setError] = useState('');
  const [exiting, setExiting] = useState(false);
  const goingToRoom = useRef(false);
  const etaEndAt = useRef(0);
  const reduced = useReducedMotion();
  const pendingNav = useRef<string | null>(null);

  useEffect(() => {
    document.documentElement.classList.add('page-match');
    return () => document.documentElement.classList.remove('page-match');
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (!etaEndAt.current) return;
      const left = Math.max(0, Math.ceil((etaEndAt.current - Date.now()) / 1000));
      setEta((prev) => (prev === left ? prev : left));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!nickname) {
      navigate('/');
      return;
    }
    const socket = getSocket();
    cancelScheduledLeave();

    const onState = (s: RoomState) => {
      if (s.phase !== 'matchmaking') {
        goingToRoom.current = true;
        const dest = `/room/${mapId}?nick=${encodeURIComponent(nickname)}`;
        if (reduced) {
          navigate(dest, { replace: true });
          return;
        }
        pendingNav.current = dest;
        setExiting(true);
        window.setTimeout(() => {
          if (pendingNav.current) {
            navigate(pendingNav.current, { replace: true });
            pendingNav.current = null;
          }
        }, 320);
        return;
      }

      setHave(s.players.length);
      setNeed(s.matchStartAt ?? 1);
      setMax(s.maxPlayers ?? 0);
      setMapName(s.mapName);
      if (typeof s.matchEtaSec === 'number') {
        etaEndAt.current = Date.now() + s.matchEtaSec * 1000;
        setEta(s.matchEtaSec);
      }
    };
    const onErr = (p: { message: string }) => setError(p.message);
    const onKicked = (p: { reason: string }) => {
      goingToRoom.current = false;
      navigate(`/?msg=${encodeURIComponent(p.reason)}`, { replace: true });
    };

    socket.on('room_state', onState);
    socket.on('error_message', onErr);
    socket.on('kicked', onKicked);
    void identifyLobby().finally(() => {
      socket.emit(
        'join_room',
        {
          mapId,
          nickname,
          heroId: localStorage.getItem('cat_hero') || undefined,
        },
        (ack) => {
          if (ack && !ack.ok) {
            if (ack.error.includes('惩罚')) {
              navigate(`/?msg=${encodeURIComponent(ack.error)}`, { replace: true });
            } else {
              setError(ack.error);
            }
          }
        },
      );
    });

    return () => {
      socket.off('room_state', onState);
      socket.off('error_message', onErr);
      socket.off('kicked', onKicked);
      if (!goingToRoom.current) {
        socket.emit('leave_room');
      }
    };
  }, [mapId, nickname, navigate, reduced]);

  const pct = Math.min(100, Math.round((have / Math.max(need, 1)) * 100));
  const displayPct = exiting ? 100 : pct;

  function motionProps(preset: {
    initial: TargetAndTransition;
    animate: TargetAndTransition;
    transition?: Transition;
  }) {
    if (reduced) return { initial: false as const, animate: preset.animate };
    return preset;
  }

  return (
    <div className={`mm${exiting ? ' mm--exiting' : ''}`}>
      <motion.div className="mm-bg" aria-hidden {...motionProps(matchBgEnter)}>
        <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/bg-meadow.png" alt="" />
        <div className="mm-bg-veil" />
      </motion.div>

      <div className="mm-particles" aria-hidden>
        {[
          { cls: 'mm-p mm-p--paw1', src: 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/paw.svg' },
          { cls: 'mm-p mm-p--fish1', src: 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/fish.svg' },
          { cls: 'mm-p mm-p--paw2', src: 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/paw-muted.svg' },
          { cls: 'mm-p mm-p--fish2', src: 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/fish-2.svg' },
        ].map((p, i) => (
          <motion.img
            key={p.cls}
            className={p.cls}
            src={p.src}
            alt=""
            custom={i}
            variants={matchParticleVariants}
            initial={reduced ? false : 'hidden'}
            animate="show"
          />
        ))}
      </div>

      <motion.header className="mm-header" {...motionProps(matchHeaderEnter)}>
        <div className="mm-brand">
          <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-paw.svg" alt="" width={28} height={28} />
          <span className="mm-brand-name">猫猫来了</span>
          <span className="mm-brand-div" />
          <span className="mm-brand-tag">COZY CAT RACING PARTY</span>
        </div>
      </motion.header>

      <div className="mm-center">
        <motion.div
          className={`mm-card${exiting ? ' mm-card--exit' : ''}`}
          {...motionProps(matchCardEnter)}
        >
          <div className="mm-nap" aria-hidden>
            <img
              className="mm-nap-img"
              src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/cat-napping-sm.jpg"
              alt=""
              width={220}
              height={220}
              decoding="async"
            />
            <span className="mm-z mm-z--1">Z</span>
            <span className="mm-z mm-z--2">z</span>
          </div>

          <div className="mm-info">
            <div className="mm-badge">🗺 {mapName}</div>
            <h1 className="mm-title">
              正在召唤玩伴 ({have}/{need})
            </h1>
            <p className="mm-sub">最多支持 {max || '…'} 只猫猫同场竞技</p>
          </div>

          <div className="mm-walk">
            <div className="mm-track">
              <div className="mm-track-bg" />
              <div
                className={`mm-track-fill${exiting ? ' mm-track-fill--exit' : ''}`}
                style={{ width: `${displayPct}%` }}
              />
              <img
                className="mm-cat"
                src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/walk-cat.svg"
                alt=""
                width={28}
                height={28}
                style={{
                  left: `clamp(0px, calc(${displayPct}% - 14px), calc(100% - 28px))`,
                }}
              />
            </div>
            <div className="mm-meta">
              <span>约 {eta} 秒后开启大门...</span>
              <strong>{displayPct}%</strong>
            </div>
          </div>

          {error ? <div className="error">{error}</div> : null}
        </motion.div>
      </div>

      <div className="mm-footer">
        <Link
          className="mm-cancel"
          to="/"
          onClick={() => {
            goingToRoom.current = false;
          }}
        >
          取消等待
        </Link>
      </div>
    </div>
  );
}
