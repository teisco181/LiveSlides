import { makeId } from '../services/presentationService';
import { SlideData, SlideElement, SlideShapeType } from '../types/liveslides';

export interface FontOption {
  label: string;
  value: string;
  category: 'Schreefloos' | 'Schreef' | 'Display' | 'Monospace';
}

export const PRESENTATION_FONTS: FontOption[] = [
  { label: 'Plus Jakarta Sans', value: '"Plus Jakarta Sans", sans-serif', category: 'Schreefloos' },
  { label: 'DM Sans', value: '"DM Sans", sans-serif', category: 'Schreefloos' },
  { label: 'Poppins', value: '"Poppins", sans-serif', category: 'Schreefloos' },
  { label: 'Montserrat', value: '"Montserrat", sans-serif', category: 'Schreefloos' },
  { label: 'Fira Sans', value: '"Fira Sans", sans-serif', category: 'Schreefloos' },
  { label: 'Arial', value: 'Arial, Helvetica, sans-serif', category: 'Schreefloos' },
  { label: 'Verdana', value: 'Verdana, Geneva, sans-serif', category: 'Schreefloos' },
  { label: 'Lora', value: '"Lora", Georgia, serif', category: 'Schreef' },
  { label: 'Merriweather', value: '"Merriweather", Georgia, serif', category: 'Schreef' },
  { label: 'Playfair Display', value: '"Playfair Display", Georgia, serif', category: 'Schreef' },
  { label: 'Georgia', value: 'Georgia, serif', category: 'Schreef' },
  { label: 'Bricolage Grotesque', value: '"Bricolage Grotesque", sans-serif', category: 'Display' },
  { label: 'Oswald', value: '"Oswald", sans-serif', category: 'Display' },
  { label: 'Caveat (Handgeschreven)', value: '"Caveat", cursive', category: 'Display' },
  { label: 'JetBrains Mono', value: '"JetBrains Mono", monospace', category: 'Monospace' },
];

export const STANDARD_BACKGROUND_COLORS: { name: string; hex: string }[] = [
  { name: 'Helder wit', hex: '#FFFFFF' },
  { name: 'Zacht lichtgrijs', hex: '#F8FAFC' },
  { name: 'Warm papier', hex: '#FAF8F5' },
  { name: 'Crèmegeel', hex: '#FEFCE8' },
  { name: 'IJsblauw', hex: '#EFF6FF' },
  { name: 'Mintgroen', hex: '#ECFDF5' },
  { name: 'Zacht lavendel', hex: '#F5F3FF' },
  { name: 'Zacht perzik', hex: '#FFF7ED' },
  { name: 'Leisteengrijs', hex: '#1E293B' },
  { name: 'Diepnacht', hex: '#0F172A' },
  { name: 'Koningsblauw', hex: '#1E3A8A' },
  { name: 'Oceaanblauw', hex: '#0369A1' },
  { name: 'Bosgroen', hex: '#064E3B' },
  { name: 'Krijtbord', hex: '#14532D' },
  { name: 'Bordeaux', hex: '#7F1D1D' },
  { name: 'Diep paars', hex: '#3B0764' },
];

export const STANDARD_ELEMENT_COLORS: string[] = [
  '#0F172A',
  '#334155',
  '#64748B',
  '#FFFFFF',
  '#0284C7',
  '#2563EB',
  '#4F46E5',
  '#7C3AED',
  '#059669',
  '#16A34A',
  '#D97706',
  '#EA580C',
  '#DC2626',
  '#DB2777',
  '#FACC15',
  '#000000',
];

export interface SlideThemePreset {
  id: string;
  name: string;
  backgroundColor: string;
  titleColor: string;
  bodyColor: string;
  accentColor: string;
  titleFont: string;
  bodyFont: string;
}

