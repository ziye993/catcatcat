import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import type {
  CatState,
  GameTickPayload,
  Point,
  RematchInvitePayload,
  RoomState,
  SupplyRuntime,
} from '@catcatcat/shared';
import { getSocket, identifyLobby } from '../socket';
import { cancelScheduledLeave, scheduleLeave } from '../leaveGuard';
import { pickRandomMapId } from '../matchRandom';
import { openGamePip } from './openGamePip';
import { joinRoomPayload, roomPageForPhase, roomPath, type RoomPage } from './roomNav';

export function useRoomSession(page: RoomPage) {
  const { mapId = '' } = useParams();
  const [params] = useSearchParams();
  const nickname = params.get('nick') ?? localStorage.getItem('cat_nick') ?? '';
  const navigate = useNavigate();

  const [state, setState] = useState<RoomState | null>(null);
  const [cats, setCats] = useState<CatState[] | undefined>();
  const [supplies, setSupplies] = useState<SupplyRuntime[] | undefined>();
  const [error, setError] = useState('');
  const [meId, setMeId] = useState<string | null>(null);
  const [podiumOpen, setPodiumOpen] = useState(false);
  const [rematching, setRematching] = useState(false);
  const [invite, setInvite] = useState<RematchInvitePayload | null>(null);
  const [pipBusy, setPipBusy] = useState(false);

  const staying = useRef(false);
  const stateRef = useRef(state);
  const catsRef = useRef(cats);
  const suppliesRef = useRef(supplies);
  const lastUiTick = useRef(0);
  stateRef.current = state;

  useEffect(() => {
    if (!nickname) {
      navigate('/');
      return;
    }
    const socket = getSocket();
    cancelScheduledLeave();
    staying.current = false;

    const onState = (s: RoomState) => {
      setError('');
      setState(s);
      if (s.cats) {
        catsRef.current = s.cats;
        setCats(s.cats);
      }
      if (s.supplies) {
        suppliesRef.current = s.supplies;
        setSupplies(s.supplies);
      }
      const me = s.players.find((p) => p.nickname === nickname);
      if (me) setMeId(me.id);
      if (s.phase === 'finished') setPodiumOpen(true);
    };
    const onTick = (t: GameTickPayload) => {
      catsRef.current = t.cats;
      suppliesRef.current = t.supplies;
      const sec = Math.floor(t.elapsedSec);
      setState((prev) => {
        if (!prev) return prev;
        if (prev.phase === t.phase && Math.floor(prev.elapsedSec ?? 0) === sec) return prev;
        return { ...prev, phase: t.phase, elapsedSec: sec };
      });
      const now = performance.now();
      if (now - lastUiTick.current < 200) return;
      lastUiTick.current = now;
      setCats(t.cats);
      setSupplies(t.supplies);
    };
    const onOver = (payload: {
      leaderboard: RoomState['leaderboard'];
      cats: CatState[];
      supplies: SupplyRuntime[];
    }) => {
      catsRef.current = payload.cats;
      suppliesRef.current = payload.supplies;
      setCats(payload.cats);
      setSupplies(payload.supplies);
      setPodiumOpen(true);
      setState((prev) =>
        prev
          ? {
              ...prev,
              phase: 'finished',
              leaderboard: payload.leaderboard,
              cats: payload.cats,
              supplies: payload.supplies,
            }
          : prev,
      );
    };
    const onErr = (p: { message: string }) => setError(p.message);
    const onKicked = (p: { reason: string; penaltySec?: number }) => {
      const q = new URLSearchParams();
      q.set('msg', p.reason);
      navigate(`/?${q.toString()}`, { replace: true });
    };
    const onInvite = (p: RematchInvitePayload) => {
      if (p.fromNickname === nickname) return;
      setInvite(p);
    };

    socket.on('room_state', onState);
    socket.on('game_tick', onTick);
    socket.on('game_over', onOver);
    socket.on('error_message', onErr);
    socket.on('kicked', onKicked);
    socket.on('rematch_invite', onInvite);

    void identifyLobby().finally(() => {
      socket.emit('join_room', joinRoomPayload(mapId, nickname), (ack) => {
        if (ack && !ack.ok) setError(ack.error);
      });
    });

    return () => {
      socket.off('room_state', onState);
      socket.off('game_tick', onTick);
      socket.off('game_over', onOver);
      socket.off('error_message', onErr);
      socket.off('kicked', onKicked);
      socket.off('rematch_invite', onInvite);
      if (!staying.current) {
        scheduleLeave(() => {
          socket.emit('leave_room');
        });
      }
    };
  }, [mapId, nickname, navigate]);

  useEffect(() => {
    if (!state || !nickname) return;
    const destPage = roomPageForPhase(state.phase);
    if (destPage === page) return;
    staying.current = true;
    cancelScheduledLeave();
    navigate(roomPath(state.phase, mapId, nickname), { replace: true });
  }, [state, page, mapId, nickname, navigate]);

  const me = useMemo(
    () =>
      state?.players.find((p) => p.id === meId) ??
      state?.players.find((p) => p.nickname === nickname),
    [state, meId, nickname],
  );

  function claimSpawn(spawnId: string) {
    getSocket().emit('select_spawn', { spawnId }, (ack) => {
      if (ack && !ack.ok) setError(ack.error);
    });
  }

  function commitRoute(points: Point[]) {
    getSocket().emit('update_route', { points }, (ack) => {
      if (ack && !ack.ok) setError(ack.error);
    });
  }

  function clearRoute() {
    getSocket().emit('update_route', { points: [] }, (ack) => {
      if (ack && !ack.ok) setError(ack.error);
    });
  }

  function setPrepReady(ready: boolean) {
    getSocket().emit('set_prep_ready', { ready }, (ack) => {
      if (ack && !ack.ok) setError(ack.error);
    });
  }

  function setReady(ready: boolean) {
    getSocket().emit('set_ready', { ready }, (ack) => {
      if (ack && !ack.ok) setError(ack.error);
    });
  }

  function reportLoadProgress(progress: number) {
    getSocket().emit('report_load_progress', { progress }, (ack) => {
      if (ack && !ack.ok) setError(ack.error);
    });
  }

  async function goRematchSolo() {
    if (rematching) return;
    setRematching(true);
    try {
      const nextMapId = await pickRandomMapId();
      staying.current = true;
      cancelScheduledLeave();
      getSocket().emit('leave_room');
      navigate(`/match/${nextMapId}?nick=${encodeURIComponent(nickname)}`, { replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : '再匹配失败');
      setRematching(false);
    }
  }

  async function goInviteRematch() {
    if (rematching || !state) return;
    setRematching(true);
    const sameMap = state.mapId;
    getSocket().emit('invite_rematch', (ack) => {
      if (ack && !ack.ok) {
        setError(ack.error);
        setRematching(false);
        return;
      }
      staying.current = true;
      cancelScheduledLeave();
      getSocket().emit('leave_room');
      navigate(`/match/${sameMap}?nick=${encodeURIComponent(nickname)}`, { replace: true });
    });
  }

  function acceptInvite() {
    if (!invite || rematching) return;
    setRematching(true);
    const targetMap = invite.mapId;
    setInvite(null);
    staying.current = true;
    cancelScheduledLeave();
    getSocket().emit('leave_room');
    navigate(`/match/${targetMap}?nick=${encodeURIComponent(nickname)}`, { replace: true });
  }

  function goLobby() {
    staying.current = true;
    cancelScheduledLeave();
    getSocket().emit('leave_room');
    navigate('/');
  }

  async function openPip() {
    if (pipBusy || !stateRef.current) return;
    setPipBusy(true);
    try {
      await openGamePip(() => ({
        state: stateRef.current!,
        cats: catsRef.current,
        supplies: suppliesRef.current,
      }));
    } finally {
      setPipBusy(false);
    }
  }

  return {
    mapId,
    nickname,
    state,
    cats,
    catsRef,
    supplies,
    suppliesRef,
    me,
    meId,
    error,
    podiumOpen,
    setPodiumOpen,
    rematching,
    invite,
    setInvite,
    pipBusy,
    claimSpawn,
    commitRoute,
    clearRoute,
    setPrepReady,
    setReady,
    reportLoadProgress,
    goRematchSolo,
    goInviteRematch,
    acceptInvite,
    goLobby,
    openPip,
  };
}
