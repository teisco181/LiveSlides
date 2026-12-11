import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { SlideData, SlideElement } from '../types/liveslides';
import { detectQuestionFromTexts } from '../utils/slidePresets';
import { createDefaultSlide, makeId, uploadSlideImageWithFallback } from './presentationService';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const LOGICAL_WIDTH = 960;
const LOGICAL_HEIGHT = 540;
const MAX_PDF_PAGES = 60;

export type PdfImportMode = 'elements' | 'page_image';

export interface ExtractedImageItem {
  x: number;
  y: number;
  width: number;
  height: number;
  blob: Blob;
  zIndex: number;
}

export interface ParsedPdfPage {
  pageNumber: number;
  title: string;
  selected: boolean;
  targetType: 'content' | 'question';
  thumbnailDataUrl: string;
  pageImageBlob: Blob;
  fittedRect: { x: number; y: number; width: number; height: number };
  backgroundColor: string;
  textElements: SlideElement[];
  shapeElements: SlideElement[];
  extractedImages: ExtractedImageItem[];
  detectedQuestion: {
    prompt: string;
    options: string[];
    questionType: 'abcd' | 'two_options';
  } | null;
}

export interface ParsedPdfResult {
  fileName: string;
  totalPages: number;
  truncated: boolean;
  pages: ParsedPdfPage[];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function colorDist(a: [number, number, number], b: [number, number, number]): number {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function sampleEdgeBackground(ctx: CanvasRenderingContext2D, w: number, h: number): [number, number, number] {
  const data = ctx.getImageData(0, 0, w, h).data;
  const buckets = new Map<string, { count: number; r: number; g: number; b: number }>();

  const sampleAt = (px: number, py: number) => {
    const x = Math.max(0, Math.min(w - 1, Math.round(px)));
    const y = Math.max(0, Math.min(h - 1, Math.round(py)));
    const idx = (y * w + x) * 4;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const key = `${Math.round(r / 12)}_${Math.round(g / 12)}_${Math.round(b / 12)}`;
    const prev = buckets.get(key);
    if (prev) {
      prev.count += 1;
      prev.r += r;
      prev.g += g;
      prev.b += b;
    } else {
      buckets.set(key, { count: 1, r, g, b });
    }
  };

  const marginX = Math.max(2, Math.round(w * 0.025));
  const marginY = Math.max(2, Math.round(h * 0.025));
  for (let i = 0; i <= 16; i++) {
    const rx = (w * i) / 16;
    sampleAt(rx, marginY);
    sampleAt(rx, h - marginY);
  }
  for (let j = 0; j <= 12; j++) {
    const ry = (h * j) / 12;
    sampleAt(marginX, ry);
    sampleAt(w - marginX, ry);
  }

  let best: { count: number; r: number; g: number; b: number } | null = null;
  buckets.forEach((entry) => {
    if (!best || entry.count > best.count) best = entry;
  });
  if (!best) return [255, 255, 255];
  return [
    Math.round((best as { count: number; r: number; g: number; b: number }).r / (best as { count: number }).count),
    Math.round((best as { count: number; r: number; g: number; b: number }).g / (best as { count: number }).count),
    Math.round((best as { count: number; r: number; g: number; b: number }).b / (best as { count: number }).count),
  ];
}

function sampleTextColor(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  x: number,
  y: number,
  w: number,
  h: number,
  fallbackBg: [number, number, number]
): string {
  const rx = Math.max(0, Math.min(canvasW - 1, Math.floor(x)));
  const ry = Math.max(0, Math.min(canvasH - 1, Math.floor(y)));
  const rw = Math.max(1, Math.min(canvasW - rx, Math.ceil(w)));
  const rh = Math.max(1, Math.min(canvasH - ry, Math.ceil(h)));
  if (rw <= 0 || rh <= 0) return '#0F172A';

  // Sample local background right around top-left/bottom-right edge
  let localBg = fallbackBg;
  try {
    const cornerData = ctx.getImageData(Math.max(0, rx - 2), Math.max(0, ry - 2), 1, 1).data;
    localBg = [cornerData[0], cornerData[1], cornerData[2]];
  } catch {
    localBg = fallbackBg;
  }

  const pixels = ctx.getImageData(rx, ry, rw, rh).data;
  const stepX = Math.max(1, Math.floor(rw / 28));
  const stepY = Math.max(1, Math.floor(rh / 14));

  const candidates: { dist: number; r: number; g: number; b: number }[] = [];
  for (let py = 0; py < rh; py += stepY) {
    for (let px = 0; px < rw; px += stepX) {
      const idx = (py * rw + px) * 4;
      const rgb: [number, number, number] = [pixels[idx], pixels[idx + 1], pixels[idx + 2]];
      const dist = colorDist(rgb, localBg);
      if (dist > 36) {
        candidates.push({ dist, r: rgb[0], g: rgb[1], b: rgb[2] });
      }
    }
  }

  if (candidates.length === 0) {
    const bgLuma = 0.2126 * localBg[0] + 0.7152 * localBg[1] + 0.0722 * localBg[2];
    return bgLuma < 128 ? '#FFFFFF' : '#0F172A';
  }

  candidates.sort((a, b) => b.dist - a.dist);
  const top = candidates.slice(0, Math.max(3, Math.ceil(candidates.length * 0.25)));
  const avgR = top.reduce((s, p) => s + p.r, 0) / top.length;
  const avgG = top.reduce((s, p) => s + p.g, 0) / top.length;
  const avgB = top.reduce((s, p) => s + p.b, 0) / top.length;
  return rgbToHex(avgR, avgG, avgB);
}

function guessFontFamily(rawName: string): string {
  const lower = rawName.toLowerCase();
  if (/mono|courier|consolas|menlo|code/.test(lower)) return '"JetBrains Mono", monospace';
  if (/georgia|times|garamond|palatino|serif|lora|merriweather|playfair/.test(lower)) {
    return '"Lora", Georgia, serif';
  }
  if (/comic|caveat|hand|script|brush/.test(lower)) return '"Caveat", cursive';
  if (/montserrat/.test(lower)) return '"Montserrat", sans-serif';
  if (/poppins/.test(lower)) return '"Poppins", sans-serif';
  if (/oswald|condensed/.test(lower)) return '"Oswald", sans-serif';
  return '"Plus Jakarta Sans", sans-serif';
}

interface RawTextToken {
  str: string;
  x: number; // canvas logical coords (0..960)
  y: number; // top Y in logical coords
  baselineY: number;
  width: number;
  height: number;
  fontSize: number;
  bold: boolean;
  italic: boolean;
  fontFamily: string;
  color: string;
}

interface GroupedLine {
  x: number;
  y: number;
  baselineY: number;
  right: number;
  bottom: number;
  fontSize: number;
  bold: boolean;
  italic: boolean;
  fontFamily: string;
  color: string;
  text: string;
}

function groupTokensIntoTextElements(
  tokens: RawTextToken[],
  pageWidthCanvas: number
): SlideElement[] {
  if (tokens.length === 0) return [];

  // Sort top-to-bottom then left-to-right
  const sorted = [...tokens].sort((a, b) => a.baselineY - b.baselineY || a.x - b.x);
  const lines: GroupedLine[] = [];

  for (const tok of sorted) {
    const match = lines.find(
      (line) =>
        Math.abs(line.baselineY - tok.baselineY) <= Math.max(line.fontSize, tok.fontSize) * 0.48 &&
        Math.max(line.fontSize, tok.fontSize) / Math.max(1, Math.min(line.fontSize, tok.fontSize)) <= 1.35 &&
        tok.x - line.right <= Math.max(line.fontSize, tok.fontSize) * 2.4 &&
        tok.x >= line.x - tok.fontSize * 0.6
    );

    if (!match) {
      lines.push({
        x: tok.x,
        y: tok.y,
        baselineY: tok.baselineY,
        right: tok.x + tok.width,
        bottom: tok.y + tok.height,
        fontSize: tok.fontSize,
        bold: tok.bold,
        italic: tok.italic,
        fontFamily: tok.fontFamily,
        color: tok.color,
        text: tok.str,
      });
    } else {
      const gap = tok.x - match.right;
      const needsSpace =
        gap > Math.min(match.fontSize, tok.fontSize) * 0.16 &&
        !match.text.endsWith(' ') &&
        !tok.str.startsWith(' ');
      match.text += (needsSpace ? ' ' : '') + tok.str;
      match.right = Math.max(match.right, tok.x + tok.width);
      match.y = Math.min(match.y, tok.y);
      match.bottom = Math.max(match.bottom, tok.y + tok.height);
      if (tok.fontSize > match.fontSize) {
        match.fontSize = tok.fontSize;
        match.bold = tok.bold;
        match.color = tok.color;
      }
    }
  }

  // Merge adjacent lines into paragraph blocks
  lines.sort((a, b) => a.y - b.y || a.x - b.x);
  const blocks: GroupedLine[][] = [];

  for (const line of lines) {
    const trimmed = line.text.trim();
    if (!trimmed) continue;

    let attached = false;
    for (let i = blocks.length - 1; i >= 0; i--) {
      const block = blocks[i];
      const last = block[block.length - 1];
      const maxFs = Math.max(last.fontSize, line.fontSize);
      const fsRatio = maxFs / Math.max(1, Math.min(last.fontSize, line.fontSize));
      const vGap = line.y - last.bottom;
      const leftAligned = Math.abs(line.x - block[0].x) <= 28;
      const centerLast = (last.x + last.right) / 2;
      const centerCur = (line.x + line.right) / 2;
      const centerAligned = Math.abs(centerLast - centerCur) <= 26;
      const isBulletStart = /^[•\-\*]\s|^\d+[\.\)]\s|^[A-D][\)\.]\s/i.test(trimmed);
      const prevWasBullet = /^[•\-\*]\s|^\d+[\.\)]\s/i.test(last.text.trim());

      if (
        fsRatio <= 1.18 &&
        last.bold === line.bold &&
        (leftAligned || centerAligned) &&
        vGap >= -maxFs * 0.45 &&
        vGap <= maxFs * 0.95 &&
        !(isBulletStart && !prevWasBullet && vGap > maxFs * 0.45)
      ) {
        block.push(line);
        attached = true;
        break;
      }
    }
    if (!attached) {
      blocks.push([line]);
    }
  }

  return blocks.map((block, idx) => {
    const minX = Math.min(...block.map((l) => l.x));
    const minY = Math.min(...block.map((l) => l.y));
    const maxRight = Math.max(...block.map((l) => l.right));
    const maxBottom = Math.max(...block.map((l) => l.bottom));
    const avgFs = Math.round(block.reduce((s, l) => s + l.fontSize, 0) / block.length);
    const clampedFs = Math.max(11, Math.min(96, avgFs));
    const blockCenter = (minX + maxRight) / 2;
    const isCentered =
      Math.abs(blockCenter - pageWidthCanvas / 2) <= 36 &&
      (block.length === 1
        ? clampedFs >= 26 && maxRight - minX > 160
        : block.every((l) => Math.abs((l.x + l.right) / 2 - blockCenter) <= 24));

    const x = Math.max(4, Math.round(minX - 6));
    const y = Math.max(4, Math.round(minY - 4));
    const rawW = maxRight - minX + Math.max(24, clampedFs * 0.9);
    const width = Math.min(LOGICAL_WIDTH - x - 4, Math.max(60, Math.round(rawW)));
    const height = Math.min(
      LOGICAL_HEIGHT - y - 4,
      Math.max(Math.round(clampedFs * 1.45), Math.round(maxBottom - minY + clampedFs * 0.45))
    );

    return {
      id: makeId('el'),
      kind: 'text',
      x,
      y,
      width,
      height,
      zIndex: 30 + idx,
      text: block.map((l) => l.text.trimEnd()).join('\n'),
      fontFamily: block[0].fontFamily,
      fontSize: clampedFs,
      fontWeight: block[0].bold ? 'bold' : 'normal',
      fontStyle: block[0].italic ? 'italic' : 'normal',
      textAlign: isCentered ? 'center' : 'left',
      color: block[0].color,
      lineHeight: 1.25,
    };
  });
}

