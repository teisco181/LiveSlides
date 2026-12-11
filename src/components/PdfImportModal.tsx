import React, { useRef, useState } from 'react';
import {
  CheckSquare,
  FileText,
  HelpCircle,
  Image as ImageIcon,
  Layers,
  Square,
  Upload,
  X,
} from 'lucide-react';
import type {
  ParsedPdfPage,
  ParsedPdfResult,
  PdfImportMode,
} from '../services/pdfImportService';
import { SlideData } from '../types/liveslides';

interface PdfImportModalProps {
  open: boolean;
  ownerUid: string;
  context: 'create' | 'append';
  onClose: () => void;
  onImportComplete: (slides: SlideData[], presentationTitle: string) => Promise<void> | void;
}

export const PdfImportModal: React.FC<PdfImportModalProps> = ({
  open,
  ownerUid,
  context,
  onClose,
  onImportComplete,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number }>({ done: 0, total: 0 });
  const [parsed, setParsed] = useState<ParsedPdfResult | null>(null);
  const [pages, setPages] = useState<ParsedPdfPage[]>([]);
  const [presentationTitle, setPresentationTitle] = useState('');
  const [importMode, setImportMode] = useState<PdfImportMode>('elements');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const resetState = () => {
    setParsed(null);
    setPages([]);
    setPresentationTitle('');
    setParsing(false);
    setImporting(false);
    setProgress({ done: 0, total: 0 });
    setErrorMsg(null);
  };

  const handleClose = () => {
    if (parsing || importing) return;
    resetState();
    onClose();
  };

  const handlePdfFile = async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      setErrorMsg('Kies een geldig PDF-bestand (.pdf).');
      return;
    }
    setErrorMsg(null);
    setParsing(true);
    setProgress({ done: 0, total: 1 });
    try {
      const { parsePdfDocument } = await import('../services/pdfImportService');
      const result = await parsePdfDocument(file, (done, total) => setProgress({ done, total }));
      setParsed(result);
      setPages(result.pages);
      const baseName = file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
      setPresentationTitle(baseName.slice(0, 120) || 'PDF-presentatie');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `PDF kon niet worden ingelezen: ${err.message}`
          : 'PDF kon niet worden ingelezen. Controleer of het bestand niet met een wachtwoord is beveiligd.'
      );
    } finally {
      setParsing(false);
    }
  };

  const selectedCount = pages.filter((p) => p.selected).length;

  const toggleAll = () => {
    const allSelected = pages.length > 0 && selectedCount === pages.length;
    setPages((prev) => prev.map((p) => ({ ...p, selected: !allSelected })));
  };

  const handleConfirmImport = async () => {
    if (selectedCount === 0) return;
    setImporting(true);
    setErrorMsg(null);
    setProgress({ done: 0, total: selectedCount });
    try {
      const { buildSlidesFromParsedPages } = await import('../services/pdfImportService');
      const slides = await buildSlidesFromParsedPages(pages, ownerUid, importMode, (done, total) =>
        setProgress({ done, total })
      );
      await onImportComplete(
        slides,
        presentationTitle.trim() || 'Geïmporteerde PDF'
      );
      resetState();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Importeren is mislukt.');
      setImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
                PDF uploaden &amp; bewerken
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Zet PDF-pagina’s om in bewerkbare dia’s waarvan je daarna elk onderdeel kunt aanpassen.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={parsing || importing}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {errorMsg && (
            <div className="p-3.5 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 rounded-xl text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3">
              <span>{errorMsg}</span>
              <button
                type="button"
                onClick={() => setErrorMsg(null)}
                className="font-semibold underline shrink-0"
              >
                Sluiten
              </button>
            </div>
          )}

          {!parsed && !parsing && (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                const f = e.dataTransfer.files?.[0];
                if (f) handlePdfFile(f);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-2xl p-10 text-center cursor-pointer transition-colors ${
                dragging
                  ? 'border-sky-500 bg-sky-50/70 dark:bg-sky-950/40'
                  : 'border-slate-300 dark:border-slate-700 hover:border-sky-400 dark:hover:border-sky-500 bg-slate-50/60 dark:bg-slate-950/50'
              }`}
            >
              <Upload className="w-10 h-10 text-sky-600 dark:text-sky-400 mx-auto mb-3" />
              <p className="text-base font-bold text-slate-900 dark:text-slate-100 mb-1">
                Sleep je PDF hierheen of klik om een bestand te kiezen
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                Geschikt voor geëxporteerde PowerPoint-, Google Presentaties- of Canva-PDF’s en lesmateriaal (max. 60 pagina’s per keer).
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handlePdfFile(f);
                  e.target.value = '';
                }}
              />
            </div>
          )}

          {(parsing || importing) && (
            <div className="py-12 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 flex items-center justify-center mx-auto animate-pulse">
                <FileText className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {parsing
                    ? `PDF analyseren… (pagina ${Math.min(progress.done + 1, Math.max(1, progress.total))} van ${Math.max(1, progress.total)})`
                    : `Dia’s en onderdelen opslaan… (${progress.done} van ${Math.max(1, progress.total)})`}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Tekstblokken, kleuren, vormen en afbeeldingen worden voorbereid.
                </p>
              </div>
              <div className="w-full max-w-sm mx-auto h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-sky-600 transition-all duration-200"
                  style={{
                    width: `${
                      progress.total > 0
                        ? Math.round((progress.done / progress.total) * 100)
                        : 15
                    }%`,
                  }}
                />
              </div>
            </div>
          )}

          {parsed && !parsing && !importing && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                    {parsed.fileName}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                    {pages.length} pagina’s ingelezen
                    {parsed.truncated ? ` (eerste 60 van ${parsed.totalPages})` : ''}
                    {' · '}
                    {selectedCount} geselecteerd
                  </div>
                </div>
                <button
                  type="button"
                  onClick={resetState}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl"
                >
                  Andere PDF kiezen
                </button>
              </div>

              {context === 'create' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Presentatietitel
                  </label>
                  <input
                    type="text"
                    value={presentationTitle}
                    maxLength={120}
                    onChange={(e) => setPresentationTitle(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
              )}

              {/* Mode selection */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Hoe wil je de PDF-onderdelen importeren?
                </label>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setImportMode('elements')}
                    className={`p-4 rounded-xl border text-left transition-colors ${
                      importMode === 'elements'
                        ? 'border-sky-500 bg-sky-50/70 dark:bg-sky-950/40 ring-1 ring-sky-500'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100 mb-1">
                      <Layers className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                      Losse bewerkbare onderdelen
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      Haalt tekstblokken, afbeeldingen en vakken los uit de PDF zodat je daarna elk onderdeel kunt verplaatsen, herschrijven of verwijderen.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportMode('page_image')}
                    className={`p-4 rounded-xl border text-left transition-colors ${
                      importMode === 'page_image'
                        ? 'border-sky-500 bg-sky-50/70 dark:bg-sky-950/40 ring-1 ring-sky-500'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100 mb-1">
                      <ImageIcon className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                      Volledige pagina als achtergrond
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      Zet de exacte PDF-pagina als achtergrondafbeelding op elke dia. Ideaal bij complexe illustraties; je kunt er daarna wel nieuwe teksten en vormen bovenop plaatsen.
                    </p>
                  </button>
                </div>
              </div>

              {/* Pages selector */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Kies welke pagina’s je wilt meenemen en pas eventueel het diatype aan
                  </span>
                  <button
                    type="button"
                    onClick={toggleAll}
                    className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline inline-flex items-center gap-1"
                  >
                    {selectedCount === pages.length ? (
                      <>
                        <Square className="w-3.5 h-3.5" /> Alles uitvinken
                      </>
                    ) : (
                      <>
                        <CheckSquare className="w-3.5 h-3.5" /> Alles selecteren
                      </>
                    )}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {pages.map((p, idx) => (
                    <div
                      key={p.pageNumber}
                      className={`rounded-xl border p-3 flex flex-col gap-2.5 transition-colors ${
                        p.selected
                          ? 'border-sky-500/70 bg-white dark:bg-slate-950'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 opacity-60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                          <input
                            type="checkbox"
                            checked={p.selected}
                            onChange={(e) =>
                              setPages((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, selected: e.target.checked } : item
                                )
                              )
                            }
                            className="w-4 h-4 accent-sky-600"
                          />
                          Pagina {p.pageNumber}
                        </label>
                        <select
                          value={p.targetType}
                          onChange={(e) =>
                            setPages((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? {
                                      ...item,
                                      targetType: e.target.value as 'content' | 'question',
                                    }
                                  : item
                              )
                            )
                          }
                          className="text-[11px] font-semibold px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
                        >
                          <option value="content">Gewone dia</option>
                          <option value="question">Vraagdia</option>
                        </select>
                      </div>

                      <div className="aspect-video rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900">
                        <img
                          src={p.thumbnailDataUrl}
                          alt={`Pagina ${p.pageNumber}`}
                          className="w-full h-full object-contain"
                        />
                      </div>

                      <input
                        type="text"
                        value={p.title}
                        maxLength={140}
                        onChange={(e) =>
                          setPages((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, title: e.target.value } : item
                            )
                          )
                        }
                        className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg"
                      />

                      <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums flex items-center justify-between gap-2">
                        <span>
                          {p.textElements.length} tekst · {p.extractedImages.length} afb ·{' '}
                          {p.shapeElements.length} vorm
                        </span>
                        {p.detectedQuestion && p.targetType !== 'question' && (
                          <button
                            type="button"
                            onClick={() =>
                              setPages((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, targetType: 'question' } : item
                                )
                              )
                            }
                            className="text-sky-600 dark:text-sky-400 font-semibold hover:underline inline-flex items-center gap-1 shrink-0"
                          >
                            <HelpCircle className="w-3 h-3" />
                            Vraag herkend
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3 shrink-0 bg-slate-50/60 dark:bg-slate-950/60">
          <button
            type="button"
            onClick={handleClose}
            disabled={parsing || importing}
            className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl disabled:opacity-40"
          >
            Annuleren
          </button>
          <button
            type="button"
            disabled={!parsed || parsing || importing || selectedCount === 0}
            onClick={handleConfirmImport}
            className="px-4 py-2 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl disabled:opacity-40 inline-flex items-center gap-2"
          >
            <Upload className="w-4 h-4" />
            {importing
              ? 'Bezig met importeren…'
              : `Importeren in editor (${selectedCount} ${selectedCount === 1 ? 'dia' : 'dia’s'})`}
          </button>
        </div>
      </div>
    </div>
  );
};
