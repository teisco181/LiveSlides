import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, handleFirestoreError, OperationType, storage } from '../firebase/config';
import { PresentationData, SlideData, SlideElement, SlideType } from '../types/liveslides';

export function makeId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function createDefaultSlide(type: SlideType, index = 1): SlideData {
  const id = makeId('slide');
  if (type === 'question') {
    return {
      id,
      type: 'question',
      title: `Vraag ${index}`,
      backgroundColor: '#F8FAFC',
      backgroundImage: '',
      elements: [],
      questionConfig: {
        type: 'multiple_choice',
        questionType: 'abcd',
        prompt: 'Wat is het juiste antwoord op deze vraag?',
        imageUrl: '',
        options: ['Antwoord A', 'Antwoord B', 'Antwoord C', 'Antwoord D'],
        correctIndex: 0,
        timeLimitSec: 30,
        pointsEnabled: true,
        speedBonusEnabled: true,
        allowChangeAnswer: false,
        sendQuestionToAnswerRole: false,
      },
    };
  }
  if (type === 'answer_sheet') {
    return {
      id,
      type: 'answer_sheet',
      title: `Antwoordenblad ${index}`,
      backgroundColor: '#FFFFFF',
      backgroundImage: '',
      elements: [
        {
          id: makeId('el'),
          kind: 'text',
          x: 48,
          y: 32,
          width: 864,
          height: 56,
          zIndex: 2,
          text: 'Resultaten & uitleg',
          fontSize: 32,
          fontWeight: 'bold',
          textAlign: 'left',
          color: '#0F172A',
        },
        {
          id: makeId('el'),
          kind: 'results_chart',
          x: 48,
          y: 108,
          width: 540,
          height: 380,
          zIndex: 1,
        },
        {
          id: makeId('el'),
          kind: 'results_list',
          x: 612,
          y: 108,
          width: 300,
          height: 380,
          zIndex: 1,
        },
      ],
      answerSheetConfig: {
        linkedQuestionIds: [],
      },
    };
  }
  if (type === 'scoreboard') {
    return {
      id,
      type: 'scoreboard',
      title: `Scorebord ${index}`,
      backgroundColor: '#0F172A',
      backgroundImage: '',
      elements: [
        {
          id: makeId('el'),
          kind: 'text',
          x: 60,
          y: 36,
          width: 840,
          height: 64,
          zIndex: 2,
          text: 'Tussenstand & Ranglijst',
          fontSize: 36,
          fontWeight: 'bold',
          textAlign: 'center',
          color: '#FFFFFF',
        },
        {
          id: makeId('el'),
          kind: 'scoreboard_table',
          x: 110,
          y: 116,
          width: 740,
          height: 380,
          zIndex: 1,
        },
      ],
      scoreboardConfig: {
        topN: 5,
      },
    };
  }
  return {
    id,
    type: 'content',
    title: `Dia ${index}`,
    backgroundColor: '#FFFFFF',
    backgroundImage: '',
    elements: [
      {
        id: makeId('el'),
        kind: 'text',
        x: 72,
        y: 140,
        width: 816,
        height: 90,
        zIndex: 2,
        text: 'Welkom bij deze les',
        fontSize: 44,
        fontWeight: 'bold',
        textAlign: 'center',
        color: '#0F172A',
      },
      {
        id: makeId('el'),
        kind: 'text',
        x: 120,
        y: 250,
        width: 720,
        height: 80,
        zIndex: 1,
        text: 'Dubbelklik om deze tekst aan te passen of voeg elementen toe.',
        fontSize: 22,
        fontWeight: 'normal',
        textAlign: 'center',
        color: '#475569',
      },
    ],
  };
}