function multiplyMatrix(m1: number[], m2: number[]): number[] {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

function applyPoint(m: number[], px: number, py: number): [number, number] {
  return [m[0] * px + m[2] * py + m[4], m[1] * px + m[3] * py + m[5]];
}

function cmykToHex(c: number, m: number, y: number, k: number): string {
  const r = 255 * (1 - c) * (1 - k);
  const g = 255 * (1 - m) * (1 - k);
  const b = 255 * (1 - y) * (1 - k);
  return rgbToHex(r, g, b);
}

async function pdfImageObjToBlob(imgObj: unknown): Promise<Blob | null> {
  if (!imgObj || typeof imgObj !== 'object') return null;

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const anyObj = imgObj as {
    bitmap?: ImageBitmap;
    width?: number;
    height?: number;
    data?: Uint8ClampedArray | Uint8Array;
    kind?: number;
  };

  if (anyObj.bitmap) {
    const bmp = anyObj.bitmap;
    const scale = Math.min(1, 960 / Math.max(1, bmp.width, bmp.height));
    canvas.width = Math.max(1, Math.round(bmp.width * scale));
    canvas.height = Math.max(1, Math.round(bmp.height * scale));
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  } else if (anyObj instanceof HTMLCanvasElement || anyObj instanceof HTMLImageElement) {
    const w = anyObj instanceof HTMLCanvasElement ? anyObj.width : anyObj.naturalWidth;
    const h = anyObj instanceof HTMLCanvasElement ? anyObj.height : anyObj.naturalHeight;
    if (!w || !h) return null;
    const scale = Math.min(1, 960 / Math.max(1, w, h));
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    ctx.drawImage(anyObj, 0, 0, canvas.width, canvas.height);
  } else if (anyObj.width && anyObj.height && anyObj.data) {
    const w = anyObj.width;
    const h = anyObj.height;
    const raw = anyObj.data;
    const temp = document.createElement('canvas');
    temp.width = w;
    temp.height = h;
    const tCtx = temp.getContext('2d');
    if (!tCtx) return null;
    const imgData = tCtx.createImageData(w, h);
    const out = imgData.data;

    if (raw.length === w * h * 4) {
      out.set(raw);
    } else if (raw.length === w * h * 3) {
      for (let i = 0, j = 0; i < raw.length; i += 3, j += 4) {
        out[j] = raw[i];
        out[j + 1] = raw[i + 1];
        out[j + 2] = raw[i + 2];
        out[j + 3] = 255;
      }
    } else if (raw.length === w * h) {
      for (let i = 0, j = 0; i < raw.length; i++, j += 4) {
        out[j] = raw[i];
        out[j + 1] = raw[i];
        out[j + 2] = raw[i];
        out[j + 3] = 255;
      }
    } else {
      return null;
    }

    tCtx.putImageData(imgData, 0, 0);
    const scale = Math.min(1, 960 / Math.max(1, w, h));
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    ctx.drawImage(temp, 0, 0, canvas.width, canvas.height);
  } else {
    return null;
  }

  return await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png', 0.9);
  });
}

