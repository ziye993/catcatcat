import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import { fetchHomeStars, type DailyRankRow } from '../api';
import { splashCard, splashOverlay, springTransition } from '../motion/pageTransitions';

type Props = {
  open: boolean;
  onClose: () => void;
};

export function PointsChampionSplash({ open, onClose }: Props) {
  const navigate = useNavigate();
  const [seconds, setSeconds] = useState(2);
  const [canClose, setCanClose] = useState(false);
  const [champ, setChamp] = useState<DailyRankRow | null>(null);

  useEffect(() => {
    if (!open) return;
    fetchHomeStars(1)
      .then((res) => setChamp(res.champion))
      .catch(() => setChamp(null));
  }, [open]);

  useEffect(() => {
    if (!open) {
      setSeconds(2);
      setCanClose(false);
      return;
    }
    setSeconds(2);
    setCanClose(false);
    const tick = window.setInterval(() => {
      setSeconds((s) => {
        if (s <= 1) {
          window.clearInterval(tick);
          setCanClose(true);
          onClose();
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(tick);
  }, [open, onClose]);

  const name = champ?.nickname || '加载中…';
  const cat = champ?.catName || champ?.nickname || '—';
  const score = champ ? `${champ.score}分` : '—';
  const avatar = champ?.avatarUrl || 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/splash-avatar.png';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="points-splash"
          role="dialog"
          aria-modal="true"
          aria-label="昨日积分王"
          variants={splashOverlay}
          initial="initial"
          animate="animate"
          exit="exit"
        >
          <div className="points-splash__timer" aria-live="polite">
            {seconds}s
          </div>
          <motion.div
            className="points-splash__content"
            variants={splashCard}
            initial="initial"
            animate="animate"
          >
            <div className="points-splash__ribbon">🏆 昨日积分王</div>
            <motion.div
              className="points-splash__photo"
              initial={{ y: -40, opacity: 0 }}
              animate={{ y: 0, opacity: 1, transition: springTransition(0.3, 0.3) }}
            >
              <img src={avatar} alt="昨日积分王猫猫" />
            </motion.div>
            <div className="points-splash__user">
              <img src={avatar} alt="" width={40} height={40} />
              <strong>{name}</strong>
              <span className="points-splash__badge">🥇 昨日第一</span>
              <strong>猫猫: {cat}</strong>
              <span className="points-splash__score">{score}</span>
            </div>
            <motion.button
              type="button"
              className="points-splash__primary"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { delay: 0.5, duration: 0.2 } }}
              onClick={() => {
                onClose();
                navigate('/leaderboard');
              }}
            >
              查看详情 →
            </motion.button>
            <button
              type="button"
              className="points-splash__close"
              disabled={!canClose && seconds > 0}
              onClick={onClose}
            >
              关闭
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
