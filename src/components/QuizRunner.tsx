import { useCallback, useEffect, useRef, useState } from 'react'
import type { MouseEvent } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpenText,
  Check,
  CheckCheck,
  ChevronDown,
  CircleCheck,
  CircleX,
  Eye,
  Flag,
  House,
  ListChecks,
  Maximize2,
  Minus,
  NotebookPen,
  Plus,
  RotateCcw,
  Sparkles,
  Strikethrough,
  Undo2,
  X,
} from 'lucide-react'
import type { QuizQuestion } from '../types/quiz'
import { MemoTextarea } from './MemoTextarea'
import {
  getRecord,
  recordAnswer,
  setMemo,
  toggleBookmark,
  toggleWrong,
  type QuizSession,
  type StudyState,
} from '../lib/storage'
import '../runner.css'

const marks = ['①', '②', '③', '④', '⑤']
const sizeNames = { small: '작게', normal: '보통', large: '크게' } as const
const nextSize = { small: 'normal', normal: 'large', large: 'small' } as const

interface QuizRunnerProps {
  questions: QuizQuestion[]
  data: StudyState
  onChange: (mutate: (previous: StudyState) => StudyState) => void
  onMemoChange: (mutate: (previous: StudyState) => StudyState) => void
  onExit: () => void
  onComplete: (session: QuizSession) => void
  sample?: boolean
}

function examLabel(q: QuizQuestion) {
  return q.examType === 'national' ? `제${q.examId.slice(3)}회 국시` : `모의 ${q.examId.slice(4)}회차`
}

function FigureZoom({ question, close }: { question: QuizQuestion; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [scale, setScale] = useState(1)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.showModal()
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      el.close()
      document.body.style.overflow = previous
    }
  }, [])
  const closeBackdrop = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === event.currentTarget) close()
  }
  return (
    <dialog
      className="rq-dialog"
      aria-labelledby="figure-title"
      ref={ref}
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
      onClick={closeBackdrop}
    >
      <div className="rq-dialog-inner">
        <header>
          <h2 id="figure-title">문제 그림</h2>
          <button type="button" className="rq-icon" onClick={close} aria-label="그림 닫기" autoFocus>
            <X />
          </button>
        </header>
        <div className="rq-zoom-viewport" tabIndex={0} aria-label="확대된 그림 스크롤">
          <div style={{ width: `${scale * 100}%` }} className="rq-zoom-image">
            <img src={question.figureDataUrl} alt={question.figureDesc || '문제에 제시된 그림'} />
          </div>
        </div>
        <footer>
          <button
            className="rq-icon"
            type="button"
            disabled={scale <= 1}
            onClick={() => setScale((s) => Math.max(1, s - 0.5))}
            aria-label="축소"
          >
            <Minus />
          </button>
          <output aria-live="polite">{Math.round(scale * 100)}%</output>
          <button
            className="rq-icon"
            type="button"
            disabled={scale >= 4}
            onClick={() => setScale((s) => Math.min(4, s + 0.5))}
            aria-label="확대"
          >
            <Plus />
          </button>
          <button className="rq-text-icon" type="button" onClick={() => setScale(1)}>
            <RotateCcw size={16} /> 원래 크기
          </button>
        </footer>
      </div>
    </dialog>
  )
}