async function extractShapesAndImages(
  page: pdfjsLib.PDFPageProxy,
  viewportTransform: number[],
  fitScale: number,
  offsetX: number,
  offsetY: number,
  pageBgHex: string
): Promise<{ shapes: SlideElement[]; images: ExtractedImageItem[] }> {
  const shapes: SlideElement[] = [];
  const images: ExtractedImageItem[] = [];

  try {
    const opList = await page.getOperatorList();
    const { OPS } = pdfjsLib;

    let ctm = [1, 0, 0, 1, 0, 0];
    let fillColor = '#0EA5E9';
    const stack: { ctm: number[]; fillColor: string }[] = [];
    let pendingRects: [number, number, number, number][] = [];

    const toLogical = (px: number, py: number): [number, number] => {
      const [vx, vy] = applyPoint(multiplyMatrix(viewportTransform, ctm), px, py);
      return [offsetX + vx * fitScale, offsetY + vy * fitScale];
    };

    for (let i = 0; i < opList.fnArray.length; i++) {
      const fn = opList.fnArray[i];
      const args = opList.argsArray[i];

      if (fn === OPS.save) {
        stack.push({ ctm: [...ctm], fillColor });
      } else if (fn === OPS.restore) {
        const prev = stack.pop();
        if (prev) {
          ctm = prev.ctm;
          fillColor = prev.fillColor;
        }
        pendingRects = [];
      } else if (fn === OPS.transform && Array.isArray(args) && args.length >= 6) {
        ctm = multiplyMatrix(ctm, args as number[]);
      } else if (fn === OPS.setFillRGBColor && Array.isArray(args)) {
        if (typeof args[0] === 'string') {
          fillColor = args[0].toUpperCase();
        } else if (args.length >= 3) {
          const r = args[0] <= 1 ? args[0] * 255 : args[0];
          const g = args[1] <= 1 ? args[1] * 255 : args[1];
          const b = args[2] <= 1 ? args[2] * 255 : args[2];
          fillColor = rgbToHex(r, g, b);
        }
      } else if (fn === OPS.setFillGray && Array.isArray(args) && typeof args[0] === 'number') {
        const v = args[0] <= 1 ? args[0] * 255 : args[0];
        fillColor = rgbToHex(v, v, v);
      } else if (fn === OPS.setFillCMYKColor && Array.isArray(args) && args.length >= 4) {
        fillColor = cmykToHex(args[0], args[1], args[2], args[3]);
      } else if (fn === OPS.rectangle && Array.isArray(args) && args.length >= 4) {
        pendingRects.push([args[0], args[1], args[2], args[3]]);
      } else if (fn === OPS.constructPath && Array.isArray(args) && Array.isArray(args[0]) && Array.isArray(args[1])) {
        const subOps = args[0] as number[];
        const coords = args[1] as number[];
        if (subOps.length === 1 && subOps[0] === OPS.rectangle && coords.length >= 4) {
          pendingRects.push([coords[0], coords[1], coords[2], coords[3]]);
        } else {
          pendingRects = [];
        }
      } else if (
        fn === OPS.fill ||
        fn === OPS.eoFill ||
        fn === OPS.fillStroke ||
        fn === OPS.eoFillStroke
      ) {
        for (const [rx, ry, rw, rh] of pendingRects) {
          const [x1, y1] = toLogical(rx, ry);
          const [x2, y2] = toLogical(rx + rw, ry + rh);
          const lx = Math.max(0, Math.round(Math.min(x1, x2)));
          const ly = Math.max(0, Math.round(Math.min(y1, y2)));
          const lw = Math.round(Math.abs(x2 - x1));
          const lh = Math.round(Math.abs(y2 - y1));

          const isFullPage = lw >= LOGICAL_WIDTH * 0.9 && lh >= LOGICAL_HEIGHT * 0.9;
          const isTiny = lw < 18 || lh < 3;
          const isSameAsBg = fillColor.toUpperCase() === pageBgHex.toUpperCase();

          if (!isFullPage && !isTiny && !isSameAsBg && shapes.length < 18) {
            shapes.push({
              id: makeId('el'),
              kind: 'shape',
              x: lx,
              y: ly,
              width: Math.min(LOGICAL_WIDTH - lx, lw),
              height: Math.min(LOGICAL_HEIGHT - ly, lh),
              zIndex: 1 + shapes.length,
              backgroundColor: fillColor,
              shapeType: lh <= 10 ? 'line' : 'rect',
              borderRadius: 0,
            });
          }
        }
        pendingRects = [];
      } else if (
        fn === OPS.stroke ||
        fn === OPS.closeStroke ||
        fn === OPS.endPath ||
        fn === OPS.clip ||
        fn === OPS.eoClip
      ) {
        pendingRects = [];
      } else if (
        (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject) &&
        Array.isArray(args) &&
        images.length < 10
      ) {
        const [p0x, p0y] = toLogical(0, 0);
        const [p1x, p1y] = toLogical(1, 1);
        const ix = Math.max(0, Math.round(Math.min(p0x, p1x)));
        const iy = Math.max(0, Math.round(Math.min(p0y, p1y)));
        const iw = Math.round(Math.abs(p1x - p0x));
        const ih = Math.round(Math.abs(p1y - p0y));

        if (iw >= 28 && ih >= 28) {
          let imgObj: unknown = null;
          if (fn === OPS.paintImageXObject && typeof args[0] === 'string') {
            try {
              if (page.objs.has(args[0])) {
                imgObj = page.objs.get(args[0]);
              }
            } catch {
              imgObj = null;
            }
          } else if (fn === OPS.paintInlineImageXObject) {
            imgObj = args[0];
          }

          const blob = await pdfImageObjToBlob(imgObj);
          if (blob && blob.size > 200) {
            images.push({
              x: ix,
              y: iy,
              width: Math.min(LOGICAL_WIDTH - ix, iw),
              height: Math.min(LOGICAL_HEIGHT - iy, ih),
              blob,
              zIndex: 15 + images.length,
            });
          }
        }
      }
    }
  } catch {
    // Non-fatal: continue with text and rendered page fallback
  }

  return { shapes, images };
}