export function sanitizeSlidePayload(slide: SlideData): Record<string, unknown> {
  const cleanElements: SlideElement[] = (slide.elements || []).slice(0, 80).map((el, idx) => {
    const cleaned: SlideElement = {
      id: el.id || makeId('el'),
      kind: el.kind,
      x: Math.round(Number(el.x) || 0),
      y: Math.round(Number(el.y) || 0),
      width: Math.max(20, Math.round(Number(el.width) || 160)),
      height: Math.max(8, Math.round(Number(el.height) || 60)),
      zIndex: Number.isFinite(el.zIndex) ? el.zIndex : idx + 1,
    };
    if (el.text !== undefined) cleaned.text = String(el.text).slice(0, 2000);
    if (el.fontFamily !== undefined) cleaned.fontFamily = String(el.fontFamily).slice(0, 80);
    if (el.fontSize !== undefined) cleaned.fontSize = Math.max(8, Math.min(160, Number(el.fontSize) || 24));
    if (el.fontWeight !== undefined) cleaned.fontWeight = el.fontWeight;
    if (el.fontStyle !== undefined) cleaned.fontStyle = el.fontStyle;
    if (el.textDecoration !== undefined) cleaned.textDecoration = el.textDecoration;
    if (el.lineHeight !== undefined) cleaned.lineHeight = Math.max(0.9, Math.min(2.5, Number(el.lineHeight) || 1.25));
    if (el.textAlign !== undefined) cleaned.textAlign = el.textAlign;
    if (el.verticalAlign !== undefined) cleaned.verticalAlign = el.verticalAlign;
    if (el.color !== undefined) cleaned.color = String(el.color).slice(0, 32);
    if (el.backgroundColor !== undefined) cleaned.backgroundColor = String(el.backgroundColor).slice(0, 32);
    if (el.borderColor !== undefined) cleaned.borderColor = String(el.borderColor).slice(0, 32);
    if (el.borderWidth !== undefined) cleaned.borderWidth = Math.max(0, Math.min(20, Number(el.borderWidth) || 0));
    if (el.borderRadius !== undefined) cleaned.borderRadius = Number(el.borderRadius) || 0;
    if (el.opacity !== undefined) cleaned.opacity = Math.max(0.05, Math.min(1, Number(el.opacity) || 1));
    if (el.rotation !== undefined) cleaned.rotation = Math.max(-180, Math.min(180, Math.round(Number(el.rotation) || 0)));
    if (el.shadow !== undefined) cleaned.shadow = Boolean(el.shadow);
    if (el.imageUrl !== undefined) {
      const rawUrl = String(el.imageUrl);
      cleaned.imageUrl = rawUrl.startsWith('data:image/')
        ? rawUrl.slice(0, 240000)
        : rawUrl.slice(0, 2048);
    }
    if (el.shapeType !== undefined) cleaned.shapeType = el.shapeType;
    return cleaned;
  });

  const payload: Record<string, unknown> = {
    id: slide.id,
    type: slide.type,
    title: String(slide.title || 'Naamloze dia').slice(0, 140),
    backgroundColor: String(slide.backgroundColor || '#FFFFFF').slice(0, 32),
    backgroundImage: String(slide.backgroundImage || '').slice(0, 2048),
    elements: cleanElements,
    updatedAt: serverTimestamp(),
  };

  if (slide.type === 'question' && slide.questionConfig) {
    const qc = slide.questionConfig;
    const isTwo = qc.questionType === 'two_options';
    const rawOpts = qc.options || [];
    const opts = isTwo
      ? [rawOpts[0] || 'Optie 1', rawOpts[1] || 'Optie 2']
      : [
          rawOpts[0] || 'Optie A',
          rawOpts[1] || 'Optie B',
          rawOpts[2] || 'Optie C',
          rawOpts[3] || 'Optie D',
        ];
    payload.questionConfig = {
      type: 'multiple_choice',
      questionType: qc.questionType,
      prompt: String(qc.prompt || '').slice(0, 400),
      imageUrl: String(qc.imageUrl || '').slice(0, 2048),
      options: opts.map((o) => String(o).slice(0, 120)),
      correctIndex: Math.min(opts.length - 1, Math.max(0, Number(qc.correctIndex) || 0)),
      timeLimitSec: Math.min(600, Math.max(0, Number(qc.timeLimitSec) || 0)),
      pointsEnabled: Boolean(qc.pointsEnabled),
      speedBonusEnabled: Boolean(qc.speedBonusEnabled),
      allowChangeAnswer: Boolean(qc.allowChangeAnswer),
      sendQuestionToAnswerRole: Boolean(qc.sendQuestionToAnswerRole),
    };
  }

  if (slide.type === 'answer_sheet') {
    payload.answerSheetConfig = {
      linkedQuestionIds: (slide.answerSheetConfig?.linkedQuestionIds || []).slice(0, 30),
    };
  }

  if (slide.type === 'scoreboard') {
    payload.scoreboardConfig = {
      topN: slide.scoreboardConfig?.topN === 10 ? 10 : 5,
    };
  }

  return payload;
}

