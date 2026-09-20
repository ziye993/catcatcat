import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { GameMap, MapSummary, UpsertMapRequest } from '@catcatcat/shared';
import {
  adminLogin,
  createMap,
  deleteMap,
  fetchAdminMe,
  getMap,
  listMaps,
  updateMap,
} from '../api';
import { MapEditor } from '../admin/MapEditor';

const TOKEN_KEY = 'cat_admin_token';

export function Admin() {
  const navigate = useNavigate();
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) ?? '');
  const [password, setPassword] = useState('');
  const [maps, setMaps] = useState<MapSummary[]>([]);
  const [editing, setEditing] = useState<GameMap | null | 'new'>(null);
  const [error, setError] = useState('');

  async function refresh() {
    setMaps(await listMaps());
  }

  useEffect(() => {
    refresh().catch((e: Error) => setError(e.message));
    const stored = localStorage.getItem(TOKEN_KEY) ?? '';
    if (!stored) return;
    fetchAdminMe(stored).catch(() => {
      localStorage.removeItem(TOKEN_KEY);
      setToken('');
      setError('登录已过期，请重新输入管理员密码');
    });
  }, []);

  async function login() {
    setError('');
    try {
      const res = await adminLogin(password);
      localStorage.setItem(TOKEN_KEY, res.token);
      setToken(res.token);
    } catch (e) {
      setError(e instanceof Error ? e.message : '登录失败');
    }
  }

  async function openEdit(id: string) {
    const map = await getMap(id);
    setEditing(map);
  }

  async function save(body: UpsertMapRequest) {
    if (!token) throw new Error('未登录');
    if (editing && editing !== 'new') {
      await updateMap(token, editing.id, body);
    } else {
      await createMap(token, body);
    }
    setEditing(null);
    await refresh();
  }

  function clearAdminSession(message?: string) {
    localStorage.removeItem(TOKEN_KEY);
    setToken('');
    if (message) setError(message);
  }

  function isAuthError(message: string) {
    return /未登录|过期|Unauthorized|权限/.test(message);
  }

  async function remove(id: string) {
    if (!token) return;
    if (!confirm('确定删除这张地图？')) return;
    setError('');
    try {
      await deleteMap(token, id);
      await refresh();
    } catch (e) {
      const message = e instanceof Error ? e.message : '删除失败';
      if (isAuthError(message)) {
        clearAdminSession('登录已过期，请重新输入管理员密码后再删除');
        return;
      }
      setError(message);
    }
  }

  /** Keep the oldest map (seed), delete the rest. */
  async function keepOnlyBasicMap() {
    if (!token || maps.length <= 1) return;
    if (!confirm(`将删除其余 ${maps.length - 1} 张地图，只保留一张基础图。继续？`)) return;
    setError('');
    try {
      const keepId = [...maps].sort((a, b) => a.name.localeCompare(b.name, 'zh'))[0]?.id;
      // Prefer the seeded default name if present
      const seed = maps.find((m) => m.name === '暖阳草甸');
      const keep = seed?.id ?? keepId;
      if (!keep) return;
      for (const m of maps) {
        if (m.id === keep) continue;
        await deleteMap(token, m.id);
      }
      await refresh();
    } catch (e) {
      const message = e instanceof Error ? e.message : '清理地图失败';
      if (isAuthError(message)) {
        clearAdminSession('登录已过期，请重新输入管理员密码后再删除');
        return;
      }
      setError(message);
    }
  }

  if (editing !== null) {
    return (
      <MapEditor
        initial={editing === 'new' ? null : editing}
        onSave={save}
        onCancel={() => setEditing(null)}
      />
    );
  }

  return (
    <div className="page">
      <div className="nav">
        <Link to="/">← 回大厅</Link>
      </div>
      <h1 className="brand" style={{ fontSize: '2.4rem' }}>
        管理后台
      </h1>
      <p className="sub">使用管理员密码登录后可创建/编辑/删除地图与参数。</p>

      {!token ? (
        <div className="panel stack" style={{ maxWidth: 400 }}>
          <div className="field">
            <label>管理员密码</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && login()}
            />
          </div>
          <button type="button" onClick={login}>
            登录
          </button>
          {error && <div className="error">{error}</div>}
        </div>
      ) : (
        <div className="stack">
          <div className="row">
            <button type="button" onClick={() => setEditing('new')}>
              新建地图
            </button>
            <button type="button" className="ghost" onClick={() => navigate('/admin/atlas')}>
              图鉴
            </button>
            {maps.length > 1 ? (
              <button type="button" className="ghost" onClick={() => void keepOnlyBasicMap()}>
                只留一张基础图
              </button>
            ) : null}
            <button
              type="button"
              className="ghost"
              onClick={() => clearAdminSession()}
            >
              退出登录
            </button>
          </div>
          {error && <div className="error">{error}</div>}
          <div className="map-grid">
            {maps.map((m) => (
              <div key={m.id} className="panel stack">
                <h3 style={{ margin: 0, fontFamily: 'ZCOOL KuaiLe, cursive' }}>{m.name}</h3>
                <p className="sub" style={{ margin: 0 }}>
                  {m.width}×{m.height} · {m.maxPlayers} 人
                </p>
                <div className="row">
                  <button type="button" onClick={() => openEdit(m.id)}>
                    编辑
                  </button>
                  <button type="button" className="ghost" onClick={() => remove(m.id)}>
                    删除
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
