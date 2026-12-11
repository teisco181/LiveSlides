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
import { db, handleFirestoreError, OperationType, sha256Hex, timestampToMillis } from '../firebase/config';
import {
  AnswerData,
  AnswerSheetQuestionSummary,
  LiveDisplayData,
  LiveQuestionData,
  ParticipantData,
  ParticipantRole,
  PresentationData,
  ScoreboardEntry,
  SessionData,
  SessionSettings,
  SlideData,
} from '../types/liveslides';
import { sanitizeSlidePayload } from './presentationService';

export function generateSessionCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export function computeAnswerSheetResults(
  deckSlides: SlideData[],
  linkedQuestionIds: string[],
  answers: AnswerData[],
  answerKeyMap: Record<string, number>
): AnswerSheetQuestionSummary[] {
  const targets = linkedQuestionIds.length
    ? deckSlides.filter((s) => s.type === 'question' && linkedQuestionIds.includes(s.id))
    : deckSlides.filter((s) => s.type === 'question').slice(0, 1);

  return targets.map((qSlide) => {
    const qc = qSlide.questionConfig;
    const options = qc?.options || ['A', 'B', 'C', 'D'];
    const counts = options.map(() => 0);
    const correctIndex =
      typeof answerKeyMap[qSlide.id] === 'number'
        ? answerKeyMap[qSlide.id]
        : qc?.correctIndex ?? 0;

    const qAnswers = answers.filter((a) => a.questionId === qSlide.id);
    const correctNames: string[] = [];

    qAnswers.forEach((a) => {
      if (a.selectedIndex >= 0 && a.selectedIndex < counts.length) {
        counts[a.selectedIndex] += 1;
      }
      if (a.selectedIndex === correctIndex) {
        correctNames.push(a.participantName);
      }
    });

    return {
      questionId: qSlide.id,
      prompt: qc?.prompt || qSlide.title,
      questionType: qc?.questionType || 'abcd',
      options,
      counts,
      correctIndex,
      totalAnswers: qAnswers.length,
      correctNames: correctNames.slice(0, 40),
    };
  });
}

export function computeScoreboardEntries(
  participants: ParticipantData[],
  topN: 5 | 10 = 5
): ScoreboardEntry[] {
  const players = participants
    .filter((p) => !p.removed && p.role === 'meedoen')
    .sort((a, b) => (b.score || 0) - (a.score || 0) || a.name.localeCompare(b.name));

  return players.slice(0, topN).map((p, idx) => ({
    uid: p.uid,
    name: p.name,
    score: p.score || 0,
    rank: idx + 1,
  }));
}

export function buildLiveDisplayPayload(
  slide: SlideData,
  slideIndex: number,
  extras?: {
    answerSheetResults?: AnswerSheetQuestionSummary[];
    scoreboardEntries?: ScoreboardEntry[];
  }
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    slideId: slide.id,
    slideIndex,
    type: slide.type,
    title: String(slide.title || '').slice(0, 140),
    backgroundColor: String(slide.backgroundColor || '#FFFFFF').slice(0, 32),
    backgroundImage: String(slide.backgroundImage || '').slice(0, 2048),
    elements: (slide.elements || []).slice(0, 80),
    updatedAt: serverTimestamp(),
  };

  if (slide.type === 'question' && slide.questionConfig) {
    // STRICTLY strip correctIndex from live/display!
    payload.questionPrompt = String(slide.questionConfig.prompt || '').slice(0, 400);
    payload.questionImage = String(slide.questionConfig.imageUrl || '').slice(0, 2048);
    payload.questionOptions = (slide.questionConfig.options || []).slice(0, 4);
    payload.questionType = slide.questionConfig.questionType;
  }

  if (slide.type === 'answer_sheet') {
    payload.answerSheetResults = (extras?.answerSheetResults || []).slice(0, 50);
  }

  if (slide.type === 'scoreboard') {
    payload.scoreboardEntries = (extras?.scoreboardEntries || []).slice(0, 20);
  }

  return payload;
}