export async function listUserPresentations(ownerUid: string): Promise<PresentationData[]> {
  const path = 'presentations';
  try {
    const q = query(collection(db, path), where('ownerUid', '==', ownerUid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PresentationData, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createPresentation(
  ownerUid: string,
  ownerName: string,
  title: string,
  withSampleContent = false,
  starterTheme?: {
    backgroundColor: string;
    titleColor: string;
    bodyColor: string;
    titleFont: string;
    bodyFont: string;
  }
): Promise<string> {
  const presentationId = makeId('pres');
  const slides: SlideData[] = [];

  if (withSampleContent) {
    const intro = createDefaultSlide('content', 1);
    intro.title = 'Introductie';
    intro.backgroundColor = '#EFF6FF';
    intro.elements[0].text = 'Nederland & Waterbeheer';
    intro.elements[1].text = 'Interactieve quiz en uitleg via LiveSlides';

    const q1 = createDefaultSlide('question', 2);
    q1.title = 'Vraag 1: Polders';
    if (q1.questionConfig) {
      q1.questionConfig.prompt = 'Welk percentage van Nederland ligt ongeveer onder zeeniveau?';
      q1.questionConfig.options = ['Ongeveer 10%', 'Ongeveer 26%', 'Ongeveer 55%', 'Ongeveer 75%'];
      q1.questionConfig.correctIndex = 1;
      q1.questionConfig.timeLimitSec = 25;
    }

    const ans1 = createDefaultSlide('answer_sheet', 3);
    ans1.title = 'Uitleg bij vraag 1';
    ans1.elements[0].text = 'Ongeveer 26% ligt onder zeeniveau';
    ans1.answerSheetConfig = { linkedQuestionIds: [q1.id] };

    const q2 = createDefaultSlide('question', 4);
    q2.title = 'Vraag 2: Deltawerken';
    if (q2.questionConfig) {
      q2.questionConfig.questionType = 'two_options';
      q2.questionConfig.prompt = 'Waar of onwaar: De Maeslantkering bij Hoek van Holland kan automatisch sluiten bij hoogwater.';
      q2.questionConfig.options = ['Waar', 'Onwaar'];
      q2.questionConfig.correctIndex = 0;
      q2.questionConfig.timeLimitSec = 20;
    }

    const board = createDefaultSlide('scoreboard', 5);
    board.title = 'Eindstand';
    slides.push(intro, q1, ans1, q2, board);
  } else {
    const first = createDefaultSlide('content', 1);
    if (starterTheme) {
      first.backgroundColor = starterTheme.backgroundColor;
      if (first.elements[0]) {
        first.elements[0].color = starterTheme.titleColor;
        first.elements[0].fontFamily = starterTheme.titleFont;
      }
      if (first.elements[1]) {
        first.elements[1].color = starterTheme.bodyColor;
        first.elements[1].fontFamily = starterTheme.bodyFont;
      }
    }
    slides.push(first);
  }

  const presRef = doc(db, 'presentations', presentationId);
  try {
    await setDoc(presRef, {
      title: title.trim().slice(0, 120) || 'Nieuwe presentatie',
      ownerUid,
      ownerName: ownerName.slice(0, 120) || 'Host',
      slideOrder: slides.map((s) => s.id),
      defaultPointsEnabled: true,
      defaultSpeedBonus: true,
      defaultAllowChangeAnswer: false,
      defaultSendQuestionToAnswerRole: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const batch = writeBatch(db);
    for (const slide of slides) {
      const sRef = doc(db, 'presentations', presentationId, 'slides', slide.id);
      batch.set(sRef, sanitizeSlidePayload(slide));
    }
    await batch.commit();
    return presentationId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `presentations/${presentationId}`);
  }
}

export async function getPresentationWithSlides(
  presentationId: string
): Promise<{ presentation: PresentationData; slides: SlideData[] } | null> {
  const presPath = `presentations/${presentationId}`;
  try {
    const presSnap = await getDoc(doc(db, 'presentations', presentationId));
    if (!presSnap.exists()) return null;
    const presentation = {
      id: presSnap.id,
      ...(presSnap.data() as Omit<PresentationData, 'id'>),
    };
    const slidesSnap = await getDocs(
      query(collection(db, 'presentations', presentationId, 'slides'), limit(200))
    );
    const byId = new Map<string, SlideData>();
    slidesSnap.docs.forEach((d) => {
      byId.set(d.id, { ...(d.data() as SlideData), id: d.id });
    });
    const ordered: SlideData[] = [];
    for (const id of presentation.slideOrder || []) {
      const found = byId.get(id);
      if (found) {
        ordered.push(found);
        byId.delete(id);
      }
    }
    byId.forEach((s) => ordered.push(s));
    return { presentation, slides: ordered };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, presPath);
  }
}

export async function updatePresentationMeta(
  presentationId: string,
  updates: Partial<
    Pick<
      PresentationData,
      | 'title'
      | 'slideOrder'
      | 'defaultPointsEnabled'
      | 'defaultSpeedBonus'
      | 'defaultAllowChangeAnswer'
      | 'defaultSendQuestionToAnswerRole'
    >
  >
): Promise<void> {
  const path = `presentations/${presentationId}`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.title !== undefined) clean.title = updates.title.trim().slice(0, 120) || 'Naamloze presentatie';
    if (updates.slideOrder !== undefined) clean.slideOrder = updates.slideOrder.slice(0, 200);
    if (updates.defaultPointsEnabled !== undefined) clean.defaultPointsEnabled = Boolean(updates.defaultPointsEnabled);
    if (updates.defaultSpeedBonus !== undefined) clean.defaultSpeedBonus = Boolean(updates.defaultSpeedBonus);
    if (updates.defaultAllowChangeAnswer !== undefined) clean.defaultAllowChangeAnswer = Boolean(updates.defaultAllowChangeAnswer);
    if (updates.defaultSendQuestionToAnswerRole !== undefined) clean.defaultSendQuestionToAnswerRole = Boolean(updates.defaultSendQuestionToAnswerRole);
    await updateDoc(doc(db, 'presentations', presentationId), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveSlide(presentationId: string, slide: SlideData): Promise<void> {
  const path = `presentations/${presentationId}/slides/${slide.id}`;
  try {
    await setDoc(doc(db, 'presentations', presentationId, 'slides', slide.id), sanitizeSlidePayload(slide));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteSlide(presentationId: string, slideId: string): Promise<void> {
  const path = `presentations/${presentationId}/slides/${slideId}`;
  try {
    await deleteDoc(doc(db, 'presentations', presentationId, 'slides', slideId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function duplicatePresentation(
  sourceId: string,
  ownerUid: string,
  ownerName: string
): Promise<string> {
  const loaded = await getPresentationWithSlides(sourceId);
  if (!loaded) throw new Error('Presentatie niet gevonden');
  const newId = makeId('pres');
  const idMap = new Map<string, string>();
  const clonedSlides = loaded.slides.map((s) => {
    const nid = makeId('slide');
    idMap.set(s.id, nid);
    return { ...s, id: nid };
  });
  // Remap answer_sheet linkedQuestionIds
  const finalSlides = clonedSlides.map((s) => {
    if (s.type === 'answer_sheet' && s.answerSheetConfig) {
      return {
        ...s,
        answerSheetConfig: {
          linkedQuestionIds: s.answerSheetConfig.linkedQuestionIds.map((qid) => idMap.get(qid) || qid),
        },
      };
    }
    return s;
  });

  try {
    await setDoc(doc(db, 'presentations', newId), {
      title: `${loaded.presentation.title} (kopie)`.slice(0, 120),
      ownerUid,
      ownerName: ownerName.slice(0, 120) || 'Host',
      slideOrder: finalSlides.map((s) => s.id),
      defaultPointsEnabled: loaded.presentation.defaultPointsEnabled,
      defaultSpeedBonus: loaded.presentation.defaultSpeedBonus,
      defaultAllowChangeAnswer: loaded.presentation.defaultAllowChangeAnswer,
      defaultSendQuestionToAnswerRole: loaded.presentation.defaultSendQuestionToAnswerRole,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const batch = writeBatch(db);
    for (const s of finalSlides) {
      batch.set(doc(db, 'presentations', newId, 'slides', s.id), sanitizeSlidePayload(s));
    }
    await batch.commit();
    return newId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `presentations/${newId}`);
  }
}

export async function deletePresentation(presentationId: string): Promise<void> {
  const path = `presentations/${presentationId}`;
  try {
    const slidesSnap = await getDocs(query(collection(db, 'presentations', presentationId, 'slides'), limit(200)));
    const batch = writeBatch(db);
    slidesSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'presentations', presentationId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function uploadSlideImage(ownerUid: string, file: File): Promise<string> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 60);
  const storageRef = ref(storage, `slides/${ownerUid}/${Date.now()}_${safeName}`);
  await uploadBytes(storageRef, file);
  return await getDownloadURL(storageRef);
}

async function compressBlobToDataUrl(blob: Blob, maxBytes = 180000): Promise<string> {
  const bitmapUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Afbeelding kon niet worden verwerkt.'));
      el.src = bitmapUrl;
    });

    const maxDim = 960;
    let width = img.naturalWidth || 960;
    let height = img.naturalHeight || 540;
    if (width > maxDim || height > maxDim) {
      const ratio = Math.min(maxDim / width, maxDim / height);
      width = Math.max(1, Math.round(width * ratio));
      height = Math.max(1, Math.round(height * ratio));
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas niet beschikbaar');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const qualities = [0.8, 0.65, 0.5, 0.35];
    for (const q of qualities) {
      const dataUrl = canvas.toDataURL('image/jpeg', q);
      if (dataUrl.length <= maxBytes) return dataUrl;
    }

    // Extra downscale if still large
    const smallCanvas = document.createElement('canvas');
    smallCanvas.width = Math.max(1, Math.round(width * 0.65));
    smallCanvas.height = Math.max(1, Math.round(height * 0.65));
    const sCtx = smallCanvas.getContext('2d');
    if (sCtx) {
      sCtx.fillStyle = '#FFFFFF';
      sCtx.fillRect(0, 0, smallCanvas.width, smallCanvas.height);
      sCtx.drawImage(canvas, 0, 0, smallCanvas.width, smallCanvas.height);
      return smallCanvas.toDataURL('image/jpeg', 0.55).slice(0, maxBytes);
    }
    return canvas.toDataURL('image/jpeg', 0.35).slice(0, maxBytes);
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

export async function uploadSlideImageWithFallback(
  ownerUid: string,
  blobOrFile: Blob,
  filename: string
): Promise<{ url: string; usedStorage: boolean }> {
  const file =
    blobOrFile instanceof File
      ? blobOrFile
      : new File([blobOrFile], filename, { type: blobOrFile.type || 'image/jpeg' });
  try {
    const uploadPromise = uploadSlideImage(ownerUid, file);
    const timeoutPromise = new Promise<never>((_, reject) =>
      window.setTimeout(() => reject(new Error('Storage timeout')), 6000)
    );
    const url = await Promise.race([uploadPromise, timeoutPromise]);
    return { url, usedStorage: true };
  } catch {
    const dataUrl = await compressBlobToDataUrl(file);
    return { url: dataUrl, usedStorage: false };
  }
}

export async function createPresentationWithSlides(
  ownerUid: string,
  ownerName: string,
  title: string,
  slides: SlideData[]
): Promise<string> {
  const presentationId = makeId('pres');
  const finalSlides = slides.length > 0 ? slides : [createDefaultSlide('content', 1)];
  const presRef = doc(db, 'presentations', presentationId);
  try {
    await setDoc(presRef, {
      title: title.trim().slice(0, 120) || 'Geïmporteerde presentatie',
      ownerUid,
      ownerName: ownerName.slice(0, 120) || 'Host',
      slideOrder: finalSlides.map((s) => s.id),
      defaultPointsEnabled: true,
      defaultSpeedBonus: true,
      defaultAllowChangeAnswer: false,
      defaultSendQuestionToAnswerRole: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (let i = 0; i < finalSlides.length; i += 20) {
      const chunk = finalSlides.slice(i, i + 20);
      const batch = writeBatch(db);
      for (const slide of chunk) {
        const sRef = doc(db, 'presentations', presentationId, 'slides', slide.id);
        batch.set(sRef, sanitizeSlidePayload(slide));
      }
      await batch.commit();
    }
    return presentationId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `presentations/${presentationId}`);
  }
}

export async function appendSlidesToPresentation(
  presentationId: string,
  newSlideOrder: string[],
  newSlides: SlideData[]
): Promise<void> {
  try {
    for (let i = 0; i < newSlides.length; i += 20) {
      const chunk = newSlides.slice(i, i + 20);
      const batch = writeBatch(db);
      for (const slide of chunk) {
        const sRef = doc(db, 'presentations', presentationId, 'slides', slide.id);
        batch.set(sRef, sanitizeSlidePayload(slide));
      }
      await batch.commit();
    }
    await updatePresentationMeta(presentationId, { slideOrder: newSlideOrder });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `presentations/${presentationId}/slides`);
  }
}
