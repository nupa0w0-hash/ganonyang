import { describe, expect, it } from 'vitest'
import type { ExamId, QuizQuestion, SubjectId } from '../src/types/quiz'
import { getStats, selectQuestions } from '../src/lib/quiz'
import { initialState, recordAnswer, toggleBookmark, toggleWrong } from '../src/lib/storage'

function makeQuestion(
  examId: ExamId,
  session: 1 | 2 | 3,
  number: number,
  subjectId: SubjectId,
): QuizQuestion {
  return {
    id: `${examId}-${session}-${number}`,
    examId,
    session,
    number,
    subjectId,
    examName: examId,
    examType: examId.startsWith('nat') ? 'national' : 'mock',
    subject: subjectId,
    stem: '문제',
    choices: ['가', '나', '다', '라', '마'],
    answer: [5],
    explanation: '해설',
    explanationSource: 'ai',
  }
}
const a = makeQuestion('nat64', 1, 4, 'adult')
const b = makeQuestion('mock1', 2, 1, 'adult')
const c = makeQuestion('nat65', 1, 1, 'pediatric')
const d = makeQuestion('nat64', 1, 12, 'pediatric')
const e = makeQuestion('nat64', 2, 1, 'law')
const pool = [b, c, e, d, a]

describe('퀴즈 문제 선택', () => {
  it('과목 복수 선택과 개별 회차 필터의 교집합을 구한다', () => {
    expect(
      selectQuestions(pool, initialState(), {
        subjects: ['adult', 'pediatric'],
        exams: ['nat64', 'mock1'],
        order: 'exam',
      }),
    ).toEqual([a, d, b])
    expect(selectQuestions(pool, initialState(), { subjects: [] })).toEqual([])
    expect(selectQuestions(pool, initialState(), { exams: [] })).toEqual([])
  })
  it('오답체크한 문제와 졸업한 문제를 구분하고 북마크만 선택한다', () => {
    const wrong = recordAnswer(initialState(), a, 1)
    const marked = toggleBookmark(toggleWrong(wrong, c.id), b.id)
    expect(selectQuestions(pool, marked, { pool: 'wrong', order: 'exam' })).toEqual([a, c])
    expect(selectQuestions(pool, toggleWrong(marked, a.id), { pool: 'wrong' })).toEqual([c])
    expect(selectQuestions(pool, marked, { pool: 'bookmarks' })).toEqual([b])
  })
  it('미응답 우선은 각 그룹의 선택 순서를 지키며 미응답 문제만도 지원한다', () => {
    const done = recordAnswer(recordAnswer(initialState(), a, 5), c, 1)
    expect(selectQuestions(pool, done, { pool: 'unansweredFirst', order: 'exam' })).toEqual([d, e, b, a, c])
    expect(
      selectQuestions(pool, done, { pool: 'unansweredFirst', count: 2 }, () => 0.6).every(
        (q) => q !== a && q !== c,
      ),
    ).toBe(true)
    expect(selectQuestions(pool, done, { pool: 'unanswered', order: 'exam' })).toEqual([d, e, b])
  })
  it('주입한 난수로 재현 가능하게 섞고 중복을 제거하며 입력 배열을 보존한다', () => {
    const source = [...pool, a, c]
    const first = selectQuestions(source, initialState(), {}, () => 0)
    expect(first).toEqual([c, e, d, a, b])
    expect(selectQuestions(source, initialState(), {}, () => 0)).toEqual(first)
    expect(new Set(first.map((q) => q.id)).size).toBe(5)
    expect(source).toEqual([...pool, a, c])
  })
  it('회차·교시·문항 번호를 숫자순으로 정렬하고 오답 횟수순과 개수 제한을 적용한다', () => {
    const state = recordAnswer(recordAnswer(recordAnswer(initialState(), b, 1), d, 1), d, 1)
    expect(selectQuestions(pool, state, { order: 'exam' })).toEqual([a, d, e, c, b])
    expect(selectQuestions(pool, state, { order: 'wrong', count: 3 })).toEqual([d, b, a])
  })
})

describe('학습 통계', () => {
  it('풀이한 고유 문항 수와 시도별 정답률, 현지 날짜의 풀이 수, 연속 학습일을 계산한다', () => {
    const now = new Date(2026, 11, 10, 12)
    const yesterday = new Date(2026, 11, 9, 23, 59)
    const first = recordAnswer(initialState(), a, 5, yesterday)
    const second = recordAnswer(first, a, 1, now)
    const third = toggleBookmark(recordAnswer(second, b, 5, now), c.id)
    expect(getStats(pool, third, now)).toEqual({
      total: 5,
      solved: 2,
      attempts: 3,
      correct: 2,
      accuracy: 67,
      wrong: 1,
      bookmarks: 1,
      today: 2,
      streak: 2,
    })
    expect(getStats(pool, third, new Date(2026, 11, 11, 8)).streak).toBe(2)
    expect(getStats(pool, third, new Date(2026, 11, 12, 8)).streak).toBe(0)
  })
})
