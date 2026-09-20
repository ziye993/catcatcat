import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion, type TargetAndTransition } from 'motion/react';
import { bgm } from '../audio/bgmController';
import { loadSettings, saveSettings, subscribeSettings } from '../audio/settingsStore';
import { FriendsDrawer } from '../ui/FriendsDrawer';
import { AddFriendModal } from '../ui/AddFriendModal';
import { PointsChampionSplash } from '../ui/PointsChampionSplash';
import { GameRulesModal } from '../ui/GameRulesModal';
import { getAuthUser } from '../auth/session';
import { fetchHomeStars, type DailyRankRow } from '../api';
import {
  homeCardsEnter,
  homeCornerEnter,
  homeInputEnter,
  homeLogoEnter,
  homeStartEnter,
} from '../motion/pageTransitions';

type MotionPreset = {
  initial: TargetAndTransition;
  animate: TargetAndTransition;
  transition?: object;
  exit?: TargetAndTransition;
};

const CARD_LAYOUT = [
  { key: 'far-left', className: 'home-cat-card--far home-cat-card--rot-l2' },
  { key: 'left', className: 'home-cat-card--mid home-cat-card--rot-l1' },
  { key: 'center', className: 'home-cat-card--center', champion: true },
  { key: 'right', className: 'home-cat-card--mid home-cat-card--rot-r1' },
  { key: 'far-right', className: 'home-cat-card--far home-cat-card--rot-r2' },
] as const;

const FALLBACK_CARD_IMG = [
  'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/cat-card-far-left.png',
  'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/cat-card-left.png',
  'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/cat-card-center.png',
  'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/cat-card-right.png',
  'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/cat-card-far-right.png',
];

const SPLASH_KEY = 'cat_points_splash_seen';