export async function parsePdfDocument(
  file: File,
  onProgress?: (done: number, total: number) => void
): Promise<ParsedPdfResult> {
  const buf = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buf) });
  const pdf = await loadingTask.promise;

  const totalPages = pdf.numPages;
  const count = Math.min(totalPages, MAX_PDF_PAGES);
  const pages: ParsedPdfPage[] = [];

  for (let pNum = 1; pNum <= count; pNum++) {
    onProgress?.(pNum - 1, count);
    const page = await pdf.getPage(pNum);
    const baseVp = page.getViewport({ scale: 1 });

    const fitScale = Math.min(LOGICAL_WIDTH / baseVp.width, LOGICAL_HEIGHT / baseVp.height);
    const fittedW = Math.max(1, Math.round(baseVp.width * fitScale));
    const fittedH = Math.max(1, Math.round(baseVp.height * fitScale));
    const offsetX = Math.round((LOGICAL_WIDTH - fittedW) / 2);
    const offsetY = Math.round((LOGICAL_HEIGHT - fittedH) / 2);

    const renderVp = page.getViewport({ scale: fitScale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(renderVp.width));
    canvas.height = Math.max(1, Math.round(renderVp.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: renderVp, canvas }).promise;

    const bgRgb = sampleEdgeBackground(ctx, canvas.width, canvas.height);
    const backgroundColor = rgbToHex(bgRgb[0], bgRgb[1], bgRgb[2]);

    // Thumbnail preview (320px wide 16:9)
    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = 320;
    thumbCanvas.height = 180;
    const tCtx = thumbCanvas.getContext('2d');
    if (tCtx) {
      tCtx.fillStyle = backgroundColor;
      tCtx.fillRect(0, 0, 320, 180);
      tCtx.drawImage(
        canvas,
        Math.round((offsetX / LOGICAL_WIDTH) * 320),
        Math.round((offsetY / LOGICAL_HEIGHT) * 180),
        Math.round((fittedW / LOGICAL_WIDTH) * 320),
        Math.round((fittedH / LOGICAL_HEIGHT) * 180)
      );
    }
    const thumbnailDataUrl = thumbCanvas.toDataURL('image/jpeg', 0.78);

    const pageImageBlob = await new Promise<Blob>((resolve) => {
      canvas.toBlob(
        (b) => resolve(b || new Blob([], { type: 'image/jpeg' })),
        'image/jpeg',
        0.86
      );
    });

    // Extract text items
    const textContent = await page.getTextContent();
    const tokens: RawTextToken[] = [];
    for (const item of textContent.items) {
      if (!('str' in item) || !item.str || item.str.trim().length === 0) continue;
      const m = pdfjsLib.Util.transform(renderVp.transform, item.transform);
      const fontSize = Math.max(8, Math.hypot(m[2], m[3]) || item.height * fitScale || 16);
      const vx = m[4];
      const baselineVy = m[5];
      const topVy = baselineVy - fontSize * 0.86;
      const vw = Math.max(4, item.width * fitScale);
      const vh = Math.max(fontSize, fontSize * 1.15);

      const styleInfo = textContent.styles?.[item.fontName];
      const fontDesc = `${item.fontName || ''} ${styleInfo?.fontFamily || ''}`;
      const bold = /bold|black|heavy|semibold|demi|700|800|900/i.test(fontDesc);
      const italic = /italic|oblique/i.test(fontDesc);
      const fontFamily = guessFontFamily(fontDesc);

      const color = sampleTextColor(ctx, canvas.width, canvas.height, vx, topVy, vw, vh, bgRgb);

      tokens.push({
        str: item.str,
        x: offsetX + vx,
        y: offsetY + topVy,
        baselineY: offsetY + baselineVy,
        width: vw,
        height: vh,
        fontSize,
        bold,
        italic,
        fontFamily,
        color,
      });
    }

    const textElements = groupTokensIntoTextElements(tokens, LOGICAL_WIDTH);
    const { shapes, images } = await extractShapesAndImages(
      page,
      baseVp.transform,
      fitScale,
      offsetX,
      offsetY,
      backgroundColor
    );

    const sortedBySize = [...textElements].sort((a, b) => (b.fontSize || 16) - (a.fontSize || 16));
    const headingCandidate = sortedBySize[0]?.text?.split('\n')[0]?.trim();
    const title = headingCandidate
      ? headingCandidate.slice(0, 100)
      : `PDF pagina ${pNum}`;

    const detectedQuestion = detectQuestionFromTexts(
      textElements.map((t) => t.text || '')
    );

    pages.push({
      pageNumber: pNum,
      title,
      selected: true,
      targetType: 'content',
      thumbnailDataUrl,
      pageImageBlob,
      fittedRect: { x: offsetX, y: offsetY, width: fittedW, height: fittedH },
      backgroundColor,
      textElements,
      shapeElements: shapes,
      extractedImages: images,
      detectedQuestion,
    });

    page.cleanup();
  }

  onProgress?.(count, count);
  return {
    fileName: file.name,
    totalPages,
    truncated: totalPages > MAX_PDF_PAGES,
    pages,
  };
}

