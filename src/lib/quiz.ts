import type { ExamId, QuizQuestion, SubjectId } from '../types/quiz'
import { getRecord, localDay, type StudyState } from './storage'

export { localDay } from './storage'

export const SUBJECTS: { id: SubjectId; name: string }[] = [
  { id: 'adult', name: '성인간호학' },
  { id: 'maternity', name: '모성간호학' },
  { id: 'pediatric', name: '아동간호학' },
  { id: 'community', name: '지역사회간호학' },
  { id: 'psychiatric', name: '정신간호학' },
  { id: 'management', name: '간호관리학' },
  { id: 'fundamental', name: '기본간호학' },
  { id: 'law', name: '보건의약관계법규' },
]

export const EXAMS: { id: ExamId; name: string }[] = [
  { id: 'nat64', name: '제64회' },
  { id: 'nat65', name: '제65회' },
  { id: 'nat66', name: '제66회' },
  { id: 'mock1', name: '모의1회' },
  { id: 'mock2', name: '모의2회' },
  { id: 'mock3', name: '모의3회' },
]

export type QuizPool = 'all' | 'unansweredFirst' | 'unanswered' | 'wrong' | 'bookmarks'
export type QuizOrder = 'random' | 'exam' | 'wrong'
export interface QuizOptions {
  subjects?: SubjectId[]
  exams?: ExamId[]
  pool?: QuizPool
  order?: QuizOrder
  count?: number | 'all'
}

const examIndex = new Map(EXAMS.map((exam, index) => [exam.id, index]))

export function compareExam(a: QuizQuestion, b: QuizQuestion): number {
  return (
    examIndex.get(a.examId)! - examIndex.get(b.examId)! ||
    a.session - b.session ||
    a.number - b.number ||
    a.id.localeCompare(b.id)
  )
}

export function selectQuestions(
  questions: QuizQuestion[],
  state: StudyState,
  options: QuizOptions = {},
  rng = Math.random,
): QuizQuestion[] {
  const { subjects, exams, pool = 'all', order = 'random', count = 'all' } = options
  const seen = new Set<string>()
  const result = questions.filter((question) => {
    if (subjects && !subjects.includes(question.subjectId)) return false
    if (exams && !exams.includes(question.examId)) return false
    if (seen.has(question.id)) return false
    const record = getRecord(state, question.id)
    if (pool === 'unanswered' && record.attempts > 0) return false
    if (pool === 'wrong' && !record.inWrongDeck) return false
    if (pool === 'bookmarks' && !record.bookmarked) return false
    seen.add(question.id)
    return true
  })
  if (order === 'random') {
    // Fisher–Yates accepts an injected RNG for reproducible practice sessions.
    for (let index = result.length - 1; index > 0; index--) {
      const pick = Math.floor(rng() * (index + 1))
      const current = result[index]
      result[index] = result[pick]
      result[pick] = current
    }
  } else if (order === 'wrong') {
    result.sort(
      (a, b) => getRecord(state, b.id).wrongCount - getRecord(state, a.id).wrongCount || compareExam(a, b),
    )
  } else result.sort(compareExam)

  // Stable sorting retains the chosen ordering within each priority group.
  if (pool === 'unansweredFirst')
    result.sort(
      (a, b) => Number(getRecord(state, a.id).attempts > 0) - Number(getRecord(state, b.id).attempts > 0),
    )
  return count === 'all' ? result : result.slice(0, Math.max(0, Math.floor(count)))
}

function studyStreak(daily: StudyState['daily'], now: Date): number {
  const day = new Date(now)
  if (!daily[localDay(day)]) day.setDate(day.getDate() - 1)
  let streak = 0
  while (daily[localDay(day)] > 0) {
    streak++
    day.setDate(day.getDate() - 1)
  }
  return streak
}

export function getStats(questions: QuizQuestion[], state: StudyState, now = new Date()) {
  let solved = 0,
    attempts = 0,
    correct = 0,
    wrong = 0,
    bookmarks = 0
  for (const question of questions) {
    const record = getRecord(state, question.id)
    if (record.attempts > 0) solved++
    attempts += record.attempts
    correct += record.attempts - record.wrongCount
    if (record.inWrongDeck) wrong++
    if (record.bookmarked) bookmarks++
  }
  return {
    total: questions.length,
    solved,
    attempts,
    correct,
    accuracy: attempts ? Math.round((100 * correct) / attempts) : 0,
    wrong,
    bookmarks,
    today: state.daily[localDay(now)] ?? 0,
    streak: studyStreak(state.daily, now),
  }
}