export async function startSession(
  presentation: PresentationData,
  slides: SlideData[],
  hostUid: string,
  pinCode: string
): Promise<string> {
  let code = generateSessionCode();
  for (let i = 0; i < 5; i++) {
    const existing = await getDoc(doc(db, 'sessions', code));
    if (!existing.exists()) break;
    code = generateSessionCode();
  }

  const firstSlide = slides[0];
  const settings: SessionSettings = {
    pointsEnabled: Boolean(presentation.defaultPointsEnabled),
    speedBonusEnabled: Boolean(presentation.defaultSpeedBonus),
    allowChangeAnswer: Boolean(presentation.defaultAllowChangeAnswer),
    sendQuestionToAnswerRole: Boolean(presentation.defaultSendQuestionToAnswerRole),
  };

  const answerKeys: Record<string, number> = {};
  slides.forEach((s) => {
    if (s.type === 'question' && s.questionConfig) {
      answerKeys[s.id] = s.questionConfig.correctIndex;
    }
  });

  const pinHash = await sha256Hex(`${code}:${pinCode.trim()}`);

  try {
    await setDoc(doc(db, 'sessions', code), {
      code,
      presentationId: presentation.id,
      presentationTitle: presentation.title.slice(0, 120),
      hostUid,
      status: 'waiting',
      hostSlideIndex: 0,
      hostSlideId: firstSlide ? firstSlide.id : '',
      slideCount: slides.length,
      slideOrder: slides.map((s) => s.id),
      blackScreen: false,
      screenMode: 'join',
      isJoinOpen: true,
      settings,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const batch = writeBatch(db);
    batch.set(doc(db, 'sessions', code, 'secrets', 'pin'), {
      pinHash,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'sessions', code, 'secrets', 'answerKey'), {
      answersBySlide: answerKeys,
      updatedAt: serverTimestamp(),
    });
    slides.forEach((s) => {
      batch.set(doc(db, 'sessions', code, 'deck', s.id), sanitizeSlidePayload(s));
    });
    if (firstSlide) {
      batch.set(
        doc(db, 'sessions', code, 'live', 'display'),
        buildLiveDisplayPayload(firstSlide, 0, {
          answerSheetResults: firstSlide.type === 'answer_sheet' ? [] : undefined,
          scoreboardEntries: firstSlide.type === 'scoreboard' ? [] : undefined,
        })
      );
    }
    await batch.commit();
    return code;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `sessions/${code}`);
  }
}

export async function pushSlideToLive(
  code: string,
  slide: SlideData,
  slideIndex: number,
  extras?: {
    answerSheetResults?: AnswerSheetQuestionSummary[];
    scoreboardEntries?: ScoreboardEntry[];
  }
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'sessions', code), {
      status: 'active',
      hostSlideIndex: slideIndex,
      hostSlideId: slide.id,
      blackScreen: false,
      screenMode: 'slide',
      updatedAt: serverTimestamp(),
    });
    batch.set(
      doc(db, 'sessions', code, 'live', 'display'),
      buildLiveDisplayPayload(slide, slideIndex, extras)
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `sessions/${code}/live/display`);
  }
}

export async function setSessionScreenMode(
  code: string,
  screenMode: 'join' | 'slide' | 'black',
  extra?: Partial<Pick<SessionData, 'status' | 'blackScreen' | 'isJoinOpen'>>
): Promise<void> {
  try {
    const payload: Record<string, unknown> = {
      screenMode,
      blackScreen: screenMode === 'black',
      updatedAt: serverTimestamp(),
    };
    if (extra?.status) payload.status = extra.status;
    if (extra?.blackScreen !== undefined) payload.blackScreen = extra.blackScreen;
    if (extra?.isJoinOpen !== undefined) payload.isJoinOpen = extra.isJoinOpen;
    await updateDoc(doc(db, 'sessions', code), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `sessions/${code}`);
  }
}

