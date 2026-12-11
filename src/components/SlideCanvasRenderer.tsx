import React, { useEffect, useRef, useState } from 'react';
import { Award, CheckCircle2, Trophy } from 'lucide-react';
import {
  AnswerSheetQuestionSummary,
  LiveDisplayData,
  ScoreboardEntry,
  SlideData,
  SlideElement,
} from '../types/liveslides';

const LOGICAL_WIDTH = 960;
const LOGICAL_HEIGHT = 540;

const OPTION_COLORS = [
  { bg: '#E21B3C', label: 'A', shape: '▲' },
  { bg: '#1368CE', label: 'B', shape: '◆' },
  { bg: '#D89E00', label: 'C', shape: '●' },
  { bg: '#26890C', label: 'D', shape: '■' },
];

interface SlideCanvasRendererProps {
  slide: SlideData | LiveDisplayData;
  editable?: boolean;
  showGrid?: boolean;
  selectedElementId?: string | null;
  onSelectElement?: (id: string | null) => void;
  onUpdateElement?: (id: string, patch: Partial<SlideElement>) => void;
  onCommitElement?: () => void;
  answerSheetResults?: AnswerSheetQuestionSummary[];
  scoreboardEntries?: ScoreboardEntry[];
  revealCorrectIndex?: number | null;
  className?: string;
}

