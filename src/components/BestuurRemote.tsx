import React, { useEffect, useMemo, useState } from 'react';
import { collection, doc, limit, onSnapshot, query, serverTimestamp, updateDoc } from 'firebase/firestore';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Eraser,
  EyeOff,
  Grid,
  Lock,
  Play,
  QrCode,
  RefreshCw,
  Send,
  Sliders,
  Square,
  Trash2,
  Unlock,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType, timestampToMillis } from '../firebase/config';
import {
  buildLiveDisplayPayload,
  clearQuestionAnswers,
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
  LiveQuestionData,
  ParticipantData,
  ParticipantRole,
  SessionData,
  SlideData,
} from '../types/liveslides';
import { ThemeToggleButton } from '../utils/theme';
import { ConfirmModal } from './ConfirmModal';
import { SlideCanvasRenderer } from './SlideCanvasRenderer';

interface BestuurRemoteProps {
  code: string;
  myUid: string;
  session: SessionData;
  liveQuestion: LiveQuestionData | null;
  onManualRefresh: () => void;
}

export const BestuurRemote: React.FC<BestuurRemoteProps> = ({
  code,
  myUid,
  session,
  liveQuestion,
  onManualRefresh,
}) => {
  const [deck, setDeck] = useState<SlideData[]>([]);
  const [participants, setParticipants] = useState<ParticipantData[]>([]);
  const [answers, setAnswers] = useState<AnswerData[]>([]);
  const [answerKeyMap, setAnswerKeyMap] = useState<Record<string, number>>({});
  const [privateIdx, setPrivateIdx] = useState<number>(session.hostSlideIndex || 0);
  const [tab, setTab] = useState<'remote' | 'overview' | 'roles'>('remote');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmEndSession, setConfirmEndSession] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<ParticipantData | null>(null);
  const [editingNameUid, setEditingNameUid] = useState<string | null>(null);
  const [editingNameVal, setEditingNameVal] = useState('');

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    const unsubDeck = onSnapshot(
      query(collection(db, 'sessions', code, 'deck'), limit(200)),
      (snap) => {
        setDeck(snap.docs.map((d) => ({ ...(d.data() as SlideData), id: d.id })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `sessions/${code}/deck`)
    );

    const unsubPart = onSnapshot(
      query(collection(db, 'sessions', code, 'participants'), limit(300)),
      (snap) => {
        setParticipants(snap.docs.map((d) => d.data() as ParticipantData));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `sessions/${code}/participants`)
    );

    const unsubAns = onSnapshot(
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
          const d = snap.data() as { answersBySlide?: Record<string, number> };
          setAnswerKeyMap(d.answersBySlide || {});
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `sessions/${code}/secrets/answerKey`)
    );

    return () => {
      unsubDeck();
      unsubPart();
      unsubAns();
      unsubKey();
    };
  }, [code]);

  const orderedDeck = useMemo(() => {
    const order = session.slideOrder || [];
    if (order.length === 0) return [...deck].sort((a, b) => a.id.localeCompare(b.id));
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
  }, [deck, session.slideOrder]);

  const liveSlideIdx = useMemo(() => {
    const idx = orderedDeck.findIndex((s) => s.id === session.hostSlideId);
    return idx >= 0 ? idx : Math.min(session.hostSlideIndex || 0, Math.max(0, orderedDeck.length - 1));
  }, [orderedDeck, session.hostSlideId, session.hostSlideIndex]);

  const safePrivateIdx = Math.max(0, Math.min(Math.max(0, orderedDeck.length - 1), privateIdx));
  const privateSlide = orderedDeck[safePrivateIdx] || null;
  const liveSlide = orderedDeck[liveSlideIdx] || null;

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

  const handleEndQuestion = async (jumpToAnswerSheet: boolean) => {
    if (!liveQuestion) return;
    const correctIdx = answerKeyMap[liveQuestion.questionId] ?? 0;
    await endLiveQuestion(code, liveQuestion, correctIdx, participants, answers);
    if (jumpToAnswerSheet) {
      const sheetIdx = orderedDeck.findIndex(
        (s) =>
          s.type === 'answer_sheet' &&
          (s.answerSheetConfig?.linkedQuestionIds || []).includes(liveQuestion.questionId)
      );
      const fallbackIdx =
        sheetIdx >= 0
          ? sheetIdx
          : orderedDeck.findIndex((s, i) => i > liveSlideIdx && s.type === 'answer_sheet');
      if (fallbackIdx >= 0) {
        setPrivateIdx(fallbackIdx);
        await pushSlideAt(fallbackIdx);
      }
    }
  };

  const activeParticipants = participants.filter((p) => !p.removed);
  const expectedAnswerers = activeParticipants.filter(
    (p) => p.role === 'meedoen' || p.role === 'antwoord'
  ).length;
  const answeredCount = liveQuestion
    ? answers.filter((a) => a.questionId === liveQuestion.questionId).length
    : 0;

  let remainingSec: number | null = null;
  if (liveQuestion && liveQuestion.status === 'gestart' && liveQuestion.timeLimitSec > 0) {
    const startMs = timestampToMillis(liveQuestion.startedAt) || nowMs;
    remainingSec = Math.max(0, liveQuestion.timeLimitSec - Math.floor((nowMs - startMs) / 1000));
  }

  const targetQuestionSlide =
    privateSlide?.type === 'question'
      ? { slide: privateSlide, index: safePrivateIdx }
      : liveSlide?.type === 'question'
      ? { slide: liveSlide, index: liveSlideIdx }
      : null;

  const isTargetQuestionRunning =
    Boolean(targetQuestionSlide) &&
    liveQuestion?.questionId === targetQuestionSlide?.slide.id &&
    liveQuestion?.status === 'gestart';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col">
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-3 sticky top-0 z-30">
        <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-sky-700 dark:text-sky-400">
              Bestuur · Sessie {code}
            </div>
            <div className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
              Hoofdscherm toont: dia {liveSlideIdx + 1} van {Math.max(1, orderedDeck.length)}
              {session.blackScreen ? ' (Zwart scherm)' : session.screenMode === 'join' ? ' (Joinscherm)' : ''}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPrivateIdx(liveSlideIdx)}
              className="px-3 py-2 text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-xl whitespace-nowrap"
            >
              Synchroniseer met hoofdscherm
            </button>
            <ThemeToggleButton />
            <button
              type="button"
              onClick={onManualRefresh}
              className="p-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl"
              title="Ververs"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2">
        <div className="max-w-4xl mx-auto grid grid-cols-3 gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setTab('remote')}
            className={`py-2 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 ${
              tab === 'remote'
                ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            Bediening
          </button>
          <button
            type="button"
            onClick={() => setTab('overview')}
            className={`py-2 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 ${
              tab === 'overview'
                ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
            Dia-overzicht
          </button>
          <button
            type="button"
            onClick={() => setTab('roles')}
            className={`py-2 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 ${
              tab === 'roles'
                ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Rollenmenu ({activeParticipants.length})
          </button>
        </div>
      </div>

      <main className="flex-1 max-w-4xl w-full mx-auto p-4 space-y-4">
        {tab === 'remote' && (
          <>
            {liveQuestion && liveQuestion.status === 'gestart' && (
              <div className="bg-sky-600 text-white rounded-2xl p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-semibold opacity-85">Vraag is gestart</div>
                  <div className="text-lg font-extrabold tabular-nums">
                    {answeredCount} van {expectedAnswerers} hebben geantwoord
                  </div>
                </div>
                {remainingSec !== null && (
                  <div className="flex items-center gap-1.5 bg-black/20 px-3 py-1.5 rounded-xl font-mono-tabular text-base font-bold">
                    <Clock className="w-4 h-4" />
                    {remainingSec}s
                  </div>
                )}
              </div>
            )}

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
              <div className="text-xs font-bold text-slate-500 dark:text-slate-400">Hoofdscherm direct bedienen</div>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={liveSlideIdx <= 0}
                  onClick={() => {
                    const next = Math.max(0, liveSlideIdx - 1);
                    setPrivateIdx(next);
                    pushSlideAt(next);
                  }}
                  className="min-h-[48px] px-4 py-3 bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-35 text-white text-sm font-bold rounded-xl inline-flex items-center justify-center gap-2"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Vorige dia
                </button>
                <button
                  type="button"
                  disabled={liveSlideIdx >= orderedDeck.length - 1}
                  onClick={() => {
                    const next = Math.min(orderedDeck.length - 1, liveSlideIdx + 1);
                    setPrivateIdx(next);
                    pushSlideAt(next);
                  }}
                  className="min-h-[48px] px-4 py-3 bg-sky-600 hover:bg-sky-700 disabled:opacity-35 text-white text-sm font-bold rounded-xl inline-flex items-center justify-center gap-2"
                >
                  Volgende dia
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => pushSlideAt(liveSlideIdx)}
                  className="min-h-[44px] px-3 py-2 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-bold rounded-xl inline-flex items-center justify-center gap-1.5"
                >
                  <Play className="w-4 h-4" />
                  Begin presentatie
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setSessionScreenMode(code, session.screenMode === 'join' ? 'slide' : 'join')
                  }
                  className={`min-h-[44px] px-3 py-2 border text-xs font-bold rounded-xl inline-flex items-center justify-center gap-1.5 ${
                    session.screenMode === 'join'
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <QrCode className="w-4 h-4" />
                  Joinscherm tonen
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setSessionScreenMode(code, session.blackScreen ? 'slide' : 'black')
                  }
                  className={`min-h-[44px] px-3 py-2 border text-xs font-bold rounded-xl inline-flex items-center justify-center gap-1.5 ${
                    session.blackScreen
                      ? 'bg-slate-950 text-white border-slate-700'
                      : 'bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <EyeOff className="w-4 h-4" />
                  {session.blackScreen ? 'Zwart scherm uitzetten' : 'Zwart scherm'}
                </button>
              </div>
            </div>

            {targetQuestionSlide && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    Vraagbediening · Dia {targetQuestionSlide.index + 1}
                  </span>
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Status:{' '}
                    {isTargetQuestionRunning
                      ? 'gestart'
                      : liveQuestion?.questionId === targetQuestionSlide.slide.id
                      ? liveQuestion.status
                      : 'wachtend'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {!isTargetQuestionRunning ? (
                    <button
                      type="button"
                      onClick={() => {
                        setPrivateIdx(targetQuestionSlide.index);
                        startLiveQuestion(
                          code,
                          targetQuestionSlide.slide,
                          targetQuestionSlide.index,
                          session.settings
                        );
                      }}
                      className="min-h-[46px] px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold rounded-xl inline-flex items-center justify-center gap-2"
                    >
                      <Play className="w-4 h-4" />
                      Vraag starten
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => handleEndQuestion(false)}
                        className="min-h-[46px] px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold rounded-xl inline-flex items-center justify-center gap-2"
                      >
                        <Square className="w-4 h-4" />
                        Vraag beëindigen
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEndQuestion(true)}
                        className="min-h-[46px] px-4 py-2.5 bg-sky-600 hover:bg-sky-700 text-white text-sm font-bold rounded-xl inline-flex items-center justify-center gap-2"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Beëindigen + naar antwoordenblad
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="min-h-[44px] px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/60 hover:text-rose-700 dark:hover:text-rose-400 text-slate-700 dark:text-slate-200 text-xs font-bold rounded-xl inline-flex items-center justify-center gap-2"
                  >
                    <Eraser className="w-4 h-4" />
                    Antwoorden wissen
                  </button>
                </div>
              </div>
            )}

            {privateSlide && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block">
                      Privé-positie (dia {safePrivateIdx + 1} van {orderedDeck.length})
                    </span>
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100">{privateSlide.title}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={safePrivateIdx <= 0}
                      onClick={() => setPrivateIdx((i) => Math.max(0, i - 1))}
                      className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 disabled:opacity-40"
                      title="Privé vorige"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={safePrivateIdx >= orderedDeck.length - 1}
                      onClick={() => setPrivateIdx((i) => Math.min(orderedDeck.length - 1, i + 1))}
                      className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 disabled:opacity-40"
                      title="Privé volgende"
                    >
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => pushSlideAt(safePrivateIdx)}
                      className="px-3.5 py-2 bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Doorsturen naar hoofdscherm
                    </button>
                  </div>
                </div>

                <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700">
                  <SlideCanvasRenderer
                    slide={privateSlide}
                    revealCorrectIndex={
                      privateSlide.type === 'question'
                        ? answerKeyMap[privateSlide.id] ?? privateSlide.questionConfig?.correctIndex ?? null
                        : null
                    }
                    answerSheetResults={
                      privateSlide.type === 'answer_sheet'
                        ? computeAnswerSheetResults(
                            orderedDeck,
                            privateSlide.answerSheetConfig?.linkedQuestionIds || [],
                            answers,
                            answerKeyMap
                          )
                        : undefined
                    }
                    scoreboardEntries={
                      privateSlide.type === 'scoreboard'
                        ? computeScoreboardEntries(
                            participants,
                            privateSlide.scoreboardConfig?.topN || 5
                          )
                        : undefined
                    }
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setConfirmEndSession(true)}
                className="px-4 py-2 text-xs font-semibold text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/60 rounded-xl"
              >
                Sessie definitief sluiten
              </button>
            </div>
          </>
        )}

        {tab === 'overview' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {orderedDeck.map((s, idx) => {
              const isLive = idx === liveSlideIdx;
              const isPriv = idx === safePrivateIdx;
              return (
                <div
                  key={s.id}
                  onClick={() => setPrivateIdx(idx)}
                  className={`bg-white dark:bg-slate-900 rounded-2xl p-3 border cursor-pointer transition-colors ${
                    isLive
                      ? 'border-emerald-500 ring-1 ring-emerald-500'
                      : isPriv
                      ? 'border-sky-500 ring-1 ring-sky-500'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2 text-xs">
                    <span className="font-bold text-slate-900 dark:text-slate-100 truncate">
                      {idx + 1}. {s.title}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                      {isLive ? 'Live op hoofdscherm' : s.type}
                    </span>
                  </div>
                  <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 mb-3 pointer-events-none">
                    <SlideCanvasRenderer slide={s} />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPrivateIdx(idx);
                        setTab('remote');
                      }}
                      className="px-3 py-1.5 text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-lg"
                    >
                      Privé bekijken
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPrivateIdx(idx);
                        pushSlideAt(idx);
                      }}
                      className="px-3 py-1.5 text-xs font-semibold bg-sky-600 hover:bg-sky-700 text-white rounded-lg inline-flex items-center gap-1"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Doorsturen naar hoofdscherm
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab === 'roles' && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Deelnemers &amp; Rollenmenu</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Wijzig live de rol of naam van deelnemers. Je eigen rol en de host zijn beschermd.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  updateDoc(doc(db, 'sessions', code), {
                    isJoinOpen: !session.isJoinOpen,
                    updatedAt: serverTimestamp(),
                  })
                }
                className="px-3 py-2 text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-xl inline-flex items-center gap-1.5"
              >
                {session.isJoinOpen ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                {session.isJoinOpen ? 'Sessie sluiten voor nieuwe deelnemers' : 'Deelname heropenen'}
              </button>
            </div>

            {activeParticipants.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">Nog geen deelnemers verbonden.</p>
            ) : (
              <div className="space-y-2.5">
                {activeParticipants.map((p) => {
                  const isMe = p.uid === myUid;
                  const isHost = p.uid === session.hostUid;
                  const ageMs = nowMs - timestampToMillis(p.lastSeen);
                  const online = ageMs <= 5000;

                  return (
                    <div
                      key={p.uid}
                      className="flex flex-wrap items-center justify-between gap-3 p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                    >
                      <div className="min-w-0 flex-1">
                        {editingNameUid === p.uid ? (
                          <form
                            onSubmit={async (e) => {
                              e.preventDefault();
                              await updateParticipantByControl(code, p.uid, { name: editingNameVal });
                              setEditingNameUid(null);
                            }}
                            className="flex items-center gap-2"
                          >
                            <input
                              type="text"
                              value={editingNameVal}
                              onChange={(e) => setEditingNameVal(e.target.value)}
                              maxLength={40}
                              autoFocus
                              className="px-2.5 py-1 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                            />
                            <button
                              type="submit"
                              className="px-2.5 py-1 text-xs font-semibold bg-sky-600 text-white rounded-lg"
                            >
                              Ok
                            </button>
                          </form>
                        ) : (
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                              {p.name} {isMe ? '(jij)' : ''}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingNameUid(p.uid);
                                setEditingNameVal(p.name);
                              }}
                              className="text-[11px] text-sky-700 dark:text-sky-400 hover:underline"
                            >
                              Bewerk
                            </button>
                          </div>
                        )}
                        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                          <span className={online ? 'text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1' : 'text-rose-600 dark:text-rose-400 inline-flex items-center gap-1'}>
                            {online ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                            {online ? 'Verbonden' : 'Verbinding verbroken'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{p.score} pt</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <select
                          disabled={isMe || isHost}
                          value={p.role}
                          onChange={(e) =>
                            updateParticipantByControl(code, p.uid, {
                              role: e.target.value as ParticipantRole,
                            })
                          }
                          className="px-3 py-2 text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-xl disabled:opacity-50"
                        >
                          <option value="meedoen">Meedoen</option>
                          <option value="antwoord">Antwoord</option>
                          <option value="bestuur">Bestuur</option>
                          <option value="hoofdscherm">Hoofdscherm</option>
                        </select>

                        {!isMe && !isHost && (
                          <button
                            type="button"
                            onClick={() => setRemoveTarget(p)}
                            className="p-2 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 rounded-xl"
                            title="Deelnemer verwijderen"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>

      <ConfirmModal
        open={confirmClear}
        title="Antwoorden wissen?"
        description="Alle ingestuurde antwoorden op deze vraag worden gewist zodat deelnemers opnieuw kunnen antwoorden."
        confirmLabel="Antwoorden wissen"
        onConfirm={async () => {
          setConfirmClear(false);
          if (targetQuestionSlide) {
            await clearQuestionAnswers(code, targetQuestionSlide.slide.id);
          }
        }}
        onCancel={() => setConfirmClear(false)}
      />

      <ConfirmModal
        open={confirmEndSession}
        title="Sessie sluiten?"
        description="Weet je zeker dat je de hele sessie voor iedereen wilt beëindigen?"
        confirmLabel="Sessie sluiten"
        onConfirm={async () => {
          setConfirmEndSession(false);
          await setSessionScreenMode(code, 'slide', { status: 'ended', isJoinOpen: false });
        }}
        onCancel={() => setConfirmEndSession(false)}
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
    </div>
  );
};
