import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { getSocket } from '../socket';
import { prefetchMapAssets } from '../game/assets';
import { preloadGameWorld } from '../game/preloadGameWorld';
import { useRoomSession } from '../game/useRoomSession';
import styles from './LoadGame.module.css';

const FALLBACK_AVATAR = 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/home-avatar.png';

export function LoadGame() {
  const { state, me, error } = useRoomSession('load');
  const lastSent = useRef(-1);

  useEffect(() => {
    if (state?.phase !== 'loading') return;
    lastSent.current = -1;
    let cancelled = false;
    prefetchMapAssets(
      state.elements.decors.map((d) => d.kind),
      state.config.backgroundUrl,
    );
    void preloadGameWorld((pct) => {
      if (cancelled) return;
      if (pct < lastSent.current + 4 && pct < 100) return;
      lastSent.current = pct;
      getSocket().emit('report_load_progress', { progress: pct });
    });
    return () => {
      cancelled = true;
    };
  }, [state?.phase]);

  if (!state || state.phase !== 'loading') {
    return (
      <div className="page">
        <p>正在进入加载页…</p>
        {error && <div className="error">{error}</div>}
        <Link to="/">返回大厅</Link>
      </div>
    );
  }

  const others = state.players.filter((p) => p.id !== me?.id);
  const readyCount = state.players.filter((p) => p.loadProgress >= 100).length;
  const overall =
    state.players.length === 0
      ? 0
      : Math.round(state.players.reduce((s, p) => s + p.loadProgress, 0) / state.players.length);
  const myPct = me?.loadProgress ?? 0;

  return (
    <div className={styles.page}>
      <header className={styles.top}>
        <h1 className={styles.title}>猫猫来了</h1>
        <p className={styles.sub}>正在加载游戏世界...</p>
      </header>

      <div className={styles.panel}>
        <section className={styles.left}>
          <p className={styles.myLabel}>MY CHARACTER</p>
          <div className={styles.card}>
            <div className={styles.cardHeader}>
              <div className={styles.playerMeta}>
                <span className={styles.meBadge}>我</span>
                <strong className={styles.myName}>{me?.nickname ?? '猫猫'}</strong>
              </div>
              <div className={styles.myAvatar}>
                <img src={me?.avatarUrl || FALLBACK_AVATAR} alt="" width={44} height={44} />
              </div>
            </div>
            <div className={styles.cardFooter}>
              <div className={styles.progressMeta}>
                <span>加载进度</span>
                <strong>{myPct}%</strong>
              </div>
              <div className={styles.track}>
                <div className={styles.fill} style={{ width: `${myPct}%` }} />
              </div>
            </div>
          </div>
        </section>

        <section className={styles.right}>
          <div className={styles.rightHeader}>
            <p className={styles.othersTitle}>其他玩家</p>
            <span className={styles.readyPill}>
              {readyCount}/{state.maxPlayers} 已就绪
            </span>
          </div>
          <div className={styles.overallMeta}>
            <span>总进度</span>
            <strong>{overall}%</strong>
          </div>
          <div className={`${styles.track} ${styles.trackWide}`}>
            <div className={styles.fill} style={{ width: `${overall}%` }} />
          </div>
          <div className={styles.grid}>
            {others.map((p) => (
              <article key={p.id} className={styles.pCard}>
                <div className={styles.pTop}>
                  <span className={styles.pAvatar} style={{ background: p.color }}>
                    <img src={p.avatarUrl || FALLBACK_AVATAR} alt="" width={28} height={28} />
                  </span>
                  <strong className={styles.pName}>{p.nickname}</strong>
                </div>
                <p className={styles.pHero}>{p.heroName}</p>
                <div className={`${styles.track} ${styles.trackTiny}`}>
                  <div className={styles.fill} style={{ width: `${p.loadProgress}%` }} />
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>

      <footer className={styles.bottom}>
        <div className={styles.overallMeta}>
          <span>总加载进度</span>
          <strong>{overall}%</strong>
        </div>
        <div className={`${styles.track} ${styles.trackHuge}`}>
          <div className={styles.fill} style={{ width: `${overall}%` }} />
        </div>
      </footer>
    </div>
  );
}
