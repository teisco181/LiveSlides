import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Cast, Eye, Monitor, Smartphone, Sliders, X } from 'lucide-react';
import { SlideData } from '../types/liveslides';
import { SlideCanvasRenderer } from './SlideCanvasRenderer';

interface RolePreviewModalProps {
  open: boolean;
  slides: SlideData[];
  initialIndex: number;
  onClose: () => void;
}

type PreviewRole = 'bestuur' | 'antwoord' | 'meedoen' | 'hoofdscherm';

const KAHOOT_BTNS = [
  { bg: '#E21B3C', shape: '▲', label: 'A' },
  { bg: '#1368CE', shape: '◆', label: 'B' },
  { bg: '#D89E00', shape: '●', label: 'C' },
  { bg: '#26890C', shape: '■', label: 'D' },
];

export const RolePreviewModal: React.FC<RolePreviewModalProps> = ({
  open,
  slides,
  initialIndex,
  onClose,
}) => {
  const [role, setRole] = useState<PreviewRole>('meedoen');
  const [slideIdx, setSlideIdx] = useState(initialIndex);
  const [questionActive, setQuestionActive] = useState(true);

  if (!open || slides.length === 0) return null;

  const safeIdx = Math.max(0, Math.min(slides.length - 1, slideIdx));
  const slide = slides[safeIdx];
  const isQuestion = slide.type === 'question' && slide.questionConfig;
  const isTwo = isQuestion && slide.questionConfig?.questionType === 'two_options';

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Eye className="w-5 h-5 text-sky-600 dark:text-sky-400" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Voorvertoning per rol</h2>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => setRole('bestuur')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                role === 'bestuur'
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              Bestuur
            </button>
            <button
              type="button"
              onClick={() => setRole('antwoord')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                role === 'antwoord'
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              Antwoord
            </button>
            <button
              type="button"
              onClick={() => setRole('meedoen')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                role === 'meedoen'
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              Meedoen
            </button>
            <button
              type="button"
              onClick={() => setRole('hoofdscherm')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                role === 'hoofdscherm'
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Cast className="w-3.5 h-3.5" />
              Hoofdscherm
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Sluiten"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 bg-slate-50 dark:bg-slate-950 flex flex-col items-center gap-5">
          <div className="w-full max-w-3xl flex items-center justify-between gap-4">
            <div className="text-xs text-slate-600 dark:text-slate-400">
              Dia {safeIdx + 1} van {slides.length} · <span className="font-semibold text-slate-900 dark:text-slate-100">{slide.title}</span>
            </div>
            <div className="flex items-center gap-2">
              {isQuestion && (
                <button
                  type="button"
                  onClick={() => setQuestionActive((v) => !v)}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 whitespace-nowrap"
                >
                  Vraagstatus: {questionActive ? 'Gestart' : 'Wachtend'}
                </button>
              )}
              <button
                type="button"
                disabled={safeIdx === 0}
                onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={safeIdx >= slides.length - 1}
                onClick={() => setSlideIdx((i) => Math.min(slides.length - 1, i + 1))}
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {role === 'bestuur' && (
            <div className="w-full max-w-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800 pb-3">
                <span>Privé-weergave Bestuur (ziet alle dia's + antwoorden)</span>
                <span className="font-semibold text-sky-700 dark:text-sky-400">Doorsturen naar hoofdscherm beschikbaar</span>
              </div>
              <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700">
                <SlideCanvasRenderer
                  slide={slide}
                  revealCorrectIndex={isQuestion ? slide.questionConfig!.correctIndex : null}
                />
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1">
                <div className="px-3 py-2 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs font-semibold text-center text-slate-700 dark:text-slate-200">
                  Vorige dia
                </div>
                <div className="px-3 py-2 bg-sky-600 rounded-lg text-xs font-semibold text-center text-white">
                  {isQuestion ? 'Vraag starten' : 'Doorsturen'}
                </div>
                <div className="px-3 py-2 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs font-semibold text-center text-slate-700 dark:text-slate-200">
                  Volgende dia
                </div>
              </div>
            </div>
          )}

          {role === 'antwoord' && (
            <div className="w-full max-w-sm bg-slate-100 dark:bg-slate-900 text-slate-900 dark:text-white rounded-3xl p-5 border-4 border-slate-300 dark:border-slate-800 shadow-lg min-h-[420px] flex flex-col">
              <div className="text-xs text-slate-500 dark:text-slate-400 text-center pb-3 border-b border-slate-200 dark:border-slate-800">
                Antwoord-apparaat (ziet geen dia's)
              </div>
              {!isQuestion || !questionActive ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-6">
                  <p className="text-lg font-bold mb-2">Wachten op de volgende vraag…</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Kijk naar het hoofdscherm. Zodra de host een vraag start verschijnen hier de knoppen.
                  </p>
                </div>
              ) : (
                <div className="flex-1 flex flex-col pt-4 gap-3">
                  {slide.questionConfig?.sendQuestionToAnswerRole && (
                    <p className="text-sm font-semibold text-center mb-1">
                      {slide.questionConfig.prompt}
                    </p>
                  )}
                  <div className={`flex-1 grid gap-3 ${isTwo ? 'grid-cols-1' : 'grid-cols-2'}`}>
                    {(slide.questionConfig?.options || []).map((opt, idx) => {
                      const btn = KAHOOT_BTNS[idx] || KAHOOT_BTNS[0];
                      return (
                        <div
                          key={idx}
                          className="rounded-2xl flex flex-col items-center justify-center p-4 text-white font-bold shadow-sm"
                          style={{ backgroundColor: btn.bg }}
                        >
                          <span className="text-2xl mb-1">{btn.shape}</span>
                          <span className="text-sm">{isTwo ? opt : `Optie ${btn.label}`}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {role === 'meedoen' && (
            <div className="w-full max-w-md bg-slate-100 dark:bg-slate-900 text-slate-900 dark:text-white rounded-3xl p-4 border-4 border-slate-300 dark:border-slate-800 shadow-lg flex flex-col gap-4">
              <div className="text-xs text-slate-500 dark:text-slate-400 text-center">
                Meedoen-apparaat (live dia + antwoordknoppen)
              </div>
              <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700">
                <SlideCanvasRenderer slide={slide} />
              </div>
              {isQuestion && questionActive ? (
                <div className="grid gap-2.5 grid-cols-2">
                  {(slide.questionConfig?.options || []).map((opt, idx) => {
                    const btn = KAHOOT_BTNS[idx] || KAHOOT_BTNS[0];
                    return (
                      <div
                        key={idx}
                        className="rounded-xl p-3 flex items-center gap-2.5 text-white font-bold text-sm"
                        style={{ backgroundColor: btn.bg }}
                      >
                        <span className="text-base">{btn.shape}</span>
                        <span className="truncate">{isTwo ? opt : `${btn.label}: ${opt}`}</span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-center text-xs text-slate-500 dark:text-slate-400 py-2">
                  Synchroon met het hoofdscherm · 1.240 pt · Plek #2
                </div>
              )}
            </div>
          )}

          {role === 'hoofdscherm' && (
            <div className="w-full max-w-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800 pb-3">
                <span>Hoofdscherm-weergave (beamer / tweede scherm zonder antwoordknoppen)</span>
                <span className="font-semibold text-sky-700 dark:text-sky-400">Volledig scherm beschikbaar</span>
              </div>
              <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700">
                <SlideCanvasRenderer slide={slide} />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