export const SLIDE_THEMES: SlideThemePreset[] = [
  {
    id: 'clean_light',
    name: 'Helder Wit',
    backgroundColor: '#FFFFFF',
    titleColor: '#0F172A',
    bodyColor: '#475569',
    accentColor: '#0284C7',
    titleFont: '"Bricolage Grotesque", sans-serif',
    bodyFont: '"Plus Jakarta Sans", sans-serif',
  },
  {
    id: 'midnight',
    name: 'Donker Nacht',
    backgroundColor: '#0F172A',
    titleColor: '#F8FAFC',
    bodyColor: '#CBD5E1',
    accentColor: '#38BDF8',
    titleFont: '"Montserrat", sans-serif',
    bodyFont: '"DM Sans", sans-serif',
  },
  {
    id: 'ocean',
    name: 'Oceaanblauw',
    backgroundColor: '#EFF6FF',
    titleColor: '#1E3A8A',
    bodyColor: '#1E40AF',
    accentColor: '#2563EB',
    titleFont: '"Poppins", sans-serif',
    bodyFont: '"Plus Jakarta Sans", sans-serif',
  },
  {
    id: 'editorial',
    name: 'Warm Editorial',
    backgroundColor: '#FAF8F5',
    titleColor: '#1C1917',
    bodyColor: '#57534E',
    accentColor: '#D97706',
    titleFont: '"Playfair Display", Georgia, serif',
    bodyFont: '"Lora", Georgia, serif',
  },
  {
    id: 'forest',
    name: 'Bos & Natuur',
    backgroundColor: '#064E3B',
    titleColor: '#ECFDF5',
    bodyColor: '#A7F3D0',
    accentColor: '#34D399',
    titleFont: '"Bricolage Grotesque", sans-serif',
    bodyFont: '"DM Sans", sans-serif',
  },
  {
    id: 'chalkboard',
    name: 'Krijtbord',
    backgroundColor: '#14532D',
    titleColor: '#FEF9C3',
    bodyColor: '#DCFCE7',
    accentColor: '#FACC15',
    titleFont: '"Caveat", cursive',
    bodyFont: '"Plus Jakarta Sans", sans-serif',
  },
];

export type SlideLayoutId =
  | 'title'
  | 'title_body'
  | 'section'
  | 'two_columns'
  | 'title_image'
  | 'quote'
  | 'blank';

export const SLIDE_LAYOUTS: { id: SlideLayoutId; name: string; description: string }[] = [
  { id: 'title', name: 'Titeldia', description: 'Grote titel met ondertitel' },
  { id: 'title_body', name: 'Titel en inhoud', description: 'Koptekst met ruim tekstvak' },
  { id: 'section', name: 'Sectiekop', description: 'Opvallende tussenkop met accentbalk' },
  { id: 'two_columns', name: 'Twee kolommen', description: 'Titel met twee tekstvakken naast elkaar' },
  { id: 'title_image', name: 'Tekst + afbeelding', description: 'Uitleg links en afbeelding rechts' },
  { id: 'quote', name: 'Citaat / Kerncijfer', description: 'Centrale uitspraak of opvallend getal' },
  { id: 'blank', name: 'Lege dia', description: 'Alleen een blanco canvas' },
];

export const SHAPE_OPTIONS: { type: SlideShapeType; label: string }[] = [
  { type: 'rect', label: 'Rechthoek' },
  { type: 'rounded', label: 'Afgerond vak' },
  { type: 'circle', label: 'Cirkel / Ovaal' },
  { type: 'triangle', label: 'Driehoek' },
  { type: 'diamond', label: 'Ruit' },
  { type: 'arrow_right', label: 'Pijl naar rechts' },
  { type: 'star', label: 'Ster' },
  { type: 'callout', label: 'Tekstballon' },
  { type: 'line', label: 'Lijn / Scheidingslijn' },
];

function isDarkHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luma < 128;
}

