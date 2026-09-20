import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { fetchDailyRankings, type DailyRankRow } from '../api';
import { navForward } from '../motion/pageTransitions';
import './meta.css';

export function YesterdayLeaderboard() {
  const reduced = useReducedMotion();
  const [rows, setRows] = useState<DailyRankRow[]>([]);
  const [boardDate, setBoardDate] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    fetchDailyRankings()
      .then((res) => {
        setRows(res.rows);
        setBoardDate(res.boardDate);
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  return (
    <motion.div
      className="meta-page meta-leaderboard"
      variants={reduced ? undefined : navForward}
      initial="initial"
      animate="animate"
    >
      <div className="meta-lb-bg" aria-hidden>
        <div className="meta-lb-gradient" />
        <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/hall-background.png" alt="" />
      </div>
      <div className="meta-lb-content">
        <header className="meta-top meta-top-on-photo">
          <Link className="meta-back" to="/">
            ← 返回大厅
          </Link>
          <h1>🏆 昨日排行榜{boardDate ? ` · ${boardDate}` : ''}</h1>
          <span className="meta-spacer" />
        </header>
        {error ? <p className="up-loading">{error}</p> : null}
        <div className="meta-lb-list">
          {rows.map((r) => (
            <Link key={r.userId} to={`/u/${r.userId}`} className="meta-lb-row">
              <div className="meta-lb-left">
                <div className={`meta-rank-badge rank-${Math.min(r.rankNo, 4)}`}>
                  {r.rankNo <= 3 ? (
                    <img
                      src={
                        r.rankNo === 1
                          ? 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-crown-gold.svg'
                          : 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-medal.svg'
                      }
                      alt=""
                      width={22}
                      height={22}
                    />
                  ) : (
                    r.rankNo
                  )}
                </div>
                <img
                  className="meta-lb-photo"
                  src={r.avatarUrl || 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/profile-avatar.png'}
                  alt=""
                />
                <strong>{r.catName || r.nickname}</strong>
              </div>
              <div className={`meta-score-pill${r.rankNo <= 3 ? ' is-gold' : ''}`}>
                <img
                  src={
                    r.rankNo <= 3
                      ? 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-star-gold.svg'
                      : 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-star-muted.svg'
                  }
                  alt=""
                  width={16}
                  height={16}
                />
                {r.score}分
              </div>
            </Link>
          ))}
          {!error && rows.length === 0 ? <p className="up-loading">暂无榜单数据</p> : null}
        </div>
      </div>
    </motion.div>
  );
}
