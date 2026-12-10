import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  BookOpen,
  Bookmark,
  Check,
  ChevronRight,
  CircleCheck,
  Flag,
  Flame,
  Layers3,
  Play,
  RotateCcw,
  Shuffle,
  SlidersHorizontal,
  Target,
} from 'lucide-react'
import type { ExamId, QuizQuestion, SubjectId } from '../types/quiz'
import { EXAMS, SUBJECTS, getStats, selectQuestions, type QuizPool, type QuizOrder } from '../lib/quiz'
import type { StudyState } from '../lib/storage'
import { Hero, SubjectIcon } from './Brand'

const allSubjects = SUBJECTS.map((s) => s.id)
const allExams = EXAMS.map((e) => e.id)
const examGroups = [
  { label: '전체', ids: allExams },
  { label: '국가시험 (64~66회)', ids: allExams.filter((e) => e.startsWith('nat')) },
  { label: '모의고사 (1~3회차)', ids: allExams.filter((e) => e.startsWith('mock')) },
]
const poolLabels: Record<QuizPool, string> = {
  all: '전체',
  unansweredFirst: '안 푼 문제 우선',
  unanswered: '안 푼 문제만',
  wrong: '틀린 문제만',
  bookmarks: '북마크만',
}
const orderLabels: Record<QuizOrder, string> = {
  random: '랜덤 섞기',
  exam: '회차·번호순',
  wrong: '많이 틀린 순',
}

