import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import {
  deleteAlbumPhoto,
  fetchMyProfile,
  uploadAlbumPhoto,
  uploadAvatar,
  type FullProfile,
} from '../api';
import {
  clearAuthSession,
  getAuthToken,
  getAuthUser,
  persistAuthSession,
} from '../auth/session';
import { navForward } from '../motion/pageTransitions';
import './meta.css';

function EditPen({ size = 14 }: { size?: number }) {
  return (
    <button type="button" className="up-edit" aria-label="编辑">
      <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-pen.svg" alt="" width={size} height={size} />
    </button>
  );
}

function maskEmail(email: string) {
  return email.replace(/(.{2}).+(@.+)/, '$1***$2');
}

export function UserProfile() {
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const albumInputRef = useRef<HTMLInputElement>(null);

  const [profile, setProfile] = useState<FullProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<'avatar' | 'album' | null>(null);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');

  const token = getAuthToken();

  async function reload() {
    if (!token) {
      setError('请先登录');
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetchMyProfile(token);
      setProfile(res.profile);
      persistAuthSession(token, res.profile.user);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载失败');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  function flash(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2800);
  }

  function logout() {
    clearAuthSession();
    navigate('/login', { replace: true });
  }

  async function onAvatarPicked(file: File | undefined) {
    if (!file || !token) {
      flash(token ? '请选择图片' : '请先登录后再上传头像');
      return;
    }
    setBusy('avatar');
    try {
      const res = await uploadAvatar(token, file);
      persistAuthSession(token, res.user);
      await reload();
      flash('头像已更新');
    } catch (e) {
      flash(e instanceof Error ? e.message : '头像上传失败');
    } finally {
      setBusy(null);
      if (avatarInputRef.current) avatarInputRef.current.value = '';
    }
  }

  async function onAlbumPicked(file: File | undefined) {
    if (!file || !token) {
      flash(token ? '请选择图片' : '请先登录后再上传相册');
      return;
    }
    setBusy('album');
    try {
      await uploadAlbumPhoto(token, file);
      await reload();
      flash('照片已上传到相册');
    } catch (e) {
      flash(e instanceof Error ? e.message : '相册上传失败');
    } finally {
      setBusy(null);
      if (albumInputRef.current) albumInputRef.current.value = '';
    }
  }

  async function removePhoto(id: string) {
    if (!token) return;
    try {
      await deleteAlbumPhoto(token, id);
      await reload();
    } catch (e) {
      flash(e instanceof Error ? e.message : '删除失败');
    }
  }

  const sessionUser = getAuthUser();
  const displayName = profile?.user.nickname || sessionUser?.nickname || '小喵';
  const avatarSrc =
    profile?.user.avatarUrl || sessionUser?.avatarUrl || 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/profile-avatar.png';
  const dossier = profile
    ? [
        { label: '猫猫名称', value: profile.catName || displayName, editable: true },
        { label: '昵称', value: profile.user.nickname, editable: true },
        { label: '性别', value: profile.gender || '保密', editable: true },
        { label: '生日', value: profile.birthday || '—', editable: true },
        { label: '地区', value: profile.region || '—', editable: true },
        { label: '邮箱', value: maskEmail(profile.user.email), editable: false },
        { label: '注册时间', value: profile.registeredAt || '—', editable: false },
      ]
    : [];

  return (
    <motion.div
      className="meta-page up-page"
      data-name="user-profile-page"
      variants={reduced ? undefined : navForward}
      initial="initial"
      animate="animate"
    >
      <input
        ref={avatarInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        hidden
        onChange={(e) => void onAvatarPicked(e.target.files?.[0])}
      />
      <input
        ref={albumInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        hidden
        onChange={(e) => void onAlbumPicked(e.target.files?.[0])}
      />

      <header className="meta-top">
        <Link className="meta-back" to="/">
          <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-arrow-left.svg" alt="" width={16} height={16} />
          返回大厅
        </Link>
        <h1>🐾 我的猫窝</h1>
        <button type="button" className="meta-icon-btn" aria-label="设置" onClick={() => navigate('/settings')}>
          <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-settings.svg" alt="" width={20} height={20} />
        </button>
      </header>

      {loading ? <p className="up-loading">加载中…</p> : null}
      {error ? <p className="up-loading">{error}</p> : null}

      <section className="meta-card up-head">
        <div className="up-head__left">
          <div className="up-avatar">
            <img src={avatarSrc} alt="" />
            <button
              type="button"
              className="up-avatar__cam"
              aria-label="更换头像"
              disabled={busy === 'avatar'}
              onClick={() => avatarInputRef.current?.click()}
            >
              <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-camera.svg" alt="" width={14} height={14} />
            </button>
          </div>
          <div className="up-head__id">
            <div className="up-head__name">
              <h2>{displayName}</h2>
              <EditPen size={16} />
            </div>
            <div className="up-head__bio">
              <p>{busy === 'avatar' ? '头像上传中…' : profile?.bio || '—'}</p>
              <EditPen size={12} />
            </div>
          </div>
        </div>
        <div className="up-stats">
          <div className="up-stat">
            <span>积分</span>
            <strong className="up-stat--points">{(profile?.points ?? 0).toLocaleString()}</strong>
          </div>
          <div className="up-stats__div" aria-hidden />
          <div className="up-stat">
            <span>胜场</span>
            <strong className="up-stat--wins">{profile?.wins ?? 0}</strong>
          </div>
          <div className="up-stats__div" aria-hidden />
          <div className="up-stat">
            <span>排名</span>
            <strong className="up-stat--rank">#{profile?.rank ?? '—'}</strong>
          </div>
        </div>
      </section>

      <div className="up-layout">
        <div className="up-col-main">
          <section className="meta-card up-section">
            <div className="up-section__head">
              <h3>🐾 猫猫相册</h3>
              <button
                type="button"
                className="up-upload-btn"
                disabled={busy === 'album'}
                onClick={() => albumInputRef.current?.click()}
              >
                <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-plus.svg" alt="" width={14} height={14} />
                {busy === 'album' ? '上传中…' : '上传照片'}
              </button>
            </div>
            <div className="up-album">
              {(profile?.photos ?? []).map((p) => (
                <div key={p.id} className="up-album__tile">
                  <img src={p.url} alt={p.title ?? ''} />
                  <button
                    type="button"
                    className="up-album__del"
                    aria-label="删除照片"
                    onClick={() => void removePhoto(p.id)}
                  >
                    ×
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="up-album__add"
                disabled={busy === 'album'}
                onClick={() => albumInputRef.current?.click()}
              >
                <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-plus.svg" alt="" width={24} height={24} />
                <span>上传新照片</span>
              </button>
            </div>
            {!loading && (profile?.photos.length ?? 0) === 0 ? (
              <p className="up-empty">还没有相册照片，点上方按钮上传吧</p>
            ) : null}
          </section>

          <section className="meta-card up-section">
            <div className="up-section__head">
              <h3>🎮 冒险日记</h3>
            </div>
            <div className="up-diary">
              {(profile?.diary ?? []).map((row) => (
                <div key={row.id} className="up-diary__row">
                  <div className="up-diary__left">
                    <span className="up-diary__date">{row.playDate}</span>
                    <span className="up-diary__type">{row.matchType}</span>
                  </div>
                  <div className="up-diary__right">
                    <span className={`up-diary__place${row.isHighlight ? ' is-first' : ''}`}>
                      {row.medalEmoji ? <span aria-hidden>{row.medalEmoji}</span> : null}
                      {row.placeLabel}
                    </span>
                    <span className="up-diary__pts">
                      积分{row.pointsDelta >= 0 ? '+' : ''}
                      {row.pointsDelta}
                    </span>
                  </div>
                </div>
              ))}
              {!loading && (profile?.diary.length ?? 0) === 0 ? (
                <p className="up-empty">暂无对局记录</p>
              ) : null}
            </div>
          </section>
        </div>

        <aside className="up-col-side">
          <section className="meta-card up-section">
            <div className="up-section__head">
              <h3>🐱 猫猫档案</h3>
            </div>
            <div className="up-dossier">
              {dossier.map((field) => (
                <div key={field.label} className="up-dossier__row">
                  <span>{field.label}</span>
                  <div className="up-dossier__val">
                    <strong>{field.value}</strong>
                    {field.editable ? <EditPen /> : null}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="meta-card up-section">
            <div className="up-section__head">
              <h3>✨ 荣誉勋章</h3>
            </div>
            <div className="up-medals">
              {(profile?.medals ?? []).map((m) => (
                <div key={m.code} className={`up-medal${m.locked ? ' is-locked' : ''}`}>
                  <div className="up-medal__icon">
                    <img src={m.iconUrl} alt="" width={20} height={20} />
                  </div>
                  <strong>{m.title}</strong>
                  <span>{m.description}</span>
                </div>
              ))}
            </div>
          </section>
        </aside>
      </div>

      <div className="up-footer">
        <button type="button" className="up-logout" onClick={logout}>
          <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-logout.svg" alt="" width={14} height={14} />
          退出当前账号
        </button>
      </div>

      {toast ? <div className="up-toast">{toast}</div> : null}
    </motion.div>
  );
}
