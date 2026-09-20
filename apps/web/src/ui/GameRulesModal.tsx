import { useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import '../pages/figma-screens.css';

const RULES = [
  {
    icon: '🏁',
    title: '游戏目标',
    body: '控制你的猫猫在充满挑战的赛道上奔跑，收集美味的鱼干，越过重重阻碍争夺第一名！',
  },
  {
    icon: '🎮',
    title: '操作方式',
    body: '点击屏幕任意位置可让猫猫加速；左右滑动屏幕可轻松切换赛道躲避障碍物。',
  },
  {
    icon: '🐟',
    title: '道具说明',
    body: '鱼干（增加积分）、毛线球（瞬间点燃猫猫获得爆发加速）、猫薄荷（猫猫进入持续无敌状态）。',
  },
  {
    icon: '🏆',
    title: '排名规则',
    body: '比赛结束时，根据猫猫在当前局内收集的鱼干总量和到达终点的用时综合计算最终积分排名。',
  },
  {
    icon: '💡',
    title: '小贴士',
    body: '连续参与比赛、不中断登录可开启专属连胜模式，获得翻倍的鱼干和神秘宝箱奖励！',
  },
] as const;

type Props = {
  open: boolean;
  onClose: () => void;
};

export function GameRulesModal({ open, onClose }: Props) {
  const reduced = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="rules-modal" role="dialog" aria-modal="true" aria-label="游戏玩法">
          <motion.button
            type="button"
            className="rules-modal__scrim"
            aria-label="关闭"
            initial={reduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            className="rules-modal__card"
            initial={reduced ? false : { opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.28, ease: [0, 0, 0.2, 1] }}
          >
            <header className="rules-modal__head">
              <h2>🐾 游戏玩法</h2>
              <button type="button" className="ui-close" aria-label="关闭" onClick={onClose}>
                <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-x-circle.svg" alt="" width={16} height={16} />
              </button>
            </header>
            <div className="rules-modal__divider" />
            <ul className="rules-modal__list">
              {RULES.map((r) => (
                <li key={r.title} className="rules-modal__item">
                  <span className="rules-modal__badge" aria-hidden>
                    {r.icon}
                  </span>
                  <div>
                    <strong>{r.title}</strong>
                    <p>{r.body}</p>
                  </div>
                </li>
              ))}
            </ul>
            <button type="button" className="ui-primary rules-modal__ok" onClick={onClose}>
              我知道了 🐾
            </button>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
