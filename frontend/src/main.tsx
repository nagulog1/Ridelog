import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import './styles.css';
import './lib/theme';
import { isNativeApp } from './lib/native';
import { useSession } from './lib/auth';
import { rides } from './lib/store';
import { applyUnits } from './lib/prefs';
import Landing from './pages/Landing';
import AuthPage from './pages/AuthPage';
import AppReturn from './pages/AppReturn';
import { Privacy, Terms } from './pages/Legal';
import './lib/oauth';
import AppShell from './pages/AppShell';
import RideHome from './pages/RideHome';
import AppHome from './pages/AppHome';
import Logbook from './pages/Logbook';
import RideDetail from './pages/RideDetail';
import Compare from './pages/Compare';
import Profile from './pages/Profile';
import Progress from './pages/Progress';
import Friends from './pages/Friends';
import Places from './pages/Places';
import { places } from './lib/places';

/** Keeps the ride store in step with whoever is signed in. */
function SessionSync() {
  const { data, isPending } = useSession();
  const u = data?.user;
  useEffect(() => { if (!isPending) { rides.setUser(u ? { id: u.id, name: u.name, email: u.email } : null); places.setUser(u?.id ?? null) } }, [isPending, u?.id]);
  useEffect(() => { if (u?.units) applyUnits(u.units) }, [u?.units]);
  return null;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <SessionSync />
      <Routes>
        {/* The installed app never shows the website's download page: "/" opens the app's own home. */}
        <Route path="/" element={isNativeApp ? <Navigate to="/app/home" replace /> : <Landing />} />
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="/signup" element={<AuthPage mode="signup" />} />
        <Route path="/app-return" element={<AppReturn />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/app" element={<AppShell />}>
          <Route index element={<RideHome />} />
          <Route path="home" element={<AppHome />} />
          <Route path="rides" element={<Logbook />} />
          <Route path="rides/:id" element={<RideDetail />} />
          <Route path="compare" element={<Compare />} />
          <Route path="progress" element={<Progress />} />
          <Route path="profile" element={<Profile />} />
          <Route path="friends" element={<Friends />} />
          <Route path="places" element={<Places />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);

if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register('/sw.js').catch(() => {});
