import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { PartyMember, PartyMode, PartyRoomState } from '@catcatcat/shared';
import { listMaps, requestFriend, type MapSummaryLike } from '../api';
import { getAuthToken, getAuthUser } from '../auth/session';
import { getSocket, identifyLobby } from '../socket';
import { CatNestDrawer } from '../ui/CatNestDrawer';
import { FriendsDrawer } from '../ui/FriendsDrawer';
import './team-lobby.css';

const MODE_COPY: Record<PartyMode, { label: string; hint: string }> = {
  team: { label: '组队对抗', hint: '队友协作，与其他队伍争夺胜利' },
  solo: { label: '自由竞速', hint: '每位玩家各自为战，争夺第一名' },
};

const TEAM_ACCENTS = ['#ff8c69', '#7eb8da', '#9acd6e', '#c9a0dc', '#f0c05a', '#6ecfcf'];

const CHAT_DEMO = [{ name: '系统', text: '欢迎来到派对房间！聊天稍后开放喵~' }];

const LONG_PRESS_MS = 480;

type PopoverState = {
  member: PartyMember;
  x: number;
  y: number;
};

export function TeamLobby() {
  const { partyId = '' } = useParams();
  const navigate = useNavigate();
  const me = getAuthUser();
  const [state, setState] = useState<PartyRoomState | null>(null);
  const [error, setError] = useState('');
  const [maps, setMaps] = useState<MapSummaryLike[]>([]);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [starting, setStarting] = useState(false);
  const [popover, setPopover] = useState<PopoverState | null>(null);
  const [nestUserId, setNestUserId] = useState<string | null>(null);
  const [actionHint, setActionHint] = useState('');

  /** solo = 不分队伍 → few-players；team = 分队伍 → crowded */
  const layout = state?.mode === 'team' ? 'crowded' : 'few';
  const isHost = Boolean(me && state && state.hostUserId === me.id);
  const myMember = state?.members.find((m) => m.userId === me?.id);

  const sync = useCallback((next: PartyRoomState) => {
    setState(next);
    setError('');
  }, []);

  useEffect(() => {
    listMaps()
      .then((m) => setMaps(m.map((x) => ({ id: x.id, name: x.name, maxPlayers: x.maxPlayers }))))
      .catch(() => setMaps([]));
  }, []);

  useEffect(() => {
    if (!partyId) return;
    let cancelled = false;
    const socket = getSocket();

    void identifyLobby().then((ok) => {
      if (!ok || cancelled) {
        if (!ok) setError('请先登录');
        return;
      }
      socket.emit('join_party', { partyId }, (ack) => {
        if (cancelled) return;
        if (ack && ack.ok) sync(ack.state);
        else setError(ack && !ack.ok ? ack.error : '加入房间失败');
      });
    });

    const onState = (s: PartyRoomState) => {
      if (s.partyId === partyId) sync(s);
    };
    const onMatch = (p: { mapId: string; partyId: string }) => {
      if (p.partyId !== partyId) return;
      localStorage.setItem('cat_party_map', p.mapId);
      navigate('/hero-select', { replace: true });
    };
    const onKicked = (p: { partyId: string; reason: string }) => {
      if (p.partyId !== partyId) return;
      setError(p.reason);
      navigate('/', { replace: true });
    };

    socket.on('party_state', onState);
    socket.on('party_match_start', onMatch);
    socket.on('party_kicked', onKicked);
    return () => {
      cancelled = true;
      socket.off('party_state', onState);
      socket.off('party_match_start', onMatch);
      socket.off('party_kicked', onKicked);
    };
  }, [partyId, navigate, sync]);

  useEffect(() => {
    if (!actionHint) return;
    const t = window.setTimeout(() => setActionHint(''), 2400);
    return () => window.clearTimeout(t);
  }, [actionHint]);

  useEffect(() => {
    if (!popover) return;
    const close = () => setPopover(null);
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [popover]);

  function leave() {
    getSocket().emit('leave_party');
    navigate('/', { replace: true });
  }

  function setMode(mode: PartyMode) {
    if (!isHost) return;
    getSocket().emit('party_update_settings', { mode }, (ack) => {
      if (ack && ack.ok) sync(ack.state);
      else if (ack && !ack.ok) setError(ack.error);
    });
  }

  function setMap(mapId: string) {
    if (!isHost) return;
    const map = maps.find((m) => m.id === mapId);
    getSocket().emit(
      'party_update_settings',
      { mapId, mapName: map?.name ?? '赛道', maxPlayers: map?.maxPlayers ?? state?.maxPlayers },
      (ack) => {
        if (ack && ack.ok) sync(ack.state);
        else if (ack && !ack.ok) setError(ack.error);
      },
    );
  }

  function setMaxPlayers(n: number) {
    if (!isHost) return;
    getSocket().emit('party_update_settings', { maxPlayers: n }, (ack) => {
      if (ack && ack.ok) sync(ack.state);
      else if (ack && !ack.ok) setError(ack.error);
    });
  }

  function createTeam() {
    if (!isHost) return;
    getSocket().emit('party_create_team', (ack) => {
      if (ack && ack.ok) sync(ack.state);
      else if (ack && !ack.ok) setError(ack.error);
    });
  }

  function deleteTeam(teamId: string) {
    if (!isHost) return;
    getSocket().emit('party_delete_team', { teamId }, (ack) => {
      if (ack && ack.ok) sync(ack.state);
      else if (ack && !ack.ok) setError(ack.error);
    });
  }

  function joinTeam(teamId: string | null) {
    getSocket().emit('party_join_team', { teamId }, (ack) => {
      if (ack && ack.ok) sync(ack.state);
      else if (ack && !ack.ok) setError(ack.error);
    });
  }

  function toggleReady() {
    if (!myMember || myMember.isHost) return;
    getSocket().emit('party_set_ready', { ready: !myMember.ready }, (ack) => {
      if (ack && ack.ok) sync(ack.state);
      else if (ack && !ack.ok) setError(ack.error);
    });
  }

  function startMatch() {
    if (!isHost || starting) return;
    setStarting(true);
    getSocket().emit('party_start_match', (ack) => {
      setStarting(false);
      if (ack && !ack.ok) setError(ack.error);
    });
  }

  function openNest(userId: string) {
    setPopover(null);
    setNestUserId(userId);
  }

  function openPopover(member: PartyMember, rect: DOMRect) {
    if (member.userId === me?.id) return;
    setPopover({
      member,
      x: rect.left + rect.width / 2,
      y: rect.top,
    });
  }

  async function addFriendFromPopover(userId: string) {
    const token = getAuthToken();
    if (!token) {
      setActionHint('请先登录');
      return;
    }
    try {
      await requestFriend(token, userId);
      setActionHint('好友申请已发送');
      setPopover(null);
    } catch (e) {
      setActionHint(e instanceof Error ? e.message : '添加失败');
    }
  }

  function kickFromPopover(userId: string) {
    if (!isHost) {
      setActionHint('只有房主可以踢出玩家');
      return;
    }
    getSocket().emit('party_kick_member', { userId }, (ack) => {
      if (ack && ack.ok) {
        sync(ack.state);
        setPopover(null);
        setActionHint('已踢出房间');
      } else if (ack && !ack.ok) setError(ack.error);
    });
  }

  const softCap = useMemo(() => {
    if (!state) return 2;
    return Math.max(2, Math.ceil(state.maxPlayers / Math.max(1, state.teams.length || 1)));
  }, [state]);

  const filledTeams = state?.teams.filter((t) => t.memberIds.length > 0).length ?? 0;
  const readyCount = state?.members.filter((m) => m.ready || m.isHost).length ?? 0;

  if (!state) {
    return (
      <div className="team-lobby">
        <div className="team-lobby__loading">{error || '正在进入房间…'}</div>
      </div>
    );
  }

  return (
    <div className={`team-lobby team-lobby--${layout}`} data-name={`team-lobby-${layout === 'few' ? 'few-players' : 'crowded'}`}>
      <div className="team-lobby__particles" aria-hidden />

      <header className="team-lobby__header">
        <div className="team-lobby__header-left">
          <button type="button" className="team-lobby__pill-btn" onClick={leave}>
            <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-arrow-left.svg" alt="" width={16} height={16} />
            返回大厅
          </button>
        </div>
        <div className="team-lobby__brand">
          <div className="team-lobby__brand-row">
            <span>🐾</span>
            <strong>猫猫来了</strong>
            <span>🐾</span>
          </div>
          <p>COZY CAT RACING PARTY</p>
        </div>
        <div className="team-lobby__profile">
          <img src={me?.avatarUrl || 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/home-avatar.png'} alt="" />
          <div>
            <strong>{me?.nickname ?? '小喵'}</strong>
            <span>⭐ 冒险家</span>
          </div>
        </div>
      </header>

      <div className="team-lobby__stage">
        <div className="team-lobby__card">
          <div className="team-lobby__columns">
            <section className="team-lobby__left">
              <div className="team-lobby__title-row">
                <div className="team-lobby__title">
                  <h2>🐾 {layout === 'few' ? '我的队伍' : '房间成员'}</h2>
                  <span className="team-lobby__badge">
                    {layout === 'few'
                      ? `已组队 ${state.members.length}/${state.maxPlayers} 人`
                      : `${state.members.length}/${state.maxPlayers}人`}
                  </span>
                </div>
                {layout === 'crowded' ? (
                  <p className="team-lobby__mode-tag">模式：组队对抗 ({filledTeams} 支队伍)</p>
                ) : null}
              </div>

              {layout === 'few' ? (
                <div className="team-lobby__grid">
                  {state.members.map((m) => (
                    <PlayerCard
                      key={m.userId}
                      member={m}
                      meId={me?.id}
                      onTap={() => openNest(m.userId)}
                      onLongPress={(rect) => openPopover(m, rect)}
                    />
                  ))}
                  <button
                    type="button"
                    className="team-lobby__invite-slot"
                    onClick={() => setInviteOpen(true)}
                  >
                    <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-plus.svg" alt="" width={20} height={20} />
                    <span>+邀请</span>
                  </button>
                </div>
              ) : (
                <div className="team-lobby__teams">
                  <div className="team-lobby__teams-scroll">
                    {state.teams.map((team, i) => {
                      const members = team.memberIds
                        .map((id) => state.members.find((m) => m.userId === id))
                        .filter(Boolean) as PartyMember[];
                      const inTeam = myMember?.teamId === team.id;
                      const full = members.length >= softCap;
                      const empty = members.length === 0;
                      const accent = TEAM_ACCENTS[i % TEAM_ACCENTS.length];
                      const canDelete = isHost && empty && state.teams.length > 1;
                      return (
                        <div key={team.id} className="team-lobby__team-row">
                          <span className="team-lobby__team-bar" style={{ background: accent }} />
                          <div className="team-lobby__team-label">
                            <strong>{team.name}</strong>
                            <span className={full ? 'is-full' : ''}>
                              {members.length}人{full ? ' 满员' : ''}
                            </span>
                          </div>
                          <div className="team-lobby__team-avs">
                            {members.map((m) => (
                              <AvatarPressable
                                key={m.userId}
                                className={`team-lobby__team-av${m.userId === me?.id ? ' is-me' : ''}`}
                                title={m.isHost ? `${m.nickname}（房主）` : m.nickname}
                                onTap={() => openNest(m.userId)}
                                onLongPress={(rect) => openPopover(m, rect)}
                              >
                                <img src={m.avatarUrl} alt={m.nickname} />
                                {m.isHost ? (
                                  <span className="team-lobby__crown" aria-label="房主">
                                    <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-crown.svg" alt="" width={9} height={9} />
                                  </span>
                                ) : null}
                              </AvatarPressable>
                            ))}
                            {empty ? <span className="team-lobby__empty-team">等待加入…</span> : null}
                          </div>
                          {!inTeam ? (
                            <button
                              type="button"
                              className="team-lobby__join"
                              disabled={full}
                              onClick={() => joinTeam(team.id)}
                            >
                              加入
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="team-lobby__join is-muted"
                              onClick={() => joinTeam(null)}
                            >
                              离开
                            </button>
                          )}
                          {canDelete ? (
                            <button
                              type="button"
                              className="team-lobby__delete-team"
                              title="删除空队伍"
                              aria-label={`删除${team.name}`}
                              onClick={() => deleteTeam(team.id)}
                            >
                              <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/nest/trash-coral.svg" alt="" width={14} height={14} />
                            </button>
                          ) : isHost ? (
                            <span className="team-lobby__delete-team is-ghost" aria-hidden />
                          ) : null}
                        </div>
                      );
                    })}
                  </div>

                  <div className="team-lobby__teams-foot">
                    {isHost ? (
                      <button type="button" className="team-lobby__create-team" onClick={createTeam}>
                        + 创建新队伍（房主权限 👑）
                      </button>
                    ) : (
                      <span className="team-lobby__create-hint">只有房主可以创建新队伍</span>
                    )}
                    <p className="team-lobby__team-cap">
                      最多可创建 {state.maxTeams} 支队伍（当前 {state.teams.length}/{state.maxTeams}）
                    </p>
                    <p className="team-lobby__ready-hint">{readyCount}位玩家已准备就绪 🐾</p>
                  </div>
                </div>
              )}
            </section>

            <aside className="team-lobby__right">
              <div className="team-lobby__panel">
                <div className="team-lobby__panel-head">
                  <h3>🔧 房主设置</h3>
                  <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-lock.svg" alt="" width={14} height={14} />
                </div>

                <div className="team-lobby__mode-pills" aria-label="游戏模式">
                  {(['team', 'solo'] as PartyMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      className={state.mode === mode ? 'is-on' : ''}
                      disabled={!isHost}
                      onClick={() => setMode(mode)}
                    >
                      {MODE_COPY[mode].label}
                    </button>
                  ))}
                </div>
                <p className="team-lobby__hint">💡 {MODE_COPY[state.mode].hint}</p>

                <label className="team-lobby__row">
                  <span>赛道地图</span>
                  <select
                    disabled={!isHost}
                    value={state.mapId ?? ''}
                    onChange={(e) => setMap(e.target.value)}
                  >
                    <option value="">选择地图</option>
                    {maps.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="team-lobby__row">
                  <span>最大人数</span>
                  <select
                    disabled={!isHost}
                    value={state.maxPlayers}
                    onChange={(e) => setMaxPlayers(Number(e.target.value))}
                  >
                    {[4, 8, 12, 16, 24, 40, 60].map((n) => (
                      <option key={n} value={n}>
                        {n} 人
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="team-lobby__panel team-lobby__chat">
                <h3>💬 队伍聊天</h3>
                <div className="team-lobby__chat-feed">
                  {CHAT_DEMO.map((c, i) => (
                    <p key={i}>
                      <strong>{c.name}:</strong> {c.text}
                    </p>
                  ))}
                </div>
                <div className="team-lobby__chat-input">
                  <span>输入聊天内容…（即将开放）</span>
                  <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-send.svg" alt="" width={14} height={14} />
                </div>
              </div>
            </aside>
          </div>

          {error ? <p className="team-lobby__error">{error}</p> : null}
          {actionHint ? <p className="team-lobby__hint-toast">{actionHint}</p> : null}

          <footer className="team-lobby__footer">
            <button type="button" className="team-lobby__leave" onClick={leave}>
              <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-logout.svg" alt="" width={16} height={16} />
              {layout === 'few' ? '离开队伍' : '离开房间'}
            </button>

            {isHost ? (
              <button
                type="button"
                className="team-lobby__start"
                disabled={starting}
                onClick={startMatch}
              >
                {starting ? '出发中…' : '开始匹配 🐾'}
              </button>
            ) : (
              <button type="button" className="team-lobby__start" onClick={toggleReady}>
                {myMember?.ready ? '取消准备' : '准备就绪 🐾'}
              </button>
            )}

            <button type="button" className="team-lobby__invite-btn" onClick={() => setInviteOpen(true)}>
              <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-user-plus.svg" alt="" width={16} height={16} />
              邀请好友
            </button>
          </footer>
        </div>
      </div>

      {popover ? (
        <div
          className="team-lobby__player-popover"
          style={{ left: popover.x, top: popover.y }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="team-lobby__popover-player">
            <img src={popover.member.avatarUrl} alt="" />
            <strong>{popover.member.nickname}</strong>
          </div>
          <div className="team-lobby__popover-actions">
            {isHost && !popover.member.isHost ? (
              <button
                type="button"
                className="team-lobby__popover-kick"
                onClick={() => kickFromPopover(popover.member.userId)}
              >
                踢出队伍
              </button>
            ) : null}
            <button
              type="button"
              className="team-lobby__popover-friend"
              onClick={() => void addFriendFromPopover(popover.member.userId)}
            >
              添加好友
            </button>
          </div>
          <img
            className="team-lobby__popover-arrow"
            src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/nest/popover-arrow.svg"
            alt=""
            width={12}
            height={6}
          />
        </div>
      ) : null}

      <FriendsDrawer
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        onAddFriend={() => {
          setInviteOpen(false);
          navigate('/friends');
        }}
      />

      <CatNestDrawer
        open={Boolean(nestUserId)}
        userId={nestUserId}
        alreadyInParty
        onClose={() => setNestUserId(null)}
      />

      <Link to="/" className="team-lobby__sr-only">
        大厅
      </Link>
    </div>
  );
}

type PressableProps = {
  className?: string;
  title?: string;
  children: ReactNode;
  onTap: () => void;
  onLongPress: (rect: DOMRect) => void;
};

function AvatarPressable({ className, title, children, onTap, onLongPress }: PressableProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const timer = useRef<number | null>(null);
  const longFired = useRef(false);

  function clearTimer() {
    if (timer.current != null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
  }

  function onPointerDown(e: ReactPointerEvent) {
    if (e.button !== 0) return;
    longFired.current = false;
    clearTimer();
    timer.current = window.setTimeout(() => {
      longFired.current = true;
      const rect = ref.current?.getBoundingClientRect();
      if (rect) onLongPress(rect);
    }, LONG_PRESS_MS);
  }

  function onPointerUp() {
    clearTimer();
  }

  function onClick() {
    if (longFired.current) {
      longFired.current = false;
      return;
    }
    onTap();
  }

  return (
    <button
      ref={ref}
      type="button"
      className={className}
      title={title}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerLeave={clearTimer}
      onPointerCancel={clearTimer}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

/** few-players：仅头像 + 名字的扁卡片 */
function PlayerCard({
  member,
  meId,
  onTap,
  onLongPress,
}: {
  member: PartyMember;
  meId?: string;
  onTap: () => void;
  onLongPress: (rect: DOMRect) => void;
}) {
  const isMe = member.userId === meId;
  return (
    <article className={`team-lobby__player${isMe ? ' is-me' : ''}`}>
      <AvatarPressable
        className="team-lobby__player-av"
        onTap={onTap}
        onLongPress={onLongPress}
      >
        <img src={member.avatarUrl} alt="" />
        {member.isHost ? (
          <span className="team-lobby__crown" title="房主">
            <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-crown.svg" alt="" width={10} height={10} />
          </span>
        ) : null}
      </AvatarPressable>
      <div className="team-lobby__player-meta">
        <span className={`team-lobby__dot${member.ready ? ' is-ready' : ''}`} />
        <strong>{member.nickname}</strong>
      </div>
    </article>
  );
}
