import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import {
  acceptFriend,
  fetchFriends,
  removeFriend,
  type FriendApiRow,
} from '../api';
import { getAuthToken } from '../auth/session';
import { navForward } from '../motion/pageTransitions';
import { sendPartyInvite } from '../ui/partyInvite';
import './meta.css';

type FriendStatus = 'online' | 'away' | 'ingame' | 'offline';

const STATUS_LABEL: Record<FriendStatus, string> = {
  online: '在线',
  away: '忙碌',
  ingame: '游戏中',
  offline: '离线',
};

type Tab = 'all' | 'online' | 'pending';

export function ManageFriends() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('all');
  const [invited, setInvited] = useState<Record<string, boolean>>({});
  const [friends, setFriends] = useState<FriendApiRow[]>([]);
  const [error, setError] = useState('');
  const reduced = useReducedMotion();

  const load = useCallback(() => {
    const token = getAuthToken();
    if (!token) {
      setFriends([]);
      setError('请先登录');
      return;
    }
    fetchFriends(token)
      .then((res) => {
        setFriends(res.friends);
        setError('');
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const counts = useMemo(
    () => ({
      all: friends.filter((f) => !f.pending).length,
      online: friends.filter(
        (f) => (f.status === 'online' || f.status === 'away') && !f.pending,
      ).length,
      pending: friends.filter((f) => f.pending).length,
    }),
    [friends],
  );

  const list = friends.filter((f) => {
    if (tab === 'all') return !f.pending;
    if (tab === 'online') return (f.status === 'online' || f.status === 'away') && !f.pending;
    return !!f.pending;
  });

  async function onAccept(f: FriendApiRow) {
    const token = getAuthToken();
    if (!token) return;
    await acceptFriend(token, f.friendshipId);
    load();
  }

  async function onRemove(f: FriendApiRow) {
    const token = getAuthToken();
    if (!token) return;
    await removeFriend(token, f.friendshipId);
    load();
  }

  async function onInvite(f: FriendApiRow) {
    if (invited[f.id]) return;
    try {
      const state = await sendPartyInvite(f.id);
      setInvited((m) => ({ ...m, [f.id]: true }));
      setError('');
      navigate(`/party/${state.partyId}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : '邀请失败');
    }
  }

  return (
    <motion.div
      className="meta-page meta-friends"
      variants={reduced ? undefined : navForward}
      initial="initial"
      animate="animate"
    >
      <header className="meta-top">
        <Link className="meta-back" to="/">
          ← 返回大厅
        </Link>
        <h1>好友管理</h1>
        <span className="meta-spacer" />
      </header>

      <div className="meta-tabs">
        <button type="button" className={tab === 'all' ? 'is-active' : ''} onClick={() => setTab('all')}>
          全部好友({counts.all})
        </button>
        <button
          type="button"
          className={tab === 'online' ? 'is-active' : ''}
          onClick={() => setTab('online')}
        >
          在线({counts.online})
        </button>
        <button
          type="button"
          className={tab === 'pending' ? 'is-active' : ''}
          onClick={() => setTab('pending')}
        >
          待处理({counts.pending})
        </button>
      </div>

      {error ? <p className="up-loading">{error}</p> : null}

      <div className="meta-friends-list">
        {list.map((f) => {
          const canInvite = f.status === 'online' || f.status === 'away';
          const isInvited = !!invited[f.id];
          return (
            <div key={f.friendshipId} className="meta-friend-manage-row">
              <span className={`ui-status ui-status--${f.status}`} aria-hidden>
                <span className="ui-status__dot" />
              </span>
              <img src={f.avatar} alt="" />
              <div className="meta-friend-manage-info">
                <strong>{f.name}</strong>
                <span>
                  {f.pending
                    ? f.outgoing
                      ? '等待对方确认'
                      : '待处理请求'
                    : STATUS_LABEL[f.status]}
                </span>
              </div>
              <div className="meta-friend-actions">
                {f.pending && !f.outgoing ? (
                  <button type="button" className="meta-ghost-btn" onClick={() => void onAccept(f)}>
                    接受
                  </button>
                ) : null}
                {!f.pending && (
                  <>
                    <button type="button" className="meta-ghost-btn">
                      消息
                    </button>
                    {f.status === 'ingame' ? (
                      <span className="ui-invite is-ingame">游戏中</span>
                    ) : (
                      <button
                        type="button"
                        className={`ui-invite${isInvited ? ' is-invited' : ''}`}
                        disabled={!canInvite || isInvited}
                        onClick={() => void onInvite(f)}
                      >
                        {isInvited ? '已邀请' : '邀请'}
                      </button>
                    )}
                  </>
                )}
                <button type="button" className="meta-ghost-btn danger" onClick={() => void onRemove(f)}>
                  {f.pending ? (f.outgoing ? '取消' : '忽略') : '删除'}
                </button>
              </div>
            </div>
          );
        })}
        {!error && list.length === 0 ? <p className="up-empty">暂无数据</p> : null}
      </div>
    </motion.div>
  );
}
