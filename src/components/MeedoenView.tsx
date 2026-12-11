import React, { useState } from 'react';
import { CheckCircle2, KeyRound, RefreshCw, Trophy, XCircle } from 'lucide-react';
import { claimBestuurWithPin, submitAnswer } from '../services/sessionService';
import {
  LiveDisplayData,
  LiveQuestionData,
  ParticipantData,
  SessionData,
} from '../types/liveslides';
import { ThemeToggleButton } from '../utils/theme';
import { SlideCanvasRenderer } from './SlideCanvasRenderer';

interface MeedoenViewProps {
  code: string;
  participant: ParticipantData;
  session: SessionData;
  liveDisplay: LiveDisplayData | null;
  liveQuestion: LiveQuestionData | null;
  mySelectedIndex: number | null;
  onManualRefresh: () => void;
}

const OPTION_STYLES = [
  { bg: '#E21B3C', shape: '▲', label: 'A' },
  { bg: '#1368CE', shape: '◆', label: 'B' },
  { bg: '#D89E00', shape: '●', label: 'C' },
  { bg: '#26890C', shape: '■', label: 'D' },
];

export const MeedoenView: React.FC<MeedoenViewProps> = ({
  code,
  participant,
  session,
  liveDisplay,
  liveQuestion,
  mySelectedIndex,
  onManualRefresh,
}) => {
  const [submitting, setSubmitting] = useState(false);
  const [showPinModal, setShowPinModal] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleSelect = async (idx: number) => {
    if (!liveQuestion || liveQuestion.status !== 'gestart') return;
    if (mySelectedIndex !== null && !liveQuestion.allowChangeAnswer) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await submitAnswer(
        code,
        participant.uid,
        liveQuestion.questionId,
        idx,
        participant.name,
        participant.role,
        mySelectedIndex !== null
      );
    } catch {
      setSubmitError('Antwoord versturen mislukt.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleClaimPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);
    try {
      await claimBestuurWithPin(code, participant.uid, pinInput);
      setShowPinModal(false);
      setPinInput('');
    } catch {
      setPinError('Pincode klopt niet.');
    }
  };

  if (session.blackScreen || session.screenMode === 'black') {
    return (
      <div className="min-h-screen bg-black text-slate-600 flex flex-col items-center justify-center p-6 text-center">
        <p className="text-xs uppercase tracking-widest opacity-40">Zwart scherm actief</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white flex flex-col">
      <header className="px-4 py-3 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs text-slate-500 dark:text-slate-400">Meedoen · Sessie {code}</div>
          <div className="text-sm font-bold text-slate-900 dark:text-white truncate">{participant.name}</div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {session.settings.pointsEnabled && (
            <div className="px-3 py-1.5 bg-amber-50 dark:bg-slate-800 border border-amber-200 dark:border-slate-700 rounded-xl text-xs font-bold font-mono-tabular text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5" />
              {participant.score} pt
              {participant.lastRank > 0 && <span className="text-slate-600 dark:text-slate-300">· #{participant.lastRank}</span>}
            </div>
          )}
          <ThemeToggleButton />
          <button
            type="button"
            onClick={() => setShowPinModal(true)}
            className="p-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl text-slate-700 dark:text-slate-300"
            title="Bestuur-pincode"
          >
            <KeyRound className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onManualRefresh}
            className="p-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl text-slate-700 dark:text-slate-300"
            title="Ververs"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </header>

      <main className="flex-1 p-4 flex flex-col gap-4 max-w-4xl w-full mx-auto">
        {session.status === 'waiting' || session.screenMode === 'join' ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-6">
            <h1 className="text-2xl font-extrabold mb-2">Wachten op de host…</h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Je doet mee als <strong>{participant.name}</strong>. Zodra de presentatie start zie je hier live alle dia’s.
            </p>
          </div>
        ) : (
          <>
            <div className="w-full rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white shadow-lg">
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
                <div className="aspect-video flex items-center justify-center text-slate-500 text-sm">
                  Dia laden…
                </div>
              )}
            </div>

            {liveQuestion && liveQuestion.status === 'gestart' && (
              <div className="space-y-3">
                {mySelectedIndex !== null && (
                  <div className="bg-emerald-50 dark:bg-slate-900 border border-emerald-300 dark:border-emerald-500/40 rounded-xl p-3 text-center">
                    <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                      Antwoord ontvangen, wachten op de host
                    </p>
                    {liveQuestion.allowChangeAnswer && (
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        Tik op een andere knop om je antwoord aan te passen.
                      </p>
                    )}
                  </div>
                )}

                {submitError && (
                  <div className="p-3 bg-rose-50 dark:bg-rose-900/50 border border-rose-200 dark:border-rose-700 rounded-xl text-xs text-rose-700 dark:text-rose-200 text-center">
                    {submitError}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  {liveQuestion.options.map((opt, idx) => {
                    const st = OPTION_STYLES[idx] || OPTION_STYLES[0];
                    const isSelected = mySelectedIndex === idx;
                    const locked = mySelectedIndex !== null && !liveQuestion.allowChangeAnswer;
                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={submitting || locked}
                        onClick={() => handleSelect(idx)}
                        style={{
                          backgroundColor: st.bg,
                          opacity: mySelectedIndex !== null && !isSelected ? 0.45 : 1,
                        }}
                        className={`min-h-[76px] rounded-2xl p-3.5 flex items-center gap-3 text-white font-bold shadow-md active:scale-[0.98] transition-transform text-left ${
                          isSelected ? 'ring-4 ring-slate-900 dark:ring-white' : ''
                        }`}
                      >
                        <span className="w-9 h-9 rounded-xl bg-black/20 flex items-center justify-center text-lg shrink-0">
                          {st.shape}
                        </span>
                        <span className="text-sm sm:text-base line-clamp-2">
                          {liveQuestion.questionType === 'two_options'
                            ? opt.text
                            : `${opt.label}: ${opt.text}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {liveQuestion &&
              liveQuestion.status === 'beëindigd' &&
              liveDisplay?.slideId === liveQuestion.questionId && (
                <div
                  className={`rounded-2xl p-4 flex items-center justify-between gap-4 ${
                    participant.lastResult === 'correct'
                      ? 'bg-emerald-600 text-white'
                      : participant.lastResult === 'wrong'
                      ? 'bg-rose-600 text-white'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    {participant.lastResult === 'correct' ? (
                      <CheckCircle2 className="w-7 h-7 shrink-0" />
                    ) : (
                      <XCircle className="w-7 h-7 shrink-0" />
                    )}
                    <div>
                      <div className="text-base font-extrabold">
                        {participant.lastResult === 'correct'
                          ? 'Goed beantwoord!'
                          : participant.lastResult === 'wrong'
                          ? 'Helaas, niet goed'
                          : 'Geen antwoord ingestuurd'}
                      </div>
                      <div className="text-xs opacity-90">
                        {participant.lastDelta > 0
                          ? `+${participant.lastDelta} punten verdiend`
                          : 'Wacht op de volgende dia'}
                      </div>
                    </div>
                  </div>
                  {participant.lastRank > 0 && (
                    <div className="text-right font-mono-tabular">
                      <div className="text-xs opacity-80">Ranglijst</div>
                      <div className="text-xl font-extrabold">#{participant.lastRank}</div>
                    </div>
                  )}
                </div>
              )}
          </>
        )}
      </main>

      {showPinModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 w-full max-w-sm">
            <h3 className="text-base font-bold mb-2">Bestuur-pincode invoeren</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mb-4">
              Met de pincode van de host wordt dit apparaat gepromoveerd naar Bestuur.
            </p>
            <form onSubmit={handleClaimPin} className="space-y-3">
              <input
                type="password"
                inputMode="numeric"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 8))}
                placeholder="Pincode"
                required
                className="w-full px-3 py-2.5 text-sm font-mono-tabular bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl"
              />
              {pinError && <p className="text-xs text-rose-600 dark:text-rose-400">{pinError}</p>}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowPinModal(false)}
                  className="px-3.5 py-2 text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl"
                >
                  Annuleren
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-2 text-xs font-semibold bg-sky-600 text-white rounded-xl"
                >
                  Bevestigen
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
