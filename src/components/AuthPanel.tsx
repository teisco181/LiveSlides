import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { LogIn, Mail, ShieldCheck } from 'lucide-react';
import { auth, googleProvider } from '../firebase/config';

interface AuthPanelProps {
  onSuccess?: () => void;
}

export const AuthPanel: React.FC<AuthPanelProps> = ({ onSuccess }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogle = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      onSuccess?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Inloggen met Google is mislukt.');
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || password.length < 6) {
      setError('Vul een geldig e-mailadres en wachtwoord (minimaal 6 tekens) in.');
      return;
    }
    setLoading(true);
    try {
      if (mode === 'register') {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (name.trim()) {
          await updateProfile(cred.user, { displayName: name.trim().slice(0, 80) });
        }
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
      onSuccess?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Inloggen mislukt.';
      if (msg.includes('operation-not-allowed')) {
        setError('E-mail/wachtwoord-login staat nog niet aan in Firebase Console (Authentication → Sign-in method).');
      } else if (msg.includes('invalid-credential') || msg.includes('wrong-password')) {
        setError('E-mailadres of wachtwoord klopt niet.');
      } else if (msg.includes('email-already-in-use')) {
        setError('Er bestaat al een account met dit e-mailadres.');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xs">
      <div className="mb-6">
        <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          {mode === 'login' ? 'Inloggen als host' : 'Host-account aanmaken'}
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Maak presentaties, beheer vragen en start live sessies voor je klas of groep.
        </p>
      </div>

      <button
        type="button"
        disabled={loading}
        onClick={handleGoogle}
        className="w-full min-h-[44px] px-4 py-2.5 bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-sm font-semibold rounded-xl flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60"
      >
        <ShieldCheck className="w-4 h-4" />
        Doorgaan met Google
      </button>

      <div className="my-5 flex items-center gap-3 text-xs text-slate-400 dark:text-slate-500">
        <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
        <span>of met e-mail</span>
        <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
      </div>

      <form onSubmit={handleEmailSubmit} className="space-y-4">
        {mode === 'register' && (
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Naam</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Bijv. Mevrouw De Vries"
              maxLength={80}
              className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>
        )}
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">E-mailadres</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="naam@school.nl"
            required
            className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Wachtwoord</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Minimaal 6 tekens"
            required
            minLength={6}
            className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>

        {error && (
          <div className="p-3 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 rounded-xl text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full min-h-[44px] px-4 py-2.5 bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
        >
          {mode === 'login' ? <LogIn className="w-4 h-4" /> : <Mail className="w-4 h-4" />}
          {mode === 'login' ? 'Inloggen met e-mail' : 'Account aanmaken'}
        </button>
      </form>

      <div className="mt-5 text-center text-xs text-slate-600 dark:text-slate-400">
        {mode === 'login' ? (
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className="hover:text-slate-900 dark:hover:text-slate-100 underline"
          >
            Nog geen account? Registreer hier
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className="hover:text-slate-900 dark:hover:text-slate-100 underline"
          >
            Al een account? Log in
          </button>
        )}
      </div>
    </div>
  );
};
