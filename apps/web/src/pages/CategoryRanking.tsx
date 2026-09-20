import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { fetchMatchRanking, type MatchRankRow } from '../api';
import { navForward } from '../motion/pageTransitions';
import './meta.css';

const TITLES: Record<string, string> = {
  fish: '🐟 鱼干大王 · 完整排名',
  speed: '⚡ 闪电飞毛腿 · 完整排名',
  party: '🌟 派对之星 · 完整排名',
};

export function CategoryRanking() {
  const { category = 'fish' } = useParams();
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const title = TITLES[category] ?? TITLES.fish;
  const [rows, setRows] = useState<MatchRankRow[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    const cat =
      category === 'speed' || category === 'party' || category === 'fish' ? category : 'fish';
    fetchMatchRanking(cat)
      .then((res) => setRows(res.rows))
      .catch((e: Error) => setError(e.message));
  }, [category]);

  return (
    <motion.div
      className="meta-page meta-ranking"
      variants={reduced ? undefined : navForward}
      initial="initial"
      animate="animate"
    >
      <header className="meta-top">
        <button type="button" className="meta-back meta-back-solid" onClick={() => navigate(-1)}>
          ← 返回结算
        </button>
        <h1>{title}</h1>
        <span className="meta-spacer-wide" />
      </header>
      <p className="meta-ranking-sub">🎉 恭喜本局比赛的小猫咪们！</p>
      {error ? <p className="up-loading">{error}</p> : null}
      <div className="meta-ranking-list">
        {rows.map((r, i) => (
          <div key={`${r.nickname}-${i}`} className={`meta-rank-row rank-${i + 1}`}>
            <div className="meta-rank-profile">
              <div className="meta-rank-num">{i + 1}</div>
              <img src={r.avatarUrl || 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/rank-av-1.png'} alt="" />
              <strong>{r.nickname}</strong>
              {r.crown && <span className="meta-crown-tag">👑 喵之王冠</span>}
            </div>
            <div className="meta-rank-stats">
              <span className="meta-stat-chip fish">
                🐟 吃了 <b>{r.displayFish}</b> 个小鱼干
              </span>
              <span className="meta-stat-chip time">
                ⏱️ 用时 <b>{r.displayTime}</b>
              </span>
            </div>
          </div>
        ))}
        {!error && rows.length === 0 ? <p className="up-empty">暂无对局排名</p> : null}
      </div>
      <Link className="meta-return-btn" to="/">
        返回结算屏幕
      </Link>
    </motion.div>
  );
}
