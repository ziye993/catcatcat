import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { PartyInvitePayload } from '@catcatcat/shared';
import { loadSettings } from '../audio/settingsStore';
import { getAuthToken, isLoggedIn } from '../auth/session';
import { getSocket, identifyLobby } from '../socket';
import { FriendInviteToast } from './FriendInviteToast';

/**
 * Listens for party invites pushed to this user only.
 * Accept → join party room (not solo match).
 */
export function PartyInviteHost() {
  const navigate = useNavigate();
  const [invite, setInvite] = useState<PartyInvitePayload | null>(null);

  useEffect(() => {
    if (!isLoggedIn() || !getAuthToken()) return;

    const socket = getSocket();
    void identifyLobby();

    const onInvite = (payload: PartyInvitePayload) => {
      if (!loadSettings().inviteNotify) return;
      setInvite(payload);
    };

    const onConnect = () => {
      void identifyLobby();
    };

    socket.on('party_invite', onInvite);
    socket.on('connect', onConnect);
    return () => {
      socket.off('party_invite', onInvite);
      socket.off('connect', onConnect);
    };
  }, []);

  const close = useCallback(() => setInvite(null), []);

  function respond(accept: boolean) {
    if (!invite) return;
    const inviteId = invite.inviteId;
    const partyId = invite.partyId;
    getSocket().emit('respond_party_invite', { inviteId, accept }, (ack) => {
      setInvite(null);
      if (accept && ack && ack.ok) {
        navigate(`/party/${ack.state.partyId}`, { replace: true });
      } else if (accept && partyId) {
        navigate(`/party/${partyId}`, { replace: true });
      }
    });
  }

  return (
    <FriendInviteToast
      open={Boolean(invite)}
      senderName={invite?.fromNickname}
      senderAvatar={invite?.fromAvatar}
      message={invite?.message}
      onJoin={() => respond(true)}
      onDecline={() => respond(false)}
      onAutoClose={() => {
        if (invite) {
          getSocket().emit('respond_party_invite', { inviteId: invite.inviteId, accept: false });
        }
        close();
      }}
      durationMs={8000}
    />
  );
}
