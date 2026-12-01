import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import { BgmBridge } from './audio/BgmBridge';
import { PartyInviteHost } from './ui/PartyInviteHost';
import { Lobby } from './pages/Lobby';
import { Match } from './pages/Match';
import { Room } from './pages/Room';
import { Admin } from './pages/Admin';
import { AtlasPage } from './pages/AtlasPage';
import { Login } from './pages/Login';
import { Home } from './pages/Home';
import { HeroSelect } from './pages/HeroSelect';
import { UserProfile } from './pages/UserProfile';
import { OthersProfile } from './pages/OthersProfile';
import { YesterdayLeaderboard } from './pages/YesterdayLeaderboard';
import { CategoryRanking } from './pages/CategoryRanking';
import { ManageFriends } from './pages/ManageFriends';
import { Settings } from './pages/Settings';
import { TeamLobby } from './pages/TeamLobby';
import { LoadGame } from './pages/LoadGame';
import { GameHome } from './pages/GameHome';
import { CatLangPage } from './pages/CatLangPage';

const CatArtReview = import.meta.env.DEV ? lazy(() => import('./pages/CatArtReview')) : null;

function RequireAuth({ children }: { children: React.ReactNode }) {
  const loggedIn = localStorage.getItem('cat_logged_in') === '1';
  if (!loggedIn) return <Navigate to="/login" replace />;
  return (
    <>
      {children}
      <PartyInviteHost />
    </>
  );
}

/** Back-nav helper used by pages that need history.back semantics via route element wrappers */
export function BackButton({ className, label = '返回' }: { className?: string; label?: string }) {
  const navigate = useNavigate();
  return (
    <button type="button" className={className} onClick={() => navigate(-1)}>
      {label}
    </button>
  );
}

export default function App() {
  return (
    <>
      <BgmBridge />
      <Routes>
      {CatArtReview && <Route path="/dev/cat-art-review" element={<Suspense fallback={<p>正在载入猫咪验收场…</p>}><CatArtReview /></Suspense>} />}
      <Route path="/login" element={<Login />} />
      <Route
        path="/"
        element={
          <RequireAuth>
            <Home />
          </RequireAuth>
        }
      />
      <Route
        path="/hero-select"
        element={
          <RequireAuth>
            <HeroSelect />
          </RequireAuth>
        }
      />
      <Route
        path="/party/:partyId"
        element={
          <RequireAuth>
            <TeamLobby />
          </RequireAuth>
        }
      />
      <Route path="/match/:mapId" element={<Match />} />
      <Route path="/room/:mapId" element={<Room />} />
      <Route path="/load/:mapId" element={<LoadGame />} />
      <Route path="/play/:mapId" element={<GameHome />} />
      <Route
        path="/profile"
        element={
          <RequireAuth>
            <UserProfile />
          </RequireAuth>
        }
      />
      <Route path="/profile/:id" element={<OthersProfile />} />
      <Route path="/u/:id" element={<OthersProfile />} />
      <Route path="/lobby" element={<Lobby />} />
      <Route
        path="/leaderboard"
        element={
          <RequireAuth>
            <YesterdayLeaderboard />
          </RequireAuth>
        }
      />
      <Route path="/ranking/:category" element={<CategoryRanking />} />
      <Route
        path="/friends"
        element={
          <RequireAuth>
            <ManageFriends />
          </RequireAuth>
        }
      />
      <Route
        path="/settings"
        element={
          <RequireAuth>
            <Settings />
          </RequireAuth>
        }
      />
      <Route path="/admin" element={<Admin />} />
      <Route path="/admin/atlas" element={<AtlasPage />} />
      <Route path="/cat-lang" element={<CatLangPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </>
  );
}
