import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { toastEnter } from '../motion/pageTransitions';

type Props = {
  open: boolean;
  senderName?: string;
  senderAvatar?: string;
  message?: string;
  onJoin?: () => void;
  onDecline?: () => void;
  onAutoClose?: () => void;
  durationMs?: number;
};

export function FriendInviteToast({
  open,
  senderName = '棉花糖主人',
  senderAvatar = 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/invite-avatar.png',
  message = '邀请你加入派对赛！',
  onJoin,
  onDecline,
  onAutoClose,
  durationMs = 3000,
}: Props) {
  const [progress, setProgress] = useState(100);

  useEffect(() => {
    if (!open) {
      setProgress(100);
      return;
    }
    const started = Date.now();
    const id = window.setInterval(() => {
      const pct = Math.max(0, 100 - ((Date.now() - started) / durationMs) * 100);
      setProgress(pct);
      if (pct <= 0) {
        window.clearInterval(id);
        onAutoClose?.();
      }
    }, 50);
    return () => window.clearInterval(id);
  }, [open, durationMs, onAutoClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="friend-invite-toast"
          role="status"
          variants={toastEnter}
          initial="initial"
          animate="animate"
          exit="exit"
        >
          <div className="friend-invite-toast__accent" aria-hidden />
          <div className="friend-invite-toast__body">
            <div className="friend-invite-toast__sender">
              <img src={senderAvatar} alt="" width={40} height={40} />
              <div className="friend-invite-toast__text">
                <strong>{senderName}</strong>
                <p>{message}</p>
              </div>
            </div>
            <div className="friend-invite-toast__actions">
              <button type="button" className="friend-invite-toast__join" onClick={onJoin}>
                加入
              </button>
              <button type="button" className="friend-invite-toast__decline" onClick={onDecline}>
                拒绝
              </button>
            </div>
          </div>
          <div className="friend-invite-toast__track" aria-hidden>
            <div className="friend-invite-toast__progress" style={{ width: `${progress}%` }} />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
