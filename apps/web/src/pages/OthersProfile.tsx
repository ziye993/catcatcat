import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { fetchUserProfile, type FullProfile } from '../api';
import { navForward } from '../motion/pageTransitions';
import './meta.css';

export function OthersProfile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const [profile, setProfile] = useState<FullProfile | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    fetchUserProfile(id)
      .then((res) => setProfile(res.profile))
      .catch((e: Error) => setError(e.message));
  }, [id]);

  const unlocked = (profile?.medals ?? []).filter((m) => !m.locked);

  return (
    <motion.div
      className="meta-page op-page"
      data-name="others-profile-page"
      variants={reduced ? undefined : navForward}
      initial="initial"
      animate="animate"
    >
      <header className="meta-top">
        <button type="button" className="meta-back" onClick={() => navigate(-1)}>
          <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-arrow-left.svg" alt="" width={16} height={16} />
          返回
        </button>
        <h1>🐾 TA的猫窝</h1>
        <span className="meta-spacer-wide" aria-hidden />
      </header>

      {error ? <p className="up-loading">{error}</p> : null}

      <section className="meta-card op-head">
        <div className="op-head__left">
          <div className="op-avatar">
            <img
              src={profile?.user.avatarUrl || 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/others-avatar.png'}
              alt=""
            />
          </div>
          <div>
            <h2>{profile?.user.nickname || '加载中…'}</h2>
            <span className="meta-tag">🐱 猫猫: {profile?.catName || '—'}</span>
          </div>
        </div>
        <div className="op-stats">
          <div className="op-stat">
            <span>积分</span>
            <strong>{(profile?.points ?? 0).toLocaleString()}</strong>
          </div>
          <div className="op-stats__div" aria-hidden />
          <div className="op-stat">
            <span>胜场</span>
            <strong>{profile?.wins ?? 0}</strong>
          </div>
          <div className="op-stats__div" aria-hidden />
          <div className="op-stat">
            <span>排名</span>
            <strong>#{profile?.rank ?? '—'}</strong>
          </div>
        </div>
      </section>

      <div className="op-layout">
        <section className="meta-card op-album-card">
          <h3>📷 猫猫相册</h3>
          <div className="op-album-grid">
            {(profile?.photos ?? []).map((p) => (
              <article key={p.id} className="op-photo">
                <div className="op-photo__img">
                  <img src={p.url} alt="" />
                </div>
                <footer className="op-photo__foot">
                  <strong>{p.title || '未命名'}</strong>
                  <span>{p.takenAt || ''}</span>
                </footer>
              </article>
            ))}
            {(profile?.photos.length ?? 0) === 0 && !error ? (
              <p className="up-empty">暂无相册</p>
            ) : null}
          </div>
        </section>

        <aside className="op-side">
          <section className="meta-card">
            <h3>✨ 成就</h3>
            <div className="op-achievements">
              {unlocked.map((m) => (
                <div key={m.code} className="op-ach">
                  <img src={m.iconUrl} alt="" width={28} height={28} />
                  <div>
                    <strong>{m.title}</strong>
                    <span>{m.description}</span>
                  </div>
                </div>
              ))}
              {unlocked.length === 0 && !error ? <p className="up-empty">暂无成就</p> : null}
            </div>
          </section>
          <section className="meta-card">
            <h3>🐱 基本信息</h3>
            <div className="op-kv">
              <div>
                <span>昵称</span>
                <strong>{profile?.user.nickname || '—'}</strong>
              </div>
              <div>
                <span>性别</span>
                <strong>{profile?.gender || '—'}</strong>
              </div>
              <div>
                <span>地区</span>
                <strong>{profile?.region || '—'}</strong>
              </div>
            </div>
          </section>
        </aside>
      </div>
    </motion.div>
  );
}
