import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import { collection, doc, limit, onSnapshot, query, updateDoc, serverTimestamp } from 'firebase/firestore';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  EyeOff,
  Lock,
  Maximize2,
  Minimize2,
  Play,
  QrCode,
  RefreshCw,
  Square,
  Trash2,
  Unlock,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType, timestampToMillis } from '../firebase/config';
import {
  buildLiveDisplayPayload,
  computeAnswerSheetResults,
  computeScoreboardEntries,
  endLiveQuestion,
  pushSlideToLive,
  setSessionScreenMode,
  startLiveQuestion,
  updateParticipantByControl,
} from '../services/sessionService';
import {
  AnswerData,
  LiveDisplayData,
  LiveQuestionData,
  ParticipantData,
  ParticipantRole,
  SessionData,
  SlideData,
} from '../types/liveslides';
import { navigateTo } from '../utils/routing';
import { ThemeToggleButton } from '../utils/theme';
import { ConfirmModal } from './ConfirmModal';
import { SlideCanvasRenderer } from './SlideCanvasRenderer';

interface HostDisplayProps {
  code: string;
  user: User;
}

export const HostDisplay: React.FC<HostDisplayProps> = ({ code, user }) => {
  const [session, setSession] = useState<SessionData | null>(null);
  const [deck, setDeck] = useState<SlideData[]>([]);
  const [liveDisplay, setLiveDisplay] = useState<LiveDisplayData | null>(null);
  const [liveQuestion, setLiveQuestion] = useState<LiveQuestionData | null>(null);
  const [participants, setParticipants] = useState<ParticipantData[]>([]);
  const [answers, setAnswers] = useState<AnswerData[]>([]);
  const [answerKeyMap, setAnswerKeyMap] = useState<Record<string, number>>({});
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showEndConfirm, setShowEndConfirm] = useState(false);
  const [showRolesModal, setShowRolesModal] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<ParticipantData | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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
    const unsubSession = onSnapshot(
      doc(db, 'sessions', code),
      (snap) => {
        if (snap.exists()) {
          setSession(snap.data() as SessionData);
        } else {
          setErrorMsg('Sessie niet gevonden.');
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `sessions/${code}`)
    );

    const unsubDisplay = onSnapshot(
      doc(db, 'sessions', code, 'live', 'display'),
      (snap) => {
        setLiveDisplay(snap.exists() ? (snap.data() as LiveDisplayData) : null);
      },
      (err) => handleFirestoreError(err, OperationType.GET, `sessions/${code}/live/display`)
    );

    const unsubQuestion = onSnapshot(
      doc(db, 'sessions', code, 'live', 'question'),
      (snap) => {
        setLiveQuestion(snap.exists() ? (snap.data() as LiveQuestionData) : null);
      },
      (err) => handleFirestoreError(err, OperationType.GET, `sessions/${code}/live/question`)
    );

    const unsubDeck = onSnapshot(
      query(collection(db, 'sessions', code, 'deck'), limit(200)),
      (snap) => {
        setDeck(snap.docs.map((d) => ({ ...(d.data() as SlideData), id: d.id })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `sessions/${code}/deck`)
    );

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

    const unsubKey = onSnapshot(
      doc(db, 'sessions', code, 'secrets', 'answerKey'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as { answersBySlide?: Record<string, number> };
          setAnswerKeyMap(data.answersBySlide || {});
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `sessions/${code}/secrets/answerKey`)
    );

    return () => {
      unsubSession();
      unsubDisplay();
      unsubQuestion();
      unsubDeck();
      unsubParticipants();
      unsubAnswers();
      unsubKey();
    };
  }, [code, refreshTick]);

  const orderedDeck = useMemo(() => {
    const order = session?.slideOrder || [];
    if (order.length === 0) return deck;
    const map = new Map(deck.map((s) => [s.id, s]));
    const arr: SlideData[] = [];
    order.forEach((id) => {
      const s = map.get(id);
      if (s) {
        arr.push(s);
        map.delete(id);
      }
    });
    map.forEach((s) => arr.push(s));
    return arr;
  }, [deck, session?.slideOrder]);

  useEffect(() => {
    if (!session || session.hostUid !== user.uid || !liveDisplay) return;
    const activeDeckSlide = orderedDeck.find((s) => s.id === liveDisplay.slideId);
    if (!activeDeckSlide) return;

    if (activeDeckSlide.type === 'answer_sheet') {
      const computed = computeAnswerSheetResults(
        orderedDeck,
        activeDeckSlide.answerSheetConfig?.linkedQuestionIds || [],
        answers,
        answerKeyMap
      );
      if (JSON.stringify(computed) !== JSON.stringify(liveDisplay.answerSheetResults || [])) {
        updateDoc(doc(db, 'sessions', code, 'live', 'display'), {
          answerSheetResults: computed,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    } else if (activeDeckSlide.type === 'scoreboard') {
      const computed = computeScoreboardEntries(
        participants,
        activeDeckSlide.scoreboardConfig?.topN || 5
      );
      if (JSON.stringify(computed) !== JSON.stringify(liveDisplay.scoreboardEntries || [])) {
        updateDoc(doc(db, 'sessions', code, 'live', 'display'), {
          scoreboardEntries: computed,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    }
  }, [code, session, user.uid, liveDisplay, orderedDeck, answers, answerKeyMap, participants]);

  const activeParticipants = participants.filter((p) => !p.removed);
  const joinUrl = `${window.location.origin}/?join=${code}`;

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

  const pushSlideAt = async (idx: number) => {
    if (orderedDeck.length === 0) return;
    const clamped = Math.max(0, Math.min(orderedDeck.length - 1, idx));
    const slide = orderedDeck[clamped];
    const extras: Parameters<typeof buildLiveDisplayPayload>[2] = {};
    if (slide.type === 'answer_sheet') {
      extras.answerSheetResults = computeAnswerSheetResults(
        orderedDeck,
        slide.answerSheetConfig?.linkedQuestionIds || [],
        answers,
        answerKeyMap
      );
    } else if (slide.type === 'scoreboard') {
      extras.scoreboardEntries = computeScoreboardEntries(
        participants,
        slide.scoreboardConfig?.topN || 5
      );
    }
    await pushSlideToLive(code, slide, clamped, extras);
  };

  const toggleFullscreen = async () => {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen().catch(() => {});
    } else {
      await document.exitFullscreen().catch(() => {});
    }
  };

  if (errorMsg) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white flex flex-col items-center justify-center p-6 text-center">
        <p className="text-lg font-bold mb-4">{errorMsg}</p>
        <button
          type="button"
          onClick={() => navigateTo('/')}
          className="px-4 py-2 bg-sky-600 text-white rounded-xl text-sm font-semibold"
        >
          Terug naar dashboard
        </button>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white flex items-center justify-center">
        <span className="text-sm text-slate-500 dark:text-slate-400">Hoofdscherm verbinden…</span>
      </div>
    );
  }

  if (session.hostUid !== user.uid) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white flex flex-col items-center justify-center p-6 text-center">
        <p className="text-base font-semibold mb-3">
          Dit hoofdscherm is alleen toegankelijk voor de host van deze sessie.
        </p>
        <button
          type="button"
          onClick={() => navigateTo(`/play/${code}`)}
          className="px-4 py-2 bg-sky-600 text-white rounded-xl text-sm font-semibold"
        >
          Open deelnemersweergave
        </button>
      </div>
    );
  }

  // Black Screen Mode (always pure black)
  if (session.blackScreen || session.screenMode === 'black') {
    return (
      <div className="min-h-screen bg-black text-slate-600 flex flex-col items-center justify-center p-6 relative">
        <p className="text-xs uppercase tracking-widest opacity-40">Zwart scherm actief</p>
        <button
          type="button"
          onClick={() => setSessionScreenMode(code, 'slide')}
          className="fixed bottom-6 right-6 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs font-semibold rounded-xl border border-slate-700"
        >
          Zwart scherm uitzetten
        </button>
      </div>
    );
  }

  const currentSlide = orderedDeck[session.hostSlideIndex];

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
                  <button
                    type="button"
                    onClick={() => pushSlideAt(session.hostSlideIndex || 0)}
                    className="px-5 py-3 bg-sky-600 hover:bg-sky-700 text-white text-sm font-bold rounded-xl inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <Play className="w-4 h-4" />
                    Begin presentatie
                  </button>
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
                      const isHostUser = p.uid === session.hostUid;
                      return (
                        <div
                          key={p.uid}
                          className="flex flex-col gap-2 px-3.5 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                              {p.name}
                            </div>
                            <div
                              className={`flex items-center gap-1 text-[11px] font-semibold shrink-0 ${
                                isOnline ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
                              <span>{isOnline ? 'Verbonden' : 'Verbroken'}</span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <select
                              aria-label={`Rol voor ${p.name}`}
                              disabled={isHostUser}
                              value={p.role}
                              onChange={(e) =>
                                updateParticipantByControl(code, p.uid, {
                                  role: e.target.value as ParticipantRole,
                                })
                              }
                              className="flex-1 px-2.5 py-1.5 text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-lg disabled:opacity-50"
                            >
                              <option value="meedoen">Meedoen</option>
                              <option value="antwoord">Antwoord</option>
                              <option value="bestuur">Bestuur</option>
                              <option value="hoofdscherm">Hoofdscherm</option>
                            </select>

                            {!isHostUser && (
                              <button
                                type="button"
                                onClick={() => setRemoveTarget(p)}
                                className="p-1.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 rounded-lg"
                                title="Deelnemer verwijderen"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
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

      <footer className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
          <span className="font-mono-tabular font-bold text-slate-900 dark:text-white bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg">
            Code: {code}
          </span>
          <span className="tabular-nums">
            Dia {session.hostSlideIndex + 1} / {Math.max(1, orderedDeck.length)}
          </span>
          <span className="hidden sm:inline text-slate-500 dark:text-slate-400">
            {activeParticipants.length} verbonden
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => pushSlideAt(session.hostSlideIndex - 1)}
            disabled={session.hostSlideIndex <= 0}
            className="px-3 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 disabled:opacity-40 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            Vorige
          </button>
          <button
            type="button"
            onClick={() => pushSlideAt(session.hostSlideIndex + 1)}
            disabled={session.hostSlideIndex >= orderedDeck.length - 1}
            className="px-3 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 disabled:opacity-40 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
          >
            Volgende
            <ArrowRight className="w-4 h-4" />
          </button>

          {currentSlide?.type === 'question' && currentSlide.questionConfig && (
            liveQuestion?.questionId === currentSlide.id && liveQuestion.status === 'gestart' ? (
              <button
                type="button"
                onClick={() =>
                  endLiveQuestion(
                    code,
                    liveQuestion,
                    answerKeyMap[currentSlide.id] ?? currentSlide.questionConfig!.correctIndex,
                    participants,
                    answers
                  )
                }
                className="px-3 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Square className="w-3.5 h-3.5" />
                Vraag beëindigen
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  startLiveQuestion(code, currentSlide, session.hostSlideIndex, session.settings)
                }
                className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5" />
                Vraag starten
              </button>
            )
          )}

          <button
            type="button"
            onClick={() =>
              setSessionScreenMode(code, session.screenMode === 'join' ? 'slide' : 'join')
            }
            className="px-3 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <QrCode className="w-4 h-4" />
            {session.screenMode === 'join' ? 'Toon dia' : 'Joinscherm'}
          </button>

          <button
            type="button"
            onClick={() => setSessionScreenMode(code, 'black')}
            className="px-3 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <EyeOff className="w-4 h-4" />
            Zwart scherm
          </button>

          <button
            type="button"
            onClick={() =>
              updateDoc(doc(db, 'sessions', code), {
                isJoinOpen: !session.isJoinOpen,
                updatedAt: serverTimestamp(),
              })
            }
            className="px-3 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
            title="Sessie openen of sluiten voor nieuwe deelnemers"
          >
            {session.isJoinOpen ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
            {session.isJoinOpen ? 'Open' : 'Gesloten'}
          </button>

          <button
            type="button"
            onClick={() => setShowRolesModal(true)}
            className="px-3 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
            title="Rollen van deelnemers beheren"
          >
            <Users className="w-4 h-4" />
            Rollen ({activeParticipants.length})
          </button>

          <ThemeToggleButton />

          <button
            type="button"
            onClick={() => setRefreshTick((t) => t + 1)}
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

          <button
            type="button"
            onClick={() => setShowEndConfirm(true)}
            className="px-3 py-2 bg-rose-50 dark:bg-rose-900/60 hover:bg-rose-100 dark:hover:bg-rose-800 text-rose-700 dark:text-rose-200 rounded-xl text-xs font-semibold"
          >
            Sessie sluiten
          </button>
        </div>
      </footer>

      <ConfirmModal
        open={showEndConfirm}
        title="Sessie definitief sluiten?"
        description="Alle deelnemers worden afgekoppeld en de sessie wordt beëindigd. Je keert terug naar het dashboard."
        confirmLabel="Sessie sluiten"
        onConfirm={async () => {
          setShowEndConfirm(false);
          await setSessionScreenMode(code, 'slide', { status: 'ended', isJoinOpen: false });
          navigateTo('/');
        }}
        onCancel={() => setShowEndConfirm(false)}
      />

      <ConfirmModal
        open={Boolean(removeTarget)}
        title="Deelnemer verwijderen?"
        description={`Weet je zeker dat je ${removeTarget?.name || 'deze deelnemer'} uit de sessie wilt verwijderen?`}
        confirmLabel="Verwijderen"
        onConfirm={async () => {
          if (removeTarget) {
            await updateParticipantByControl(code, removeTarget.uid, { removed: true });
          }
          setRemoveTarget(null);
        }}
        onCancel={() => setRemoveTarget(null)}
      />

      {showRolesModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg max-h-[85vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Deelnemers &amp; Rollen
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Iedereen doet standaard mee als Meedoen. Kies hier per apparaat een andere rol.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRolesModal(false)}
                className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Sluiten"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-2.5">
              {activeParticipants.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-8">
                  Nog geen deelnemers verbonden.
                </p>
              ) : (
                activeParticipants.map((p) => {
                  const ageMs = nowMs - timestampToMillis(p.lastSeen);
                  const isOnline = ageMs <= 5000;
                  const isHostUser = p.uid === session.hostUid;
                  return (
                    <div
                      key={p.uid}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                          {p.name}
                        </div>
                        <div
                          className={`flex items-center gap-1 text-[11px] font-semibold ${
                            isOnline ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                          <span>{isOnline ? 'Verbonden' : 'Verbinding verbroken'}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <select
                          aria-label={`Rol voor ${p.name}`}
                          disabled={isHostUser}
                          value={p.role}
                          onChange={(e) =>
                            updateParticipantByControl(code, p.uid, {
                              role: e.target.value as ParticipantRole,
                            })
                          }
                          className="px-2.5 py-1.5 text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-lg disabled:opacity-50"
                        >
                          <option value="meedoen">Meedoen</option>
                          <option value="antwoord">Antwoord</option>
                          <option value="bestuur">Bestuur</option>
                          <option value="hoofdscherm">Hoofdscherm</option>
                        </select>
                        {!isHostUser && (
                          <button
                            type="button"
                            onClick={() => setRemoveTarget(p)}
                            className="p-1.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 rounded-lg"
                            title="Deelnemer verwijderen"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
