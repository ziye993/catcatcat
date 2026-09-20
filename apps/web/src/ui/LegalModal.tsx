import { AnimatePresence, motion } from 'motion/react';
import { modalCard, modalOverlay } from '../motion/pageTransitions';

export type LegalKind = 'agreement' | 'privacy';

type Props = {
  open: boolean;
  kind: LegalKind;
  onClose: () => void;
};

const TITLES: Record<LegalKind, string> = {
  agreement: '用户协议',
  privacy: '隐私政策',
};

export function LegalModal({ open, kind, onClose }: Props) {
  return (
    <AnimatePresence>
      {open && (
        <div className="legal-modal" role="dialog" aria-modal="true" aria-labelledby="legal-modal-title">
          <motion.div
            className="legal-modal__scrim"
            variants={modalOverlay}
            initial="initial"
            animate="animate"
            exit="exit"
            onClick={onClose}
          />
          <motion.div
            className="legal-modal__card"
            variants={modalCard}
            initial="initial"
            animate="animate"
            exit="exit"
          >
            <div className="legal-modal__head">
              <h2 id="legal-modal-title">{TITLES[kind]}</h2>
              <button type="button" className="legal-modal__close" onClick={onClose} aria-label="关闭">
                <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-x-circle.svg" alt="" width={16} height={16} />
              </button>
            </div>
            <div className="legal-modal__body">
              {kind === 'agreement' ? (
                <>
                  <p>欢迎使用「猫猫来了」。使用本服务即表示您同意遵守相关规则与社区公约。</p>
                  <p>（协议正文待补充）</p>
                </>
              ) : (
                <>
                  <p>我们重视您的隐私。本政策说明我们如何收集与使用必要信息以提供游戏服务。</p>
                  <p>（隐私政策正文待补充）</p>
                  <p>如有隐私相关问题，请联系：privacy@maomaolai.com</p>
                </>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