export async function buildSlidesFromParsedPages(
  pages: ParsedPdfPage[],
  ownerUid: string,
  mode: PdfImportMode,
  onProgress?: (done: number, total: number) => void
): Promise<SlideData[]> {
  const selected = pages.filter((p) => p.selected);
  const slides: SlideData[] = [];

  for (let idx = 0; idx < selected.length; idx++) {
    onProgress?.(idx, selected.length);
    const page = selected[idx];

    if (page.targetType === 'question') {
      const qSlide = createDefaultSlide('question', idx + 1);
      qSlide.title = page.title || `Vraag ${idx + 1}`;
      qSlide.backgroundColor = page.backgroundColor || '#F8FAFC';
      if (qSlide.questionConfig) {
        if (page.detectedQuestion) {
          qSlide.questionConfig.questionType = page.detectedQuestion.questionType;
          qSlide.questionConfig.prompt = page.detectedQuestion.prompt;
          qSlide.questionConfig.options = page.detectedQuestion.options;
        } else {
          const texts = [...page.textElements].sort((a, b) => a.y - b.y);
          qSlide.questionConfig.prompt =
            texts[0]?.text?.trim().slice(0, 400) || page.title || 'Quizvraag';
          if (texts.length >= 3) {
            qSlide.questionConfig.options = [
              texts[1]?.text?.trim().slice(0, 120) || 'Antwoord A',
              texts[2]?.text?.trim().slice(0, 120) || 'Antwoord B',
              texts[3]?.text?.trim().slice(0, 120) || 'Antwoord C',
              texts[4]?.text?.trim().slice(0, 120) || 'Antwoord D',
            ];
          }
        }
      }
      slides.push(qSlide);
      continue;
    }

    if (mode === 'page_image') {
      const { url, usedStorage } = await uploadSlideImageWithFallback(
        ownerUid,
        page.pageImageBlob,
        `pdf_page_${page.pageNumber}.jpg`
      );
      const elements: SlideElement[] = [];
      let backgroundImage = '';
      if (usedStorage && url.length <= 2048) {
        backgroundImage = url;
      } else {
        elements.push({
          id: makeId('el'),
          kind: 'image',
          x: page.fittedRect.x,
          y: page.fittedRect.y,
          width: page.fittedRect.width,
          height: page.fittedRect.height,
          zIndex: 1,
          imageUrl: url,
        });
      }
      slides.push({
        id: makeId('slide'),
        type: 'content',
        title: page.title || `Pagina ${page.pageNumber}`,
        backgroundColor: page.backgroundColor || '#FFFFFF',
        backgroundImage,
        elements,
      });
      continue;
    }

    // Mode 'elements': build individual editable shapes, images, and text elements
    const imageElements: SlideElement[] = [];
    for (let iIdx = 0; iIdx < page.extractedImages.length; iIdx++) {
      const imgItem = page.extractedImages[iIdx];
      const { url } = await uploadSlideImageWithFallback(
        ownerUid,
        imgItem.blob,
        `pdf_p${page.pageNumber}_img${iIdx + 1}.png`
      );
      imageElements.push({
        id: makeId('el'),
        kind: 'image',
        x: imgItem.x,
        y: imgItem.y,
        width: imgItem.width,
        height: imgItem.height,
        zIndex: imgItem.zIndex,
        imageUrl: url,
      });
    }

    let combinedElements: SlideElement[] = [
      ...page.shapeElements,
      ...imageElements,
      ...page.textElements,
    ];

    // If the PDF page had no extractable text or objects (e.g. pure scanned page or complex illustration),
    // automatically include the rendered page as a movable/deletable image element so it's never blank!
    if (combinedElements.length === 0) {
      const { url } = await uploadSlideImageWithFallback(
        ownerUid,
        page.pageImageBlob,
        `pdf_scan_${page.pageNumber}.jpg`
      );
      combinedElements = [
        {
          id: makeId('el'),
          kind: 'image',
          x: page.fittedRect.x,
          y: page.fittedRect.y,
          width: page.fittedRect.width,
          height: page.fittedRect.height,
          zIndex: 1,
          imageUrl: url,
        },
      ];
    }

    slides.push({
      id: makeId('slide'),
      type: 'content',
      title: page.title || `Pagina ${page.pageNumber}`,
      backgroundColor: page.backgroundColor || '#FFFFFF',
      backgroundImage: '',
      elements: combinedElements.slice(0, 75),
    });
  }

  onProgress?.(selected.length, selected.length);
  return slides;
}
