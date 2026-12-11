import React, { useCallback, useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlignCenter,
  AlignHorizontalJustifyCenter,
  AlignHorizontalJustifyEnd,
  AlignHorizontalJustifyStart,
  AlignLeft,
  AlignRight,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BarChart3,
  Bold,
  Check,
  ChevronDown,
  Copy,
  Eye,
  FileUp,
  Grid3X3,
  HelpCircle,
  Image as ImageIcon,
  Italic,
  Layers,
  LayoutGrid,
  LayoutTemplate,
  List,
  ListOrdered,
  Palette,
  Play,
  Plus,
  Redo2,
  RefreshCw,
  RotateCw,
  Shapes,
  Sparkles,
  Strikethrough,
  Trash2,
  Trophy,
  Type,
  Underline,
  Undo2,
  Upload,
} from 'lucide-react';
import {
  appendSlidesToPresentation,
  createDefaultSlide,
  deleteSlide,
  getPresentationWithSlides,
  makeId,
  saveSlide,
  updatePresentationMeta,
  uploadSlideImage,
  uploadSlideImageWithFallback,
} from '../services/presentationService';
import { startSession } from '../services/sessionService';
import {
  PresentationData,
  SlideData,
  SlideElement,
  SlideShapeType,
  SlideType,
} from '../types/liveslides';
import { navigateTo } from '../utils/routing';
import {
  applyThemeToSlide,
  convertSlideBetweenContentAndQuestion,
  createLayoutElements,
  PRESENTATION_FONTS,
  SHAPE_OPTIONS,
  SLIDE_LAYOUTS,
  SLIDE_THEMES,
  SlideLayoutId,
  STANDARD_BACKGROUND_COLORS,
  STANDARD_ELEMENT_COLORS,
} from '../utils/slidePresets';
import { ThemeToggleButton } from '../utils/theme';
import { ConfirmModal } from './ConfirmModal';
import { PdfImportModal } from './PdfImportModal';
import { RolePreviewModal } from './RolePreviewModal';
import { SlideCanvasRenderer } from './SlideCanvasRenderer';

interface EditorProps {
  presentationId: string;
  user: User;
}

interface SnapshotState {
  presentation: PresentationData;
  slides: SlideData[];
}