export function Home({
  questions,
  data,
  onStart,
  onResume,
  builderFirst,
  sample,
}: {
  questions: QuizQuestion[]
  data: StudyState
  onStart: (ids: string[]) => void
  onResume: () => void
  builderFirst: boolean
  sample: boolean
}) {
  const [subjects, setSubjects] = useState<SubjectId[]>(allSubjects)
  const [exams, setExams] = useState<ExamId[]>(allExams)
  const [pool, setPool] = useState<QuizPool>('all')
  const [order, setOrder] = useState<QuizOrder>('random')
  const [count, setCount] = useState<number | 'all'>(10)
  const builder = useRef<HTMLElement>(null)
  useEffect(() => {
    if (builderFirst) builder.current?.scrollIntoView({ block: 'start' })
  }, [builderFirst])
  const stats = getStats(questions, data)
  const eligible = selectQuestions(questions, data, { subjects, exams, pool, order: 'exam' }).length
  const size = count === 'all' ? eligible : Math.min(count, eligible)
  const session = data.session
  const facts = [
    { title: '푼 문제', value: stats.solved, unit: '/ ' + stats.total, Icon: BookOpen, color: 'teal' },
    { title: '전체 정답률', value: stats.accuracy, unit: '%', Icon: Target, color: 'blue' },
    { title: '오답노트', value: stats.wrong, unit: '문항', Icon: Flag, color: 'coral' },
    { title: '오늘 푼 문제', value: stats.today, unit: '문항', Icon: CircleCheck, color: 'sage' },
    { title: '연속 학습', value: stats.streak, unit: '일', Icon: Flame, color: 'ochre' },
  ]
  function startQuick(mode: QuizPool) {
    onStart(
      selectQuestions(questions, data, { pool: mode, count: mode === 'all' ? 10 : 'all' }).map((q) => q.id),
    )
  }
  return (
    <>
      <Hero
        total={questions.length}
        subjects={new Set(questions.map((q) => q.subjectId)).size}
        exams={new Set(questions.map((q) => q.examId)).size}
      />
      <section className="overview panel" aria-label="나의 학습 현황">
        {facts.map(({ title, value, unit, Icon, color }) => (
          <div className="fact" key={title}>
            <span className={'fact-label ' + color}>
              <Icon size={16} />
              {title}
            </span>
            <strong>
              {value}
              <small>{unit}</small>
            </strong>
          </div>
        ))}
      </section>
      {session && (
        <div className="resume">
          <span className="title-icon">
            <RotateCcw size={21} />
          </span>
          <div>
            <strong>풀던 퀴즈가 있어요</strong>
            <p>
              {session.ids.length}문항 중 {Object.keys(session.answers).length}문항 풀이 완료
            </p>
          </div>
          <button className="btn secondary" onClick={onResume}>
            이어 풀기 <ArrowRight size={16} />
          </button>
        </div>
      )}
      <div className="quick-row">
        <button className="quick quick-main" onClick={() => startQuick('all')} disabled={!stats.total}>
          <span className="quick-icon">
            <Shuffle />
          </span>
          <span>
            <strong>전과목 랜덤 풀기</strong>
            <small>무작위 {Math.min(10, stats.total)}문항</small>
          </span>
          <ChevronRight size={17} />
        </button>
        <button className="quick" onClick={() => startQuick('wrong')} disabled={!stats.wrong}>
          <span className="quick-icon coral">
            <Flag />
          </span>
          <span>
            <strong>오답 모아서 다시 풀기</strong>
            <small>{stats.wrong}문항</small>
          </span>
          <ChevronRight size={17} />
        </button>
        <button className="quick" onClick={() => startQuick('bookmarks')} disabled={!stats.bookmarks}>
          <span className="quick-icon ochre">
            <Bookmark />
          </span>
          <span>
            <strong>북마크 복습</strong>
            <small>{stats.bookmarks}문항</small>
          </span>
          <ChevronRight size={17} />
        </button>
      </div>
      <section className="panel builder" id="quiz-builder" ref={builder}>
        <div className="builder-head">
          <div className="card-heading">
            <span className="title-icon">
              <SlidersHorizontal size={22} />
            </span>
            <div>
              <h2>나만의 퀴즈 만들기</h2>
              <p>공부할 과목과 문제 조건을 골라 주세요.</p>
            </div>
          </div>
          {sample && <span className="count-pill">샘플 {questions.length}문항</span>}
        </div>
        <div className="fieldset-heading">
          <h3>
            <Layers3 size={16} />
            과목 선택
          </h3>
          <button
            className="text-button"
            onClick={() => setSubjects(subjects.length === 8 ? [] : allSubjects)}
          >
            {subjects.length === 8 ? '전체 해제' : '전체 선택'}
          </button>
        </div>
        <div className="select-subjects">
          {SUBJECTS.map((s) => {
            const current = getStats(
              questions.filter((q) => q.subjectId === s.id),
              data,
            )
            const active = subjects.includes(s.id)
            return (
              <button
                key={s.id}
                aria-pressed={active}
                className={'subject-select' + (active ? ' selected' : '')}
                onClick={() =>
                  setSubjects(active ? subjects.filter((id) => id !== s.id) : [...subjects, s.id])
                }
              >
                <span className="s-top">
                  <SubjectIcon id={s.id} />
                  <span className="s-check">{active && <Check size={12} />}</span>
                </span>
                <strong>{s.name}</strong>
                <span className="s-data">
                  풀이 {current.solved}/{current.total} · 정답률 {current.accuracy}%
                </span>
                <span className="wrong-badge">오답 {current.wrong}</span>
              </button>
            )
          })}
        </div>
        <fieldset className="exam-fields">
          <legend>출제 시험</legend>
          <div className="chips">
            {examGroups.map((g) => (
              <button
                key={g.label}
                className="chip"
                aria-pressed={exams.length === g.ids.length && g.ids.every((e) => exams.includes(e))}
                onClick={() => setExams(g.ids)}
              >
                {g.label}
              </button>
            ))}
          </div>
          <div className="chips minor">
            {EXAMS.map((e) => (
              <button
                key={e.id}
                className="chip"
                aria-pressed={exams.length === 1 && exams[0] === e.id}
                onClick={() => setExams([e.id])}
              >
                {e.name}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="builder-controls">
          <label className="field">
            문제 범위
            <select value={pool} onChange={(e) => setPool(e.target.value as QuizPool)}>
              {Object.entries(poolLabels).map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            출제 순서
            <select value={order} onChange={(e) => setOrder(e.target.value as QuizOrder)}>
              {Object.entries(orderLabels).map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <fieldset>
            <legend>문항 수</legend>
            <div className="segments">
              {([10, 20, 35, 'all'] as const).map((n) => (
                <button key={n} aria-pressed={n === count} onClick={() => setCount(n)}>
                  {n === 'all' ? '전체' : n}
                </button>
              ))}
            </div>
          </fieldset>
        </div>
        <div className="launch-row">
          <span className="muted">
            {eligible ? (
              <>
                조건에 맞는 문제 <b>{eligible}문항</b>
              </>
            ) : (
              '선택한 조건에 맞는 문제가 없어요.'
            )}
          </span>
          <button
            className="btn primary"
            disabled={!size}
            onClick={() =>
              onStart(
                selectQuestions(questions, data, { subjects, exams, order, pool, count }).map((q) => q.id),
              )
            }
          >
            <Play size={16} />
            {size}문항 풀기 <ArrowRight size={16} />
          </button>
        </div>
      </section>
    </>
  )
}
