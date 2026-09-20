import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { loginWithAccount } from '../api';
import type { AuthUser } from '../auth/session';
import type { LegalKind } from './LegalModal';
import '../pages/figma-screens.css';

export type LoginAuthMode = 'wechat' | 'qq' | 'phone' | 'email' | 'account';

type Props = {
  open: boolean;
  mode: LoginAuthMode | null;
  onClose: () => void;
  /** Demo login (QR / phone code). */
  onSuccess: () => void;
  /** Real account/email + password login. */
  onAccountSuccess: (token: string, user: AuthUser) => void;
  onOpenLegal?: (kind: LegalKind) => void;
};

const PASSWORD_META: Record<
  'email' | 'account',
  { title: string; icon: string; accountPlaceholder: string; accountHint: string; hint: string }
> = {
  account: {
    title: '账号密码登录',
    icon: 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-lock.svg',
    accountPlaceholder: '请输入账号（邮箱或昵称）',
    accountHint: '请输入账号和密码',
    hint: '演示账号：demo@catcatcat.dev / 123456，也可用昵称「演示猫」',
  },
  email: {
    title: '邮箱登录',
    icon: 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-mail.svg',
    accountPlaceholder: '请输入邮箱地址',
    accountHint: '请输入邮箱和密码',
    hint: '演示账号：demo@catcatcat.dev / 123456',
  },
};

const QR_META: Record<
  'wechat' | 'qq',
  { title: string; hint: string; footer: string; tone: string; icon: string }
> = {
  wechat: {
    title: '微信扫码登录',
    hint: '请使用微信扫描二维码登录',
    footer: '手机未安装微信？请尝试其他登录方式',
    tone: 'wechat',
    icon: 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-message.svg',
  },
  qq: {
    title: 'QQ扫码登录',
    hint: '请使用QQ扫描二维码登录',
    footer: '手机未安装QQ？请尝试其他登录方式',
    tone: 'qq',
    icon: 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/login-cat.svg',
  },
};