export function createLayoutElements(layoutId: SlideLayoutId, bgHex = '#FFFFFF'): SlideElement[] {
  const dark = isDarkHex(bgHex);
  const titleColor = dark ? '#F8FAFC' : '#0F172A';
  const bodyColor = dark ? '#CBD5E1' : '#475569';
  const accentColor = dark ? '#38BDF8' : '#0284C7';

  switch (layoutId) {
    case 'title':
      return [
        {
          id: makeId('el'),
          kind: 'shape',
          x: 420,
          y: 132,
          width: 120,
          height: 6,
          zIndex: 1,
          backgroundColor: accentColor,
          shapeType: 'rounded',
          borderRadius: 99,
        },
        {
          id: makeId('el'),
          kind: 'text',
          x: 80,
          y: 164,
          width: 800,
          height: 110,
          zIndex: 2,
          text: 'Titel van de presentatie',
          fontFamily: '"Bricolage Grotesque", sans-serif',
          fontSize: 48,
          fontWeight: 'bold',
          textAlign: 'center',
          verticalAlign: 'middle',
          color: titleColor,
        },
        {
          id: makeId('el'),
          kind: 'text',
          x: 140,
          y: 288,
          width: 680,
          height: 76,
          zIndex: 2,
          text: 'Klik of dubbelklik om de ondertitel aan te passen',
          fontFamily: '"Plus Jakarta Sans", sans-serif',
          fontSize: 22,
          fontWeight: 'normal',
          textAlign: 'center',
          color: bodyColor,
        },
      ];
    case 'title_body':
      return [
        {
          id: makeId('el'),
          kind: 'text',
          x: 64,
          y: 44,
          width: 832,
          height: 72,
          zIndex: 2,
          text: 'Onderwerp van deze dia',
          fontFamily: '"Bricolage Grotesque", sans-serif',
          fontSize: 36,
          fontWeight: 'bold',
          textAlign: 'left',
          color: titleColor,
        },
        {
          id: makeId('el'),
          kind: 'shape',
          x: 64,
          y: 118,
          width: 832,
          height: 4,
          zIndex: 1,
          backgroundColor: accentColor,
          shapeType: 'line',
        },
        {
          id: makeId('el'),
          kind: 'text',
          x: 64,
          y: 144,
          width: 832,
          height: 330,
          zIndex: 2,
          text: '• Eerste belangrijke punt\n• Tweede punt met uitleg\n• Derde conclusie of opdracht',
          fontFamily: '"Plus Jakarta Sans", sans-serif',
          fontSize: 24,
          fontWeight: 'normal',
          lineHeight: 1.5,
          textAlign: 'left',
          color: bodyColor,
        },
      ];
    case 'section':
      return [
        {
          id: makeId('el'),
          kind: 'shape',
          x: 72,
          y: 205,
          width: 10,
          height: 130,
          zIndex: 1,
          backgroundColor: accentColor,
          shapeType: 'rounded',
          borderRadius: 6,
        },
        {
          id: makeId('el'),
          kind: 'text',
          x: 108,
          y: 196,
          width: 780,
          height: 90,
          zIndex: 2,
          text: 'Deel 1: Nieuw hoofdstuk',
          fontFamily: '"Bricolage Grotesque", sans-serif',
          fontSize: 44,
          fontWeight: 'bold',
          textAlign: 'left',
          color: titleColor,
        },
        {
          id: makeId('el'),
          kind: 'text',
          x: 108,
          y: 288,
          width: 740,
          height: 54,
          zIndex: 2,
          text: 'Korte toelichting over wat er in dit onderdeel aan bod komt',
          fontFamily: '"Plus Jakarta Sans", sans-serif',
          fontSize: 20,
          fontWeight: 'normal',
          textAlign: 'left',
          color: bodyColor,
        },
      ];
    case 'two_columns':
      return [
        {
          id: makeId('el'),
          kind: 'text',
          x: 64,
          y: 44,
          width: 832,
          height: 68,
          zIndex: 2,
          text: 'Vergelijking in twee kolommen',
          fontFamily: '"Bricolage Grotesque", sans-serif',
          fontSize: 34,
          fontWeight: 'bold',
          textAlign: 'left',
          color: titleColor,
        },
        {
          id: makeId('el'),
          kind: 'text',
          x: 64,
          y: 134,
          width: 396,
          height: 346,
          zIndex: 2,
          text: 'Kolom 1\n\n• Voordeel of kenmerk A\n• Extra toelichting',
          fontFamily: '"Plus Jakarta Sans", sans-serif',
          fontSize: 21,
          lineHeight: 1.45,
          textAlign: 'left',
          color: bodyColor,
          backgroundColor: dark ? '#1E293B' : '#F8FAFC',
          borderRadius: 14,
        },
        {
          id: makeId('el'),
          kind: 'text',
          x: 500,
          y: 134,
          width: 396,
          height: 346,
          zIndex: 2,
          text: 'Kolom 2\n\n• Voordeel of kenmerk B\n• Extra toelichting',
          fontFamily: '"Plus Jakarta Sans", sans-serif',
          fontSize: 21,
          lineHeight: 1.45,
          textAlign: 'left',
          color: bodyColor,
          backgroundColor: dark ? '#1E293B' : '#F8FAFC',
          borderRadius: 14,
        },
      ];
    case 'title_image':
      return [
        {
          id: makeId('el'),
          kind: 'text',
          x: 64,
          y: 52,
          width: 440,
          height: 82,
          zIndex: 2,
          text: 'Titel naast afbeelding',
          fontFamily: '"Bricolage Grotesque", sans-serif',
          fontSize: 34,
          fontWeight: 'bold',
          textAlign: 'left',
          color: titleColor,
        },
        {
          id: makeId('el'),
          kind: 'text',
          x: 64,
          y: 148,
          width: 440,
          height: 320,
          zIndex: 2,
          text: 'Voeg hier uitleg, context of een opdracht toe bij de afbeelding rechts.',
          fontFamily: '"Plus Jakarta Sans", sans-serif',
          fontSize: 21,
          lineHeight: 1.5,
          textAlign: 'left',
          color: bodyColor,
        },
        {
          id: makeId('el'),
          kind: 'image',
          x: 536,
          y: 64,
          width: 364,
          height: 412,
          zIndex: 2,
          imageUrl: '',
        },
      ];
    case 'quote':
      return [
        {
          id: makeId('el'),
          kind: 'text',
          x: 110,
          y: 132,
          width: 740,
          height: 190,
          zIndex: 2,
          text: '“Een sterk citaat of kerncijfer blijft het beste hangen.”',
          fontFamily: '"Playfair Display", Georgia, serif',
          fontSize: 40,
          fontStyle: 'italic',
          fontWeight: 'bold',
          textAlign: 'center',
          verticalAlign: 'middle',
          color: titleColor,
        },
        {
          id: makeId('el'),
          kind: 'text',
          x: 240,
          y: 344,
          width: 480,
          height: 52,
          zIndex: 2,
          text: '— Naam of bron',
          fontFamily: '"Plus Jakarta Sans", sans-serif',
          fontSize: 20,
          textAlign: 'center',
          color: accentColor,
        },
      ];
    case 'blank':
    default:
      return [];
  }
}

