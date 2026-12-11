import React, { useState } from 'react';
import { CheckCircle2, KeyRound, RefreshCw, XCircle } from 'lucide-react';
import { claimBestuurWithPin, submitAnswer } from '../services/sessionService';
import { LiveQuestionData, ParticipantData, SessionData } from '../types/liveslides';
import { ThemeToggleButton } from '../utils/theme';

interface AntwoordViewProps {
  code: string;
  participant: ParticipantData;
  session: SessionData;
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

export const AntwoordView: React.FC<AntwoordViewProps> = ({
  code,
  participant,
  session,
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
      setSubmitError('Antwoord versturen mislukt. Mogelijk is de vraag net gesloten.');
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

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white flex flex-col">
      <header className="px-4 py-3 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Antwoord-apparaat · Sessie {code}
          </div>
          <div className="text-sm font-bold text-slate-900 dark:text-white truncate">{participant.name}</div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <ThemeToggleButton />
          <button
            type="button"
            onClick={() => setShowPinModal(true)}
            className="px-2.5 py-2 text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-xl inline-flex items-center gap-1"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Bestuur-pincode</span>
          </button>
          <button
            type="button"
            onClick={onManualRefresh}
            className="p-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl text-slate-700 dark:text-slate-200"
            title="Ververs"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </header>

      <main className="flex-1 p-4 flex flex-col max-w-2xl w-full mx-auto">
        {session.status === 'waiting' ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-6">
            <h1 className="text-2xl font-extrabold mb-2">Wachten op de host…</h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Je bent verbonden als <strong>{participant.name}</strong> (rol: Antwoord).
            </p>
          </div>
        ) : !liveQuestion ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-6">
            <h1 className="text-2xl font-extrabold mb-2">Wachten op de volgende vraag…</h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Kijk op het hoofdscherm. De antwoordknoppen verschijnen vanzelf zodra de vraag start.
            </p>
          </div>
        ) : liveQuestion.status === 'beëindigd' ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-6">
            {mySelectedIndex === null ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 w-full max-w-md shadow-sm">
                <p className="text-xl font-bold mb-2">Tijd is om</p>
                <p className="text-sm text-slate-600 dark:text-slate-400">Je hebt geen antwoord ingestuurd voor deze vraag.</p>
              </div>
            ) : mySelectedIndex === liveQuestion.correctIndex ? (
              <div className="bg-emerald-600 text-white rounded-3xl p-8 w-full max-w-md shadow-xl">
                <CheckCircle2 className="w-14 h-14 mx-auto mb-3" />
                <p className="text-3xl font-extrabold mb-1">Goed antwoord!</p>
                <p className="text-sm opacity-90">Wacht op de volgende vraag…</p>
              </div>
            ) : (
              <div className="bg-rose-600 text-white rounded-3xl p-8 w-full max-w-md shadow-xl">
                <XCircle className="w-14 h-14 mx-auto mb-3" />
                <p className="text-3xl font-extrabold mb-1">Helaas, niet goed</p>
                <p className="text-sm opacity-90">
                  Het goede antwoord was optie{' '}
                  {liveQuestion.options[liveQuestion.correctIndex]?.label || ''}.
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="flex-1 flex flex-col gap-4">
            {liveQuestion.prompt && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 text-center">
                <p className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">{liveQuestion.prompt}</p>
              </div>
            )}

            {mySelectedIndex !== null && (
              <div className="bg-emerald-50 dark:bg-slate-900 border border-emerald-300 dark:border-emerald-500/40 rounded-2xl p-3.5 text-center">
                <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                  Antwoord ontvangen, wachten op de host
                </p>
                {liveQuestion.allowChangeAnswer && (
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    Je kunt nog een andere optie kiezen tot de vraag wordt beëindigd.
                  </p>
                )}
              </div>
            )}

            {submitError && (
              <div className="p-3 bg-rose-50 dark:bg-rose-900/50 border border-rose-200 dark:border-rose-700 rounded-xl text-xs text-rose-700 dark:text-rose-200 text-center">
                {submitError}
              </div>
            )}

            <div
              className={`flex-1 grid gap-3.5 ${
                liveQuestion.questionType === 'two_options' ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-2'
              }`}
            >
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
                    className={`min-h-[120px] rounded-3xl p-4 flex flex-col items-center justify-center gap-2 text-white font-extrabold shadow-lg active:scale-[0.98] transition-transform ${
                      isSelected ? 'ring-4 ring-slate-900 dark:ring-white' : ''
                    }`}
                  >
                    <span className="text-4xl">{st.shape}</span>
                    <span className="text-xl">
                      {liveQuestion.questionType === 'two_options' ? opt.text : `Optie ${opt.label}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </main>

      {showPinModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 w-full max-w-sm">
            <h3 className="text-base font-bold mb-2">Bestuur-pincode invoeren</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mb-4">
              Met de juiste pincode krijgt dit apparaat direct de Bestuur-afstandsbediening.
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
