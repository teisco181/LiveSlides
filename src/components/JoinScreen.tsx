import React, { useState } from 'react';
import { signInAnonymously } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { ArrowRight, KeyRound, Monitor, Smartphone, Sliders } from 'lucide-react';
import { auth, db } from '../firebase/config';
import { joinSession } from '../services/sessionService';
import { LocalParticipantSession, ParticipantRole, SessionData } from '../types/liveslides';
import { navigateTo } from '../utils/routing';

interface JoinScreenProps {
  initialCode?: string;
  onShowHostLogin?: () => void;
}

const STORAGE_KEY = 'liveslides_last_session';

export const JoinScreen: React.FC<JoinScreenProps> = ({ initialCode = '', onShowHostLogin }) => {
  const [code, setCode] = useState(initialCode);
  const [name, setName] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return (JSON.parse(saved) as LocalParticipantSession).name || '';
    } catch {
      // ignore
    }
    return '';
  });
  const [role, setRole] = useState<ParticipantRole>('meedoen');
  const [showPinInput, setShowPinInput] = useState(false);
  const [pinCode, setPinCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanCode = code.replace(/\D/g, '').slice(0, 6);
    if (!/^[0-9]{6}$/.test(cleanCode)) {
      setError('Vul een geldige sessiecode van 6 cijfers in.');
      return;
    }
    if (!name.trim()) {
      setError('Vul je naam in.');
      return;
    }
    if (role === 'bestuur' && !pinCode.trim()) {
      setError('Vul de Bestuur-pincode in of kies Meedoen / Antwoord.');
      return;
    }

    setLoading(true);
    try {
      let currentUser = auth.currentUser;
      if (!currentUser) {
        const cred = await signInAnonymously(auth);
        currentUser = cred.user;
      }

      const sessSnap = await getDoc(doc(db, 'sessions', cleanCode));
      if (!sessSnap.exists()) {
        setError('Geen actieve sessie gevonden met deze code.');
        setLoading(false);
        return;
      }
      const sessData = sessSnap.data() as SessionData;
      if (sessData.status === 'ended') {
        setError('Deze sessie is al afgelopen.');
        setLoading(false);
        return;
      }
      if (!sessData.isJoinOpen) {
        const existingPart = await getDoc(
          doc(db, 'sessions', cleanCode, 'participants', currentUser.uid)
        ).catch(() => null);
        if (!existingPart || !existingPart.exists()) {
          setError('De host heeft deze sessie gesloten voor nieuwe deelnemers.');
          setLoading(false);
          return;
        }
      }

      await joinSession(cleanCode, currentUser.uid, name.trim(), role, pinCode.trim());

      const localPayload: LocalParticipantSession = {
        code: cleanCode,
        name: name.trim(),
        role,
        uid: currentUser.uid,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(localPayload));
      navigateTo(`/play/${cleanCode}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Deelnemen mislukt.';
      if (msg.includes('operation-not-allowed')) {
        setError(
          'Anonieme login staat nog niet aan in Firebase Console (Authentication → Sign-in method → Anonymous).'
        );
      } else if (msg.includes('Missing or insufficient permissions')) {
        setError(
          role === 'bestuur'
            ? 'De Bestuur-pincode klopt niet of deelname is gesloten.'
            : 'Toegang geweigerd. Controleer de sessiecode of vraag de host.'
        );
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-sm">
      <div className="mb-6">
        <h2 className="text-2xl font-extrabold text-slate-900 dark:text-slate-100">Meedoen aan sessie</h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Vul de 6-cijferige code van het hoofdscherm in en kies hoe je meedoet.
        </p>
      </div>

      <form onSubmit={handleJoin} className="space-y-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Sessiecode</label>
          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="000000"
            required
            className="w-full px-4 py-3 text-center text-2xl font-extrabold font-mono-tabular tracking-[0.25em] bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-2xl focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Jouw naam</label>
          <input
            type="text"
            maxLength={40}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Bijv. Lotte"
            required
            className="w-full px-4 py-3 text-base bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-2xl focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">Kies je rol</label>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setRole('meedoen');
                setShowPinInput(false);
              }}
              className={`p-3.5 rounded-2xl border text-left transition-colors ${
                role === 'meedoen'
                  ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/60 text-slate-900 dark:text-slate-100 ring-1 ring-sky-600'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Monitor className="w-5 h-5 text-sky-600 dark:text-sky-400 mb-1.5" />
              <div className="text-sm font-bold">Meedoen</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                Zie dia’s live + speel mee voor punten
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setRole('antwoord');
                setShowPinInput(false);
              }}
              className={`p-3.5 rounded-2xl border text-left transition-colors ${
                role === 'antwoord'
                  ? 'border-rose-600 bg-rose-50 dark:bg-rose-950/60 text-slate-900 dark:text-slate-100 ring-1 ring-rose-600'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Smartphone className="w-5 h-5 text-rose-600 dark:text-rose-400 mb-1.5" />
              <div className="text-sm font-bold">Antwoord</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                Alleen grote antwoordknoppen
              </div>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              const next = !showPinInput;
              setShowPinInput(next);
              setRole(next ? 'bestuur' : 'meedoen');
            }}
            className="mt-2.5 w-full px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 flex items-center justify-center gap-1.5"
          >
            <Sliders className="w-3.5 h-3.5" />
            {showPinInput ? 'Annuleer Bestuur-modus' : 'Meedoen als Bestuur (pincode vereist)'}
          </button>

          {showPinInput && (
            <div className="mt-2 p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-2xl space-y-2">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <KeyRound className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                Bestuur-pincode
              </label>
              <input
                type="password"
                inputMode="numeric"
                value={pinCode}
                onChange={(e) => setPinCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
                placeholder="Pincode van host"
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-xl"
              />
            </div>
          )}
        </div>

        {error && (
          <div className="p-3 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 rounded-xl text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full min-h-[48px] px-4 py-3 bg-sky-600 hover:bg-sky-700 text-white text-base font-bold rounded-2xl inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
        >
          <span>{loading ? 'Verbinden…' : 'Deelnemen'}</span>
          <ArrowRight className="w-5 h-5" />
        </button>
      </form>

      {onShowHostLogin && (
        <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 text-center">
          <button
            type="button"
            onClick={onShowHostLogin}
            className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 underline"
          >
            Zelf een presentatie maken of hosten? Log in als host
          </button>
        </div>
      )}
    </div>
  );
};