export function applyThemeToSlide(slide: SlideData, theme: SlideThemePreset): SlideData {
  if (slide.type === 'question' || slide.type === 'scoreboard') {
    return {
      ...slide,
      backgroundColor: theme.backgroundColor,
    };
  }
  const sortedBySize = [...(slide.elements || [])]
    .filter((e) => e.kind === 'text')
    .sort((a, b) => (b.fontSize || 24) - (a.fontSize || 24));
  const largestTextId = sortedBySize[0]?.id;

  return {
    ...slide,
    backgroundColor: theme.backgroundColor,
    elements: (slide.elements || []).map((el) => {
      if (el.kind === 'text') {
        const isHeading = el.id === largestTextId || (el.fontSize || 24) >= 32;
        return {
          ...el,
          color: isHeading ? theme.titleColor : theme.bodyColor,
          fontFamily: isHeading ? theme.titleFont : theme.bodyFont,
        };
      }
      if (el.kind === 'shape') {
        return {
          ...el,
          backgroundColor: theme.accentColor,
        };
      }
      return el;
    }),
  };
}

export function detectQuestionFromTexts(lines: string[]): {
  prompt: string;
  options: string[];
  questionType: 'abcd' | 'two_options';
} | null {
  const cleaned = lines
    .flatMap((block) => block.split(/\r?\n/))
    .map((l) => l.trim())
    .filter(Boolean);
  if (cleaned.length < 3) return null;

  const optRegex = /^([A-D]|[1-4])[\)\].:\-]\s+(.+)$/i;
  const matchedOpts: string[] = [];
  const nonOpts: string[] = [];

  for (const line of cleaned) {
    const m = line.match(optRegex);
    if (m && m[2]) {
      matchedOpts.push(m[2].trim().slice(0, 120));
    } else {
      nonOpts.push(line);
    }
  }

  if (matchedOpts.length >= 2 && matchedOpts.length <= 4 && nonOpts.length >= 1) {
    const prompt = nonOpts.join(' ').slice(0, 400);
    if (matchedOpts.length === 2) {
      return { prompt, options: matchedOpts, questionType: 'two_options' };
    }
    const padded = [
      matchedOpts[0] || 'Optie A',
      matchedOpts[1] || 'Optie B',
      matchedOpts[2] || 'Optie C',
      matchedOpts[3] || 'Optie D',
    ];
    return { prompt, options: padded, questionType: 'abcd' };
  }
  return null;
}

