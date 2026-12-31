import { request } from './client';
import type {
  AnswerOption,
  CorrectQuestionAnswer,
  Difficulty,
  QuestionAnswer,
  QuestionInteraction,
  QuestionType,
} from './types';
export interface ExamMedia {
  id: string;
  kind: 'image' | 'video' | 'gif';
  altText: string;
  caption: string;
  transcript: string;
}
export interface ExamQuestion {
  id: string;
  topic: string;
  text: string;
  textEn?: string;
  options: AnswerOption[];
  difficulty: Difficulty;
  type?: QuestionType;
  interaction?: QuestionInteraction;
  media: ExamMedia[];
  selectedAnswerId?: string;
  selectedAnswer?: QuestionAnswer;
  flagged: boolean;
}
export interface Exam {
  id: string;
  status: 'in_progress' | 'completed' | 'expired';
  totalQuestions: number;
  passingScore: number;
  startedAt: string;
  expiresAt: string;
  questions: ExamQuestion[];
  allowReplay?: boolean;
}
export interface ExamResult {
  id: string;
  status: string;
  correctAnswers: number;
  incorrectAnswers: number;
  unanswered: number;
  percentage: number;
  passed: boolean;
  questions: Array<{
    question: ExamQuestion;
    selectedAnswerId: string;
    correctAnswerId: string;
    selectedAnswer: QuestionAnswer;
    correctAnswer: CorrectQuestionAnswer;
    explanation: string;
    explanationEn?: string;
    correct: boolean;
  }>;
}
export interface ExamHistoryItem {
  id: string;
  status: 'in_progress' | 'completed' | 'expired';
  startedAt: string;
  completedAt?: string;
  percentage: number;
  passed: boolean;
}
export interface ExamPerformance {
  totalCompleted: number;
  passed: number;
  failed: number;
  passRate: number;
  averageScore: number;
  recent: ExamHistoryItem[];
}
export const examsAPI = {
  settings: () =>
    request<{
      questionCount: number;
      passingScore: number;
      durationSeconds: number;
    }>('/api/v1/exams/settings'),
  start: () => request<Exam>('/api/v1/exams', { method: 'POST' }),
  active: () => request<Exam>('/api/v1/exams/active'),
  get: (id: string) => request<Exam>(`/api/v1/exams/${id}`),
  result: (id: string) => request<ExamResult>(`/api/v1/exams/${id}/result`),
  answer: (examID: string, questionID: string, answer: QuestionAnswer) =>
    request<Exam>(`/api/v1/exams/${examID}/answers/${questionID}`, {
      method: 'PUT',
      body: JSON.stringify(answer),
    }),
  flag: (examID: string, questionID: string, flagged: boolean) =>
    request<Exam>(`/api/v1/exams/${examID}/flags/${questionID}`, {
      method: 'PUT',
      body: JSON.stringify({ flagged }),
    }),
  submit: (id: string) =>
    request<ExamResult>(`/api/v1/exams/${id}/submit`, { method: 'POST' }),
  history: () =>
    request<{ attempts: ExamHistoryItem[] }>('/api/v1/users/me/exams').then(
      (v) => v.attempts,
    ),
  performance: () =>
    request<ExamPerformance>('/api/v1/users/me/exam-performance'),
};