export const Editor: React.FC<EditorProps> = ({ presentationId, user }) => {
  const [presentation, setPresentation] = useState<PresentationData | null>(null);
  const [slides, setSlides] = useState<SlideData[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<'Opgeslagen' | 'Opslaan…' | 'Fout bij opslaan'>('Opgeslagen');

  // Menus & Modals
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [showShapesMenu, setShowShapesMenu] = useState(false);
  const [showLayoutsMenu, setShowLayoutsMenu] = useState(false);
  const [showThemesMenu, setShowThemesMenu] = useState(false);
  const [showPdfModal, setShowPdfModal] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [showStartModal, setShowStartModal] = useState(false);
  const [pinCode, setPinCode] = useState('1234');
  const [startingSession, setStartingSession] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragSlideIdx, setDragSlideIdx] = useState<number | null>(null);
  const [deleteSlideConfirm, setDeleteSlideConfirm] = useState<number | null>(null);
  const [showGrid, setShowGrid] = useState(false);
  const [zoomPct, setZoomPct] = useState<'fit' | 50 | 75 | 100>('fit');

  const clipboardElRef = useRef<SlideElement | null>(null);
  const historyRef = useRef<SnapshotState[]>([]);
  const redoRef = useRef<SnapshotState[]>([]);
  const saveTimerRef = useRef<number | null>(null);
  const dirtySlidesRef = useRef<Set<string>>(new Set());
  const metaDirtyRef = useRef(false);

  const closeAllMenus = () => {
    setShowAddMenu(false);
    setShowShapesMenu(false);
    setShowLayoutsMenu(false);
    setShowThemesMenu(false);
  };

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const res = await getPresentationWithSlides(presentationId);
        if (!active) return;
        if (!res) {
          setErrorMsg('Presentatie niet gevonden of je hebt geen toegang.');
        } else {
          setPresentation(res.presentation);
          setSlides(res.slides);
        }
      } catch (err) {
        if (active) setErrorMsg(err instanceof Error ? err.message : 'Laden mislukt.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [presentationId]);

  const flushSave = useCallback(
    async (nextPres: PresentationData, nextSlides: SlideData[]) => {
      try {
        setSaveStatus('Opslaan…');
        if (metaDirtyRef.current) {
          metaDirtyRef.current = false;
          await updatePresentationMeta(nextPres.id, {
            title: nextPres.title,
            slideOrder: nextSlides.map((s) => s.id),
            defaultPointsEnabled: nextPres.defaultPointsEnabled,
            defaultSpeedBonus: nextPres.defaultSpeedBonus,
            defaultAllowChangeAnswer: nextPres.defaultAllowChangeAnswer,
            defaultSendQuestionToAnswerRole: nextPres.defaultSendQuestionToAnswerRole,
          });
        }
        const idsToSave = Array.from(dirtySlidesRef.current);
        dirtySlidesRef.current.clear();
        for (const sid of idsToSave) {
          const found = nextSlides.find((s) => s.id === sid);
          if (found) {
            await saveSlide(nextPres.id, found);
          }
        }
        setSaveStatus('Opgeslagen');
      } catch (err) {
        setSaveStatus('Fout bij opslaan');
        setErrorMsg(err instanceof Error ? err.message : 'Opslaan mislukt.');
      }
    },
    []
  );

  const scheduleAutosave = useCallback(
    (nextPres: PresentationData, nextSlides: SlideData[], changedSlideId?: string, metaChanged = false) => {
      if (changedSlideId) dirtySlidesRef.current.add(changedSlideId);
      if (metaChanged) metaDirtyRef.current = true;
      setSaveStatus('Opslaan…');
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        flushSave(nextPres, nextSlides);
      }, 800);
    },
    [flushSave]
  );

  const pushHistory = useCallback(() => {
    if (!presentation) return;
    historyRef.current = [
      ...historyRef.current.slice(-29),
      {
        presentation: structuredClone(presentation),
        slides: structuredClone(slides),
      },
    ];
    redoRef.current = [];
  }, [presentation, slides]);

  const handleUndo = useCallback(() => {
    if (historyRef.current.length === 0 || !presentation) return;
    const prev = historyRef.current[historyRef.current.length - 1];
    historyRef.current = historyRef.current.slice(0, -1);
    redoRef.current = [
      ...redoRef.current,
      { presentation: structuredClone(presentation), slides: structuredClone(slides) },
    ];
    setPresentation(prev.presentation);
    setSlides(prev.slides);
    prev.slides.forEach((s) => dirtySlidesRef.current.add(s.id));
    scheduleAutosave(prev.presentation, prev.slides, undefined, true);
  }, [presentation, slides, scheduleAutosave]);

  const handleRedo = useCallback(() => {
    if (redoRef.current.length === 0 || !presentation) return;
    const next = redoRef.current[redoRef.current.length - 1];
    redoRef.current = redoRef.current.slice(0, -1);
    historyRef.current = [
      ...historyRef.current,
      { presentation: structuredClone(presentation), slides: structuredClone(slides) },
    ];
    setPresentation(next.presentation);
    setSlides(next.slides);
    next.slides.forEach((s) => dirtySlidesRef.current.add(s.id));
    scheduleAutosave(next.presentation, next.slides, undefined, true);
  }, [presentation, slides, scheduleAutosave]);

  const activeSlide = slides[activeIndex] || null;
  const selectedElement =
    activeSlide?.elements.find((el) => el.id === selectedElementId) || null;

  const updateActiveSlide = useCallback(
    (updater: (s: SlideData) => SlideData, recordHistory = true) => {
      if (!presentation || !activeSlide) return;
      if (recordHistory) pushHistory();
      const updatedSlide = updater(activeSlide);
      const nextSlides = slides.map((s, idx) => (idx === activeIndex ? updatedSlide : s));
      setSlides(nextSlides);
      scheduleAutosave(presentation, nextSlides, updatedSlide.id, false);
    },
    [presentation, activeSlide, slides, activeIndex, pushHistory, scheduleAutosave]
  );

  const updateSelectedElement = useCallback(
    (patch: Partial<SlideElement>) => {
      if (!selectedElementId) return;
      updateActiveSlide((s) => ({
        ...s,
        elements: s.elements.map((el) =>
          el.id === selectedElementId ? { ...el, ...patch } : el
        ),
      }));
    },
    [selectedElementId, updateActiveSlide]
  );

  const duplicateSelectedElement = useCallback(() => {
    if (!activeSlide || !selectedElement) return;
    const maxZ = activeSlide.elements.reduce((m, e) => Math.max(m, e.zIndex || 1), 1);
    const copy: SlideElement = {
      ...structuredClone(selectedElement),
      id: makeId('el'),
      x: Math.min(900, selectedElement.x + 24),
      y: Math.min(490, selectedElement.y + 24),
      zIndex: maxZ + 1,
    };
    updateActiveSlide((s) => ({ ...s, elements: [...s.elements, copy] }));
    setSelectedElementId(copy.id);
  }, [activeSlide, selectedElement, updateActiveSlide]);

  // Keyboard shortcuts: Undo, Redo, Copy, Paste, Duplicate, Delete, Nudge
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isInput) return;

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && key === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if ((mod && key === 'y') || (mod && e.shiftKey && key === 'z')) {
        e.preventDefault();
        handleRedo();
      } else if (mod && key === 'd' && selectedElement) {
        e.preventDefault();
        duplicateSelectedElement();
      } else if (mod && key === 'c' && selectedElement) {
        clipboardElRef.current = structuredClone(selectedElement);
      } else if (mod && key === 'v' && clipboardElRef.current && activeSlide && activeSlide.type !== 'question') {
        e.preventDefault();
        const maxZ = activeSlide.elements.reduce((m, el) => Math.max(m, el.zIndex || 1), 1);
        const pasted: SlideElement = {
          ...structuredClone(clipboardElRef.current),
          id: makeId('el'),
          x: Math.min(900, clipboardElRef.current.x + 20),
          y: Math.min(490, clipboardElRef.current.y + 20),
          zIndex: maxZ + 1,
        };
        updateActiveSlide((s) => ({ ...s, elements: [...s.elements, pasted] }));
        setSelectedElementId(pasted.id);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedElement && activeSlide) {
        e.preventDefault();
        updateActiveSlide((s) => ({
          ...s,
          elements: s.elements.filter((el) => el.id !== selectedElement.id),
        }));
        setSelectedElementId(null);
      } else if (
        selectedElement &&
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        updateSelectedElement({
          x: Math.max(-200, Math.min(940, selectedElement.x + dx)),
          y: Math.max(-200, Math.min(520, selectedElement.y + dy)),
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleUndo,
    handleRedo,
    selectedElement,
    activeSlide,
    duplicateSelectedElement,
    updateActiveSlide,
    updateSelectedElement,
  ]);

  const handleElementChangeLive = useCallback(
    (elId: string, patch: Partial<SlideElement>) => {
      setSlides((prev) =>
        prev.map((s, idx) =>
          idx === activeIndex
            ? {
                ...s,
                elements: s.elements.map((el) => (el.id === elId ? { ...el, ...patch } : el)),
              }
            : s
        )
      );
    },
    [activeIndex]
  );

  const handleCommitElement = useCallback(() => {
    if (!presentation || !activeSlide) return;
    scheduleAutosave(presentation, slides, activeSlide.id, false);
  }, [presentation, activeSlide, slides, scheduleAutosave]);

  const handleAddSlide = async (type: SlideType) => {
    if (!presentation) return;
    pushHistory();
    const newSlide = createDefaultSlide(type, slides.length + 1);
    const nextSlides = [...slides, newSlide];
    const nextPres = { ...presentation, slideOrder: nextSlides.map((s) => s.id) };
    setSlides(nextSlides);
    setPresentation(nextPres);
    setActiveIndex(nextSlides.length - 1);
    setSelectedElementId(null);
    closeAllMenus();
    await saveSlide(presentation.id, newSlide);
    scheduleAutosave(nextPres, nextSlides, undefined, true);
  };

  const handleDuplicateSlide = async (idx: number) => {
    if (!presentation) return;
    pushHistory();
    const src = slides[idx];
    const copy: SlideData = {
      ...structuredClone(src),
      id: makeId('slide'),
      title: `${src.title} (kopie)`,
    };
    const nextSlides = [...slides.slice(0, idx + 1), copy, ...slides.slice(idx + 1)];
    const nextPres = { ...presentation, slideOrder: nextSlides.map((s) => s.id) };
    setSlides(nextSlides);
    setPresentation(nextPres);
    setActiveIndex(idx + 1);
    await saveSlide(presentation.id, copy);
    scheduleAutosave(nextPres, nextSlides, undefined, true);
  };

  const handleDeleteSlide = async (idx: number) => {
    if (!presentation || slides.length <= 1) return;
    pushHistory();
    const removed = slides[idx];
    const nextSlides = slides.filter((_, i) => i !== idx);
    const nextPres = { ...presentation, slideOrder: nextSlides.map((s) => s.id) };
    setSlides(nextSlides);
    setPresentation(nextPres);
    setActiveIndex(Math.max(0, Math.min(idx, nextSlides.length - 1)));
    setSelectedElementId(null);
    setDeleteSlideConfirm(null);
    await deleteSlide(presentation.id, removed.id);
    scheduleAutosave(nextPres, nextSlides, undefined, true);
  };

  const handleReorderSlide = (fromIdx: number, toIdx: number) => {
    if (!presentation || fromIdx === toIdx) return;
    pushHistory();
    const arr = [...slides];
    const [moved] = arr.splice(fromIdx, 1);
    arr.splice(toIdx, 0, moved);
    const nextPres = { ...presentation, slideOrder: arr.map((s) => s.id) };
    setSlides(arr);
    setPresentation(nextPres);
    setActiveIndex(toIdx);
    scheduleAutosave(nextPres, arr, undefined, true);
  };

  const addElement = (kind: 'text' | 'image' | 'shape', shapeType: SlideShapeType = 'rounded') => {
    if (!activeSlide) return;
    closeAllMenus();
    const maxZ = activeSlide.elements.reduce((m, e) => Math.max(m, e.zIndex || 1), 1);
    const id = makeId('el');
    let el: SlideElement;
    if (kind === 'text') {
      el = {
        id,
        kind: 'text',
        x: 120,
        y: 120,
        width: 440,
        height: 86,
        zIndex: maxZ + 1,
        text: 'Nieuw tekstblok',
        fontFamily: '"Plus Jakarta Sans", sans-serif',
        fontSize: 28,
        fontWeight: 'semibold',
        textAlign: 'left',
        color: '#0F172A',
        lineHeight: 1.25,
      };
    } else if (kind === 'shape') {
      el = {
        id,
        kind: 'shape',
        x: 200,
        y: shapeType === 'line' ? 260 : 150,
        width: shapeType === 'line' ? 420 : 220,
        height: shapeType === 'line' ? 8 : 140,
        zIndex: maxZ + 1,
        backgroundColor: '#0284C7',
        shapeType,
        borderRadius: shapeType === 'rounded' ? 16 : 0,
      };
    } else {
      el = {
        id,
        kind: 'image',
        x: 200,
        y: 110,
        width: 360,
        height: 240,
        zIndex: maxZ + 1,
        imageUrl: '',
      };
    }
    updateActiveSlide((s) => ({ ...s, elements: [...s.elements, el] }));
    setSelectedElementId(id);
  };

  const handleApplyLayout = (layoutId: SlideLayoutId) => {
    if (!activeSlide || activeSlide.type !== 'content') return;
    closeAllMenus();
    const elements = createLayoutElements(layoutId, activeSlide.backgroundColor || '#FFFFFF');
    updateActiveSlide((s) => ({ ...s, elements }));
    setSelectedElementId(null);
  };

  const handleApplyTheme = (themeIndex: number, applyToAll: boolean) => {
    if (!presentation || !activeSlide) return;
    const theme = SLIDE_THEMES[themeIndex];
    if (!theme) return;
    closeAllMenus();
    pushHistory();
    if (applyToAll) {
      const nextSlides = slides.map((s) => applyThemeToSlide(s, theme));
      setSlides(nextSlides);
      nextSlides.forEach((s) => dirtySlidesRef.current.add(s.id));
      scheduleAutosave(presentation, nextSlides, undefined, false);
    } else {
      const updated = applyThemeToSlide(activeSlide, theme);
      const nextSlides = slides.map((s, idx) => (idx === activeIndex ? updated : s));
      setSlides(nextSlides);
      scheduleAutosave(presentation, nextSlides, updated.id, false);
    }
  };

  const handleApplyBgToAll = () => {
    if (!presentation || !activeSlide) return;
    pushHistory();
    const bg = activeSlide.backgroundColor || '#FFFFFF';
    const nextSlides = slides.map((s) => ({ ...s, backgroundColor: bg }));
    setSlides(nextSlides);
    nextSlides.forEach((s) => dirtySlidesRef.current.add(s.id));
    scheduleAutosave(presentation, nextSlides, undefined, false);
  };

  const handleToggleSlideType = () => {
    if (!activeSlide) return;
    if (activeSlide.type !== 'content' && activeSlide.type !== 'question') return;
    const converted = convertSlideBetweenContentAndQuestion(activeSlide);
    updateActiveSlide(() => converted);
    setSelectedElementId(null);
  };

  const handleImageUpload = async (file: File, target: 'element' | 'slideBg' | 'questionImg') => {
    setUploading(true);
    setErrorMsg(null);
    try {
      if (target === 'element' && selectedElement) {
        const { url } = await uploadSlideImageWithFallback(user.uid, file, file.name);
        updateActiveSlide((s) => ({
          ...s,
          elements: s.elements.map((el) =>
            el.id === selectedElement.id ? { ...el, imageUrl: url } : el
          ),
        }));
      } else {
        const url = await uploadSlideImage(user.uid, file);
        if (target === 'slideBg') {
          updateActiveSlide((s) => ({ ...s, backgroundImage: url }));
        } else if (target === 'questionImg' && activeSlide?.questionConfig) {
          updateActiveSlide((s) => ({
            ...s,
            questionConfig: { ...s.questionConfig!, imageUrl: url },
          }));
        }
      }
    } catch {
      setErrorMsg(
        'Uploaden naar Firebase Storage is mislukt. Controleer of Storage is ingeschakeld in de Firebase-console, of plak een afbeeldings-URL.'
      );
    } finally {
      setUploading(false);
    }
  };

  const handleStartSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!presentation) return;
    if (!/^[0-9]{4,8}$/.test(pinCode.trim())) {
      setErrorMsg('Vul een geldige cijferpincode (4-8 cijfers) in.');
      return;
    }
    setStartingSession(true);
    try {
      await flushSave(presentation, slides);
      const code = await startSession(presentation, slides, user.uid, pinCode.trim());
      setShowStartModal(false);
      navigateTo(`/host/${code}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Sessie starten mislukt.');
    } finally {
      setStartingSession(false);
    }
  };

  const toggleTextListPrefix = (kind: 'bullet' | 'number') => {
    if (!selectedElement || selectedElement.kind !== 'text') return;
    const lines = (selectedElement.text || '').split('\n');
    const allPrefixed =
      kind === 'bullet'
        ? lines.every((l) => !l.trim() || l.trim().startsWith('• '))
        : lines.every((l) => !l.trim() || /^\d+\.\s/.test(l.trim()));

    const nextLines = lines.map((line, i) => {
      const stripped = line.replace(/^(\s*)(•\s+|\d+\.\s+|-\s+)/, '');
      if (!stripped.trim()) return line;
      if (allPrefixed) return stripped;
      return kind === 'bullet' ? `• ${stripped}` : `${i + 1}. ${stripped}`;
    });
    updateSelectedElement({ text: nextLines.join('\n') });
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
        <div className="text-sm font-medium text-slate-600 dark:text-slate-400">Editor laden…</div>
      </div>
    );
  }

  if (!presentation || !activeSlide) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-6 text-center">
        <p className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-3">
          {errorMsg || 'Presentatie kon niet worden geladen.'}
        </p>
        <button
          type="button"
          onClick={() => navigateTo('/')}
          className="px-4 py-2 bg-slate-900 dark:bg-sky-600 text-white text-sm font-semibold rounded-xl"
        >
          Terug naar dashboard
        </button>
      </div>
    );
  }

  const questionSlides = slides.filter((s) => s.type === 'question');
  const maxStageWidthClass =
    zoomPct === 50
      ? 'max-w-lg'
      : zoomPct === 75
      ? 'max-w-2xl'
      : zoomPct === 100
      ? 'max-w-5xl'
      : 'max-w-4xl';

  return (
    <div className="h-screen bg-slate-100 dark:bg-slate-950 flex flex-col overflow-hidden">
      {/* Editor Top Toolbar */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => navigateTo('/')}
            className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
            title="Terug naar presentaties"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <input
            type="text"
            value={presentation.title}
            onChange={(e) => {
              const nextPres = { ...presentation, title: e.target.value };
              setPresentation(nextPres);
              scheduleAutosave(nextPres, slides, undefined, true);
            }}
            maxLength={120}
            className="text-base font-bold text-slate-900 dark:text-slate-100 bg-transparent hover:bg-slate-50 dark:hover:bg-slate-800 focus:bg-white dark:focus:bg-slate-950 px-2.5 py-1 rounded-lg border border-transparent focus:border-slate-300 dark:focus:border-slate-700 outline-none truncate max-w-[200px]"
          />
          <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap hidden xl:inline">
            {saveStatus === 'Opgeslagen' && (
              <span className="text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                <Check className="w-3.5 h-3.5" /> Opgeslagen
              </span>
            )}
            {saveStatus === 'Opslaan…' && <span>Opslaan…</span>}
            {saveStatus === 'Fout bij opslaan' && (
              <span className="text-rose-600 dark:text-rose-400">Fout bij opslaan</span>
            )}
          </span>
        </div>

        {/* Google Slides-style Center Insertion & Styling Toolbar */}
        <div className="hidden lg:flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl relative">
          <button
            type="button"
            onClick={handleUndo}
            disabled={historyRef.current.length === 0}
            className="p-1.5 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-900 disabled:opacity-35 transition-colors"
            title="Ongedaan maken (Ctrl+Z)"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoRef.current.length === 0}
            className="p-1.5 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-900 disabled:opacity-35 transition-colors"
            title="Opnieuw (Ctrl+Y)"
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <div className="w-px h-5 bg-slate-300 dark:bg-slate-700 mx-0.5" />

          <button
            type="button"
            onClick={() => addElement('text')}
            disabled={activeSlide.type === 'question'}
            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-900 disabled:opacity-40 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Type className="w-3.5 h-3.5" />
            Tekstvak
          </button>

          <button
            type="button"
            onClick={() => addElement('image')}
            disabled={activeSlide.type === 'question'}
            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-900 disabled:opacity-40 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <ImageIcon className="w-3.5 h-3.5" />
            Afbeelding
          </button>

          {/* Shapes Dropdown */}
          <div className="relative">
            <button
              type="button"
              disabled={activeSlide.type === 'question'}
              onClick={() => {
                const next = !showShapesMenu;
                closeAllMenus();
                setShowShapesMenu(next);
              }}
              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-900 disabled:opacity-40 inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Shapes className="w-3.5 h-3.5" />
              Vormen
              <ChevronDown className="w-3 h-3 opacity-60" />
            </button>
            {showShapesMenu && (
              <div className="absolute left-0 top-10 z-40 w-48 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-1.5 space-y-0.5">
                {SHAPE_OPTIONS.map((opt) => (
                  <button
                    key={opt.type}
                    type="button"
                    onClick={() => addElement('shape', opt.type)}
                    className="w-full px-3 py-1.5 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="w-px h-5 bg-slate-300 dark:bg-slate-700 mx-0.5" />

          {/* Layouts Dropdown */}
          <div className="relative">
            <button
              type="button"
              disabled={activeSlide.type !== 'content'}
              onClick={() => {
                const next = !showLayoutsMenu;
                closeAllMenus();
                setShowLayoutsMenu(next);
              }}
              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-900 disabled:opacity-40 inline-flex items-center gap-1 whitespace-nowrap"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Indeling
              <ChevronDown className="w-3 h-3 opacity-60" />
            </button>
            {showLayoutsMenu && (
              <div className="absolute left-0 top-10 z-40 w-64 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-1.5 space-y-0.5">
                {SLIDE_LAYOUTS.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => handleApplyLayout(l.id)}
                    className="w-full px-3 py-2 text-left rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                      {l.name}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {l.description}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Themes Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                const next = !showThemesMenu;
                closeAllMenus();
                setShowThemesMenu(next);
              }}
              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-900 inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Palette className="w-3.5 h-3.5" />
              Thema
              <ChevronDown className="w-3 h-3 opacity-60" />
            </button>
            {showThemesMenu && (
              <div className="absolute right-0 top-10 z-40 w-72 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-2 space-y-1.5">
                <div className="px-2 py-1 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  Kies een thema (lettertypen &amp; kleuren)
                </div>
                {SLIDE_THEMES.map((theme, idx) => (
                  <div
                    key={theme.id}
                    className="flex items-center justify-between gap-2 p-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-sky-400 dark:hover:border-sky-500"
                  >
                    <button
                      type="button"
                      onClick={() => handleApplyTheme(idx, false)}
                      className="flex items-center gap-2.5 text-left flex-1 min-w-0"
                    >
                      <span
                        className="w-6 h-6 rounded-md border border-slate-300 dark:border-slate-600 shrink-0 flex items-center justify-center text-[10px] font-bold"
                        style={{
                          backgroundColor: theme.backgroundColor,
                          color: theme.titleColor,
                        }}
                      >
                        Aa
                      </span>
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                        {theme.name}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyTheme(idx, true)}
                      className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:underline shrink-0"
                    >
                      Alle dia’s
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowGrid((v) => !v)}
            className={`p-1.5 rounded-lg transition-colors ${
              showGrid
                ? 'bg-sky-600 text-white'
                : 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-900'
            }`}
            title="Raster weergeven/verbergen"
          >
            <Grid3X3 className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowPdfModal(true)}
            className="hidden sm:inline-flex px-2.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl items-center gap-1.5 whitespace-nowrap"
            title="PDF-pagina's toevoegen en onderdelen aanpassen"
          >
            <FileUp className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            <span className="hidden xl:inline">PDF uploaden</span>
          </button>
          <ThemeToggleButton />
          <button
            type="button"
            onClick={() => setShowPreview(true)}
            className="px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Eye className="w-4 h-4" />
            <span className="hidden sm:inline">Voorvertoning</span>
          </button>
          <button
            type="button"
            onClick={() => setShowStartModal(true)}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Play className="w-4 h-4" />
            Start sessie
          </button>
        </div>
      </header>

      {errorMsg && (
        <div className="bg-rose-50 dark:bg-rose-950/60 border-b border-rose-200 dark:border-rose-800 px-4 py-2 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="underline">
            Sluiten
          </button>
        </div>
      )}

      {/* Main 3-Column Editor Workspace */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        {/* Left Sidebar: Slide Thumbnails */}
        <aside className="w-full lg:w-64 bg-white dark:bg-slate-900 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 flex flex-col shrink-0 max-h-48 lg:max-h-none">
          <div className="p-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between relative">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-200 tabular-nums">
              Dia’s ({slides.length})
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowPdfModal(true)}
                className="sm:hidden p-1.5 text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-lg"
                title="PDF uploaden"
              >
                <FileUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = !showAddMenu;
                  closeAllMenus();
                  setShowAddMenu(next);
                }}
                className="px-2.5 py-1.5 text-xs font-semibold bg-sky-600 hover:bg-sky-700 text-white rounded-lg inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Dia
              </button>
            </div>

            {showAddMenu && (
              <div className="absolute right-3 top-12 z-30 w-56 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg p-1.5 space-y-0.5">
                <button
                  type="button"
                  onClick={() => handleAddSlide('content')}
                  className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg flex items-center gap-2"
                >
                  <LayoutTemplate className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                  Gewone dia
                </button>
                <button
                  type="button"
                  onClick={() => handleAddSlide('question')}
                  className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg flex items-center gap-2"
                >
                  <HelpCircle className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                  Vraagdia
                </button>
                <button
                  type="button"
                  onClick={() => handleAddSlide('answer_sheet')}
                  className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg flex items-center gap-2"
                >
                  <BarChart3 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  Antwoordenblad
                </button>
                <button
                  type="button"
                  onClick={() => handleAddSlide('scoreboard')}
                  className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg flex items-center gap-2"
                >
                  <Trophy className="w-4 h-4 text-amber-500" />
                  Scorebord-dia
                </button>
                <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                <button
                  type="button"
                  onClick={() => {
                    closeAllMenus();
                    setShowPdfModal(true);
                  }}
                  className="w-full px-3 py-2 text-left text-xs font-semibold text-sky-700 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/50 rounded-lg flex items-center gap-2"
                >
                  <FileUp className="w-4 h-4" />
                  Dia’s uit PDF uploaden…
                </button>
              </div>
            )}
          </div>

          <div className="flex-1 overflow-x-auto lg:overflow-y-auto p-3 flex lg:flex-col gap-3">
            {slides.map((s, idx) => (
              <div
                key={s.id}
                draggable
                onDragStart={() => setDragSlideIdx(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragSlideIdx !== null) handleReorderSlide(dragSlideIdx, idx);
                  setDragSlideIdx(null);
                }}
                onClick={() => {
                  setActiveIndex(idx);
                  setSelectedElementId(null);
                  closeAllMenus();
                }}
                className={`group shrink-0 w-40 lg:w-full rounded-xl p-2 border cursor-pointer transition-colors ${
                  idx === activeIndex
                    ? 'border-sky-500 bg-sky-50/50 dark:bg-sky-950/50 ring-1 ring-sky-500'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:border-slate-300 dark:hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="font-bold tabular-nums">
                    {idx + 1}.{' '}
                    {s.type === 'question'
                      ? 'Vraag'
                      : s.type === 'answer_sheet'
                      ? 'Resultaat'
                      : s.type === 'scoreboard'
                      ? 'Scorebord'
                      : 'Dia'}
                  </span>
                  <div className="flex items-center gap-1 opacity-80 lg:opacity-0 group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDuplicateSlide(idx);
                      }}
                      className="p-1 hover:bg-slate-200 dark:hover:bg-slate-700 rounded"
                      title="Dupliceren"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                    {slides.length > 1 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteSlideConfirm(idx);
                        }}
                        className="p-1 hover:bg-rose-100 dark:hover:bg-rose-950 text-rose-600 dark:text-rose-400 rounded"
                        title="Verwijderen"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 pointer-events-none">
                  <SlideCanvasRenderer slide={s} />
                </div>
              </div>
            ))}
          </div>
        </aside>

        {/* Center Interactive Canvas */}
        <main
          className="flex-1 overflow-auto p-4 sm:p-6 flex flex-col items-center justify-center bg-slate-100 dark:bg-slate-950"
          onClick={() => closeAllMenus()}
        >
          {activeSlide.type !== 'question' && (
            <div className="flex lg:hidden flex-wrap items-center justify-center gap-2 mb-3">
              <button
                type="button"
                onClick={() => addElement('text')}
                className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-lg text-xs font-semibold"
              >
                + Tekst
              </button>
              <button
                type="button"
                onClick={() => addElement('image')}
                className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-lg text-xs font-semibold"
              >
                + Afbeelding
              </button>
              <button
                type="button"
                onClick={() => addElement('shape', 'rounded')}
                className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-lg text-xs font-semibold"
              >
                + Vorm
              </button>
            </div>
          )}

          <div
            className={`w-full ${maxStageWidthClass} rounded-2xl overflow-hidden shadow-lg border border-slate-300 dark:border-slate-700 bg-white transition-all duration-150`}
          >
            <SlideCanvasRenderer
              slide={activeSlide}
              editable={activeSlide.type !== 'question'}
              showGrid={showGrid}
              selectedElementId={selectedElementId}
              onSelectElement={setSelectedElementId}
              onUpdateElement={handleElementChangeLive}
              onCommitElement={handleCommitElement}
            />
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-center gap-4 text-xs text-slate-500 dark:text-slate-400">
            <span>
              {activeSlide.type === 'question'
                ? 'Bewerk de vraagtekst, opties en spelinstellingen in het rechterpaneel.'
                : 'Klik om te verplaatsen of te schalen · Dubbelklik tekst om te typen · Ctrl+D dupliceert.'}
            </span>
            <div className="hidden sm:flex items-center gap-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-0.5 tabular-nums">
              {(['fit', 50, 75, 100] as const).map((z) => (
                <button
                  key={String(z)}
                  type="button"
                  onClick={() => setZoomPct(z)}
                  className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                    zoomPct === z
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {z === 'fit' ? 'Passend' : `${z}%`}
                </button>
              ))}
            </div>
          </div>
        </main>

        {/* Right Inspector Sidebar */}
        <aside className="w-full lg:w-80 bg-white dark:bg-slate-900 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 overflow-y-auto p-4 shrink-0 space-y-5">
          {selectedElement ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Element bewerken
                </h3>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={duplicateSelectedElement}
                    className="px-2 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg inline-flex items-center gap-1"
                    title="Dupliceren (Ctrl+D)"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Kopie
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      updateActiveSlide((s) => ({
                        ...s,
                        elements: s.elements.filter((el) => el.id !== selectedElement.id),
                      }));
                      setSelectedElementId(null);
                    }}
                    className="px-2 py-1 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 rounded-lg inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Verwijder
                  </button>
                </div>
              </div>

              {/* Alignment on Slide (Google Slides style) */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                  Uitlijnen op dia
                </label>
                <div className="grid grid-cols-6 gap-1">
                  <button
                    type="button"
                    onClick={() => updateSelectedElement({ x: 32 })}
                    className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex justify-center"
                    title="Links op dia"
                  >
                    <AlignHorizontalJustifyStart className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateSelectedElement({ x: Math.round((960 - selectedElement.width) / 2) })
                    }
                    className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex justify-center"
                    title="Horizontaal centreren"
                  >
                    <AlignHorizontalJustifyCenter className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateSelectedElement({ x: Math.max(0, 960 - selectedElement.width - 32) })
                    }
                    className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex justify-center"
                    title="Rechts op dia"
                  >
                    <AlignHorizontalJustifyEnd className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSelectedElement({ y: 24 })}
                    className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex justify-center"
                    title="Bovenkant dia"
                  >
                    <AlignVerticalJustifyStart className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateSelectedElement({ y: Math.round((540 - selectedElement.height) / 2) })
                    }
                    className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex justify-center"
                    title="Verticaal centreren"
                  >
                    <AlignVerticalJustifyCenter className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateSelectedElement({ y: Math.max(0, 540 - selectedElement.height - 24) })
                    }
                    className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex justify-center"
                    title="Onderkant dia"
                  >
                    <AlignVerticalJustifyEnd className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Layer Ordering */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                  Laagvolgorde
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      updateSelectedElement({ zIndex: (selectedElement.zIndex || 1) + 1 })
                    }
                    className="px-3 py-1.5 text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-lg inline-flex items-center justify-center gap-1"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                    Naar voren
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateSelectedElement({
                        zIndex: Math.max(0, (selectedElement.zIndex || 1) - 1),
                      })
                    }
                    className="px-3 py-1.5 text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-lg inline-flex items-center justify-center gap-1"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                    Naar achteren
                  </button>
                </div>
              </div>

              {/* Text Formatting Controls */}
              {selectedElement.kind === 'text' && (
                <>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                        Tekst
                      </label>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => toggleTextListPrefix('bullet')}
                          className="p-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                          title="Opsommingslijst"
                        >
                          <List className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleTextListPrefix('number')}
                          className="p-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                          title="Genummerde lijst"
                        >
                          <ListOrdered className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <textarea
                      rows={3}
                      value={selectedElement.text || ''}
                      onChange={(e) => updateSelectedElement({ text: e.target.value })}
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl"
                    />
                  </div>

                  {/* Font Family Picker */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Lettertype
                    </label>
                    <select
                      value={selectedElement.fontFamily || '"Plus Jakarta Sans", sans-serif'}
                      onChange={(e) => updateSelectedElement({ fontFamily: e.target.value })}
                      className="w-full px-3 py-2 text-xs font-medium bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl"
                    >
                      {PRESENTATION_FONTS.map((f) => (
                        <option key={f.value} value={f.value} style={{ fontFamily: f.value }}>
                          {f.label} ({f.category})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Font Size & Color */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        Grootte (px)
                      </label>
                      <div className="flex items-center border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden bg-white dark:bg-slate-950">
                        <button
                          type="button"
                          onClick={() =>
                            updateSelectedElement({
                              fontSize: Math.max(10, (selectedElement.fontSize || 24) - 2),
                            })
                          }
                          className="px-2.5 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          -
                        </button>
                        <input
                          type="number"
                          min={10}
                          max={140}
                          value={selectedElement.fontSize || 24}
                          onChange={(e) =>
                            updateSelectedElement({ fontSize: Number(e.target.value) || 24 })
                          }
                          className="w-full text-center text-xs bg-transparent text-slate-900 dark:text-slate-100 tabular-nums outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateSelectedElement({
                              fontSize: Math.min(140, (selectedElement.fontSize || 24) + 2),
                            })
                          }
                          className="px-2.5 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          +
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        Regelafstand
                      </label>
                      <select
                        value={String(selectedElement.lineHeight || 1.25)}
                        onChange={(e) =>
                          updateSelectedElement({ lineHeight: Number(e.target.value) || 1.25 })
                        }
                        className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl tabular-nums"
                      >
                        <option value="1">1.0 (Compact)</option>
                        <option value="1.15">1.15</option>
                        <option value="1.25">1.25 (Standaard)</option>
                        <option value="1.5">1.5 (Ruim)</option>
                        <option value="1.8">1.8 (Extra ruim)</option>
                      </select>
                    </div>
                  </div>

                  {/* Bold / Italic / Underline / Strike + Text Align */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedElement({
                          fontWeight: selectedElement.fontWeight === 'bold' ? 'normal' : 'bold',
                        })
                      }
                      className={`p-2 border rounded-lg ${
                        selectedElement.fontWeight === 'bold'
                          ? 'bg-slate-900 dark:bg-sky-600 text-white border-slate-900 dark:border-sky-600'
                          : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                      }`}
                      title="Vet"
                    >
                      <Bold className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedElement({
                          fontStyle: selectedElement.fontStyle === 'italic' ? 'normal' : 'italic',
                        })
                      }
                      className={`p-2 border rounded-lg ${
                        selectedElement.fontStyle === 'italic'
                          ? 'bg-slate-900 dark:bg-sky-600 text-white border-slate-900 dark:border-sky-600'
                          : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                      }`}
                      title="Cursief"
                    >
                      <Italic className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedElement({
                          textDecoration:
                            selectedElement.textDecoration === 'underline' ? 'none' : 'underline',
                        })
                      }
                      className={`p-2 border rounded-lg ${
                        selectedElement.textDecoration === 'underline'
                          ? 'bg-slate-900 dark:bg-sky-600 text-white border-slate-900 dark:border-sky-600'
                          : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                      }`}
                      title="Onderstrepen"
                    >
                      <Underline className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedElement({
                          textDecoration:
                            selectedElement.textDecoration === 'line-through'
                              ? 'none'
                              : 'line-through',
                        })
                      }
                      className={`p-2 border rounded-lg ${
                        selectedElement.textDecoration === 'line-through'
                          ? 'bg-slate-900 dark:bg-sky-600 text-white border-slate-900 dark:border-sky-600'
                          : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                      }`}
                      title="Doorhalen"
                    >
                      <Strikethrough className="w-3.5 h-3.5" />
                    </button>
                    <div className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-0.5" />
                    {(['left', 'center', 'right'] as const).map((align) => (
                      <button
                        key={align}
                        type="button"
                        onClick={() => updateSelectedElement({ textAlign: align })}
                        className={`p-2 border rounded-lg ${
                          (selectedElement.textAlign || 'left') === align
                            ? 'bg-slate-900 dark:bg-sky-600 text-white border-slate-900 dark:border-sky-600'
                            : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {align === 'left' && <AlignLeft className="w-3.5 h-3.5" />}
                        {align === 'center' && <AlignCenter className="w-3.5 h-3.5" />}
                        {align === 'right' && <AlignRight className="w-3.5 h-3.5" />}
                      </button>
                    ))}
                  </div>

                  {/* Text Color Swatches + Custom */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                        Tekstkleur
                      </label>
                      <input
                        type="color"
                        value={selectedElement.color || '#0F172A'}
                        onChange={(e) => updateSelectedElement({ color: e.target.value })}
                        className="w-8 h-6 p-0.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded cursor-pointer"
                      />
                    </div>
                    <div className="grid grid-cols-8 gap-1.5">
                      {STANDARD_ELEMENT_COLORS.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => updateSelectedElement({ color: hex })}
                          className={`w-6 h-6 rounded-md border ${
                            (selectedElement.color || '#0F172A').toUpperCase() === hex
                              ? 'ring-2 ring-sky-500 border-white'
                              : 'border-slate-300 dark:border-slate-700'
                          }`}
                          style={{ backgroundColor: hex }}
                          title={hex}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Textbox Background Fill */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                        Vak-achtergrond
                      </label>
                      <div className="flex items-center gap-1.5">
                        {selectedElement.backgroundColor &&
                          selectedElement.backgroundColor !== 'transparent' && (
                            <button
                              type="button"
                              onClick={() =>
                                updateSelectedElement({ backgroundColor: 'transparent' })
                              }
                              className="text-[11px] font-semibold text-rose-600 dark:text-rose-400"
                            >
                              Transparant
                            </button>
                          )}
                        <input
                          type="color"
                          value={
                            selectedElement.backgroundColor &&
                            selectedElement.backgroundColor !== 'transparent'
                              ? selectedElement.backgroundColor
                              : '#F8FAFC'
                          }
                          onChange={(e) =>
                            updateSelectedElement({ backgroundColor: e.target.value })
                          }
                          className="w-8 h-6 p-0.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded cursor-pointer"
                        />
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* Shape Inspector */}
              {selectedElement.kind === 'shape' && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Vormtype
                    </label>
                    <select
                      value={selectedElement.shapeType || 'rounded'}
                      onChange={(e) =>
                        updateSelectedElement({ shapeType: e.target.value as SlideShapeType })
                      }
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl"
                    >
                      {SHAPE_OPTIONS.map((opt) => (
                        <option key={opt.type} value={opt.type}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                        Vulkleur
                      </label>
                      <input
                        type="color"
                        value={selectedElement.backgroundColor || '#0284C7'}
                        onChange={(e) =>
                          updateSelectedElement({ backgroundColor: e.target.value })
                        }
                        className="w-8 h-6 p-0.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded cursor-pointer"
                      />
                    </div>
                    <div className="grid grid-cols-8 gap-1.5">
                      {STANDARD_ELEMENT_COLORS.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => updateSelectedElement({ backgroundColor: hex })}
                          className={`w-6 h-6 rounded-md border ${
                            (selectedElement.backgroundColor || '#0284C7').toUpperCase() === hex
                              ? 'ring-2 ring-sky-500 border-white'
                              : 'border-slate-300 dark:border-slate-700'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>
                </>
              )}

              {/* Image Inspector */}
              {selectedElement.kind === 'image' && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Afbeeldings-URL
                    </label>
                    <input
                      type="url"
                      value={
                        selectedElement.imageUrl?.startsWith('data:')
                          ? '(Geüploade afbeelding)'
                          : selectedElement.imageUrl || ''
                      }
                      onChange={(e) => updateSelectedElement({ imageUrl: e.target.value })}
                      placeholder="https://..."
                      className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl"
                    />
                  </div>
                  <label className="w-full px-3 py-2 text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-xl flex items-center justify-center gap-2 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    {uploading ? 'Uploaden…' : 'Bestand uploaden'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleImageUpload(f, 'element');
                      }}
                    />
                  </label>
                </div>
              )}

              {/* Shared Styling: Border, Opacity, Rotation, Shadow */}
              {(selectedElement.kind === 'text' ||
                selectedElement.kind === 'shape' ||
                selectedElement.kind === 'image') && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        Randdikte ({selectedElement.borderWidth || 0}px)
                      </label>
                      <input
                        type="range"
                        min={0}
                        max={12}
                        value={selectedElement.borderWidth || 0}
                        onChange={(e) =>
                          updateSelectedElement({ borderWidth: Number(e.target.value) })
                        }
                        className="w-full accent-sky-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        Randkleur
                      </label>
                      <input
                        type="color"
                        value={selectedElement.borderColor || '#0F172A'}
                        onChange={(e) => updateSelectedElement({ borderColor: e.target.value })}
                        className="w-full h-7 p-0.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        Doorzichtigheid ({Math.round((selectedElement.opacity ?? 1) * 100)}%)
                      </label>
                      <input
                        type="range"
                        min={15}
                        max={100}
                        value={Math.round((selectedElement.opacity ?? 1) * 100)}
                        onChange={(e) =>
                          updateSelectedElement({ opacity: Number(e.target.value) / 100 })
                        }
                        className="w-full accent-sky-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        Hoekradius ({selectedElement.borderRadius ?? 0}px)
                      </label>
                      <input
                        type="range"
                        min={0}
                        max={48}
                        value={selectedElement.borderRadius ?? 0}
                        onChange={(e) =>
                          updateSelectedElement({ borderRadius: Number(e.target.value) })
                        }
                        className="w-full accent-sky-600"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <RotateCw className="w-3.5 h-3.5 text-slate-500" />
                      <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                        Rotatie ({selectedElement.rotation || 0}°)
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          updateSelectedElement({
                            rotation: ((selectedElement.rotation || 0) - 15 + 360) % 360,
                          })
                        }
                        className="px-2 py-1 text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded"
                      >
                        -15°
                      </button>
                      <button
                        type="button"
                        onClick={() => updateSelectedElement({ rotation: 0 })}
                        className="px-2 py-1 text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded"
                      >
                        0°
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateSelectedElement({
                            rotation: ((selectedElement.rotation || 0) + 15) % 360,
                          })
                        }
                        className="px-2 py-1 text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded"
                      >
                        +15°
                      </button>
                    </div>
                  </div>

                  <label className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                    <span>Slagschaduw</span>
                    <input
                      type="checkbox"
                      checked={Boolean(selectedElement.shadow)}
                      onChange={(e) => updateSelectedElement({ shadow: e.target.checked })}
                      className="w-4 h-4 accent-sky-600"
                    />
                  </label>
                </div>
              )}

              {(selectedElement.kind === 'results_chart' ||
                selectedElement.kind === 'results_list' ||
                selectedElement.kind === 'scoreboard_table') && (
                <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800 p-3 rounded-xl">
                  Dit live resultaatblok kun je vrij verplaatsen en schalen op het canvas. Klik naast dit blok om de gekoppelde vragen of top-N in te stellen.
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                <Layers className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Dia-eigenschappen
                </h3>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Diatitel
                </label>
                <input
                  type="text"
                  value={activeSlide.title}
                  maxLength={140}
                  onChange={(e) => updateActiveSlide((s) => ({ ...s, title: e.target.value }))}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl"
                />
              </div>

              {/* Standard Background Colors (Google Slides style) */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Standaard achtergrondkleuren
                  </label>
                  <input
                    type="color"
                    value={activeSlide.backgroundColor || '#FFFFFF'}
                    onChange={(e) =>
                      updateActiveSlide((s) => ({ ...s, backgroundColor: e.target.value }))
                    }
                    className="w-8 h-6 p-0.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded cursor-pointer"
                    title="Vrije kleur kiezen"
                  />
                </div>
                <div className="grid grid-cols-8 gap-1.5 mb-2">
                  {STANDARD_BACKGROUND_COLORS.map((bg) => (
                    <button
                      key={bg.hex}
                      type="button"
                      onClick={() =>
                        updateActiveSlide((s) => ({ ...s, backgroundColor: bg.hex }))
                      }
                      className={`w-7 h-7 rounded-lg border transition-transform hover:scale-105 ${
                        (activeSlide.backgroundColor || '#FFFFFF').toUpperCase() === bg.hex
                          ? 'ring-2 ring-sky-500 border-white'
                          : 'border-slate-300 dark:border-slate-700'
                      }`}
                      style={{ backgroundColor: bg.hex }}
                      title={bg.name}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleApplyBgToAll}
                  className="w-full py-1.5 text-[11px] font-semibold text-sky-700 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/50 hover:bg-sky-100 dark:hover:bg-sky-900/50 rounded-lg transition-colors"
                >
                  Achtergrond op alle dia’s toepassen
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Achtergrondfoto
                </label>
                <div className="flex gap-2">
                  <label className="flex-1 h-9 px-2.5 text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    Uploaden
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleImageUpload(f, 'slideBg');
                      }}
                    />
                  </label>
                  {activeSlide.backgroundImage && (
                    <button
                      type="button"
                      onClick={() => updateActiveSlide((s) => ({ ...s, backgroundImage: '' }))}
                      className="px-3 text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50 rounded-xl"
                    >
                      Wis
                    </button>
                  )}
                </div>
              </div>

              {/* Quick Theme Presets & Layout Switcher for Content Slides */}
              {activeSlide.type === 'content' && (
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                      Indeling &amp; Thema
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {SLIDE_LAYOUTS.slice(0, 6).map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => handleApplyLayout(l.id)}
                        className="px-2.5 py-1.5 text-left text-[11px] font-semibold bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg truncate"
                        title={l.description}
                      >
                        {l.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Convert between Content Slide & Quiz Question (handy after PDF import!) */}
              {(activeSlide.type === 'content' || activeSlide.type === 'question') && (
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={handleToggleSlideType}
                    className="w-full px-3 py-2 text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-xl inline-flex items-center justify-center gap-2"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                    {activeSlide.type === 'content'
                      ? 'Zet om naar live vraagdia'
                      : 'Zet om naar gewone dia'}
                  </button>
                </div>
              )}

              {activeSlide.type === 'question' && activeSlide.questionConfig && (
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3.5">
                  <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    Vraaginstellingen
                  </h4>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Antwoordvariant
                    </label>
                    <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                      <button
                        type="button"
                        onClick={() =>
                          updateActiveSlide((s) => {
                            const cur = s.questionConfig!;
                            const opts = [
                              cur.options[0] || 'Antwoord A',
                              cur.options[1] || 'Antwoord B',
                              cur.options[2] || 'Antwoord C',
                              cur.options[3] || 'Antwoord D',
                            ];
                            return {
                              ...s,
                              questionConfig: { ...cur, questionType: 'abcd', options: opts },
                            };
                          })
                        }
                        className={`py-1.5 text-xs font-semibold rounded-lg ${
                          activeSlide.questionConfig.questionType === 'abcd'
                            ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        A / B / C / D
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateActiveSlide((s) => {
                            const cur = s.questionConfig!;
                            const opts = [
                              cur.options[0] || 'Optie 1',
                              cur.options[1] || 'Optie 2',
                            ];
                            return {
                              ...s,
                              questionConfig: {
                                ...cur,
                                questionType: 'two_options',
                                options: opts,
                                correctIndex: Math.min(1, cur.correctIndex),
                              },
                            };
                          })
                        }
                        className={`py-1.5 text-xs font-semibold rounded-lg ${
                          activeSlide.questionConfig.questionType === 'two_options'
                            ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        2 opties
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Vraagtekst
                    </label>
                    <textarea
                      rows={3}
                      maxLength={400}
                      value={activeSlide.questionConfig.prompt}
                      onChange={(e) =>
                        updateActiveSlide((s) => ({
                          ...s,
                          questionConfig: { ...s.questionConfig!, prompt: e.target.value },
                        }))
                      }
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Optionele afbeelding (URL of upload)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="url"
                        value={activeSlide.questionConfig.imageUrl}
                        onChange={(e) =>
                          updateActiveSlide((s) => ({
                            ...s,
                            questionConfig: { ...s.questionConfig!, imageUrl: e.target.value },
                          }))
                        }
                        placeholder="https://..."
                        className="flex-1 px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl"
                      />
                      <label className="px-2.5 py-1.5 text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-xl cursor-pointer">
                        Upload
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleImageUpload(f, 'questionImg');
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                      Antwoordopties (vink het goede antwoord aan)
                    </label>
                    {activeSlide.questionConfig.options.map((opt, idx) => {
                      const label =
                        activeSlide.questionConfig?.questionType === 'two_options'
                          ? `${idx + 1}`
                          : ['A', 'B', 'C', 'D'][idx];
                      return (
                        <div key={idx} className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="correctOpt"
                            checked={activeSlide.questionConfig?.correctIndex === idx}
                            onChange={() =>
                              updateActiveSlide((s) => ({
                                ...s,
                                questionConfig: { ...s.questionConfig!, correctIndex: idx },
                              }))
                            }
                            className="w-4 h-4 accent-emerald-600 cursor-pointer"
                            title="Markeer als goed antwoord"
                          />
                          <span className="text-xs font-bold text-slate-500 dark:text-slate-400 w-4">
                            {label}
                          </span>
                          <input
                            type="text"
                            maxLength={120}
                            value={opt}
                            onChange={(e) =>
                              updateActiveSlide((s) => {
                                const nextOpts = [...s.questionConfig!.options];
                                nextOpts[idx] = e.target.value;
                                return {
                                  ...s,
                                  questionConfig: { ...s.questionConfig!, options: nextOpts },
                                };
                              })
                            }
                            className="flex-1 px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg"
                          />
                        </div>
                      );
                    })}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Tijdslimiet (seconden, 0 = geen limiet)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={600}
                      value={activeSlide.questionConfig.timeLimitSec}
                      onChange={(e) =>
                        updateActiveSlide((s) => ({
                          ...s,
                          questionConfig: {
                            ...s.questionConfig!,
                            timeLimitSec: Math.max(0, Number(e.target.value) || 0),
                          },
                        }))
                      }
                      className="w-full px-3 py-1.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl tabular-nums"
                    />
                  </div>

                  <div className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
                    <label className="flex items-center justify-between gap-2 cursor-pointer">
                      <span>Punten toekennen</span>
                      <input
                        type="checkbox"
                        checked={activeSlide.questionConfig.pointsEnabled}
                        onChange={(e) =>
                          updateActiveSlide((s) => ({
                            ...s,
                            questionConfig: {
                              ...s.questionConfig!,
                              pointsEnabled: e.target.checked,
                            },
                          }))
                        }
                        className="w-4 h-4 accent-sky-600"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 cursor-pointer">
                      <span>Snelheidsbonus</span>
                      <input
                        type="checkbox"
                        checked={activeSlide.questionConfig.speedBonusEnabled}
                        onChange={(e) =>
                          updateActiveSlide((s) => ({
                            ...s,
                            questionConfig: {
                              ...s.questionConfig!,
                              speedBonusEnabled: e.target.checked,
                            },
                          }))
                        }
                        className="w-4 h-4 accent-sky-600"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 cursor-pointer">
                      <span>Antwoord wijzigen toegestaan</span>
                      <input
                        type="checkbox"
                        checked={activeSlide.questionConfig.allowChangeAnswer}
                        onChange={(e) =>
                          updateActiveSlide((s) => ({
                            ...s,
                            questionConfig: {
                              ...s.questionConfig!,
                              allowChangeAnswer: e.target.checked,
                            },
                          }))
                        }
                        className="w-4 h-4 accent-sky-600"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 cursor-pointer">
                      <span>Vraagtekst ook op Antwoord-rol</span>
                      <input
                        type="checkbox"
                        checked={activeSlide.questionConfig.sendQuestionToAnswerRole}
                        onChange={(e) =>
                          updateActiveSlide((s) => ({
                            ...s,
                            questionConfig: {
                              ...s.questionConfig!,
                              sendQuestionToAnswerRole: e.target.checked,
                            },
                          }))
                        }
                        className="w-4 h-4 accent-sky-600"
                      />
                    </label>
                  </div>
                </div>
              )}

              {activeSlide.type === 'answer_sheet' && (
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                  <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    Gekoppelde vragen
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Kies voor welke vraagdia’s dit antwoordenblad de live resultaten toont.
                  </p>
                  {questionSlides.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400 italic">
                      Voeg eerst een vraagdia toe aan deze presentatie.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {questionSlides.map((qs) => {
                        const checked = (activeSlide.answerSheetConfig?.linkedQuestionIds || []).includes(
                          qs.id
                        );
                        return (
                          <label
                            key={qs.id}
                            className="flex items-start gap-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer text-xs"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                const current =
                                  activeSlide.answerSheetConfig?.linkedQuestionIds || [];
                                const next = e.target.checked
                                  ? [...current, qs.id]
                                  : current.filter((id) => id !== qs.id);
                                updateActiveSlide((s) => ({
                                  ...s,
                                  answerSheetConfig: { linkedQuestionIds: next },
                                }));
                              }}
                              className="mt-0.5 w-4 h-4 accent-sky-600"
                            />
                            <span className="text-slate-800 dark:text-slate-200 font-medium line-clamp-2">
                              {qs.questionConfig?.prompt || qs.title}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {activeSlide.type === 'scoreboard' && (
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                  <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    Ranglijst weergave
                  </h4>
                  <div className="grid grid-cols-2 gap-2">
                    {([5, 10] as const).map((topN) => (
                      <button
                        key={topN}
                        type="button"
                        onClick={() =>
                          updateActiveSlide((s) => ({
                            ...s,
                            scoreboardConfig: { topN },
                          }))
                        }
                        className={`py-2 text-xs font-semibold rounded-xl border ${
                          (activeSlide.scoreboardConfig?.topN || 5) === topN
                            ? 'bg-slate-900 dark:bg-sky-600 text-white border-slate-900 dark:border-sky-600'
                            : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        Top {topN} spelers
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </aside>
      </div>

      <RolePreviewModal
        open={showPreview}
        slides={slides}
        initialIndex={activeIndex}
        onClose={() => setShowPreview(false)}
      />

      <PdfImportModal
        open={showPdfModal}
        ownerUid={user.uid}
        context="append"
        onClose={() => setShowPdfModal(false)}
        onImportComplete={async (importedSlides) => {
          if (!presentation || importedSlides.length === 0) return;
          pushHistory();
          const firstNewIndex = slides.length;
          const nextSlides = [...slides, ...importedSlides];
          const nextOrder = nextSlides.map((s) => s.id);
          const nextPres = { ...presentation, slideOrder: nextOrder };
          await appendSlidesToPresentation(presentation.id, nextOrder, importedSlides);
          setSlides(nextSlides);
          setPresentation(nextPres);
          setActiveIndex(firstNewIndex);
          setSelectedElementId(null);
          setShowPdfModal(false);
        }}
      />

      {showStartModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 w-full max-w-md shadow-xl">
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-2">
              Sessie starten
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 mb-4">
              Kies een pincode voor een eventueel tweede <strong>Bestuur</strong>-apparaat (afstandsbediening).
            </p>
            <form onSubmit={handleStartSession} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Bestuur-pincode (4-8 cijfers)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{4,8}"
                  value={pinCode}
                  onChange={(e) => setPinCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
                  required
                  className="w-full px-3.5 py-2.5 text-base font-mono-tabular tracking-widest bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl"
                />
              </div>
              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowStartModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-xl"
                >
                  Annuleren
                </button>
                <button
                  type="submit"
                  disabled={startingSession}
                  className="px-4 py-2 text-sm font-semibold text-white bg-sky-600 rounded-xl"
                >
                  {startingSession ? 'Sessie openen…' : 'Open hoofdscherm'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={deleteSlideConfirm !== null}
        title="Dia verwijderen?"
        description="Weet je zeker dat je deze dia wilt verwijderen uit de presentatie?"
        confirmLabel="Verwijderen"
        onConfirm={() => {
          if (deleteSlideConfirm !== null) handleDeleteSlide(deleteSlideConfirm);
        }}
        onCancel={() => setDeleteSlideConfirm(null)}
      />
    </div>
  );
};
