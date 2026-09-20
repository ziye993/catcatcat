import { useEffect, useRef } from 'react';
import type { CatState, RoomState, SupplyRuntime } from '@catcatcat/shared';
import { mountGameWorld, type GameWorldHandle } from './threeWorld';
import styles from './GameWorldCanvas.module.css';

type Props = {
  state: RoomState;
  cats?: CatState[];
  supplies?: SupplyRuntime[];
  followPlayerId?: string | null;
};

/** Full-viewport Three.js canvas for the match main view. */
export function GameWorldCanvas({ state, cats, supplies, followPlayerId }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const worldRef = useRef<GameWorldHandle | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const world = mountGameWorld(canvas);
    worldRef.current = world;
    world.setFrame({
      mapId: state.mapId,
      width: state.width,
      height: state.height,
      elements: state.elements,
      players: state.players,
      cats: cats ?? state.cats ?? [],
      supplies: supplies ?? state.supplies,
      followPlayerId,
    });
    return () => {
      worldRef.current = null;
      world.dispose();
    };
    // Mount once; live updates go through setFrame.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    worldRef.current?.setFrame({
      mapId: state.mapId,
      width: state.width,
      height: state.height,
      elements: state.elements,
      players: state.players,
      cats: cats ?? state.cats ?? [],
      supplies: supplies ?? state.supplies,
      followPlayerId,
    });
  }, [state, cats, supplies, followPlayerId]);

  return <canvas ref={canvasRef} className={styles.canvas} />;
}