export async function startLiveQuestion(
  code: string,
  slide: SlideData,
  slideIndex: number,
  sessionSettings: SessionSettings
): Promise<void> {
  if (slide.type !== 'question' || !slide.questionConfig) return;
  const qc = slide.questionConfig;
  const labels = qc.questionType === 'two_options' ? ['1', '2'] : ['A', 'B', 'C', 'D'];
  const options = qc.options.slice(0, labels.length).map((text, idx) => ({
    label: labels[idx],
    text: String(text || '').slice(0, 120),
  }));

  const sendPrompt = qc.sendQuestionToAnswerRole || sessionSettings.sendQuestionToAnswerRole;

  try {
    // Also make sure hoofdscherm is showing this question slide
    await pushSlideToLive(code, slide, slideIndex);
    await setDoc(doc(db, 'sessions', code, 'live', 'question'), {
      questionId: slide.id,
      slideIndex,
      questionType: qc.questionType,
      prompt: sendPrompt ? String(qc.prompt || '').slice(0, 400) : '',
      options,
      status: 'gestart',
      allowChangeAnswer: Boolean(qc.allowChangeAnswer ?? sessionSettings.allowChangeAnswer),
      pointsEnabled: Boolean(qc.pointsEnabled ?? sessionSettings.pointsEnabled),
      speedBonusEnabled: Boolean(qc.speedBonusEnabled ?? sessionSettings.speedBonusEnabled),
      timeLimitSec: Math.max(0, Number(qc.timeLimitSec) || 0),
      correctIndex: -1,
      startedAt: serverTimestamp(),
      endedAt: null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `sessions/${code}/live/question`);
  }
}

export async function endLiveQuestion(
  code: string,
  liveQuestion: LiveQuestionData,
  correctIndex: number,
  participants: ParticipantData[],
  answers: AnswerData[]
): Promise<void> {
  try {
    await updateDoc(doc(db, 'sessions', code, 'live', 'question'), {
      status: 'beëindigd',
      correctIndex,
      endedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const qAnswers = answers.filter((a) => a.questionId === liveQuestion.questionId);
    const answerByUid = new Map<string, AnswerData>();
    qAnswers.forEach((a) => answerByUid.set(a.uid, a));

    const startMs = timestampToMillis(liveQuestion.startedAt) || Date.now() - 10000;
    const nowMs = Date.now();
    const maxWindowMs = Math.max(10000, (liveQuestion.timeLimitSec || 30) * 1000);

    const players = participants.filter((p) => !p.removed && p.role === 'meedoen');
    const updatedScores = players.map((p) => {
      const ans = answerByUid.get(p.uid);
      let delta = 0;
      let result: 'none' | 'correct' | 'wrong' = 'none';
      if (ans) {
        if (ans.selectedIndex === correctIndex) {
          result = 'correct';
          if (liveQuestion.pointsEnabled) {
            if (liveQuestion.speedBonusEnabled) {
              const ansMs = timestampToMillis(ans.answeredAt) || nowMs;
              const elapsed = Math.max(0, ansMs - startMs);
              const ratio = Math.max(0, Math.min(1, 1 - elapsed / maxWindowMs));
              delta = Math.round(500 + 500 * ratio);
            } else {
              delta = 1000;
            }
          }
        } else {
          result = 'wrong';
        }
      }
      return {
        participant: p,
        newScore: (p.score || 0) + delta,
        delta,
        result,
      };
    });

    // Compute ranks after score updates
    const sorted = [...updatedScores].sort(
      (a, b) => b.newScore - a.newScore || a.participant.name.localeCompare(b.participant.name)
    );
    const rankMap = new Map<string, number>();
    sorted.forEach((item, idx) => rankMap.set(item.participant.uid, idx + 1));

    const batch = writeBatch(db);
    updatedScores.forEach((item) => {
      batch.update(doc(db, 'sessions', code, 'participants', item.participant.uid), {
        score: item.newScore,
        lastDelta: item.delta,
        lastResult: item.result,
        lastRank: rankMap.get(item.participant.uid) || 1,
      });
    });

    // Also update non-meedoen answerers with result feedback only (score stays 0)
    participants
      .filter((p) => !p.removed && p.role !== 'meedoen')
      .forEach((p) => {
        const ans = answerByUid.get(p.uid);
        const result: 'none' | 'correct' | 'wrong' = ans
          ? ans.selectedIndex === correctIndex
            ? 'correct'
            : 'wrong'
          : 'none';
        batch.update(doc(db, 'sessions', code, 'participants', p.uid), {
          lastDelta: 0,
          lastResult: result,
        });
      });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `sessions/${code}/live/question`);
  }
}

export async function clearQuestionAnswers(code: string, questionId: string): Promise<void> {
  try {
    const q = query(
      collection(db, 'sessions', code, 'answers'),
      where('questionId', '==', questionId),
      limit(500)
    );
    const snap = await getDocs(q);
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'sessions', code, 'live', 'question'));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `sessions/${code}/answers`);
  }
}

