import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import type { TargetAndTransition, Transition } from 'motion/react';
import { CorePlayCanvas } from '../game/CorePlayCanvas';
import { HighFivePrep } from '../game/HighFive';
import { useRoomSession } from '../game/useRoomSession';
import { gameHeaderEnter, gameMapEnter, gameOpsEnter } from '../motion/pageTransitions';
import styles from './Room.module.css';

export function Room() {
  const session = useRoomSession('plan');
  const {
    state,
    me,
    error,
    claimSpawn,
    commitRoute,
    clearRoute,
    setPrepReady,
    setReady,
  } = session;
  const reduced = useReducedMotion();

  if (!state || state.phase === 'matchmaking' || state.phase === 'loading' || state.phase === 'running' || state.phase === 'finished') {
    return (
      <div className="page">
        <p>正在同步房间…</p>
        {error && <div className="error">{error}</div>}
        <Link to="/">返回大厅</Link>
      </div>
    );
  }

  const canDraft =
    (state.phase === 'drafting' || state.phase === 'ready_check') && !!me?.spawnId && !me.ready;
  const spawnRace = state.phase === 'spawn_race' && !me?.spawnId;
  const mode = spawnRace || (state.phase === 'spawn_race' && !me?.spawnId) ? 'spawn' : canDraft || me?.hasRoute ? 'route' : 'idle';

  function enterMotion(preset: {
    initial: TargetAndTransition;
    animate: TargetAndTransition;
    transition: Transition;
  }) {
    if (reduced) return { initial: false as const, animate: preset.animate };
    return preset;
  }

  return (
    <div className={`${styles.page} ${styles.planPage}`}>
      <motion.header className={styles.planHeader} {...enterMotion(gameHeaderEnter)}>
        <div className={styles.headerLeft}>
          <span aria-hidden>🐾</span>
          <h1 className={styles.brand}>猫猫来了</h1>
        </div>
        <div className={styles.modeLabel}>
          <span aria-hidden>🗺️</span>
          <span>路线规划阶段</span>
        </div>
      </motion.header>

      <motion.div className={styles.planOps} {...enterMotion(gameOpsEnter)}>
        <div className={styles.opsLeft}>
          <button
            type="button"
            className={`${styles.planTool}${mode === 'spawn' ? ` ${styles.planToolOn}` : ''}`}
            disabled={!spawnRace}
          >
            <span aria-hidden>📍</span>
            <span>选择起点</span>
          </button>
          <button
            type="button"
            className={`${styles.planTool}${mode === 'route' ? ` ${styles.planToolOn}` : ''}`}
            disabled={!canDraft && !me?.hasRoute}
          >
            <span aria-hidden>🔗</span>
            <span>连接路线</span>
          </button>
          <button
            type="button"
            className={styles.planTool}
            disabled={!canDraft}
            onClick={clearRoute}
          >
            <span aria-hidden>🗑️</span>
            <span>清除路线</span>
          </button>
        </div>
        <div className={styles.routeStatus}>
          <span aria-hidden>🗺️</span>
          <span>{me?.hasRoute ? '路线已到达终点' : '按住拖动画到中央终点'}</span>
        </div>
      </motion.div>

      {error && (
        <div className="error" style={{ margin: '0.5rem 1.5rem 0' }}>
          {error}
        </div>
      )}

      <motion.div className={styles.planMap} {...enterMotion(gameMapEnter)}>
        {state.phase === 'scout' && (
          <p className={`${styles.mapHint} ${styles.scoutHint}`}>
            先熟悉地图～还可看 {state.countdownSec ?? 0} 秒，右键旋转 · 滚轮缩放
          </p>
        )}
        {state.phase === 'spawn_race' && (
            <p className={styles.mapHint}>开抢！点击岛上的起点圆，先点先得～（右键旋转 / 滚轮缩放）</p>
        )}
        {(state.phase === 'drafting' || state.phase === 'ready_check') && (
          <p className={styles.mapHint}>
            {me?.spawnId
              ? '从起点按住拖动画线到中央终点；右键旋转，滚轮缩放'
              : '还在等你抢起点…'}
          </p>
        )}

        <div className={styles.mapStage}>
          <CorePlayCanvas
            state={state}
            draftEnabled={!!canDraft}
            spawnRace={!!spawnRace}
            draftColor={me?.color}
            mySpawnId={me?.spawnId}
            onRouteCommit={commitRoute}
            onRouteClear={clearRoute}
            onClaimSpawn={claimSpawn}
            compactDraftBar
          />
        </div>
      </motion.div>

      {(state.phase === 'drafting' || state.phase === 'ready_check') && me?.spawnId && (
        <button
          type="button"
          className={styles.readyFab}
          disabled={me.ready ? false : !me.hasRoute}
          onClick={() => setReady(!me.ready)}
        >
          <span aria-hidden>{me.ready ? '⏳' : '✅'}</span>
          <span>{me.ready ? '取消就绪' : '准备完成'}</span>
        </button>
      )}

      {state.phase === 'prep' && (
        <HighFivePrep
          done={!!me?.prepReady}
          etaSec={state.prepEtaSec ?? 0}
          readyCount={state.players.filter((p) => p.prepReady).length}
          total={state.players.length}
          onRequest={() => setPrepReady(true)}
          onCancel={() => setPrepReady(false)}
        />
      )}

      {state.phase === 'countdown' && <CountdownOverlay sec={state.countdownSec || 1} />}
    </div>
  );
}

function CountdownOverlay({ sec }: { sec: number }) {
  return (
    <div className={styles.countdown}>
      <div className={styles.countdownWaves} aria-hidden>
        <img
          className={`${styles.countdownWave} ${styles.countdownWaveOuter}`}
          src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/wave-outer.svg"
          alt=""
        />
        <img
          className={`${styles.countdownWave} ${styles.countdownWaveMid}`}
          src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/wave-middle.svg"
          alt=""
        />
        <img
          className={`${styles.countdownWave} ${styles.countdownWaveInner}`}
          src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/wave-inner.svg"
          alt=""
        />
      </div>
      <div className={styles.countdownNum} key={sec}>
        {sec}
      </div>
      <div className={styles.countdownPill}>准备开始！🏃‍♂️💨</div>
    </div>
  );
}
