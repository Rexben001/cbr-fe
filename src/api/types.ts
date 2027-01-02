export type Difficulty = 'easy' | 'medium';

export interface Topic {
  id: string;
  slug: string;
  title: string;
  description: string;
  displayOrder: number;
}

export interface Lesson {
  id: string;
  topicId: string;
  slug: string;
  title: string;
  content: string;
  displayOrder: number;
  document: LessonDocument;
}
export interface EmbeddedLessonQuiz {
  id: string;
  lessonId: string;
  title: string;
  questions: Array<{
    id: string;
    text: string;
    textEn?: string;
    type: QuestionType | 'single_select' | 'multi_select';
    options: AnswerOption[];
    explanation: string;
    explanationEn?: string;
    mediaId?: string;
    mediaAltNl?: string;
    mediaAltEn?: string;
    interaction?: QuestionInteraction;
  }>;
}
export interface EmbeddedLessonQuizResult {
  attemptId: string;
  totalQuestions: number;
  correctAnswers: number;
  feedback: Array<{
    questionId: string;
    correct: boolean;
    explanation: string;
    explanationEn?: string;
    correctAnswerIds: string[];
    mediaId?: string;
    mediaAltNl?: string;
    mediaAltEn?: string;
    correctAnswer?: CorrectQuestionAnswer;
  }>;
}
export interface LessonBlock {
  id: string;
  type: 'text' | 'image' | 'video' | 'animated' | 'callout' | 'scenario';
  content: Record<string, unknown>;
}
export interface LessonDocument {
  version: number;
  blocks: LessonBlock[];
}

export interface AnswerOption {
  id: string;
  text: string;
  textEn?: string;
}
export type QuestionType =
  | 'single_choice'
  | 'multiple_choice'
  | 'boolean'
  | 'numeric_input'
  | 'hotspot'
  | 'drag_single'
  | 'drag_order';
export interface NormalizedPoint {
  x: number;
  y: number;
}
export interface InteractiveRegion {
  id: string;
  label?: string;
  shape: 'rectangle' | 'circle' | 'polygon';
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  radius?: number;
  points?: NormalizedPoint[];
}
export interface QuestionInteraction {
  unit?: string;
  maxSelections?: number;
  textOnly?: boolean;
  optionMedia?: Record<string, string>;
  regions?: InteractiveRegion[];
  accessibleRegions?: InteractiveRegion[];
  zones?: InteractiveRegion[];
  markers?: Array<{ id: string; label: string }>;
}

// The API accepts legacy questions with no type; renderer inputs are
// normalized into this discriminated union before use. Media is independent
// of the answer interaction, so an image or video can accompany any format.
export type QuestionDefinition =
  | {
      type: 'single_choice' | 'boolean';
      options: AnswerOption[];
      interaction: QuestionInteraction;
    }
  | {
      type: 'multiple_choice';
      options: AnswerOption[];
      interaction: QuestionInteraction & { maxSelections?: number };
    }
  | {
      type: 'numeric_input';
      options: AnswerOption[];
      interaction: QuestionInteraction & { unit?: string };
    }
  | {
      type: 'hotspot';
      options: AnswerOption[];
      interaction: QuestionInteraction;
    }
  | {
      type: 'drag_single' | 'drag_order';
      options: AnswerOption[];
      interaction: QuestionInteraction & { textOnly?: boolean };
    };
