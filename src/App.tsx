import { useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { ArrowRight, Presentation, QrCode, Users } from 'lucide-react';
import { AuthPanel } from './components/AuthPanel';
import { Dashboard } from './components/Dashboard';
import { Editor } from './components/Editor';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HostDisplay } from './components/HostDisplay';
import { JoinScreen } from './components/JoinScreen';
import { PlayRouter } from './components/PlayRouter';
import { auth, testConnection } from './firebase/config';
import { LocalParticipantSession } from './types/liveslides';
import { AppRoute, navigateTo, parseRoute } from './utils/routing';
import { ThemeProvider, ThemeToggleButton } from './utils/theme';

const STORAGE_KEY = 'liveslides_last_session';

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() => parseRoute());
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [homeMode, setHomeMode] = useState<'join' | 'host'>(() => {
    const initial = parseRoute();
    return initial.view === 'home' && initial.joinCode ? 'join' : 'host';
  });
  const [connectionWarning, setConnectionWarning] = useState(false);

  const [savedSession] = useState<LocalParticipantSession | null>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as LocalParticipantSession) : null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    let settled = false;
    const markReady = () => {
      if (!settled) {
        settled = true;
        setAuthReady(true);
      }
    };

    const fallbackTimer = window.setTimeout(markReady, 3000);

    testConnection()
      .then((ok) => {
        if (!ok) setConnectionWarning(true);
      })
      .catch(() => {
        setConnectionWarning(true);
      });

    const unsub = onAuthStateChanged(
      auth,
      (u) => {
        setUser(u);
        markReady();
      },
      () => {
        setConnectionWarning(true);
        markReady();
      }
    );

    const onRouteChange = () => setRoute(parseRoute());
    window.addEventListener('popstate', onRouteChange);
    window.addEventListener('hashchange', onRouteChange);
    return () => {
      window.clearTimeout(fallbackTimer);
      unsub();
      window.removeEventListener('popstate', onRouteChange);
      window.removeEventListener('hashchange', onRouteChange);
    };
  }, []);

  const isHostUser = Boolean(user && !user.isAnonymous);

  return (
    <ThemeProvider>
      <ErrorBoundary>
        {!authReady ? (
          <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
            <div className="text-sm font-medium text-slate-600 dark:text-slate-400">LiveSlides laden…</div>
          </div>
        ) : (
          <>
            {connectionWarning && (
              <div className="bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-800 px-4 py-2 text-xs text-amber-800 dark:text-amber-300 text-center">
                Geen verbinding met Firestore. Controleer je internetverbinding of Firebase-configuratie.
              </div>
            )}

            {route.view === 'play' && (
              <PlayRouter code={route.code} user={user} authReady={authReady} />
            )}

            {route.view === 'host' && (
              isHostUser && user ? (
                <HostDisplay code={route.code} user={user} />
              ) : (
                <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
                  <div className="w-full max-w-md space-y-4">
                    <AuthPanel />
                  </div>
                </div>
              )
            )}

            {route.view === 'editor' && (
              isHostUser && user ? (
                <Editor presentationId={route.presentationId} user={user} />
              ) : (
                <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
                  <div className="w-full max-w-md space-y-4">
                    <AuthPanel />
                  </div>
                </div>
              )
            )}

            {route.view === 'home' && (
              isHostUser && user && homeMode === 'host' ? (
                <Dashboard user={user} onJoinMode={() => setHomeMode('join')} />
              ) : (
                <HomePortal
                  routeJoinCode={route.joinCode}
                  isHostUser={isHostUser}
                  savedSession={savedSession}
                  onOpenDashboard={() => setHomeMode('host')}
                />
              )
            )}
          </>
        )}
      </ErrorBoundary>
    </ThemeProvider>
  );
}

interface HomePortalProps {
  routeJoinCode?: string;
  isHostUser: boolean;
  savedSession: LocalParticipantSession | null;
  onOpenDashboard: () => void;
}

const HomePortal: React.FC<HomePortalProps> = ({
  routeJoinCode,
  isHostUser,
  savedSession,
  onOpenDashboard,
}) => {
  const [showHostAuth, setShowHostAuth] = useState(false);

  if (isHostUser && !routeJoinCode && showHostAuth) {
    onOpenDashboard();
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col">
      {/* Clean 3-Zone Top Bar */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-8">
          <span className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
            LiveSlides
          </span>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-400">
            <button
              type="button"
              onClick={() => setShowHostAuth(false)}
              className={`whitespace-nowrap shrink-0 ${
                !showHostAuth
                  ? 'text-slate-900 dark:text-slate-100 font-semibold'
                  : 'hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Meedoen met code
            </button>
            <button
              type="button"
              onClick={() => (isHostUser ? onOpenDashboard() : setShowHostAuth(true))}
              className={`whitespace-nowrap shrink-0 ${
                showHostAuth
                  ? 'text-slate-900 dark:text-slate-100 font-semibold'
                  : 'hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Presentaties maken
            </button>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <ThemeToggleButton />
            {isHostUser ? (
              <button
                type="button"
                onClick={onOpenDashboard}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-700 rounded-xl whitespace-nowrap shrink-0"
              >
                Mijn presentaties
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowHostAuth((v) => !v)}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-700 rounded-xl whitespace-nowrap shrink-0"
              >
                {showHostAuth ? 'Meedoen met code' : 'Host inloggen'}
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-6 space-y-6">
          <h1 className="text-4xl sm:text-5xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight leading-[1.1] [text-wrap:balance]">
            Interactieve lessen en live quizzen op elk scherm.
          </h1>
          <p className="text-base text-slate-600 dark:text-slate-400 leading-relaxed max-w-xl">
            Combineer overzichtelijke presentatiedia’s met directe quizvragen, live resultaten en een strakke afstandsbediening. Deelnemers zien alleen wat jij vrijgeeft.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
              <Presentation className="w-5 h-5 text-sky-600 dark:text-sky-400 mb-2" />
              <div className="text-sm font-bold text-slate-900 dark:text-slate-100">Dia-editor</div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Tekst, vormen, vragen, antwoordenblad &amp; scorebord
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
              <QrCode className="w-5 h-5 text-emerald-600 dark:text-emerald-400 mb-2" />
              <div className="text-sm font-bold text-slate-900 dark:text-slate-100">Direct joinen</div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                QR-code of 6-cijferige code zonder account voor leerlingen
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
              <Users className="w-5 h-5 text-rose-600 dark:text-rose-400 mb-2" />
              <div className="text-sm font-bold text-slate-900 dark:text-slate-100">4 live rollen</div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Meedoen, Antwoord, Bestuur en Hoofdscherm beheerd door de host
              </div>
            </div>
          </div>

          {savedSession && !routeJoinCode && (
            <div className="bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 rounded-2xl p-4 flex items-center justify-between gap-4">
              <div className="text-xs text-sky-900 dark:text-sky-200">
                <span className="font-bold block">Eerdere sessie hervatten?</span>
                Sessie {savedSession.code} als {savedSession.name}
              </div>
              <button
                type="button"
                onClick={() => navigateTo(`/play/${savedSession.code}`)}
                className="px-3.5 py-2 bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                Opnieuw verbinden
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        <div className="lg:col-span-6">
          {showHostAuth && !isHostUser ? (
            <div className="max-w-md mx-auto">
              <AuthPanel onSuccess={onOpenDashboard} />
            </div>
          ) : (
            <JoinScreen
              initialCode={routeJoinCode}
              onShowHostLogin={() => (isHostUser ? onOpenDashboard() : setShowHostAuth(true))}
            />
          )}
        </div>
      </main>
    </div>
  );
};
