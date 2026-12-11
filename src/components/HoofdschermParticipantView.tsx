import React, { useEffect, useState } from 'react';
import { collection, limit, onSnapshot, query } from 'firebase/firestore';
import { QRCodeSVG } from 'qrcode.react';
import {
  Clock,
  Maximize2,
  Minimize2,
  RefreshCw,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType, timestampToMillis } from '../firebase/config';
import {
  AnswerData,
  LiveDisplayData,
  LiveQuestionData,
  ParticipantData,
  SessionData,
} from '../types/liveslides';
import { ThemeToggleButton } from '../utils/theme';
import { buildJoinUrl } from '../utils/routing';
import { SlideCanvasRenderer } from './SlideCanvasRenderer';

interface HoofdschermParticipantViewProps {
  code: string;
  participant: ParticipantData;
  session: SessionData;
  liveDisplay: LiveDisplayData | null;
  liveQuestion: LiveQuestionData | null;
  onManualRefresh: () => void;
}

export const HoofdschermParticipantView: React.FC<HoofdschermParticipantViewProps> = ({
  code,
  participant,
  session,
  liveDisplay,
  liveQuestion,
  onManualRefresh,
}) => {
  const [participants, setParticipants] = useState<ParticipantData[]>([]);
  const [answers, setAnswers] = useState<AnswerData[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  useEffect(() => {
    const unsubParticipants = onSnapshot(
      query(collection(db, 'sessions', code, 'participants'), limit(300)),
      (snap) => {
        setParticipants(snap.docs.map((d) => d.data() as ParticipantData));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `sessions/${code}/participants`)
    );

    const unsubAnswers = onSnapshot(
      query(collection(db, 'sessions', code, 'answers'), limit(500)),
      (snap) => {
        setAnswers(snap.docs.map((d) => d.data() as AnswerData));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `sessions/${code}/answers`)
    );

    return () => {
      unsubParticipants();
      unsubAnswers();
    };
  }, [code]);

  const toggleFullscreen = async () => {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen().catch(() => {});
    } else {
      await document.exitFullscreen().catch(() => {});
    }
  };

  if (session.blackScreen || session.screenMode === 'black') {
    return (
      <div className="min-h-screen bg-black text-slate-600 flex flex-col items-center justify-center p-6 text-center">
        <p className="text-xs uppercase tracking-widest opacity-40">Zwart scherm actief</p>
      </div>
    );
  }

  const activeParticipants = participants.filter((p) => !p.removed);
  const joinUrl = buildJoinUrl(code);
  const currentQuestionAnswersCount = liveQuestion
    ? answers.filter((a) => a.questionId === liveQuestion.questionId).length
    : 0;
  const expectedAnswerersCount = activeParticipants.filter(
    (p) => p.role === 'meedoen' || p.role === 'antwoord'
  ).length;

  let remainingSec: number | null = null;
  if (liveQuestion && liveQuestion.status === 'gestart' && liveQuestion.timeLimitSec > 0) {
    const startMs = timestampToMillis(liveQuestion.startedAt) || nowMs;
    const elapsed = Math.floor((nowMs - startMs) / 1000);
    remainingSec = Math.max(0, liveQuestion.timeLimitSec - elapsed);
  }

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-white flex flex-col">
      <div className="flex-1 flex items-center justify-center p-4 sm:p-6">
        {session.screenMode === 'join' ? (
          <div className="w-full max-w-6xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-10 shadow-2xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-5 flex flex-col items-center justify-center text-center bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8">
              <span className="text-xs font-bold uppercase tracking-widest text-sky-700 dark:text-sky-400 mb-3">
                Scan om mee te doen
              </span>
              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs mb-5">
                <QRCodeSVG value={joinUrl} size={220} level="M" />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Of voer de sessiecode in:</p>
              <div className="text-5xl font-extrabold font-mono-tabular tracking-widest text-slate-900 dark:text-white mb-4">
                {code}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 break-all max-w-xs">{joinUrl}</p>
            </div>

            <div className="lg:col-span-7 flex flex-col justify-between">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800 mb-5">
                  <div>
                    <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                      {session.presentationTitle}
                    </h1>
                    <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5 tabular-nums">
                      {activeParticipants.length} deelnemers verbonden ·{' '}
                      {session.isJoinOpen ? 'Deelname open' : 'Sessie gesloten voor nieuwe deelnemers'}
                    </p>
                  </div>
                </div>

                {activeParticipants.length === 0 ? (
                  <div className="py-16 text-center text-slate-500 dark:text-slate-400">
                    <Users className="w-10 h-10 mx-auto mb-2 text-slate-300 dark:text-slate-700" />
                    <p className="text-sm font-medium">Wachten op de eerste deelnemers…</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[340px] overflow-y-auto pr-1">
                    {activeParticipants.map((p) => {
                      const ageMs = nowMs - timestampToMillis(p.lastSeen);
                      const isOnline = ageMs <= 5000;
                      const roleLabel =
                        p.role === 'bestuur'
                          ? 'Bestuur'
                          : p.role === 'antwoord'
                          ? 'Antwoord'
                          : p.role === 'hoofdscherm'
                          ? 'Hoofdscherm'
                          : 'Meedoen';
                      return (
                        <div
                          key={p.uid}
                          className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                              {p.name}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">{roleLabel}</div>
                          </div>
                          <div
                            className={`flex items-center gap-1 text-xs font-semibold shrink-0 ${
                              isOnline ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
                            <span>{isOnline ? 'Verbonden' : 'Verbinding verbroken'}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="w-full max-w-6xl flex flex-col gap-3">
            {liveQuestion && liveDisplay?.slideId === liveQuestion.questionId && (
              <div className="flex items-center justify-between px-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm">
                <div className="flex items-center gap-3">
                  <span className="font-bold text-sky-700 dark:text-sky-400">
                    {liveQuestion.status === 'gestart' ? 'Vraag actief' : 'Vraag beëindigd'}
                  </span>
                  <span className="text-slate-700 dark:text-slate-300 tabular-nums">
                    {currentQuestionAnswersCount} van {expectedAnswerersCount} hebben geantwoord
                  </span>
                </div>
                {remainingSec !== null && (
                  <div className="flex items-center gap-1.5 font-mono-tabular font-bold text-amber-600 dark:text-amber-400">
                    <Clock className="w-4 h-4" />
                    {remainingSec}s
                  </div>
                )}
              </div>
            )}

            <div className="w-full rounded-2xl overflow-hidden shadow-2xl border border-slate-300 dark:border-slate-800 bg-white">
              {liveDisplay ? (
                <SlideCanvasRenderer
                  slide={liveDisplay}
                  revealCorrectIndex={
                    liveQuestion &&
                    liveQuestion.questionId === liveDisplay.slideId &&
                    liveQuestion.status === 'beëindigd'
                      ? liveQuestion.correctIndex
                      : null
                  }
                />
              ) : (
                <div className="aspect-video flex items-center justify-center text-slate-500">
                  Dia laden…
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <footer className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
          <span className="font-semibold text-sky-700 dark:text-sky-400">
            Hoofdscherm · {participant.name}
          </span>
          <span className="font-mono-tabular font-bold text-slate-900 dark:text-white bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg">
            Code: {code}
          </span>
          <span className="tabular-nums">
            Dia {session.hostSlideIndex + 1} / {Math.max(1, session.slideCount)}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <ThemeToggleButton />
          <button
            type="button"
            onClick={onManualRefresh}
            className="p-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-xl"
            title="Ververs verbinding"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-xl"
            title="Volledig scherm"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </footer>
    </div>
  );
};
