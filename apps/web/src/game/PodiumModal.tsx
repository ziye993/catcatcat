import { useEffect } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import type { TargetAndTransition, Transition } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import type { LeaderboardEntry } from '@catcatcat/shared';
import styles from './PodiumModal.module.css';
import { HeroPortrait } from '../pages/HeroPortrait';
import { CAT_HERO_IDS, preloadCatAssets } from '../core/catAssets';
import {
  resultButtonsEnter,
  resultCardVariants,
  resultEmojiVariants,
  resultTitleEnter,
} from '../motion/pageTransitions';

type Props = {
  leaderboard: LeaderboardEntry[];
  myPlayerId?: string;
  onClose: () => void;
  onLobby: () => void;
  onRematch: () => void;
  onInviteRematch: () => void;
};

type Category = {
  key: 'fish' | 'speed' | 'party';
  emoji: string;
  title: string;
  rankingPath: string;
  pick: (board: LeaderboardEntry[]) => LeaderboardEntry | null;
  stats: (entry: LeaderboardEntry | null) => { label: string; value: string }[];
};

function formatFinish(sec: number | null | undefined): string {
  if (sec == null || !Number.isFinite(sec)) return '—';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const CATEGORIES: Category[] = [
  {
    key: 'fish',
    emoji: '🐟',
    title: '鱼干大王',
    rankingPath: '/ranking/fish',
    pick: (board) =>
      [...board].sort((a, b) => b.fish - a.fish || a.rank - b.rank)[0] ?? null,
    stats: (e) => [
      { label: '吃了', value: e ? `${e.fish} 个小鱼干` : '—' },
      { label: '用时', value: formatFinish(e?.finishTime) },
    ],
  },
  {
    key: 'speed',
    emoji: '⚡',
    title: '闪电飞毛腿',
    rankingPath: '/ranking/speed',
    pick: (board) => {
      const finished = board.filter((e) => e.finishTime != null);
      if (finished.length === 0) return board.find((e) => e.rank === 1) ?? board[0] ?? null;
      return [...finished].sort((a, b) => (a.finishTime ?? 0) - (b.finishTime ?? 0))[0] ?? null;
    },
    stats: (e) => [
      { label: '最快用时', value: formatFinish(e?.finishTime) },
      { label: '排名', value: e ? `第 ${e.rank} 名` : '—' },
    ],
  },
  {
    key: 'party',
    emoji: '🌟',
    title: '派对之星',
    rankingPath: '/ranking/party',
    pick: (board) => board.find((e) => e.rank === 1) ?? board[0] ?? null,
    stats: (e) => [
      { label: '获得', value: e ? `${Math.max(e.fish * 20, 100)} 人气票` : '—' },
      { label: '互动次数', value: e ? `${Math.max(e.fish + 3, 1)} 次` : '—' },
    ],
  },
];

const FLOAT_EMOJIS = [
  { ch: '✨', style: { left: '10%', top: '12%' } },
  { ch: '🎉', style: { left: '80%', top: '8%' } },
  { ch: '✨', style: { left: '88%', top: '22%' } },
  { ch: '🎈', style: { left: '6%', top: '58%' } },
  { ch: '🌸', style: { left: '90%', top: '78%' } },
  { ch: '🍀', style: { left: '5%', top: '82%' } },
];

function hasCatArt(heroId: string | null | undefined): heroId is string {
  return CAT_HERO_IDS.some((id) => id === heroId);
}

/** 对局结束结算：Figma game-result-screen (57:351) 三分类卡片 */
export function PodiumModal({
  leaderboard,
  myPlayerId,
  onClose,
  onLobby,
  onRematch,
  onInviteRematch,
}: Props) {
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const ownResult = leaderboard.find((entry) => entry.playerId === myPlayerId);

  useEffect(() => {
    const heroIds = leaderboard.map((entry) => entry.heroId).filter(hasCatArt);
    void preloadCatAssets([...new Set(heroIds)], 'hero');
  }, [leaderboard]);

  function motionProps(preset: {
    initial: TargetAndTransition;
    animate: TargetAndTransition;
    transition: Transition;
  }) {
    if (reduced) return { initial: false as const, animate: preset.animate };
    return preset;
  }

  return (
    <div className={styles.overlay} role="dialog" aria-label="派对结算">
      <button type="button" className={styles.close} onClick={onClose} aria-label="关闭">
        ✕
      </button>

      <div className={styles.decor} aria-hidden>
        {FLOAT_EMOJIS.map((e, i) => (
          <motion.span
            key={i}
            className={styles.floatEmoji}
            style={e.style}
            custom={i}
            variants={resultEmojiVariants}
            initial={reduced ? false : 'hidden'}
            animate="show"
          >
            {e.ch}
          </motion.span>
        ))}
      </div>

      <div className={styles.main}>
        <motion.div className={styles.header} {...motionProps(resultTitleEnter)}>
          <h2 className={styles.title}>🎉 派对结算 猫猫凯旋！</h2>
          <p className={styles.sub}>恭喜本局优胜猫猫们！</p>
        </motion.div>

        <div className={styles.cards}>
          {CATEGORIES.map((cat, i) => {
            const winner = cat.pick(leaderboard);
            const isMe = winner?.playerId === myPlayerId;
            const stats = cat.stats(winner);
            return (
              <motion.article
                key={cat.key}
                className={`${styles.card} ${styles[`card_${cat.key}`]}`}
                custom={i}
                variants={resultCardVariants}
                initial={reduced ? false : 'hidden'}
                animate="show"
              >
                <div className={styles.cardWash} />
                <div className={styles.cardHeader}>
                  <span aria-hidden>{cat.emoji}</span>
                  <span>{cat.title}</span>
                </div>
                <div className={styles.cardPortrait}>
                  {hasCatArt(winner?.heroId) ? (
                    <HeroPortrait heroId={winner.heroId} action="Victory" label={`${winner.nickname}的猫咪正在庆祝`} />
                  ) : (
                    <span className={styles.emptyAward} aria-label={winner ? '优胜选手' : '虚位以待'}>{cat.emoji}</span>
                  )}
                </div>
                <div className={styles.winnerInfo}>
                  <div className={styles.nameRow}>
                    <span className={styles.champ}>⭐ 冠军</span>
                    <span className={`${styles.name}${isMe ? ` ${styles.nameMe}` : ''}`}>
                      {winner ? `${winner.nickname}${isMe ? ' (你)' : ''}` : '虚位以待'}
                    </span>
                    <span aria-hidden>👑</span>
                  </div>
                  <div className={styles.stats}>
                    {stats.map((s) => (
                      <div key={s.label} className={styles.stat}>
                        <span>{s.label}</span>
                        <strong>{s.value}</strong>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    className={styles.moreLink}
                    onClick={() => navigate(cat.rankingPath)}
                  >
                    更多排名 <span aria-hidden>&gt;</span>
                  </button>
                </div>
              </motion.article>
            );
          })}
        </div>

        {ownResult && hasCatArt(ownResult.heroId) && (
          <div className={styles.ownResult}>
            <HeroPortrait heroId={ownResult.heroId} action={ownResult.rank <= 3 ? 'Victory' : 'Defeat'} stage={false}
              className={styles.ownPortrait} label={ownResult.rank <= 3 ? '你的猫咪开心庆祝' : '你的猫咪准备下一次挑战'} />
            <div><strong>{ownResult.rank <= 3 ? '好样的，猫咪伙伴！' : '下次一起跑得更好！'}</strong>
              <p>本局第 {ownResult.rank} 名 · 收获 {ownResult.fish} 个小鱼干</p></div>
          </div>
        )}

        <motion.div className={styles.actions} {...motionProps(resultButtonsEnter)}>
          <button type="button" className={`cozy-ghost ${styles.btn}`} onClick={onLobby}>
            返回大厅
          </button>
          <button type="button" className={`cozy-cta ${styles.btn}`} onClick={onRematch}>
            再来一局 🐾
          </button>
          <button type="button" className={styles.inviteLink} onClick={onInviteRematch}>
            🤝 约原班人马重新开局
          </button>
        </motion.div>
      </div>
    </div>
  );
}

export function FinishedActions({
  onLobby,
  onRematch,
  onInviteRematch,
}: {
  onLobby: () => void;
  onRematch: () => void;
  onInviteRematch: () => void;
}) {
  return (
    <div className={styles.finished}>
      <button type="button" className="cozy-ghost" onClick={onLobby}>
        返回大厅
      </button>
      <button type="button" className="cozy-cta" onClick={onRematch}>
        再来一局 🐾
      </button>
      <button type="button" className={styles.inviteLink} onClick={onInviteRematch}>
        🤝 约原班人马重新开局
      </button>
    </div>
  );
}