export function convertSlideBetweenContentAndQuestion(slide: SlideData): SlideData {
  if (slide.type === 'question' && slide.questionConfig) {
    const dark = isDarkHex(slide.backgroundColor || '#F8FAFC');
    const titleColor = dark ? '#F8FAFC' : '#0F172A';
    const bodyColor = dark ? '#CBD5E1' : '#334155';
    const labels =
      slide.questionConfig.questionType === 'two_options' ? ['1)', '2)'] : ['A)', 'B)', 'C)', 'D)'];
    const optLines = (slide.questionConfig.options || [])
      .map((o, idx) => `${labels[idx] || `${idx + 1})`} ${o}`)
      .join('\n');
    const elements: SlideElement[] = [
      {
        id: makeId('el'),
        kind: 'text',
        x: 64,
        y: 60,
        width: 832,
        height: 110,
        zIndex: 2,
        text: slide.questionConfig.prompt || slide.title,
        fontFamily: '"Bricolage Grotesque", sans-serif',
        fontSize: 34,
        fontWeight: 'bold',
        textAlign: 'left',
        color: titleColor,
      },
      {
        id: makeId('el'),
        kind: 'text',
        x: 64,
        y: 196,
        width: 832,
        height: 240,
        zIndex: 2,
        text: optLines,
        fontFamily: '"Plus Jakarta Sans", sans-serif',
        fontSize: 24,
        lineHeight: 1.5,
        textAlign: 'left',
        color: bodyColor,
      },
    ];
    if (slide.questionConfig.imageUrl) {
      elements.push({
        id: makeId('el'),
        kind: 'image',
        x: 560,
        y: 180,
        width: 320,
        height: 240,
        zIndex: 3,
        imageUrl: slide.questionConfig.imageUrl,
      });
    }
    return {
      id: slide.id,
      type: 'content',
      title: slide.title,
      backgroundColor: slide.backgroundColor || '#FFFFFF',
      backgroundImage: slide.backgroundImage || '',
      elements,
    };
  }

  // Convert content/other slide into question slide
  const textEls = [...(slide.elements || [])]
    .filter((e) => e.kind === 'text' && (e.text || '').trim().length > 0)
    .sort((a, b) => a.y - b.y);
  const firstImg = (slide.elements || []).find((e) => e.kind === 'image' && e.imageUrl);
  const detected = detectQuestionFromTexts(textEls.map((e) => e.text || ''));

  const prompt =
    detected?.prompt ||
    textEls[0]?.text?.trim().slice(0, 400) ||
    slide.title ||
    'Wat is het juiste antwoord?';
  const options =
    detected?.options ||
    (textEls.length >= 3
      ? [
          textEls[1]?.text?.trim().slice(0, 120) || 'Antwoord A',
          textEls[2]?.text?.trim().slice(0, 120) || 'Antwoord B',
          textEls[3]?.text?.trim().slice(0, 120) || 'Antwoord C',
          textEls[4]?.text?.trim().slice(0, 120) || 'Antwoord D',
        ]
      : ['Antwoord A', 'Antwoord B', 'Antwoord C', 'Antwoord D']);

  return {
    id: slide.id,
    type: 'question',
    title: slide.title || 'Quizvraag',
    backgroundColor: slide.backgroundColor || '#F8FAFC',
    backgroundImage: slide.backgroundImage || '',
    elements: [],
    questionConfig: {
      type: 'multiple_choice',
      questionType: detected?.questionType || 'abcd',
      prompt,
      imageUrl: firstImg?.imageUrl && !firstImg.imageUrl.startsWith('data:') ? firstImg.imageUrl : '',
      options,
      correctIndex: 0,
      timeLimitSec: 30,
      pointsEnabled: true,
      speedBonusEnabled: true,
      allowChangeAnswer: false,
      sendQuestionToAnswerRole: false,
    },
  };
}
