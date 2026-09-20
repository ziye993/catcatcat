import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import type { AuthUser } from '../auth/session';
import { persistAuthSession, persistDemoSession } from '../auth/session';
import { LegalModal, type LegalKind } from '../ui/LegalModal';
import { LoginAuthModal, type LoginAuthMode } from '../ui/LoginAuthModal';
import { loginCardExit } from '../motion/pageTransitions';

const METHODS = [
  {
    id: 'wechat' as const,
    label: '微信登录',
    className: 'login-method--wechat',
    icon: 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-message.svg',
  },
  {
    id: 'qq' as const,
    label: 'QQ登录',
    className: 'login-method--qq',
    icon: 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/login-cat.svg',
  },
  {
    id: 'phone' as const,
    label: '手机号登录',
    className: 'login-method--phone',
    icon: 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-smartphone.svg',
  },
  {
    id: 'account' as const,
    label: '账号密码登录',
    className: 'login-method--account',
    icon: 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-lock.svg',
  },
  {
    id: 'email' as const,
    label: '邮箱登录',
    className: 'login-method--email',
    icon: 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-mail.svg',
  },
];

export function Login() {
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const [leaving, setLeaving] = useState(false);
  const [legal, setLegal] = useState<LegalKind | null>(null);
  const [authMode, setAuthMode] = useState<LoginAuthMode | null>(null);

  function goHome() {
    if (leaving) return;
    setAuthMode(null);
    setLeaving(true);
    window.setTimeout(() => navigate('/'), reduced ? 0 : 300);
  }

  function completeDemoLogin() {
    persistDemoSession();
    goHome();
  }

  function completeAccountLogin(token: string, user: AuthUser) {
    persistAuthSession(token, user);
    goHome();
  }

  return (
    <div className="login-page" data-name="login-page">
      <div className="login-page__blob login-page__blob--1" aria-hidden>
        <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/login-ellipse-1.svg" alt="" />
      </div>
      <div className="login-page__blob login-page__blob--2" aria-hidden>
        <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/login-ellipse-2.svg" alt="" />
      </div>

      <div className="login-brand">
        <div className="login-brand__icon">
          <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/login-cat.svg" alt="" width={40} height={40} />
        </div>
        <h1 className="login-brand__title">猫猫来了</h1>
        <p className="login-brand__sub">COZY CAT RACING PARTY</p>
      </div>

      <motion.div
        className="login-card"
        data-leaving={leaving ? 'true' : 'false'}
        variants={loginCardExit}
        initial="initial"
        animate={leaving ? 'exit' : 'animate'}
      >
        <div className="login-card__head">
          <h2>请选择登录方式</h2>
          <p>开启您的软萌猫猫竞速之旅</p>
        </div>
        <div className="login-methods">
          {METHODS.map((m) => (
            <button
              key={m.id}
              type="button"
              className={`login-method ${m.className}`}
              onClick={() => setAuthMode(m.id)}
            >
              <span className="login-method__left">
                <span className="login-method__icon">
                  <img src={m.icon} alt="" width={16} height={16} />
                </span>
                <span className="login-method__label">{m.label}</span>
              </span>
              <img
                className="login-method__chevron"
                src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-chevron-right.svg"
                alt=""
                width={16}
                height={16}
              />
            </button>
          ))}
        </div>
      </motion.div>

      <div className="login-footer">
        登录即代表同意{' '}
        <button type="button" onClick={() => setLegal('agreement')}>
          《用户协议》
        </button>{' '}
        和{' '}
        <button type="button" onClick={() => setLegal('privacy')}>
          《隐私政策》
        </button>
      </div>

      <LoginAuthModal
        open={authMode !== null}
        mode={authMode}
        onClose={() => setAuthMode(null)}
        onSuccess={completeDemoLogin}
        onAccountSuccess={completeAccountLogin}
        onOpenLegal={(kind) => setLegal(kind)}
      />

      <LegalModal open={legal !== null} kind={legal ?? 'agreement'} onClose={() => setLegal(null)} />
    </div>
  );
}
