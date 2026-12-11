import React, { useEffect, useState } from 'react';
import { signInAnonymously, User } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { RefreshCw, WifiOff } from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from '../firebase/config';
import { joinSession, sendHeartbeat } from '../services/sessionService';
import {
  AnswerData,
  LiveDisplayData,
  LiveQuestionData,
  LocalParticipantSession,
  ParticipantData,
  SessionData,
} from '../types/liveslides';
import { navigateTo } from '../utils/routing';
import { AntwoordView } from './AntwoordView';
import { BestuurRemote } from './BestuurRemote';
import { HoofdschermParticipantView } from './HoofdschermParticipantView';
import { JoinScreen } from './JoinScreen';
import { MeedoenView } from './MeedoenView';

interface PlayRouterProps {
  code: string;
  user: User | null;
  authReady: boolean;
}

const STORAGE_KEY = 'liveslides_last_session';

export const PlayRouter: React.FC<PlayRouterProps> = ({ code, user, authReady }) => {
  const [session, setSession] = useState<SessionData | null>(null);
  const [participant, setParticipant] = useState<ParticipantData | null>(null);
  const [liveDisplay, setLiveDisplay] = useState<LiveDisplayData | null>(null);
  const [liveQuestion, setLiveQuestion] = useState<LiveQuestionData | null>(null);
  const [mySelectedIndex, setMySelectedIndex] = useState<number | null>(null);
  const [needsJoin, setNeedsJoin] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      signInAnonymously(auth).catch((err) => {
        setErrorMsg(err instanceof Error ? err.message : 'Anonieme login mislukt.');
      });
    }
  }, [authReady, user]);

  useEffect(() => {
    if (!authReady || !user) return;

    const unsubSession = onSnapshot(
      doc(db, 'sessions', code),
      (snap) => {
        if (!snap.exists()) {
          setErrorMsg('Sessie bestaat niet.');
        } else {
          setSession(snap.data() as SessionData);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `sessions/${code}`)
    );

    const unsubPart = onSnapshot(
      doc(db, 'sessions', code, 'participants', user.uid),
      async (snap) => {
        if (snap.exists()) {
          const data = snap.data() as ParticipantData;
          setParticipant(data);
          setNeedsJoin(false);
          const local: LocalParticipantSession = {
            code,
            name: data.name,
            role: data.role,
            uid: user.uid,
          };
          localStorage.setItem(STORAGE_KEY, JSON.stringify(local));
        } else {
          try {
            const savedRaw = localStorage.getItem(STORAGE_KEY);
            if (savedRaw) {
              const saved = JSON.parse(savedRaw) as LocalParticipantSession;
              if (saved.code === code && saved.name) {
                await joinSession(code, user.uid, saved.name);
                return;
              }
            }
          } catch {
            // Fall through to join screen
          }
          setParticipant(null);
          setNeedsJoin(true);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `sessions/${code}/participants/${user.uid}`)
    );

    return () => {
      unsubSession();
      unsubPart();
    };
  }, [authReady, user, code, refreshTick]);

  useEffect(() => {
    if (!user || !participant || participant.removed || session?.status === 'ended') return;
    sendHeartbeat(code, user.uid);
    const interval = window.setInterval(() => {
      sendHeartbeat(code, user.uid);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [code, user, participant?.uid, participant?.removed, session?.status]);

  useEffect(() => {
    if (!user || !participant || participant.removed) return;
    const unsubQ = onSnapshot(
      doc(db, 'sessions', code, 'live', 'question'),
      (snap) => {
        setLiveQuestion(snap.exists() ? (snap.data() as LiveQuestionData) : null);
      },
      (err) => handleFirestoreError(err, OperationType.GET, `sessions/${code}/live/question`)
    );
    return () => unsubQ();
  }, [code, user, participant?.uid, participant?.removed, refreshTick]);

  useEffect(() => {
    if (!user || !participant || participant.removed) return;
    if (participant.role === 'antwoord') {
      setLiveDisplay(null);
      return;
    }
    const unsubD = onSnapshot(
      doc(db, 'sessions', code, 'live', 'display'),
      (snap) => {
        setLiveDisplay(snap.exists() ? (snap.data() as LiveDisplayData) : null);
      },
      (err) => handleFirestoreError(err, OperationType.GET, `sessions/${code}/live/display`)
    );
    return () => unsubD();
  }, [code, user, participant?.uid, participant?.role, participant?.removed, refreshTick]);

  useEffect(() => {
    if (!user || !participant || !liveQuestion?.questionId) {
      setMySelectedIndex(null);
      return;
    }
    const ansId = `${user.uid}_${liveQuestion.questionId}`;
    const unsubA = onSnapshot(
      doc(db, 'sessions', code, 'answers', ansId),
      (snap) => {
        if (snap.exists()) {
          setMySelectedIndex((snap.data() as AnswerData).selectedIndex);
        } else {
          setMySelectedIndex(null);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `sessions/${code}/answers/${ansId}`)
    );
    return () => unsubA();
  }, [code, user, participant?.uid, liveQuestion?.questionId, refreshTick]);

  if (errorMsg) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white flex flex-col items-center justify-center p-6 text-center">
        <WifiOff className="w-10 h-10 text-rose-500 dark:text-rose-400 mb-3" />
        <p className="text-base font-bold mb-4">{errorMsg}</p>
        <button
          type="button"
          onClick={() => navigateTo('/')}
          className="px-4 py-2.5 bg-sky-600 text-white rounded-xl text-sm font-semibold"
        >
          Terug naar start
        </button>
      </div>
    );
  }

  if (needsJoin) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
        <JoinScreen initialCode={code} />
      </div>
    );
  }

  if (!session || !participant) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white flex flex-col items-center justify-center p-6 gap-3">
        <div className="text-sm text-slate-600 dark:text-slate-300">Verbinden met sessie {code}…</div>
        <button
          type="button"
          onClick={() => setRefreshTick((t) => t + 1)}
          className="px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Ververs
        </button>
      </div>
    );
  }

  if (participant.removed) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white flex flex-col items-center justify-center p-6 text-center">
        <h1 className="text-2xl font-extrabold mb-2">Verwijderd uit sessie</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mb-6">
          De host of het bestuur heeft je uit deze sessie verwijderd.
        </p>
        <button
          type="button"
          onClick={() => {
            localStorage.removeItem(STORAGE_KEY);
            navigateTo('/');
          }}
          className="px-4 py-2.5 bg-sky-600 text-white rounded-xl text-sm font-semibold"
        >
          Terug naar startscherm
        </button>
      </div>
    );
  }

  if (session.status === 'ended') {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white flex flex-col items-center justify-center p-6 text-center">
        <h1 className="text-2xl font-extrabold mb-2">Sessie afgelopen</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mb-4">
          Bedankt voor het meedoen, {participant.name}!
          {participant.role === 'meedoen' && session.settings.pointsEnabled
            ? ` Jouw eindscore: ${participant.score} punten.`
            : ''}
        </p>
        <button
          type="button"
          onClick={() => {
            localStorage.removeItem(STORAGE_KEY);
            navigateTo('/');
          }}
          className="px-4 py-2.5 bg-sky-600 text-white rounded-xl text-sm font-semibold"
        >
          Naar startscherm
        </button>
      </div>
    );
  }

  if (participant.role === 'bestuur') {
    return (
      <BestuurRemote
        code={code}
        myUid={participant.uid}
        session={session}
        liveQuestion={liveQuestion}
        onManualRefresh={() => setRefreshTick((t) => t + 1)}
      />
    );
  }

  if (participant.role === 'hoofdscherm') {
    return (
      <HoofdschermParticipantView
        code={code}
        participant={participant}
        session={session}
        liveDisplay={liveDisplay}
        liveQuestion={liveQuestion}
        onManualRefresh={() => setRefreshTick((t) => t + 1)}
      />
    );
  }

  if (participant.role === 'antwoord') {
    return (
      <AntwoordView
        code={code}
        participant={participant}
        session={session}
        liveQuestion={liveQuestion}
        mySelectedIndex={mySelectedIndex}
        onManualRefresh={() => setRefreshTick((t) => t + 1)}
      />
    );
  }

  return (
    <MeedoenView
      code={code}
      participant={participant}
      session={session}
      liveDisplay={liveDisplay}
      liveQuestion={liveQuestion}
      mySelectedIndex={mySelectedIndex}
      onManualRefresh={() => setRefreshTick((t) => t + 1)}
    />
  );
};
