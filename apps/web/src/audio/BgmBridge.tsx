import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { bgm } from './bgmController';

/** Route-driven BGM: lobby everywhere except /room (battle) and /login (silent). */
export function BgmBridge() {
  const { pathname } = useLocation();

  useEffect(() => {
    const unlock = () => bgm.unlock();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  useEffect(() => {
    if (pathname.startsWith('/login')) {
      bgm.setChannel('none');
      return;
    }
    if (pathname.startsWith('/room')) {
      bgm.setChannel('battle');
      return;
    }
    bgm.setChannel('home');
  }, [pathname]);

  return null;
}
