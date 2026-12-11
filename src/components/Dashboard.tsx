import React, { useEffect, useState } from 'react';
import { User, signOut } from 'firebase/auth';
import {
  BookOpen,
  Copy,
  Edit3,
  FileUp,
  HelpCircle,
  KeyRound,
  LogOut,
  Play,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { auth } from '../firebase/config';
import {
  createPresentation,
  createPresentationWithSlides,
  deletePresentation,
  duplicatePresentation,
  getPresentationWithSlides,
  listUserPresentations,
  updatePresentationMeta,
} from '../services/presentationService';
import { startSession } from '../services/sessionService';
import { PresentationData, SlideData } from '../types/liveslides';
import { navigateTo } from '../utils/routing';
import { SLIDE_THEMES } from '../utils/slidePresets';
import { ThemeToggleButton } from '../utils/theme';
import { ConfirmModal } from './ConfirmModal';
import { PdfImportModal } from './PdfImportModal';

interface DashboardProps {
  user: User;
  onJoinMode: () => void;
}

export const Dashboard: React.FC<DashboardProps> = ({ user, onJoinMode }) => {
  const [presentations, setPresentations] = useState<PresentationData[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [selectedThemeId, setSelectedThemeId] = useState(SLIDE_THEMES[0].id);
  const [showNewModal, setShowNewModal] = useState(false);
  const [renameTarget, setRenameTarget] = useState<PresentationData | null>(null);
  const [renameText, setRenameText] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<PresentationData | null>(null);
  const [startTarget, setStartTarget] = useState<PresentationData | null>(null);
  const [pinCode, setPinCode] = useState('1234');
  const [startingSession, setStartingSession] = useState(false);
  const [showFirebaseGuide, setShowFirebaseGuide] = useState(false);
  const [showPdfModal, setShowPdfModal] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await listUserPresentations(user.uid);
      list.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
      setPresentations(list);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Kan presentaties niet laden.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [user.uid]);

  const handleCreate = async (withSample: boolean) => {
    setCreating(true);
    setErrorMsg(null);
    try {
      const title =
        newTitle.trim() ||
        (withSample ? 'Voorbeeldles: Nederland & Waterbeheer' : 'Nieuwe presentatie');
      const chosenTheme = withSample
        ? undefined
        : SLIDE_THEMES.find((t) => t.id === selectedThemeId);
      const id = await createPresentation(
        user.uid,
        user.displayName || user.email || 'Host',
        title,
        withSample,
        chosenTheme
      );
      setShowNewModal(false);
      setNewTitle('');
      navigateTo(`/editor/${id}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Aanmaken mislukt.');
    } finally {
      setCreating(false);
    }
  };

  const handleDuplicate = async (pres: PresentationData) => {
    try {
      await duplicatePresentation(pres.id, user.uid, user.displayName || user.email || 'Host');
      await load();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Dupliceren mislukt.');
    }
  };

  const handleRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameTarget || !renameText.trim()) return;
    try {
      await updatePresentationMeta(renameTarget.id, { title: renameText.trim() });
      setRenameTarget(null);
      await load();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Hernoemen mislukt.');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deletePresentation(deleteTarget.id);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Verwijderen mislukt.');
    }
  };

  const handleStartSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!startTarget) return;
    if (!/^[0-9]{4,8}$/.test(pinCode.trim())) {
      setErrorMsg('Kies een cijferpincode van 4 tot 8 cijfers voor de Bestuur-rol.');
      return;
    }
    setStartingSession(true);
    setErrorMsg(null);
    try {
      const loaded = await getPresentationWithSlides(startTarget.id);
      if (!loaded || loaded.slides.length === 0) {
        setErrorMsg('Deze presentatie bevat nog geen dia’s.');
        setStartingSession(false);
        return;
      }
      const code = await startSession(loaded.presentation, loaded.slides, user.uid, pinCode.trim());
      setStartTarget(null);
      navigateTo(`/host/${code}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Sessie starten mislukt.');
    } finally {
      setStartingSession(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col">
      {/* Clean 3-zone top bar */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 py-3.5">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => navigateTo('/')}
            className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
          >
            LiveSlides
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-400">
            <button
              type="button"
              onClick={() => setShowFirebaseGuide(false)}
              className="text-slate-900 dark:text-slate-100 font-semibold whitespace-nowrap shrink-0"
            >
              Mijn presentaties
            </button>
            <button
              type="button"
              onClick={onJoinMode}
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Meedoen met code
            </button>
            <button
              type="button"
              onClick={() => setShowFirebaseGuide(true)}
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Firebase-instellingen
            </button>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400 truncate max-w-[160px]">
              {user.displayName || user.email}
            </span>
            <ThemeToggleButton />
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Uitloggen
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-8">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight">
              Presentaties
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Bouw lessen met interactieve vragen en start direct een live sessie voor deelnemers.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setShowFirebaseGuide(true)}
              className="md:hidden px-3.5 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl inline-flex items-center gap-2"
            >
              <HelpCircle className="w-4 h-4" />
              Firebase-gids
            </button>
            <button
              type="button"
              onClick={() => setShowPdfModal(true)}
              className="px-4 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <FileUp className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              PDF uploaden
            </button>
            <button
              type="button"
              onClick={() => handleCreate(true)}
              disabled={creating}
              className="px-4 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              Voorbeeldles aanmaken
            </button>
            <button
              type="button"
              onClick={() => {
                setNewTitle('');
                setShowNewModal(true);
              }}
              className="px-4 py-2.5 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Nieuwe presentatie
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="mb-6 p-4 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 rounded-2xl text-sm text-rose-700 dark:text-rose-300 flex items-center justify-between gap-4">
            <span>{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg(null)} className="text-rose-500 hover:text-rose-700 dark:hover:text-rose-200">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-44 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 animate-pulse" />
            ))}
          </div>
        ) : presentations.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center max-w-xl mx-auto mt-6">
            <BookOpen className="w-10 h-10 text-sky-600 dark:text-sky-400 mx-auto mb-3" />
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 mb-2">Nog geen presentaties</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mb-6">
              Begin met een lege presentatie of maak direct een complete voorbeeldles met quizvragen, antwoordenblad en scorebord.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => handleCreate(true)}
                disabled={creating}
                className="px-4 py-2.5 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl inline-flex items-center gap-2"
              >
                <Sparkles className="w-4 h-4" />
                Start met voorbeeldles
              </button>
              <button
                type="button"
                onClick={() => setShowPdfModal(true)}
                className="px-4 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl inline-flex items-center gap-2"
              >
                <FileUp className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                PDF uploaden
              </button>
              <button
                type="button"
                onClick={() => setShowNewModal(true)}
                className="px-4 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl inline-flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                Lege presentatie
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {presentations.map((pres) => (
              <div
                key={pres.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-5 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
              >
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 line-clamp-2">{pres.title}</h3>
                  <div className="mt-1.5 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>{(pres.slideOrder || []).length} dia’s</span>
                    <span aria-hidden="true">·</span>
                    <span>{pres.defaultPointsEnabled ? 'Punten aan' : 'Rustige lesmodus'}</span>
                  </div>
                </div>

                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setStartTarget(pres);
                        setPinCode('1234');
                      }}
                      className="flex-1 min-h-[40px] px-3 py-2 bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                    >
                      <Play className="w-4 h-4" />
                      Start sessie
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateTo(`/editor/${pres.id}`)}
                      className="min-h-[40px] px-3.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <Edit3 className="w-4 h-4" />
                      Bewerken
                    </button>
                  </div>

                  <div className="flex items-center justify-end gap-1 pt-1 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    <button
                      type="button"
                      onClick={() => {
                        setRenameTarget(pres);
                        setRenameText(pres.title);
                      }}
                      className="px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
                    >
                      Hernoemen
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicate(pres)}
                      className="px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 inline-flex items-center gap-1 transition-colors"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Dupliceer
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(pres)}
                      className="px-2.5 py-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/60 hover:text-rose-700 dark:hover:text-rose-400 inline-flex items-center gap-1 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Verwijder
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* New Presentation Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 w-full max-w-md shadow-xl">
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-4">Nieuwe presentatie maken</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleCreate(false);
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Titel</label>
                <input
                  type="text"
                  autoFocus
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Bijv. Geschiedenis Hoofdstuk 3"
                  maxLength={120}
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Startthema (achtergrond &amp; lettertype)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {SLIDE_THEMES.map((theme) => (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => setSelectedThemeId(theme.id)}
                      className={`p-2 rounded-xl border text-left transition-colors ${
                        selectedThemeId === theme.id
                          ? 'border-sky-500 ring-1 ring-sky-500 bg-sky-50/40 dark:bg-sky-950/30'
                          : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                      }`}
                    >
                      <div
                        className="h-8 rounded-lg border border-slate-200/70 dark:border-slate-700/70 mb-1.5 flex items-center justify-center text-xs font-bold"
                        style={{
                          backgroundColor: theme.backgroundColor,
                          color: theme.titleColor,
                          fontFamily: theme.titleFont,
                        }}
                      >
                        Aa
                      </div>
                      <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 truncate">
                        {theme.name}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700"
                >
                  Annuleren
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-2 text-sm font-semibold text-white bg-sky-600 rounded-xl hover:bg-sky-700"
                >
                  {creating ? 'Bezig…' : 'Aanmaken'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Rename Modal */}
      {renameTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 w-full max-w-md shadow-xl">
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-4">Presentatie hernoemen</h3>
            <form onSubmit={handleRename} className="space-y-4">
              <input
                type="text"
                autoFocus
                value={renameText}
                onChange={(e) => setRenameText(e.target.value)}
                maxLength={120}
                required
                className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setRenameTarget(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-xl"
                >
                  Annuleren
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold text-white bg-sky-600 rounded-xl"
                >
                  Opslaan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Start Session Modal with Bestuur PIN */}
      {startTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 w-full max-w-md shadow-xl">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">Sessie starten</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[260px]">{startTarget.title}</p>
              </div>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 mb-4">
              Stel een pincode in voor de rol <strong>Bestuur</strong>. Alleen iemand met deze pincode (of wie jij promoveert) kan de presentatie vanaf een tweede apparaat bedienen.
            </p>
            <form onSubmit={handleStartSession} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Bestuur-pincode (4 tot 8 cijfers)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{4,8}"
                  value={pinCode}
                  onChange={(e) => setPinCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
                  required
                  className="w-full px-3.5 py-2.5 text-base font-mono-tabular tracking-widest bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStartTarget(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-xl"
                >
                  Annuleren
                </button>
                <button
                  type="submit"
                  disabled={startingSession}
                  className="px-4 py-2 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl inline-flex items-center gap-2"
                >
                  <Play className="w-4 h-4" />
                  {startingSession ? 'Sessie openen…' : 'Open hoofdscherm'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Presentatie verwijderen?"
        description={`Weet je zeker dat je "${deleteTarget?.title || ''}" en alle bijbehorende dia’s wilt verwijderen? Dit kan niet ongedaan worden gemaakt.`}
        confirmLabel="Verwijderen"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      {showFirebaseGuide && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 w-full max-w-2xl max-h-[85vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">Firebase-instellingen &amp; Beveiliging</h3>
              <button
                type="button"
                onClick={() => setShowFirebaseGuide(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <ol className="list-decimal pl-5 space-y-3 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              <li>
                <strong>Authentication → Sign-in method</strong>: Schakel in je Firebase-console de providers <strong>Anonymous</strong> (verplicht voor deelnemers), <strong>Google</strong> en optioneel <strong>Email/Password</strong> in.
              </li>
              <li>
                <strong>Firestore Security Rules</strong>: Het bestand <code className="bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">firestore.rules</code> in de projectmap is al gekoppeld en uitgerold. Controleer in de Firebase-console onder <em>Firestore Database → Rules</em> of de regels overeenkomen.
              </li>
              <li>
                <strong>Firebase Storage</strong>: Schakel <em>Storage</em> in via de Firebase-console als je afbeeldingen vanaf je computer wilt uploaden in de editor. Afbeeldingen via URL werken altijd direct.
              </li>
              <li>
                <strong>Eigen sleutels gebruiken</strong>: De actieve projectconfiguratie staat in <code className="bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">firebase-applet-config.json</code>.
              </li>
            </ol>
          </div>
        </div>
      )}

      <PdfImportModal
        open={showPdfModal}
        ownerUid={user.uid}
        context="create"
        onClose={() => setShowPdfModal(false)}
        onImportComplete={async (importedSlides: SlideData[], title: string) => {
          const id = await createPresentationWithSlides(
            user.uid,
            user.displayName || user.email || 'Host',
            title,
            importedSlides
          );
          setShowPdfModal(false);
          navigateTo(`/editor/${id}`);
        }}
      />
    </div>
  );
};
