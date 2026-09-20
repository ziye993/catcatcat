import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Link, useNavigate } from 'react-router-dom';
import { fetchFriends, type FriendApiRow } from '../api';
import { getAuthToken } from '../auth/session';
import { drawerPanel, drawerScrim, enterTransition, staggerStep } from '../motion/pageTransitions';
import { sendPartyInvite } from './partyInvite';

export type FriendStatus = 'online' | 'away' | 'ingame' | 'offline';

export type FriendRow = {
  id: string;
  name: string;
  badge: string;
  meta: string;
  status: FriendStatus;
  avatar: string;
};

const STATUS_META: Record<FriendStatus, { label: string; icon: string }> = {
  online: { label: '在线', icon: 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/status-online.svg' },
  away: { label: '忙碌', icon: 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/status-away.svg' },
  ingame: { label: '游戏中', icon: 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/status-ingame.svg' },
  offline: { label: '离线', icon: 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/status-offline.svg' },
};

function toRow(f: FriendApiRow): FriendRow {
  return {
    id: f.id,
    name: f.name,
    badge: f.badge,
    meta: f.meta,
    status: f.status,
    avatar: f.avatar,
  };
}

type Props = {
  open: boolean;
  onClose: () => void;
  onAddFriend: () => void;
};

export function FriendsDrawer({ open, onClose, onAddFriend }: Props) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [invited, setInvited] = useState<Record<string, boolean>>({});
  const [all, setAll] = useState<FriendRow[]>([]);
  const [error, setError] = useState('');
  const [inviteError, setInviteError] = useState('');

  useEffect(() => {
    if (!open) return;
    const token = getAuthToken();
    if (!token) {
      setAll([]);
      setError('登录后可查看好友');
      return;
    }
    setError('');
    fetchFriends(token)
      .then((res) => setAll(res.friends.filter((f) => !f.pending).map(toRow)))
      .catch((e: Error) => {
        setAll([]);
        setError(e.message);
      });
  }, [open]);

  const friends = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter((f) => f.name.toLowerCase().includes(q));
  }, [query, all]);

  async function invite(friend: FriendRow) {
    if (friend.status === 'offline' || friend.status === 'ingame') return;
    if (invited[friend.id]) return;
    setInviteError('');
    try {
      const state = await sendPartyInvite(friend.id);
      setInvited((m) => ({ ...m, [friend.id]: true }));
      onClose();
      navigate(`/party/${state.partyId}`);
    } catch (e) {
      setInviteError(e instanceof Error ? e.message : '邀请失败');
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <div className="friends-drawer" role="dialog" aria-modal="true" aria-label="好友列表">
          <motion.button
            type="button"
            className="friends-drawer__scrim"
            aria-label="关闭好友列表"
            variants={drawerScrim}
            initial="initial"
            animate="animate"
            exit="exit"
            onClick={onClose}
          />
          <motion.aside
            className="friends-drawer__panel"
            variants={drawerPanel}
            initial="initial"
            animate="animate"
            exit="exit"
          >
            <div className="friends-drawer__header">
              <div className="friends-drawer__title">
                <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-users.svg" alt="" width={24} height={24} />
                <h2>好友列表</h2>
              </div>
              <button type="button" className="ui-close" onClick={onClose} aria-label="关闭">
                <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-x-circle.svg" alt="" width={16} height={16} />
              </button>
            </div>

            <label className="friends-drawer__search">
              <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-search.svg" alt="" width={18} height={18} />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜索好友昵称..."
                aria-label="搜索好友"
              />
            </label>

            <button type="button" className="friends-drawer__add" onClick={onAddFriend}>
              <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-plus.svg" alt="" width={18} height={18} />
              添加好友
            </button>

            <p className="friends-drawer__section">好友状态</p>
            {error ? <p className="up-loading">{error}</p> : null}
            {inviteError ? <p className="up-loading">{inviteError}</p> : null}

            <div className="friends-drawer__list">
              {friends.map((friend, i) => {
                const st = STATUS_META[friend.status];
                const isInvited = !!invited[friend.id];
                const canInvite = friend.status === 'online' || friend.status === 'away';
                return (
                  <motion.div
                    key={friend.id}
                    className="friend-row"
                    initial={{ opacity: 0, x: 20 }}
                    animate={{
                      opacity: 1,
                      x: 0,
                      transition: enterTransition(0.25, 0.2 + i * staggerStep),
                    }}
                  >
                    <span className={`ui-status ui-status--${friend.status}`} title={st.label}>
                      <img src={st.icon} alt="" width={10} height={10} />
                    </span>
                    <div
                      className={`friend-row__avatar${friend.status === 'offline' ? ' is-offline' : ''}`}
                    >
                      <img src={friend.avatar} alt="" width={40} height={40} />
                    </div>
                    <div className="friend-row__info">
                      <div className="friend-row__name">
                        <strong>{friend.name}</strong>
                        <span className="friend-row__badge">{friend.badge}</span>
                      </div>
                      <p className="friend-row__meta">
                        {st.label} · {friend.meta}
                      </p>
                    </div>
                    {friend.status === 'ingame' ? (
                      <span className="ui-invite is-ingame">游戏中</span>
                    ) : friend.status === 'offline' ? (
                      <span className="friend-row__offline">离线</span>
                    ) : (
                      <button
                        type="button"
                        className={`ui-invite${isInvited ? ' is-invited' : ''}`}
                        disabled={!canInvite || isInvited}
                        onClick={() => void invite(friend)}
                      >
                        <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-swords.svg" alt="" width={14} height={14} />
                        {isInvited ? '已邀请' : '邀请'}
                      </button>
                    )}
                  </motion.div>
                );
              })}
              {!error && friends.length === 0 ? <p className="up-empty">暂无好友</p> : null}
            </div>

            <div className="friends-drawer__footer">
              <span>共 {all.length} 位好友</span>
              <Link className="friends-drawer__manage" to="/friends" onClick={onClose}>
                管理好友
                <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-chevron-right.svg" alt="" width={14} height={14} />
              </Link>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
