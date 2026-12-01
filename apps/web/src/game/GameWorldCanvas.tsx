import type { CatState, RoomState, SupplyRuntime } from '@catcatcat/shared';
import { CorePlayCanvas } from './CorePlayCanvas';

type Props = {
  state: RoomState;
  cats?: CatState[];
  supplies?: SupplyRuntime[];
  followPlayerId?: string | null;
};

/** Legacy entry point shares the released 2.5D character renderer. */
export function GameWorldCanvas({ state, cats, supplies, followPlayerId }: Props) {
  const player = state.players.find(item => item.id === followPlayerId);
  return <CorePlayCanvas state={state} draftEnabled={false} cats={cats ?? state.cats} supplies={supplies ?? state.supplies} mySpawnId={player?.spawnId} followPlayerId={followPlayerId} followEnabled={Boolean(followPlayerId)} />;
}
