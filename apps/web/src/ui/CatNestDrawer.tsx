import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  fetchHeroes,
  fetchUserProfile,
  requestFriend,
  type FullProfile,
  type HeroDto,
} from '../api';
import { getAuthToken, getAuthUser } from '../auth/session';
import { centerDrawerPanel, centerDrawerScrim } from '../motion/pageTransitions';
import { sendPartyInvite } from './partyInvite';
import './cat-nest-drawer.css';

type Props = {
  open: boolean;
  userId: string | null;
  /** 对方已在同一派对房间时，「邀请组队」改为提示 */
  alreadyInParty?: boolean;
  onClose: () => void;
  onInviteDone?: (partyId: string) => void;
};

const FALLBACK_CATS = [
  { name: '芝士', breed: '曼康猫', level: 28, avatar: 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/nest/cat-1.png' },
  { name: '奶盖', breed: '布偶猫', level: 24, avatar: 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/nest/cat-2.png' },
  { name: '煤球', breed: '黑猫', level: 19, avatar: 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/nest/cat-3.png' },
];

function levelFromPoints(points: number) {
  return Math.max(1, Math.min(99, Math.floor(points / 80) + 1));
}

export function CatNestDrawer({ open, userId, alreadyInParty, onClose, onInviteDone }: Props) {
  const me = getAuthUser();
  const [profile, setProfile] = useState<FullProfile | null>(null);
  const [heroes, setHeroes] = useState<HeroDto[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'friend' | 'invite' | null>(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!open || !userId) return;
    setError('');
    setNotice('');
    setProfile(null);
    fetchUserProfile(userId)
      .then((res) => setProfile(res.profile))
      .catch((e: Error) => setError(e.message));
    fetchHeroes()
      .then((res) => setHeroes(res.heroes.slice(0, 3)))
      .catch(() => setHeroes([]));
  }, [open, userId]);

  const level = levelFromPoints(profile?.points ?? 0);
  const medals = useMemo(
    () => (profile?.medals ?? []).filter((m) => !m.locked).slice(0, 4),
    [profile],
  );
  const cats = useMemo(() => {
    if (heroes.length > 0) {
      return heroes.map((h, i) => ({
        name: i === 0 && profile?.catName ? profile.catName : h.name,
        breed: h.breed,
        level: Math.max(1, Math.round((h.speed + h.agility) / 8)),
        avatar: h.avatar || FALLBACK_CATS[i]?.avatar || 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/home-avatar.png',
      }));
    }
    return FALLBACK_CATS;
  }, [heroes, profile?.catName]);

  const isSelf = Boolean(me && userId && me.id === userId);
  const nestLevel = Math.max(1, Math.min(10, Math.ceil(level / 6)));
  const furniture = Math.min(24, (profile?.photos.length ?? 0) + 8);
  const decorScore = (profile?.points ?? 0) + (profile?.likesReceived ?? 0) * 3;

  async function addFriend() {
    if (!userId || isSelf || busy) return;
    const token = getAuthToken();
    if (!token) {
      setNotice('请先登录');
      return;
    }
    setBusy('friend');
    setNotice('');
    try {
      await requestFriend(token, userId);
      setNotice('好友申请已发送');
    } catch (e) {
      setNotice(e instanceof Error ? e.message : '添加失败');
    } finally {
      setBusy(null);
    }
  }

  async function inviteTeam() {
    if (!userId || isSelf || busy) return;
    if (alreadyInParty) {
      setNotice('对方已在房间里啦');
      return;
    }
    setBusy('invite');
    setNotice('');
    try {
      const state = await sendPartyInvite(userId);
      setNotice('组队邀请已发送');
      onInviteDone?.(state.partyId);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : '邀请失败');
    } finally {
      setBusy(null);
    }
  }

  return (
    <AnimatePresence>
      {open && userId ? (
        <div className="cat-nest-drawer" role="dialog" aria-modal="true" aria-label="玩家猫窝">
          <motion.button
            type="button"
            className="cat-nest-drawer__scrim"
            aria-label="关闭猫窝"
            variants={centerDrawerScrim}
            initial="initial"
            animate="animate"
            exit="exit"
            onClick={onClose}
          />
          <motion.div
            className="cat-nest-drawer__panel"
            variants={centerDrawerPanel}
            initial="initial"
            animate="animate"
            exit="exit"
          >
            <div className="cat-nest-drawer__header">
              <div className="cat-nest-drawer__eyebrow">
                <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-paw.svg" alt="" width={20} height={20} />
                <span>Player Card</span>
              </div>
              <button type="button" className="cat-nest-drawer__close" onClick={onClose} aria-label="关闭">
                <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-x-circle.svg" alt="" width={16} height={16} />
              </button>
            </div>

            {error ? <p className="cat-nest-drawer__status">{error}</p> : null}

            <div className="cat-nest-drawer__profile">
              <div className="cat-nest-drawer__av-wrap">
                <div className="cat-nest-drawer__av-ring">
                  <img
                    src={profile?.user.avatarUrl || 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/others-avatar.png'}
                    alt=""
                  />
                </div>
                <span
                  className={`cat-nest-drawer__online${profile?.presence === 'offline' ? ' is-off' : ''}`}
                  aria-hidden
                />
              </div>
              <div className="cat-nest-drawer__meta">
                <div className="cat-nest-drawer__name-row">
                  <strong>{profile?.user.nickname || '加载中…'}</strong>
                  <span className="cat-nest-drawer__level">⭐ {level} 级探险家</span>
                </div>
                <p>{profile?.bio || '“今天也要开开心心摸鱼喵~”'}</p>
              </div>
            </div>

            <hr className="cat-nest-drawer__rule" />

            <section className="cat-nest-drawer__section">
              <div className="cat-nest-drawer__sec-head">
                <h3>🏠 我的猫窝</h3>
                <div className="cat-nest-drawer__nest-lv">
                  <span>舒适阁楼</span>
                  <em>Lv.{nestLevel}</em>
                </div>
              </div>
              <div className="cat-nest-drawer__scene">
                <img
                  src={profile?.photos[0]?.url || 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/nest/nest-scene.png'}
                  alt=""
                /> 
              </div>
            </section>

            <section className="cat-nest-drawer__section">
              <h3>🐱 我的猫咪</h3>
              <div className="cat-nest-drawer__cats">
                {cats.map((c) => (
                  <article key={c.name} className="cat-nest-drawer__cat">
                    <img src={c.avatar} alt="" />
                    <strong>{c.name}</strong>
                    <span>{c.breed}</span>
                    <em>Lv.{c.level}</em>
                  </article>
                ))}
              </div>
            </section>

            <section className="cat-nest-drawer__section">
              <h3>🏆 成就勋章</h3>
              <div className="cat-nest-drawer__badges">
                {medals.length > 0
                  ? medals.map((m) => (
                      <div key={m.code} className="cat-nest-drawer__badge">
                        <span className="cat-nest-drawer__badge-circle">
                          <img src={m.iconUrl} alt="" width={22} height={22} />
                        </span>
                        <span>{m.title}</span>
                      </div>
                    ))
                  : (
                    <>
                      <div className="cat-nest-drawer__badge">
                        <span className="cat-nest-drawer__badge-circle is-amber">
                          <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-house.svg" alt="" width={22} height={22} />
                        </span>
                        <span>温馨小屋</span>
                      </div>
                      <div className="cat-nest-drawer__badge">
                        <span className="cat-nest-drawer__badge-circle is-coral">
                          <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-award.svg" alt="" width={22} height={22} />
                        </span>
                        <span>金牌铲屎官</span>
                      </div>
                      <div className="cat-nest-drawer__badge">
                        <span className="cat-nest-drawer__badge-circle is-sky">
                          <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-medal.svg" alt="" width={22} height={22} />
                        </span>
                        <span>捕鱼达人</span>
                      </div>
                      <div className="cat-nest-drawer__badge">
                        <span className="cat-nest-drawer__badge-circle is-pink">
                          <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-star-pink.svg" alt="" width={22} height={22} />
                        </span>
                        <span>万众瞩目</span>
                      </div>
                    </>
                  )}
              </div>
            </section>

            <hr className="cat-nest-drawer__rule" />

            {notice ? <p className="cat-nest-drawer__status">{notice}</p> : null}

            {!isSelf ? (
              <div className="cat-nest-drawer__actions">
                <button
                  type="button"
                  className="cat-nest-drawer__btn is-friend"
                  disabled={busy !== null}
                  onClick={() => void addFriend()}
                >
                  <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-user-plus.svg" alt="" width={18} height={18} />
                  {busy === 'friend' ? '发送中…' : '添加好友'}
                </button>
                <button
                  type="button"
                  className="cat-nest-drawer__btn is-invite"
                  disabled={busy !== null}
                  onClick={() => void inviteTeam()}
                >
                  <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-users.svg" alt="" width={18} height={18} />
                  {busy === 'invite' ? '邀请中…' : '邀请组队'}
                </button>
              </div>
            ) : null}
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