export function QuizRunner({
  questions,
  data,
  onChange,
  onMemoChange,
  onExit,
  onComplete,
  sample = false,
}: QuizRunnerProps) {
  const [showFigure, setShowFigure] = useState(false)
  const [graduated, setGraduated] = useState<Record<string, boolean>>({})
  const headingRef = useRef<HTMLHeadingElement>(null)
  const session = data.session
  const id = session?.ids[session.index]
  const q = questions.find((item) => item.id === id)
  const record = q ? getRecord(data, q.id) : undefined
  const selected = id ? session?.answers[id] : undefined
  const answered = selected !== undefined
  const correct = Boolean(q && answered && q.answer.includes(selected))
  const eliminated = id ? session?.eliminated[id] : undefined

  useEffect(() => {
    setShowFigure(false)
    window.scrollTo({ top: 0, behavior: 'instant' })
    headingRef.current?.focus({ preventScroll: true })
  }, [id])

  const grade = useCallback(
    (choice: number) => {
      if (!q || answered || eliminated?.includes(choice)) return
      if (record?.inWrongDeck && q.answer.includes(choice)) {
        const rule = data.settings.graduation
        if (rule === 'auto1' || (rule === 'auto2' && record.correctStreak + 1 >= 2)) {
          setGraduated((prev) => ({ ...prev, [q.id]: true }))
        }
      }
      onChange((previous) => recordAnswer(previous, q, choice))
    },
    [q, answered, eliminated, record, data.settings.graduation, onChange],
  )

  const move = useCallback(
    (delta: -1 | 1) => {
      if (!session || (delta === 1 && !answered)) return
      const index = session.index + delta
      if (index < 0) return
      if (index === session.ids.length) {
        onChange((previous) => ({ ...previous, session: null }))
        onComplete(session)
        return
      }
      onChange((previous) =>
        previous.session ? { ...previous, session: { ...previous.session, index } } : previous,
      )
    },
    [session, answered, onChange, onComplete],
  )

  const markWrong = useCallback(() => {
    if (!id) return
    setGraduated((previous) => ({ ...previous, [id]: false }))
    onChange((previous) => toggleWrong(previous, id))
  }, [id, onChange])
  const markBook = useCallback(() => {
    if (id) onChange((previous) => toggleBookmark(previous, id))
  }, [id, onChange])

  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (showFigure || event.isComposing || event.ctrlKey || event.metaKey || event.altKey || event.repeat)
        return
      const el = event.target as HTMLElement | null
      if (el?.closest('input, textarea, select, [contenteditable="true"], dialog')) return
      if (/^[1-5]$/.test(event.key)) grade(Number(event.key))
      else if (
        event.key === 'ArrowRight' ||
        (event.key === 'Enter' && !el?.closest('button, a, summary, [role="button"]'))
      )
        move(1)
      else if (event.key === 'ArrowLeft') move(-1)
      else if (event.key.toLowerCase() === 'w') markWrong()
      else if (event.key.toLowerCase() === 'b') markBook()
      else return
      event.preventDefault()
    }
    window.addEventListener('keydown', keydown)
    return () => window.removeEventListener('keydown', keydown)
  }, [grade, markBook, markWrong, move, showFigure])

  if (!session || !q || !record) {
    return (
      <main className="rq-page rq-missing">
        <BookOpenText />
        <h1>풀이할 문제를 찾을 수 없어요</h1>
        <button type="button" onClick={onExit} className="rq-main-btn">
          홈으로
        </button>
      </main>
    )
  }
  const index = session.index
  const total = session.ids.length
  const last = index + 1 === total
  const isOfficial = q.explanationSource === 'official'
  const deckStatus = record.inWrongDeck
    ? '오답노트에 보관 중'
    : graduated[q.id]
      ? '오답 자동 졸업'
      : '오답노트에서 제외됨'
  const strike = (choice: number) => {
    onChange((previous) => {
      const active = previous.session
      if (!active || active.answers[q.id] !== undefined) return previous
      const old = active.eliminated[q.id] || []
      const values = old.includes(choice) ? old.filter((n) => n !== choice) : [...old, choice]
      return { ...previous, session: { ...active, eliminated: { ...active.eliminated, [q.id]: values } } }
    })
  }
  return (
    <div className={`rq-page rq-size-${data.settings.fontSize}`}>
      <header className="rq-top">
        <div className="rq-width rq-toolbar">
          <button
            type="button"
            className="rq-icon"
            onClick={onExit}
            aria-label="홈으로 나가고 이어풀기 저장"
            title="홈으로"
          >
            <House size={21} />
          </button>
          <div className="rq-progress">
            <span>
              <strong>{index + 1}</strong>
              <span className="rq-progress-total"> / {total}</span>
            </span>
            <div
              className="rq-progress-track"
              role="progressbar"
              aria-label="문제 진행"
              aria-valuemin={0}
              aria-valuemax={total}
              aria-valuenow={index + 1}
            >
              <i style={{ width: `${(100 * (index + 1)) / total}%` }} />
            </div>
          </div>
          <div className="rq-tools">
            <button
              type="button"
              className="rq-icon rq-font-btn"
              aria-label={`글자 크기 ${sizeNames[data.settings.fontSize]}, 변경`}
              title={`글자 크기 · ${sizeNames[data.settings.fontSize]}`}
              onClick={() =>
                onChange((previous) => ({
                  ...previous,
                  settings: { ...previous.settings, fontSize: nextSize[previous.settings.fontSize] },
                }))
              }
            >
              가
            </button>
            <button
              type="button"
              className={`rq-icon ${record.inWrongDeck ? 'rq-flag-on' : ''}`}
              onClick={markWrong}
              aria-pressed={record.inWrongDeck}
              aria-label="오답체크"
              title="오답체크 (W)"
            >
              <Flag size={20} />
            </button>
            <button
              type="button"
              className={`rq-icon ${record.bookmarked ? 'rq-book-on' : ''}`}
              onClick={markBook}
              aria-pressed={record.bookmarked}
              aria-label="북마크"
              title="북마크 (B)"
            >
              <Bookmark size={20} />
            </button>
          </div>
        </div>
      </header>
      <main className="rq-width rq-body" key={q.id}>
        <article className="rq-card rq-question">
          <div className="rq-badges">
            <span className="rq-subject">{q.subject}</span>
            <span>
              {examLabel(q)} · {q.session}교시 {q.number}번
            </span>
            {record.wrongCount > 0 && (
              <span className="rq-wrong-count">
                <Flag size={12} />
                누적 오답 {record.wrongCount}회
              </span>
            )}
          </div>
          <h1 ref={headingRef} tabIndex={-1} className="rq-stem">
            {q.stem}
          </h1>
          {q.passage && (
            <section className="rq-passage" aria-label="보기">
              <h2>
                <ListChecks size={17} /> 보기
              </h2>
              <p>{q.passage.replace(/^\s*<보기>\s*/, '')}</p>
            </section>
          )}
          {q.figureDataUrl && (
            <figure className="rq-figure">
              <button type="button" aria-label="문제 그림 크게 보기" onClick={() => setShowFigure(true)}>
                <img src={q.figureDataUrl} alt={q.figureDesc || '문제에 제시된 그림'} />
                <span>
                  <Maximize2 size={14} /> 크게 보기
                </span>
              </button>
              {q.figureDesc && <figcaption>{q.figureDesc}</figcaption>}
            </figure>
          )}
          <div className="rq-choice-label">
            <span>답안 선택</span>
            {!answered && (
              <span>
                <Strikethrough size={13} /> 보기 지우기
              </span>
            )}
          </div>
          <div className="rq-choices">
            {q.choices.map((text, i) => {
              const n = i + 1
              const right = answered && q.answer.includes(n)
              const wrong = answered && selected === n && !right
              const removed = !answered && Boolean(eliminated?.includes(n))
              return (
                <div
                  className={`rq-choice ${right ? 'rq-correct' : wrong ? 'rq-incorrect' : removed ? 'rq-eliminated' : ''}`}
                  key={n}
                >
                  <button
                    type="button"
                    className="rq-answer"
                    onClick={() => grade(n)}
                    disabled={answered || removed}
                  >
                    <span className="rq-choice-num">{marks[i]}</span>
                    <span className="rq-choice-text">{text}</span>
                    {right && (
                      <span className="rq-choice-result">
                        <Check size={15} />
                        정답
                      </span>
                    )}
                    {wrong && (
                      <span className="rq-choice-result">
                        <X size={15} />내 답
                      </span>
                    )}
                  </button>
                  {!answered && (
                    <button
                      type="button"
                      className="rq-strike"
                      aria-pressed={removed}
                      aria-label={`${n}번 보기 ${removed ? '복원' : '지우기'}`}
                      title={removed ? '보기 복원' : '보기 지우기'}
                      onClick={() => strike(n)}
                    >
                      {removed ? <Undo2 size={16} /> : <Strikethrough size={16} />}
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </article>
        {answered && (
          <>
            <section
              className={`rq-feedback ${correct ? 'rq-feedback-right' : 'rq-feedback-wrong'}`}
              aria-label="채점 결과"
            >
              <div className="rq-feedback-title" role="status">
                {correct ? <CircleCheck size={24} /> : <CircleX size={24} />}
                <div>
                  <h2>{correct ? '정답이에요!' : '아쉬워요. 다시 기억해 봐요.'}</h2>
                  <p>
                    정답 {q.answer.map((n) => marks[n - 1]).join(' · ')}
                    {!correct && `　내 선택 ${marks[selected - 1]}`}
                  </p>
                </div>
              </div>
              <div className="rq-deck-line">
                <span className="rq-deck-status">
                  <Flag size={13} />
                  {deckStatus}
                  {correct &&
                    record.inWrongDeck &&
                    data.settings.graduation === 'auto2' &&
                    record.correctStreak === 1 &&
                    ' · 연속 정답 1/2'}
                </span>
                <button type="button" onClick={markWrong}>
                  {record.inWrongDeck ? <CheckCheck size={16} /> : <Plus size={16} />}
                  {record.inWrongDeck ? '오답 졸업' : '오답에 추가'}
                </button>
              </div>
            </section>
            <article className="rq-card rq-explanation">
              <div className="rq-explain-heading">
                <h2>
                  <BookOpenText size={21} /> 해설
                </h2>
                <span className={`rq-source ${isOfficial ? 'rq-official' : ''}`}>
                  {isOfficial ? <CheckCheck size={14} /> : <Sparkles size={14} />}
                  {isOfficial ? '공식 해설 (한국간호과학회)' : 'AI 핵심 해설 (공식 정답 기준)'}
                </span>
              </div>
              {sample && (
                <p className="rq-sample-note">
                  샘플 문항 · 출처 배지는 예시이며, 문항과 해설은 연습용으로 제작되었습니다.
                </p>
              )}
              <div className="rq-explanation-text">{q.explanation}</div>
              <details className="rq-memo">
                <summary>
                  <NotebookPen size={18} />
                  <span>나만의 메모</span>
                  {record.memo && <span className="rq-has-memo">작성됨</span>}
                  <ChevronDown size={17} />
                </summary>
                <MemoTextarea
                  aria-label="나만의 메모"
                  placeholder="다음에 기억할 내용을 적어 두세요."
                  rows={3}
                  value={record.memo}
                  onSave={(text) => onMemoChange((previous) => setMemo(previous, q.id, text))}
                />
              </details>
            </article>
          </>
        )}
      </main>
      <footer className="rq-bottom">
        <div className="rq-width rq-bottom-inner">
          <button type="button" className="rq-secondary" onClick={() => move(-1)} disabled={index === 0}>
            <ArrowLeft size={17} /> 이전
          </button>
          <button
            type="button"
            className={`rq-secondary ${record.inWrongDeck ? 'rq-flag-on' : ''}`}
            aria-pressed={record.inWrongDeck}
            onClick={markWrong}
          >
            <Flag size={16} /> 오답체크
          </button>
          <button type="button" className="rq-main-btn" disabled={!answered} onClick={() => move(1)}>
            {last ? '결과 보기' : '다음 문제'}
            {last ? <Eye size={17} /> : <ArrowRight size={17} />}
          </button>
        </div>
      </footer>
      {showFigure && <FigureZoom question={q} close={() => setShowFigure(false)} />}
    </div>
  )
}
