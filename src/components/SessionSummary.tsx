import { useEffect } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CircleCheck,
  CircleX,
  House,
  Layers3,
  RotateCcw,
} from 'lucide-react'
import type { QuizQuestion } from '../types/quiz'
import { SUBJECTS } from '../lib/quiz'
import type { QuizSession } from '../lib/storage'
import '../runner.css'

interface SessionSummaryProps {
  questions: QuizQuestion[]
  session: QuizSession
  onRetry: (ids: string[]) => void
  onNewQuiz: () => void
  onHome: () => void
}

export function SessionSummary({ questions, session, onRetry, onNewQuiz, onHome }: SessionSummaryProps) {
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])
  const bank = new Map(questions.map((q) => [q.id, q]))
  const seen = session.ids.flatMap((id) => {
    const question = bank.get(id)
    return question && session.answers[id] !== undefined ? [question] : []
  })
  const missed = seen.filter((q) => !q.answer.includes(session.answers[q.id]))
  const right = seen.length - missed.length
  const accuracy = seen.length ? Math.round((100 * right) / seen.length) : 0
  const breakdown = SUBJECTS.map((subject) => {
    const group = seen.filter((q) => q.subjectId === subject.id)
    const correct = group.filter((q) => q.answer.includes(session.answers[q.id])).length
    return { ...subject, total: group.length, correct }
  }).filter((subject) => subject.total > 0)

  return (
    <div className="rs-page">
      <header className="rq-top">
        <div className="rq-width rs-header">
          <button type="button" className="rq-icon" onClick={onHome} aria-label="홈으로">
            <ArrowLeft size={20} />
          </button>
          <span>풀이 결과</span>
        </div>
      </header>
      <main className="rq-width rs-body">
        <div className="rs-title">
          <span className="rs-complete">
            <Check size={14} /> 학습 완료
          </span>
          <h1>퀴즈를 마쳤어요!</h1>
        </div>
        <section className="rs-score rq-card" aria-label="이번 세션 학습 성적">
          <div className="rs-ring">
            <svg viewBox="0 0 120 120" aria-hidden="true">
              <circle className="rs-track" cx="60" cy="60" r="51" />
              <circle
                className="rs-fill"
                cx="60"
                cy="60"
                r="51"
                pathLength="100"
                strokeDasharray={`${accuracy} 100`}
                visibility={accuracy ? 'visible' : 'hidden'}
              />
            </svg>
            <div>
              <span>정답률</span>
              <strong>
                {accuracy}
                <small>%</small>
              </strong>
            </div>
          </div>
          <dl className="rs-numbers">
            <div>
              <dt>
                <BookOpen size={17} />
                풀이 문항
              </dt>
              <dd>
                {seen.length}
                <small>문항</small>
              </dd>
            </div>
            <div>
              <dt>
                <CircleCheck size={17} />
                정답
              </dt>
              <dd>
                {right}
                <small>문항</small>
              </dd>
            </div>
            <div>
              <dt>
                <CircleX size={17} />
                오답
              </dt>
              <dd>
                {missed.length}
                <small>문항</small>
              </dd>
            </div>
          </dl>
        </section>
        <section className="rq-card rs-breakdown">
          <h2>
            <Layers3 size={20} />
            과목별 결과
          </h2>
          {breakdown.map((subject) => {
            const percent = Math.round((100 * subject.correct) / subject.total)
            return (
              <div key={subject.id} className="rs-subject">
                <div>
                  <strong>{subject.name}</strong>
                  <span>
                    정답 {subject.correct} / {subject.total}
                  </span>
                  <b>{percent}%</b>
                </div>
                <div className="rs-bar">
                  <i style={{ width: `${percent}%` }} />
                </div>
              </div>
            )
          })}
        </section>
        <div className="rs-actions">
          <button
            type="button"
            className="rq-main-btn rs-retry"
            onClick={() => onRetry(missed.map((q) => q.id))}
            disabled={!missed.length}
          >
            <RotateCcw size={18} />
            <span>이번 세션 틀린 문제 바로 다시 풀기</span>
            <b>{missed.length}</b>
          </button>
          <button type="button" className="rq-secondary" onClick={onHome}>
            <House size={17} />
            홈으로
          </button>
          <button type="button" className="rq-secondary" onClick={onNewQuiz}>
            새 퀴즈
            <ArrowRight size={17} />
          </button>
        </div>
      </main>
    </div>
  )
}