export const SlideCanvasRenderer: React.FC<SlideCanvasRendererProps> = ({
  slide,
  editable = false,
  showGrid = false,
  selectedElementId = null,
  onSelectElement,
  onUpdateElement,
  onCommitElement,
  answerSheetResults,
  scoreboardEntries,
  revealCorrectIndex = null,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [snapGuides, setSnapGuides] = useState<{ vCenter: boolean; hCenter: boolean }>({
    vCenter: false,
    hCenter: false,
  });
  const dragRef = useRef<{
    mode: 'move' | 'resize';
    elementId: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      if (w > 0) setScale(w / LOGICAL_WIDTH);
    };
    update();
    const obs = new ResizeObserver(update);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!editable) return;
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d || !onUpdateElement) return;
      const dx = (e.clientX - d.startX) / scale;
      const dy = (e.clientY - d.startY) / scale;
      if (d.mode === 'move') {
        let nextX = Math.max(-200, Math.min(LOGICAL_WIDTH - 20, Math.round(d.origX + dx)));
        let nextY = Math.max(-200, Math.min(LOGICAL_HEIGHT - 12, Math.round(d.origY + dy)));
        const centerX = nextX + d.origW / 2;
        const centerY = nextY + d.origH / 2;
        const snapH = Math.abs(centerX - LOGICAL_WIDTH / 2) <= 7;
        const snapV = Math.abs(centerY - LOGICAL_HEIGHT / 2) <= 7;
        if (snapH) nextX = Math.round(LOGICAL_WIDTH / 2 - d.origW / 2);
        if (snapV) nextY = Math.round(LOGICAL_HEIGHT / 2 - d.origH / 2);
        setSnapGuides({ vCenter: snapH, hCenter: snapV });
        onUpdateElement(d.elementId, { x: nextX, y: nextY });
      } else {
        setSnapGuides({ vCenter: false, hCenter: false });
        onUpdateElement(d.elementId, {
          width: Math.max(24, Math.min(LOGICAL_WIDTH, Math.round(d.origW + dx))),
          height: Math.max(6, Math.min(LOGICAL_HEIGHT, Math.round(d.origH + dy))),
        });
      }
    };
    const onUp = () => {
      if (dragRef.current) {
        dragRef.current = null;
        setSnapGuides({ vCenter: false, hCenter: false });
        onCommitElement?.();
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [editable, scale, onUpdateElement, onCommitElement]);

  const sortedElements = [...(slide.elements || [])].sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));

  const effectiveResults: AnswerSheetQuestionSummary[] =
    answerSheetResults ||
    ('answerSheetResults' in slide && slide.answerSheetResults ? slide.answerSheetResults : []) ||
    [];

  const effectiveScoreboard: ScoreboardEntry[] =
    scoreboardEntries ||
    ('scoreboardEntries' in slide && slide.scoreboardEntries ? slide.scoreboardEntries : []) ||
    [];

  // Question slide metadata (either SlideData.questionConfig or LiveDisplayData fields)
  const qPrompt =
    'questionConfig' in slide && slide.questionConfig
      ? slide.questionConfig.prompt
      : 'questionPrompt' in slide
      ? slide.questionPrompt || ''
      : '';
  const qImage =
    'questionConfig' in slide && slide.questionConfig
      ? slide.questionConfig.imageUrl
      : 'questionImage' in slide
      ? slide.questionImage || ''
      : '';
  const qOptions =
    'questionConfig' in slide && slide.questionConfig
      ? slide.questionConfig.options
      : 'questionOptions' in slide
      ? slide.questionOptions || []
      : [];
  const qType =
    'questionConfig' in slide && slide.questionConfig
      ? slide.questionConfig.questionType
      : 'questionType' in slide
      ? slide.questionType || 'abcd'
      : 'abcd';

  const renderSpecialElement = (el: SlideElement) => {
    if (el.kind === 'results_chart') {
      const summary = effectiveResults[0];
      const options = summary?.options || ['Optie A', 'Optie B', 'Optie C', 'Optie D'];
      const counts = summary?.counts || [8, 14, 3, 5];
      const maxCount = Math.max(1, ...counts);
      const correctIdx = summary ? summary.correctIndex : -1;
      const isTwo = (summary?.questionType || 'abcd') === 'two_options';

      return (
        <div className="w-full h-full bg-white/95 border border-slate-200 rounded-2xl p-5 flex flex-col justify-between shadow-xs overflow-hidden">
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="text-sm font-bold text-slate-900 truncate">
              {summary ? summary.prompt : 'Live resultaten (voorbeeld)'}
            </span>
            <span className="text-xs font-semibold text-slate-500 tabular-nums shrink-0">
              {summary ? `${summary.totalAnswers} antwoorden` : '30 antwoorden'}
            </span>
          </div>
          <div className="flex-1 flex items-end gap-4 pt-2">
            {options.map((optText, idx) => {
              const c = counts[idx] || 0;
              const pct = Math.round((c / maxCount) * 100);
              const meta = OPTION_COLORS[idx] || OPTION_COLORS[0];
              const label = isTwo ? String(idx + 1) : meta.label;
              const isCorrect = idx === correctIdx;
              return (
                <div key={idx} className="flex-1 h-full flex flex-col items-center justify-end gap-1.5 min-w-0">
                  <div className="text-sm font-bold text-slate-800 tabular-nums">{c}</div>
                  <div className="w-full flex-1 flex items-end">
                    <div
                      className="w-full rounded-t-xl transition-all duration-300 relative flex items-start justify-center pt-1.5"
                      style={{
                        height: `${Math.max(12, pct)}%`,
                        backgroundColor: meta.bg,
                        opacity: correctIdx >= 0 && !isCorrect ? 0.45 : 1,
                      }}
                    >
                      {isCorrect && (
                        <CheckCircle2 className="w-5 h-5 text-white drop-shadow-xs" />
                      )}
                    </div>
                  </div>
                  <div className="w-full text-center">
                    <div className="text-xs font-extrabold text-slate-900">
                      {label} {isCorrect ? '✓' : ''}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate px-1">{optText}</div>
                  </div>
                </div>
              );
            })}
          </div>
          {effectiveResults.length > 1 && (
            <div className="mt-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
              + {effectiveResults.length - 1} gekoppelde vraag/vragen meegenomen
            </div>
          )}
        </div>
      );
    }

    if (el.kind === 'results_list') {
      const summary = effectiveResults[0];
      const names = summary?.correctNames || ['Sanne', 'Daan', 'Lotte', 'Bram', 'Yusuf'];
      const correctIdx = summary ? summary.correctIndex : 1;
      const correctText = summary?.options?.[correctIdx] || 'Juiste antwoord';

      return (
        <div className="w-full h-full bg-emerald-50/90 border border-emerald-200 rounded-2xl p-4 flex flex-col overflow-hidden">
          <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm mb-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Goed antwoord</span>
          </div>
          <div className="bg-white border border-emerald-200 rounded-xl px-3 py-2 text-sm font-bold text-slate-900 mb-3 truncate">
            {correctText}
          </div>
          <div className="text-xs font-semibold text-emerald-900 mb-1.5">
            Goed beantwoord ({summary ? names.length : 5})
          </div>
          <div className="flex-1 overflow-y-auto space-y-1 pr-1">
            {names.length === 0 ? (
              <p className="text-xs text-slate-500 italic">Nog geen goede antwoorden.</p>
            ) : (
              names.map((n, i) => (
                <div
                  key={`${n}_${i}`}
                  className="bg-white/90 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-800 truncate"
                >
                  {n}
                </div>
              ))
            )}
          </div>
        </div>
      );
    }

    if (el.kind === 'scoreboard_table') {
      const rows: ScoreboardEntry[] =
        effectiveScoreboard.length > 0
          ? effectiveScoreboard
          : [
              { uid: '1', name: 'Sanne', score: 2840, rank: 1 },
              { uid: '2', name: 'Daan', score: 2510, rank: 2 },
              { uid: '3', name: 'Lotte', score: 2190, rank: 3 },
              { uid: '4', name: 'Bram', score: 1850, rank: 4 },
              { uid: '5', name: 'Yusuf', score: 1620, rank: 5 },
            ];
      return (
        <div className="w-full h-full flex flex-col gap-2 overflow-hidden">
          {rows.map((entry) => (
            <div
              key={entry.uid}
              className={`flex items-center justify-between px-4 py-2.5 rounded-xl border ${
                entry.rank === 1
                  ? 'bg-amber-400 text-slate-950 border-amber-300 font-bold'
                  : entry.rank === 2
                  ? 'bg-slate-200 text-slate-900 border-slate-300 font-semibold'
                  : entry.rank === 3
                  ? 'bg-amber-700/90 text-white border-amber-600 font-semibold'
                  : 'bg-slate-800/90 text-slate-100 border-slate-700'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-7 h-7 rounded-lg bg-black/15 flex items-center justify-center text-sm font-bold tabular-nums shrink-0">
                  {entry.rank === 1 ? <Trophy className="w-4 h-4" /> : entry.rank === 2 || entry.rank === 3 ? <Award className="w-4 h-4" /> : entry.rank}
                </span>
                <span className="text-base truncate">{entry.name}</span>
              </div>
              <span className="text-base font-bold font-mono-tabular shrink-0">{entry.score} pt</span>
            </div>
          ))}
        </div>
      );
    }

    return null;
  };

  return (
    <div
      ref={containerRef}
      className={`relative w-full aspect-video overflow-hidden select-none ${className}`}
      style={{ backgroundColor: slide.backgroundColor || '#FFFFFF' }}
      onPointerDown={(e) => {
        if (editable && e.target === e.currentTarget) {
          onSelectElement?.(null);
          setEditingTextId(null);
        }
      }}
    >
      <div
        className="origin-top-left relative"
        style={{
          width: LOGICAL_WIDTH,
          height: LOGICAL_HEIGHT,
          transform: `scale(${scale})`,
          backgroundColor: slide.backgroundColor || '#FFFFFF',
        }}
        onPointerDown={(e) => {
          if (editable && e.target === e.currentTarget) {
            onSelectElement?.(null);
            setEditingTextId(null);
          }
        }}
      >
        {slide.backgroundImage && (
          <img
            src={slide.backgroundImage}
            alt="Dia achtergrond"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover pointer-events-none"
          />
        )}

        {/* Question Slide Structured Layout */}
        {slide.type === 'question' && (
          <div className="absolute inset-0 p-10 flex flex-col justify-between pointer-events-none">
            <div className="flex items-start gap-6 flex-1 min-h-0">
              <div className="flex-1 flex flex-col justify-center h-full">
                <span className="text-sm font-bold uppercase tracking-wider text-sky-700 mb-2">
                  Quizvraag
                </span>
                <h2 className="text-4xl font-bold text-slate-900 leading-tight break-words">
                  {qPrompt || 'Vraagtekst'}
                </h2>
              </div>
              {qImage && (
                <div className="w-80 h-56 rounded-2xl overflow-hidden border border-slate-200 bg-white shrink-0 shadow-xs">
                  <img
                    src={qImage}
                    alt="Vraagafbeelding"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain"
                  />
                </div>
              )}
            </div>

            <div className={`grid gap-4 mt-6 ${qType === 'two_options' ? 'grid-cols-2' : 'grid-cols-2'}`}>
              {qOptions.map((optText, idx) => {
                const meta = OPTION_COLORS[idx] || OPTION_COLORS[0];
                const label = qType === 'two_options' ? String(idx + 1) : meta.label;
                const isRevealedCorrect = revealCorrectIndex !== null && revealCorrectIndex === idx;
                const isRevealedWrong = revealCorrectIndex !== null && revealCorrectIndex >= 0 && revealCorrectIndex !== idx;
                return (
                  <div
                    key={idx}
                    className="rounded-2xl px-6 py-4 flex items-center gap-4 text-white shadow-sm transition-opacity"
                    style={{
                      backgroundColor: meta.bg,
                      opacity: isRevealedWrong ? 0.38 : 1,
                      outline: isRevealedCorrect ? '4px solid #0F172A' : undefined,
                    }}
                  >
                    <span className="w-10 h-10 rounded-xl bg-black/20 flex items-center justify-center text-lg font-extrabold shrink-0">
                      {meta.shape}
                    </span>
                    <div className="min-w-0 flex-1">
                      <span className="text-xs font-bold opacity-80 block">Optie {label}</span>
                      <span className="text-xl font-bold truncate block">{optText}</span>
                    </div>
                    {isRevealedCorrect && <CheckCircle2 className="w-7 h-7 shrink-0" />}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Optional Editor Grid Overlay */}
        {editable && showGrid && (
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(100,116,139,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(100,116,139,0.16) 1px, transparent 1px)',
              backgroundSize: '40px 40px',
              zIndex: 998,
            }}
          />
        )}

        {/* Magnetic Center Alignment Guides */}
        {editable && snapGuides.vCenter && (
          <div
            className="absolute top-0 bottom-0 w-px bg-rose-500 pointer-events-none"
            style={{ left: LOGICAL_WIDTH / 2, zIndex: 999 }}
          />
        )}
        {editable && snapGuides.hCenter && (
          <div
            className="absolute left-0 right-0 h-px bg-rose-500 pointer-events-none"
            style={{ top: LOGICAL_HEIGHT / 2, zIndex: 999 }}
          />
        )}

        {/* Freeform Elements Layer (used on content, answer_sheet, scoreboard, and optional overlays) */}
        {sortedElements.map((el) => {
          const isSelected = editable && selectedElementId === el.id;
          const isEditing = editable && editingTextId === el.id;
          const rotation = el.rotation || 0;
          const opacity = el.opacity ?? 1;

          const renderShape = () => {
            const fill = el.backgroundColor || '#0284C7';
            const stroke = el.borderColor || 'transparent';
            const strokeWidth = el.borderWidth ?? 0;
            const st = el.shapeType || 'rounded';

            if (st === 'rect' || st === 'rounded' || st === 'circle') {
              return (
                <div
                  className="w-full h-full"
                  style={{
                    backgroundColor: fill,
                    border: strokeWidth > 0 ? `${strokeWidth}px solid ${stroke}` : undefined,
                    borderRadius:
                      st === 'circle'
                        ? '9999px'
                        : st === 'rounded'
                        ? `${el.borderRadius ?? 16}px`
                        : '0px',
                    boxShadow: el.shadow ? '0 10px 25px rgba(15,23,42,0.22)' : undefined,
                  }}
                />
              );
            }

            if (st === 'line') {
              return (
                <div className="w-full h-full flex items-center">
                  <div
                    className="w-full"
                    style={{
                      height: Math.max(2, Math.min(24, el.height)),
                      backgroundColor: fill,
                      borderRadius: 999,
                    }}
                  />
                </div>
              );
            }

            return (
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="w-full h-full overflow-visible"
                style={{
                  filter: el.shadow ? 'drop-shadow(0 8px 14px rgba(15,23,42,0.24))' : undefined,
                }}
              >
                {st === 'triangle' && (
                  <polygon
                    points="50,4 96,94 4,94"
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={strokeWidth}
                    strokeLinejoin="round"
                  />
                )}
                {st === 'diamond' && (
                  <polygon
                    points="50,3 97,50 50,97 3,50"
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={strokeWidth}
                    strokeLinejoin="round"
                  />
                )}
                {st === 'arrow_right' && (
                  <polygon
                    points="4,28 60,28 60,8 96,50 60,92 60,72 4,72"
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={strokeWidth}
                    strokeLinejoin="round"
                  />
                )}
                {st === 'star' && (
                  <polygon
                    points="50,4 63,34 96,38 71,60 78,94 50,77 22,94 29,60 4,38 37,34"
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={strokeWidth}
                    strokeLinejoin="round"
                  />
                )}
                {st === 'callout' && (
                  <path
                    d="M12,6 H88 A8,8 0 0 1 96,14 V68 A8,8 0 0 1 88,76 H40 L20,94 L24,76 H12 A8,8 0 0 1 4,68 V14 A8,8 0 0 1 12,6 Z"
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={strokeWidth}
                    strokeLinejoin="round"
                  />
                )}
              </svg>
            );
          };

          const justifyContent =
            el.verticalAlign === 'middle'
              ? 'center'
              : el.verticalAlign === 'bottom'
              ? 'flex-end'
              : 'flex-start';

          return (
            <div
              key={el.id}
              style={{
                position: 'absolute',
                left: el.x,
                top: el.y,
                width: el.width,
                height: el.height,
                zIndex: el.zIndex || 1,
                opacity,
                transform: rotation ? `rotate(${rotation}deg)` : undefined,
                transformOrigin: 'center center',
                cursor: editable ? (isEditing ? 'text' : 'move') : 'default',
              }}
              className={isSelected ? 'ring-2 ring-sky-500 ring-offset-1' : ''}
              onPointerDown={(e) => {
                if (!editable) return;
                e.stopPropagation();
                onSelectElement?.(el.id);
                if (!isEditing) {
                  dragRef.current = {
                    mode: 'move',
                    elementId: el.id,
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: el.x,
                    origY: el.y,
                    origW: el.width,
                    origH: el.height,
                  };
                }
              }}
              onDoubleClick={(e) => {
                if (!editable || el.kind !== 'text') return;
                e.stopPropagation();
                setEditingTextId(el.id);
              }}
            >
              {el.kind === 'text' && (
                isEditing ? (
                  <textarea
                    autoFocus
                    value={el.text || ''}
                    onChange={(e) => onUpdateElement?.(el.id, { text: e.target.value })}
                    onBlur={() => {
                      setEditingTextId(null);
                      onCommitElement?.();
                    }}
                    className="w-full h-full resize-none outline-none p-2"
                    style={{
                      fontFamily: el.fontFamily || '"Plus Jakarta Sans", sans-serif',
                      fontSize: el.fontSize || 24,
                      fontWeight: el.fontWeight || 'normal',
                      fontStyle: el.fontStyle || 'normal',
                      textDecoration: el.textDecoration || 'none',
                      textAlign: el.textAlign || 'left',
                      color: el.color || '#0F172A',
                      backgroundColor: el.backgroundColor || 'rgba(255,255,255,0.88)',
                      border: el.borderWidth ? `${el.borderWidth}px solid ${el.borderColor || '#CBD5E1'}` : undefined,
                      borderRadius: el.borderRadius ? `${el.borderRadius}px` : '4px',
                      lineHeight: el.lineHeight || 1.25,
                    }}
                  />
                ) : (
                  <div
                    className="w-full h-full p-2 whitespace-pre-wrap break-words overflow-hidden flex flex-col"
                    style={{
                      justifyContent,
                      fontFamily: el.fontFamily || '"Plus Jakarta Sans", sans-serif',
                      fontSize: el.fontSize || 24,
                      fontWeight: el.fontWeight || 'normal',
                      fontStyle: el.fontStyle || 'normal',
                      textDecoration: el.textDecoration || 'none',
                      textAlign: el.textAlign || 'left',
                      color: el.color || '#0F172A',
                      backgroundColor: el.backgroundColor || 'transparent',
                      border: el.borderWidth ? `${el.borderWidth}px solid ${el.borderColor || '#CBD5E1'}` : undefined,
                      borderRadius: el.borderRadius ? `${el.borderRadius}px` : undefined,
                      boxShadow: el.shadow ? '0 8px 20px rgba(15,23,42,0.14)' : undefined,
                      lineHeight: el.lineHeight || 1.25,
                    }}
                  >
                    <div>{el.text || ''}</div>
                  </div>
                )
              )}

              {el.kind === 'shape' && renderShape()}

              {el.kind === 'image' && (
                el.imageUrl ? (
                  <img
                    src={el.imageUrl}
                    alt="Dia afbeelding"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain pointer-events-none"
                    style={{
                      borderRadius: el.borderRadius !== undefined ? `${el.borderRadius}px` : '8px',
                      border: el.borderWidth ? `${el.borderWidth}px solid ${el.borderColor || '#CBD5E1'}` : undefined,
                      boxShadow: el.shadow ? '0 10px 25px rgba(15,23,42,0.22)' : undefined,
                    }}
                  />
                ) : (
                  <div className="w-full h-full bg-slate-100 border border-dashed border-slate-300 rounded-lg flex items-center justify-center text-xs text-slate-500">
                    Geen afbeelding gekozen
                  </div>
                )
              )}

              {(el.kind === 'results_chart' || el.kind === 'results_list' || el.kind === 'scoreboard_table') &&
                renderSpecialElement(el)}

              {isSelected && (
                <div
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    dragRef.current = {
                      mode: 'resize',
                      elementId: el.id,
                      startX: e.clientX,
                      startY: e.clientY,
                      origX: el.x,
                      origY: el.y,
                      origW: el.width,
                      origH: el.height,
                    };
                  }}
                  className="absolute -right-2 -bottom-2 w-4 h-4 bg-sky-600 border-2 border-white rounded-full cursor-nwse-resize shadow-sm"
                  title="Schalen"
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
