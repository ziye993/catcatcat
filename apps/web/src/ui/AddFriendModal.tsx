import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { requestFriend, searchFriendUsers } from '../api';
import { getAuthToken } from '../auth/session';
import { modalCard, modalOverlay } from '../motion/pageTransitions';

type FoundUser = {
  id: string;
  name: string;
  avatar: string;
};

type Props = {
  open: boolean;
  onClose: () => void;
};

export function AddFriendModal({ open, onClose }: Props) {
  const [query, setQuery] = useState('');
  const [added, setAdded] = useState<Record<string, boolean>>({});
  const [results, setResults] = useState<FoundUser[]>([]);
  const [error, setError] = useState('');
  const [searching, setSearching] = useState(false);

  async function onSearch() {
    const token = getAuthToken();
    if (!token) {
      setError('请先登录');
      return;
    }
    const q = query.trim();
    if (!q) return;
    setSearching(true);
    setError('');
    try {
      const res = await searchFriendUsers(token, q);
      setResults(res.users.map((u) => ({ id: u.id, name: u.name, avatar: u.avatar })));
    } catch (e) {
      setError(e instanceof Error ? e.message : '搜索失败');
    } finally {
      setSearching(false);
    }
  }

  async function onAdd(id: string) {
    const token = getAuthToken();
    if (!token) {
      setError('请先登录');
      return;
    }
    try {
      await requestFriend(token, id);
      setAdded((s) => ({ ...s, [id]: true }));
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : '添加失败');
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <div className="add-friend-modal" role="dialog" aria-modal="true" aria-labelledby="add-friend-title">
          <motion.div
            className="add-friend-modal__scrim"
            variants={modalOverlay}
            initial="initial"
            animate="animate"
            exit="exit"
            onClick={onClose}
          />
          <motion.div
            className="add-friend-modal__card"
            variants={modalCard}
            initial="initial"
            animate="animate"
            exit="exit"
          >
            <button type="button" className="add-friend-modal__close" onClick={onClose} aria-label="关闭">
              <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-x-circle.svg" alt="" width={16} height={16} />
            </button>
            <div className="add-friend-modal__head">
              <div className="add-friend-modal__icon">
                <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-user-plus.svg" alt="" width={20} height={20} />
              </div>
              <h2 id="add-friend-title">添加好友</h2>
            </div>
            <div className="add-friend-modal__field">
              <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-search.svg" alt="" width={18} height={18} />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void onSearch();
                }}
                placeholder="输入好友ID或昵称..."
                aria-label="好友ID或昵称"
              />
            </div>
            <button
              type="button"
              className="add-friend-modal__search-btn"
              disabled={searching}
              onClick={() => void onSearch()}
            >
              {searching ? '搜索中…' : '搜索'}
            </button>
            {error ? <p className="up-loading">{error}</p> : null}
            <div className="add-friend-modal__divider" />
            <p className="add-friend-modal__recent-label">搜索结果</p>
            <div className="add-friend-modal__players">
              {results.map((p) => (
                <div key={p.id} className="add-friend-player">
                  <div className="add-friend-player__left">
                    <img src={p.avatar} alt="" width={38} height={38} />
                    <strong>{p.name}</strong>
                  </div>
                  <button
                    type="button"
                    className="add-friend-player__add"
                    disabled={!!added[p.id]}
                    onClick={() => void onAdd(p.id)}
                  >
                    <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-plus.svg" alt="" width={10} height={10} />
                    {added[p.id] ? '已添加' : '添加'}
                  </button>
                </div>
              ))}
              {results.length === 0 && !error ? <p className="up-empty">输入昵称搜索玩家</p> : null}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