export async function joinSession(
  code: string,
  uid: string,
  name: string,
  role: ParticipantRole,
  pinCode?: string
): Promise<void> {
  const cleanName = name.trim().slice(0, 40);
  if (!cleanName) throw new Error('Vul je naam in.');
  const partRef = doc(db, 'sessions', code, 'participants', uid);
  const existing = await getDoc(partRef).catch(() => null);
  const pinProof = role === 'bestuur' && pinCode ? await sha256Hex(`${code}:${pinCode.trim()}`) : '';

  try {
    if (existing && existing.exists()) {
      const data = existing.data() as ParticipantData;
      if (data.removed) {
        throw new Error('Je bent uit deze sessie verwijderd door de host.');
      }
      if (role === 'bestuur' && data.role !== 'bestuur') {
        await updateDoc(partRef, {
          role: 'bestuur',
          pinProof,
          lastSeen: serverTimestamp(),
        });
      } else {
        await updateDoc(partRef, {
          name: cleanName,
          lastSeen: serverTimestamp(),
        });
      }
      return;
    }

    await setDoc(partRef, {
      uid,
      name: cleanName,
      role,
      score: 0,
      lastRank: 0,
      lastDelta: 0,
      lastResult: 'none',
      removed: false,
      pinProof,
      lastSeen: serverTimestamp(),
      joinedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `sessions/${code}/participants/${uid}`);
  }
}

export async function sendHeartbeat(code: string, uid: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'sessions', code, 'participants', uid), {
      lastSeen: serverTimestamp(),
    });
  } catch {
    // Heartbeat failures handled cleanly by connection monitor
  }
}

export async function claimBestuurWithPin(code: string, uid: string, pinCode: string): Promise<void> {
  const pinProof = await sha256Hex(`${code}:${pinCode.trim()}`);
  try {
    await updateDoc(doc(db, 'sessions', code, 'participants', uid), {
      role: 'bestuur',
      pinProof,
      lastSeen: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `sessions/${code}/participants/${uid}`);
  }
}

export async function updateParticipantByControl(
  code: string,
  targetUid: string,
  updates: Partial<Pick<ParticipantData, 'name' | 'role' | 'removed'>>
): Promise<void> {
  try {
    const clean: Record<string, unknown> = {};
    if (updates.name !== undefined) clean.name = updates.name.trim().slice(0, 40) || 'Deelnemer';
    if (updates.role !== undefined) clean.role = updates.role;
    if (updates.removed !== undefined) clean.removed = Boolean(updates.removed);
    await updateDoc(doc(db, 'sessions', code, 'participants', targetUid), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `sessions/${code}/participants/${targetUid}`);
  }
}

export async function submitAnswer(
  code: string,
  uid: string,
  questionId: string,
  selectedIndex: number,
  participantName: string,
  participantRole: ParticipantRole,
  isUpdate: boolean
): Promise<void> {
  const answerId = `${uid}_${questionId}`;
  const ref = doc(db, 'sessions', code, 'answers', answerId);
  try {
    if (isUpdate) {
      await updateDoc(ref, {
        selectedIndex,
        participantName: participantName.slice(0, 40),
        participantRole,
        answeredAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid,
        questionId,
        selectedIndex,
        participantName: participantName.slice(0, 40),
        participantRole,
        answeredAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `sessions/${code}/answers/${answerId}`);
  }
}