export function LoginAuthModal({
  open,
  mode,
  onClose,
  onSuccess,
  onAccountSuccess,
  onOpenLegal,
}: Props) {
  const reduced = useReducedMotion();
  const [account, setAccount] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) {
      setAccount('');
      setPassword('');
      setCode('');
      setError('');
      setCooldown(0);
      setLoading(false);
    }
  }, [open, mode]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(t);
  }, [cooldown]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  function sendCode() {
    if (cooldown > 0) return;
    if (!account.trim()) {
      setError('请先填写手机号');
      return;
    }
    setError('');
    setCooldown(60);
  }

  function submitPhone() {
    if (!account.trim() || !code.trim()) {
      setError('请填写完整信息');
      return;
    }
    setError('');
    onSuccess();
  }

  async function submitPassword(kind: 'email' | 'account') {
    const ident = account.trim();
    if (!ident || !password) {
      setError(PASSWORD_META[kind].accountHint);
      return;
    }
    if (kind === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ident)) {
      setError('邮箱格式不正确');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const res = await loginWithAccount(ident, password);
      onAccountSuccess(res.token, res.user);
    } catch (e) {
      setError(e instanceof Error ? e.message : '登录失败');
    } finally {
      setLoading(false);
    }
  }

  if (!mode) return null;

  const isQr = mode === 'wechat' || mode === 'qq';
  const isPassword = mode === 'email' || mode === 'account';
  const qr = isQr ? QR_META[mode] : null;
  const passwordMeta = isPassword ? PASSWORD_META[mode] : null;

  return (
    <AnimatePresence>
      {open && (
        <div className="auth-modal" role="dialog" aria-modal="true" aria-label="登录">
          <motion.button
            type="button"
            className="auth-modal__scrim"
            aria-label="关闭"
            initial={reduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            className={`auth-modal__card${isQr ? ' auth-modal__card--qr' : ''}`}
            initial={reduced ? false : { opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.25, ease: [0, 0, 0.2, 1] }}
          >
            <header className="auth-modal__head">
              <div className="auth-modal__title">
                <span className={`auth-modal__icon auth-modal__icon--${mode}`}>
                  <img
                    src={
                      isQr
                        ? qr!.icon
                        : passwordMeta
                          ? passwordMeta.icon
                          : 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-smartphone.svg'
                    }
                    alt=""
                    width={16}
                    height={16}
                  />
                </span>
                <h2>
                  {isQr ? qr!.title : passwordMeta ? passwordMeta.title : '手机号登录'}
                </h2>
              </div>
              <button type="button" className="ui-close" aria-label="关闭" onClick={onClose}>
                <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-x-circle.svg" alt="" width={14} height={14} />
              </button>
            </header>

            {isQr && qr ? (
              <div className="auth-modal__qr">
                <button
                  type="button"
                  className={`auth-modal__qr-box auth-modal__qr-box--${qr.tone}`}
                  onClick={onSuccess}
                  aria-label="点击模拟扫码成功"
                  title="演示：点击二维码完成登录"
                >
                  <div className="auth-modal__qr-grid" aria-hidden>
                    <span />
                    <span />
                    <span />
                    <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/login-cat.svg" alt="" width={28} height={28} />
                  </div>
                </button>
                <p className="auth-modal__hint">{qr.hint}</p>
                <p className="auth-modal__sub">二维码有效期 5 分钟</p>
                <div className="auth-modal__divider" />
                <p className="auth-modal__foot">{qr.footer}</p>
              </div>
            ) : passwordMeta ? (
              <form
                className="auth-modal__form"
                onSubmit={(e) => {
                  e.preventDefault();
                  void submitPassword(mode === 'email' ? 'email' : 'account');
                }}
              >
                <label className="auth-modal__field">
                  <input
                    value={account}
                    onChange={(e) => setAccount(e.target.value)}
                    placeholder={passwordMeta.accountPlaceholder}
                    inputMode={mode === 'email' ? 'email' : 'text'}
                    autoComplete={mode === 'email' ? 'email' : 'username'}
                    disabled={loading}
                  />
                </label>
                <label className="auth-modal__field">
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="请输入密码"
                    autoComplete="current-password"
                    disabled={loading}
                  />
                </label>

                {error && <p className="auth-modal__error">{error}</p>}

                <p className="auth-modal__hint-inline">{passwordMeta.hint}</p>

                <button
                  type="submit"
                  className="ui-primary auth-modal__submit"
                  disabled={loading}
                >
                  {loading ? '登录中…' : '登 录'}
                </button>
                <p className="auth-modal__legal">
                  登录即代表您同意{' '}
                  <button type="button" onClick={() => onOpenLegal?.('agreement')}>
                    《用户协议》
                  </button>{' '}
                  和{' '}
                  <button type="button" onClick={() => onOpenLegal?.('privacy')}>
                    《隐私政策》
                  </button>
                </p>
              </form>
            ) : (
              <div className="auth-modal__form">
                <label className="auth-modal__field auth-modal__field--phone">
                  <span className="auth-modal__prefix">
                    +86
                    <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-chevron-right.svg" alt="" width={12} height={12} />
                  </span>
                  <span className="auth-modal__sep" aria-hidden />
                  <input
                    value={account}
                    onChange={(e) => setAccount(e.target.value)}
                    placeholder="请输入手机号"
                    inputMode="tel"
                    maxLength={11}
                  />
                </label>

                <div className="auth-modal__code-row">
                  <label className="auth-modal__field auth-modal__field--code">
                    <input
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder="请输入验证码"
                      inputMode="numeric"
                      maxLength={6}
                    />
                  </label>
                  <button
                    type="button"
                    className="auth-modal__code-btn"
                    onClick={sendCode}
                    disabled={cooldown > 0}
                  >
                    {cooldown > 0 ? `${cooldown}s` : '获取验证码'}
                  </button>
                </div>

                {error && <p className="auth-modal__error">{error}</p>}

                <button type="button" className="ui-primary auth-modal__submit" onClick={submitPhone}>
                  登 录
                </button>
                <p className="auth-modal__legal">
                  登录即代表您同意{' '}
                  <button type="button" onClick={() => onOpenLegal?.('agreement')}>
                    《用户协议》
                  </button>{' '}
                  和{' '}
                  <button type="button" onClick={() => onOpenLegal?.('privacy')}>
                    《隐私政策》
                  </button>
                </p>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
