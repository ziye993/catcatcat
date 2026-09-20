import { useNavigate } from 'react-router-dom';
import { setNavDirection, type NavDir } from './pageNav';

export function useMetaNav() {
  const navigate = useNavigate();

  function go(to: string | number, dir: NavDir = 'forward') {
    setNavDirection(dir);
    if (typeof to === 'number') {
      navigate(to);
      return;
    }
    navigate(to);
  }

  function back(fallback = '/') {
    setNavDirection('back');
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate(fallback);
    }
  }

  return { go, back };
}
