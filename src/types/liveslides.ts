import { Timestamp } from 'firebase/firestore';

export type SlideType = 'content' | 'question' | 'answer_sheet' | 'scoreboard';
export type ParticipantRole = 'antwoord' | 'meedoen' | 'bestuur' | 'hoofdscherm';
export type QuestionType = 'abcd' | 'two_options';
export type QuestionStatus = 'wachtend' | 'gestart' | 'beëindigd';
export type ScreenMode = 'join' | 'slide' | 'black';

export type SlideShapeType =
  | 'rect'
  | 'rounded'
  | 'circle'
  | 'triangle'
  | 'diamond'
  | 'arrow_right'
  | 'star'
  | 'callout'
  | 'line';

export interface SlideElement {
  id: string;
  kind: 'text' | 'image' | 'shape' | 'results_chart' | 'results_list' | 'scoreboard_table';
  x: number; // Logical 0..960
  y: number; // Logical 0..540
  width: number;
  height: number;
  zIndex: number;
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: 'normal' | 'semibold' | 'bold';
  fontStyle?: 'normal' | 'italic';
  textDecoration?: 'none' | 'underline' | 'line-through';
  lineHeight?: number;
  textAlign?: 'left' | 'center' | 'right';
  verticalAlign?: 'top' | 'middle' | 'bottom';
  color?: string;
  backgroundColor?: string;
  borderColor?: string;
  borderWidth?: number;
  borderRadius?: number;
  opacity?: number;
  rotation?: number;
  shadow?: boolean;
  imageUrl?: string;
  shapeType?: SlideShapeType;
}

export interface QuestionConfig {
  type: 'multiple_choice'; // Extensible for future question types
  questionType: QuestionType;
  prompt: string;
  imageUrl: string;
  options: string[];
  correctIndex: number;
  timeLimitSec: number;
  pointsEnabled: boolean;
  speedBonusEnabled: boolean;
  allowChangeAnswer: boolean;
  sendQuestionToAnswerRole: boolean;
}

export interface AnswerSheetConfig {
  linkedQuestionIds: string[];
}

export interface ScoreboardConfig {
  topN: 5 | 10;
}

export interface SlideData {
  id: string;
  type: SlideType;
  title: string;
  backgroundColor: string;
  backgroundImage: string;
  elements: SlideElement[];
  questionConfig?: QuestionConfig;
  answerSheetConfig?: AnswerSheetConfig;
  scoreboardConfig?: ScoreboardConfig;
  updatedAt?: Timestamp | unknown;
}

export interface PresentationData {
  id: string;
  title: string;
  ownerUid: string;
  ownerName: string;
  slideOrder: string[];
  defaultPointsEnabled: boolean;
  defaultSpeedBonus: boolean;
  defaultAllowChangeAnswer: boolean;
  defaultSendQuestionToAnswerRole: boolean;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface SessionSettings {
  pointsEnabled: boolean;
  speedBonusEnabled: boolean;
  allowChangeAnswer: boolean;
  sendQuestionToAnswerRole: boolean;
}

export interface SessionData {
  code: string;
  presentationId: string;
  presentationTitle: string;
  hostUid: string;
  status: 'waiting' | 'active' | 'ended';
  hostSlideIndex: number;
  hostSlideId: string;
  slideCount: number;
  slideOrder: string[];
  blackScreen: boolean;
  screenMode: ScreenMode;
  isJoinOpen: boolean;
  settings: SessionSettings;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface AnswerSheetQuestionSummary {
  questionId: string;
  prompt: string;
  questionType: QuestionType;
  options: string[];
  counts: number[];
  correctIndex: number;
  totalAnswers: number;
  correctNames: string[];
}

export interface ScoreboardEntry {
  uid: string;
  name: string;
  score: number;
  rank: number;
}

export interface LiveDisplayData {
  slideId: string;
  slideIndex: number;
  type: SlideType;
  title: string;
  backgroundColor: string;
  backgroundImage: string;
  elements: SlideElement[];
  questionPrompt?: string;
  questionImage?: string;
  questionOptions?: string[];
  questionType?: QuestionType;
  answerSheetResults?: AnswerSheetQuestionSummary[];
  scoreboardEntries?: ScoreboardEntry[];
  updatedAt?: Timestamp | unknown;
}

export interface LiveQuestionOption {
  label: string;
  text: string;
}

export interface LiveQuestionData {
  questionId: string;
  slideIndex: number;
  questionType: QuestionType;
  prompt: string;
  options: LiveQuestionOption[];
  status: 'gestart' | 'beëindigd';
  allowChangeAnswer: boolean;
  pointsEnabled: boolean;
  speedBonusEnabled: boolean;
  timeLimitSec: number;
  correctIndex: number; // -1 while gestart; 0..3 when beëindigd
  startedAt?: Timestamp | unknown;
  endedAt?: Timestamp | null | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface ParticipantData {
  uid: string;
  name: string;
  role: ParticipantRole;
  score: number;
  lastRank: number;
  lastDelta: number;
  lastResult: 'none' | 'correct' | 'wrong';
  removed: boolean;
  pinProof?: string;
  lastSeen?: Timestamp | unknown;
  joinedAt?: Timestamp | unknown;
}

export interface AnswerData {
  uid: string;
  questionId: string;
  selectedIndex: number;
  participantName: string;
  participantRole: ParticipantRole;
  answeredAt?: Timestamp | unknown;
}

export interface LocalParticipantSession {
  code: string;
  name: string;
  role: ParticipantRole;
  uid: string;
}
