export type SubjectId =
  | 'adult'
  | 'maternity'
  | 'pediatric'
  | 'community'
  | 'psychiatric'
  | 'management'
  | 'fundamental'
  | 'law'

export type ExamId = 'nat64' | 'nat65' | 'nat66' | 'mock1' | 'mock2' | 'mock3'

export interface QuizQuestion {
  id: string
  examId: ExamId
  examName: string
  examType: 'national' | 'mock'
  session: 1 | 2 | 3
  number: number
  subjectId: SubjectId
  subject: string
  stem: string
  passage?: string
  choices: [string, string, string, string, string]
  answer: number[]
  explanation: string
  explanationSource: 'official' | 'ai'
  figureDataUrl?: string
  figureDesc?: string
}

export interface QuizBundle {
  version: number
  generatedAt: string
  totalQuestions: number
  questions: QuizQuestion[]
}