export interface QuestionAnswer {
  answerIds?: string[];
  numericValue?: number;
  point?: NormalizedPoint;
  zoneId?: string;
  placements?: Array<{ markerId: string; zoneId: string }>;
}
export interface CorrectQuestionAnswer extends QuestionAnswer {
  tolerance?: number;
  minimum?: number;
  maximum?: number;
  regionId?: string;
  region?: InteractiveRegion;
}
export interface QuestionView {
  id: string;
  topic: string;
  text: string;
  textEn?: string;
  options: AnswerOption[];
  difficulty: Difficulty;
  type?: QuestionType;
  interaction?: QuestionInteraction;
}
export interface AnswerResult {
  correct: boolean;
  xpEarned: number;
  explanation: string;
  explanationEn?: string;
  feedbackMediaId?: string;
  correctAnswer?: CorrectQuestionAnswer;
}
export interface PracticeAnalytics {
  totalAttempts: number;
  correctAttempts: number;
  incorrectAttempts: number;
  overallAccuracy: number;
  distinctQuestions: number;
  incorrectQuestions: number;
  improvedQuestions: number;
  topics: Array<{
    topic: string;
    attempts: number;
    correct: number;
    incorrect: number;
    accuracy: number;
    needsPractice: number;
  }>;
}
export interface PracticeQuestionSummary {
  questionId: string;
  questionText: string;
  topic: string;
  difficulty: Difficulty;
  questionType: string;
  incorrectAttempts?: number;
  needsPractice?: boolean;
  createdAt?: string;
}
export interface QuestionReport {
  id: string;
  questionId: string;
  category: string;
  description: string;
  status: string;
  createdAt: string;
}
export interface LearningSearchResult {
  type: 'topic' | 'lesson';
  id: string;
  topicId: string;
  title: string;
  description: string;
}
export interface LessonHighlight {
  id: string;
  lessonId: string;
  lessonTitle: string;
  selectedText: string;
  prefixText: string;
  suffixText: string;
  startOffset: number;
  endOffset: number;
  color: 'yellow' | 'green' | 'blue';
  note: string;
  lessonVersion: number;
  currentLessonVersion: number;
  updatedAt: string;
}
export interface QuizView {
  id: string;
  topicId: string;
  expiresAt: string;
  questions: QuestionView[];
}
export interface QuizResult {
  totalQuestions: number;
  correctAnswers: number;
  incorrectAnswers: number;
  percentageScore: number;
  xpEarned: number;
  feedback: Array<{
    questionId: string;
    correct: boolean;
    explanation?: string;
    explanationEn?: string;
    feedbackMediaId?: string;
    correctAnswer?: CorrectQuestionAnswer;
  }>;
}
export interface TopicCheckpointStatus {
  ready: boolean;
  available: boolean;
  questionCount: number;
  passingScore: number;
  attempted: boolean;
  latestScore?: number;
  passed: boolean;
}
export type ScenarioQuestionType = 'single_select' | 'multi_select';
export type ScenarioMediaType = 'image' | 'video' | 'gif';

export interface ScenarioMediaOption {
  id: string;
  text: string;
}

export interface Scenario {
  id: string;
  title: string;
  description?: string;
  topicId?: string;
  difficulty: Difficulty;
  mediaType?: ScenarioMediaType;
  mediaId?: string;
  questionText?: string;
  questionType?: ScenarioQuestionType;
  options?: ScenarioMediaOption[];
  correctAnswerIds?: string[];
  explanation?: string;
  examEligible?: boolean;
  contentReviewed?: boolean;
  // Backward-compatibility for older legacy payloads from the SVG-based scenario API.
  topic?: string;
  scene?: {
    mediaType?: ScenarioMediaType;
    mediaId?: string;
    description?: string;
    questionText?: string;
    questionType?: ScenarioQuestionType;
    options?: ScenarioMediaOption[];
    correctAnswerIds?: string[];
    explanation?: string;
    examEligible?: boolean;
  };
}
export interface ScenarioAttempt {
  correct: boolean;
  feedback: string;
  ruleReference: string;
  xpEarned: number;
  outcome: string;
}
export interface MediaAsset {
  id: string;
  kind: 'image' | 'video' | 'gif';
  url: string;
  altText: string;
  caption: string;
  altTextNl?: string;
  altTextEn?: string;
  captionNl?: string;
  captionEn?: string;
  transcript: string;
  transcriptNl?: string;
  transcriptEn?: string;
  sourceReference: string;
  width?: number;
  height?: number;
  durationSeconds?: number;
  posterMediaId?: string;
  fallbackMediaId?: string;
}
