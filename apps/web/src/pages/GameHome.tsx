import { Link } from 'react-router-dom';
import type { RoomState } from '@catcatcat/shared';
import { FinishedActions, PodiumModal } from '../game/PodiumModal';
import { CorePlayCanvas } from '../game/CorePlayCanvas';
import { useRoomSession } from '../game/useRoomSession';
import styles from './Room.module.css';

const FALLBACK_AVATAR = 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/home-avatar.png';

export function GameHome() {
  const session = useRoomSession('play');
  const {
    state,
    cats,
    catsRef,
    supplies,
    suppliesRef,
    me,
    error,
    podiumOpen,
    setPodiumOpen,
    rematching,
    invite,
    setInvite,
    pipBusy,
    goRematchSolo,
    goInviteRematch,
    acceptInvite,
    goLobby,
    openPip,
  } = session;

  if (!state || (state.phase !== 'running' && state.phase !== 'finished')) {
    return (
      <div className="page">
        <p>正在进入对局…</p>
        {error && <div className="error">{error}</div>}
        <Link to="/">返回大厅</Link>
      </div>
    );
  }

  const ranking = [...state.players].sort((a, b) => a.rankSeed - b.rankSeed);
  const board =
    state.leaderboard ??
    ranking.map((p, i) => ({
      rank: i + 1,
      playerId: p.id,
      nickname: p.nickname,
      color: p.color,
      fish: cats?.find((c) => c.playerId === p.id)?.fish ?? p.fish,
      finishTime: null as number | null,
    }));
  const topRows = board.slice(0, 5);
  const ticker = tickerCopy(state, cats);
  const remainingPx = remainingDistance(state, me?.id, cats);
  const myCat = me ? cats?.find((c) => c.playerId === me.id) : undefined;

  return (
    <div className={styles.page}>
      <header className={styles.gameHeader}>
        <div className={styles.headerLeft}>
          <span aria-hidden>🐾</span>
          <h1 className={styles.brand}>猫猫来了</h1>
          <span className={styles.livePill}>{state.phase === 'finished' ? '已结束' : 'LIVE'}</span>
        </div>
        <div className={styles.newsTicker}>
          <span className={styles.tickerTag}>📢 实时赛况</span>
          <p className={styles.tickerText}>{ticker}</p>
        </div>
      </header>

      <div className={styles.opsBar}>
        <div className={styles.opsLeft}>
          <button type="button" className={styles.opsBtn} disabled={pipBusy} onClick={() => void openPip()}>
            <span aria-hidden>📺</span>
            <span>{pipBusy ? '打开中…' : '实时直播'}</span>
          </button>
        </div>
        <div className={styles.distancePill}>
          <span aria-hidden>⏱</span>
          <span>距离终点还剩：{remainingPx == null ? '—' : `${remainingPx}米`}</span>
        </div>
      </div>

      {error && (
        <div className="error" style={{ margin: '0.5rem 1.5rem 0' }}>
          {error}
        </div>
      )}

      {invite && (
        <div className={styles.inviteBanner}>
          <p>
            <strong>{invite.fromNickname}</strong> 喊你去「{invite.mapName}」再摸一局～
          </p>
          <div className="row">
            <button type="button" className="cozy-cta" onClick={acceptInvite} disabled={rematching}>
              赴约排队
            </button>
            <button type="button" className="cozy-ghost" onClick={() => setInvite(null)}>
              先不了
            </button>
          </div>
        </div>
      )}

      <div className={styles.layout}>
        <div className={styles.mapArea}>
          <div className={`${styles.mapStage} ${styles.worldFill}`}>
            <CorePlayCanvas
              state={state}
              draftEnabled={false}
              draftColor={me?.color}
              mySpawnId={me?.spawnId}
              cats={cats}
              catsLiveRef={catsRef}
              supplies={supplies}
              suppliesLiveRef={suppliesRef}
              followPlayerId={me?.id}
              followEnabled
            />
          </div>
          {state.phase === 'finished' && !podiumOpen && (
            <div className={styles.playFinished}>
              <FinishedActions
                onLobby={goLobby}
                onRematch={() => void goRematchSolo()}
                onInviteRematch={() => void goInviteRematch()}
              />
            </div>
          )}
        </div>

        <aside className={styles.side}>
          <p className={styles.sideTitle}>实时积分榜 🏆</p>
          <div className={styles.sideDivider} />
          <ul className={styles.leaderboard}>
            {topRows.map((e) => {
              const p = state.players.find((x) => x.id === e.playerId);
              const mine = e.playerId === me?.id;
              return (
                <li key={e.playerId} className={`${styles.playerCard}${mine ? ` ${styles.isMe}` : ''}`}>
                  <div className={styles.playerLeft}>
                    <span className={styles.lbRank}>{e.rank}</span>
                    <span className={styles.lbAvatar}>
                      <img src={p?.avatarUrl || FALLBACK_AVATAR} alt="" />
                    </span>
                    <span className={styles.lbMeta}>
                      <strong>{e.nickname}</strong>
                      <small>{p?.title || '猫猫选手'}</small>
                    </span>
                  </div>
                  <span className={styles.lbFish}>
                    {e.fish} 🐟
                  </span>
                </li>
              );
            })}
          </ul>
          <div className={styles.tipsBox}>
            <strong>💡 游戏小贴士</strong>
            <p>猫猫在树下玩耍可以获得速度加成；撞到其他猫会抢鱼干～</p>
          </div>
        </aside>
      </div>

      {state.phase === 'finished' && podiumOpen && (
        <PodiumModal
          leaderboard={state.leaderboard ?? []}
          myPlayerId={me?.id}
          onClose={() => setPodiumOpen(false)}
          onLobby={goLobby}
          onRematch={() => void goRematchSolo()}
          onInviteRematch={() => void goInviteRematch()}
        />
      )}
    </div>
  );
}

function tickerCopy(state: RoomState, cats: RoomState['cats']) {
  if (cats && cats.length > 0) {
    const top = [...cats].sort((a, b) => b.fish - a.fish)[0];
    const nick = state.players.find((p) => p.id === top.playerId)?.nickname ?? '猫猫';
    return `[${nick}] 抢先夺取了 ${top.fish} 条小鱼干！`;
  }
  return `${state.mapName} · ${state.players.length}/${state.maxPlayers} 猫猫在线`;
}

function remainingDistance(
  state: RoomState,
  meId: string | undefined,
  cats: RoomState['cats'],
): number | null {
  if (!meId) return null;
  const cat = cats?.find((c) => c.playerId === meId);
  const total = state.players.find((p) => p.id === meId)?.routeLength ?? 0;
  if (!cat || total <= 0) return null;
  return Math.max(0, Math.round(total - cat.pathProgress));
}