export function Home() {
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const inputRef = useRef<HTMLInputElement>(null);
  const [nickname, setNickname] = useState(() => localStorage.getItem('cat_nick') ?? '');
  const [error, setError] = useState('');
  const [leaving, setLeaving] = useState(false);
  const [friendsOpen, setFriendsOpen] = useState(false);
  const [addFriendOpen, setAddFriendOpen] = useState(false);
  const [splashOpen, setSplashOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [bgmOn, setBgmOn] = useState(() => loadSettings().bgm);
  const [stars, setStars] = useState<DailyRankRow[]>([]);
  const homeAvatar = getAuthUser()?.avatarUrl || 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/home-avatar.png';

  useEffect(() => {
    if (sessionStorage.getItem(SPLASH_KEY)) return;
    setSplashOpen(true);
  }, []);

  useEffect(() => subscribeSettings((s) => setBgmOn(s.bgm)), []);

  useEffect(() => {
    fetchHomeStars(5)
      .then((res) => setStars(res.stars))
      .catch(() => setStars([]));
  }, []);

  const closeSplash = useCallback(() => {
    sessionStorage.setItem(SPLASH_KEY, '1');
    setSplashOpen(false);
  }, []);

  function toggleBgm() {
    const next = saveSettings({ bgm: !bgmOn });
    setBgmOn(next.bgm);
    bgm.unlock();
  }

  function persistNick(next: string) {
    setNickname(next);
    localStorage.setItem('cat_nick', next);
  }

  function startGame() {
    const nick = nickname.trim();
    if (!nick) {
      setError('先给自己起个猫名喵~');
      inputRef.current?.focus();
      return;
    }
    setError('');
    setLeaving(true);
    localStorage.setItem('cat_nick', nick);
    window.setTimeout(
      () => navigate('/hero-select'),
      reduced ? 0 : 280,
    );
  }

  function enter(props: MotionPreset) {
    if (reduced) return { initial: false as const, animate: props.animate };
    return props;
  }

  return (
    <div className={`home-page${leaving ? ' is-leaving' : ''}`} data-name="home">
      <div className="home-page__gradient" aria-hidden />
      <div className="home-page__bg" aria-hidden>
        <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/hall-background.png" alt="" />
      </div>

      <div className="home-page__content">
        <motion.div className="home-utils" {...enter(homeCornerEnter)}>
          <button
            type="button"
            className={`home-util-btn${bgmOn ? ' is-on' : ''}`}
            aria-label={bgmOn ? '关闭音乐' : '开启音乐'}
            aria-pressed={bgmOn}
            onClick={toggleBgm}
          >
            <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-volume.svg" alt="" width={16} height={16} />
          </button>
          <button
            type="button"
            className="home-util-btn"
            aria-label="游戏规则"
            onClick={() => setRulesOpen(true)}
          >
            <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-help.svg" alt="" width={16} height={16} />
          </button>
          <button
            type="button"
            className="home-util-btn"
            aria-label="设置"
            onClick={() => navigate('/settings')}
          >
            <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-settings.svg" alt="" width={16} height={16} />
          </button>
          <button
            type="button"
            className="home-util-text"
            onClick={() => navigate('/cat-lang')}
          >
            猫语翻译
          </button>
          <button
            type="button"
            className="home-util-text"
            onClick={() => navigate('/admin')}
          >
            地图编辑
          </button>
        </motion.div>

        <motion.button
          type="button"
          className="home-friends-btn"
          aria-label="好友"
          onClick={() => setFriendsOpen(true)}
          {...enter(homeCornerEnter)}
        >
          <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/friends-btn.png" alt="" />
        </motion.button>

        <motion.button
          type="button"
          className="home-avatar-btn"
          aria-label="个人资料"
          onClick={() => navigate('/profile')}
          {...enter(homeCornerEnter)}
        >
          <img src={homeAvatar} alt="" />
          <span className="home-avatar-btn__dot" aria-hidden />
        </motion.button>

        <motion.div className="home-logo" {...enter(homeLogoEnter)}>
          <div className="home-logo__paws" aria-hidden>
            <span>🐾</span>
            <p className="home-logo__sub">COZY CAT RACING PARTY</p>
            <span>🐾</span>
          </div>
         
          <img
            className="home-logo__wordmark"
            src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/title-wordmark.png"
            alt="猫猫来了"
            width={320}
            height={130}
          />
        </motion.div>

        <p className="home-section-label">昨日明星猫猫</p>
        <Link className="home-more-link" to="/leaderboard">
          more &gt;
        </Link>

        <motion.div
          className="home-cat-cards"
          {...enter(homeCardsEnter)}
          animate={leaving ? homeCardsEnter.exit : homeCardsEnter.animate}
          transition={leaving ? homeCardsEnter.exitTransition : homeCardsEnter.transition}
        >
          {CARD_LAYOUT.map((layout, i) => {
            // 中心放冠军，两侧按名次展开
            const starIndex = [3, 1, 0, 2, 4][i] ?? i;
            const star = stars[starIndex];
            const name = star?.catName || star?.nickname || '虚位以待';
            const score = star ? `🐟 × ${star.score}` : '—';
            const src = star?.avatarUrl || FALLBACK_CARD_IMG[i];
            const champion = 'champion' in layout && layout.champion;
            return (
              <article key={layout.key} className={`home-cat-card ${layout.className}`}>
                <img className="home-cat-card__img" src={src} alt="" draggable={false} />
                <div className="home-cat-card__info">
                  {champion ? (
                    <>
                      <div className="home-cat-card__row">
                        <strong>{name}</strong>
                        <span className="home-cat-card__badge">⭐ 昨日冠军</span>
                      </div>
                      <span>{score}</span>
                    </>
                  ) : (
                    <>
                      <strong>{name}</strong>
                      <span>{score}</span>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </motion.div>

        <div className="home-bottom">
          {error && <div className="home-error">{error}</div>}

          <motion.div
            className="home-input-bar"
            {...enter(homeInputEnter)}
            animate={leaving ? { opacity: 0, y: 10 } : homeInputEnter.animate}
          >
            <input
              ref={inputRef}
              value={nickname}
              maxLength={16}
              placeholder="小喵2号"
              onChange={(e) => persistNick(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') startGame();
              }}
              aria-label="昵称"
            />
            <button
              type="button"
              className="home-send-btn"
              aria-label="确认昵称"
              onClick={() => {
                const nick = nickname.trim();
                if (!nick) {
                  setError('先给自己起个猫名喵~');
                  return;
                }
                setError('');
                localStorage.setItem('cat_nick', nick);
              }}
            >
              <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-arrow-right.svg" alt="" width={18} height={18} />
            </button>
          </motion.div>

          <motion.button
            type="button"
            className={`home-start-btn${leaving ? ' is-matching' : ''}`}
            disabled={leaving}
            onClick={startGame}
            {...enter(homeStartEnter)}
            animate={leaving ? homeStartEnter.exit : homeStartEnter.animate}
          >
            {leaving ? '匹配中...' : '开始游戏 🐾'}
          </motion.button>
        </div>
      </div>

      <PointsChampionSplash open={splashOpen} onClose={closeSplash} />
      <GameRulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />

      <FriendsDrawer
        open={friendsOpen}
        onClose={() => setFriendsOpen(false)}
        onAddFriend={() => setAddFriendOpen(true)}
      />

      <AddFriendModal open={addFriendOpen} onClose={() => setAddFriendOpen(false)} />
    </div>
  );
}
