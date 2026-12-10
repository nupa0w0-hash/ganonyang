import { useMemo, useState } from 'react'
import {
  ArrowRight,
  BookMarked,
  Bookmark,
  BookOpenText,
  CheckCheck,
  ChevronDown,
  CircleCheck,
  Flag,
  Layers2,
  NotebookPen,
  Search,
  SearchX,
  Shuffle,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { compareExam, EXAMS, selectQuestions, SUBJECTS } from '../lib/quiz'
import { getRecord, setMemo, toggleBookmark, toggleWrong, type StudyState } from '../lib/storage'
import type { ExamId, QuizQuestion, SubjectId } from '../types/quiz'
import { MemoTextarea } from './MemoTextarea'
import '../notebook.css'

type NotebookTab = 'wrong' | 'bookmarks' | 'memo' | 'search'
type ExamFilter = 'all' | 'national' | 'mock' | ExamId
type Sort = 'recent' | 'wrong' | 'exam'
const notebookTabs = [
  { id: 'wrong', label: '오답노트', icon: Flag },
  { id: 'bookmarks', label: '북마크', icon: Bookmark },
  { id: 'memo', label: '메모', icon: NotebookPen },
  { id: 'search', label: '전체 검색', icon: Search },
] as const
const choiceMarks = ['①', '②', '③', '④', '⑤']
const batch = 20
const normalize = (value: string) => value.normalize('NFKC').toLocaleLowerCase('ko').replace(/\s+/g, '')

interface NotebookProps {
  questions: QuizQuestion[]
  data: StudyState
  onChange: (fn: (state: StudyState) => StudyState) => void
  onStart: (ids: string[]) => void
  sample: boolean
}

export function Notebook({ questions, data, onChange, onStart, sample }: NotebookProps) {
  const [tab, setTab] = useState<NotebookTab>('wrong')
  const [subject, setSubject] = useState<SubjectId | 'all'>('all')
  const [exam, setExam] = useState<ExamFilter>('all')
  const [sort, setSort] = useState<Sort>('recent')
  const [search, setSearch] = useState('')
  const [limit, setLimit] = useState(batch)
  const [editingMemoId, setEditingMemoId] = useState<string | null>(null)
  const resetLimit = () => setLimit(batch)

  const counts = useMemo(() => {
    const counts = { wrong: 0, bookmarks: 0, memo: 0 }
    for (const q of questions) {
      const r = data.records[q.id]
      if (!r) continue
      if (r.inWrongDeck) counts.wrong++
      if (r.bookmarked) counts.bookmarks++
      if (r.memo.trim()) counts.memo++
    }
    return counts
  }, [questions, data.records])

  const matches = useMemo(() => {
    const term = normalize(search)
    const matches = questions.filter((q) => {
      if (tab === 'memo' && q.id === editingMemoId) return true
      const r = data.records[q.id]
      if (tab === 'wrong' && !r?.inWrongDeck) return false
      if (tab === 'bookmarks' && !r?.bookmarked) return false
      if (tab === 'memo' && !r?.memo.trim()) return false
      if (subject !== 'all' && q.subjectId !== subject) return false
      if (exam !== 'all' && q.examId !== exam && q.examType !== exam) return false
      if (!term) return true
      return [
        q.stem,
        q.passage || '',
        ...q.choices,
        q.explanation,
        r?.memo || '',
        q.examName,
        q.subject,
      ].some((field) => normalize(field).includes(term))
    })
    matches.sort((a, b) => {
      if (sort === 'exam') return compareExam(a, b)
      const first = data.records[a.id],
        second = data.records[b.id]
      if (sort === 'wrong') return (second?.wrongCount || 0) - (first?.wrongCount || 0) || compareExam(a, b)
      const ageA = first?.lastWrongAt ? Date.parse(first.lastWrongAt) : 0
      const ageB = second?.lastWrongAt ? Date.parse(second.lastWrongAt) : 0
      return ageB - ageA || compareExam(a, b)
    })
    return matches
  }, [questions, data.records, search, tab, subject, exam, sort, editingMemoId])

  const hasFilters = subject !== 'all' || exam !== 'all' || Boolean(search)
  const chooseTab = (value: NotebookTab) => {
    setEditingMemoId(null)
    setTab(value)
    resetLimit()
  }
  const clearFilters = () => {
    setSearch('')
    setSubject('all')
    setExam('all')
    resetLimit()
  }
  const shuffle = () => onStart(selectQuestions(matches, data, { order: 'random' }).map((q) => q.id))
  const startFrom = (index: number) => onStart(matches.slice(index).map((q) => q.id))
  const cta = {
    wrong: '이 조건으로 오답 랜덤 다시 풀기',
    bookmarks: '이 조건으로 북마크 랜덤 복습',
    memo: '이 조건으로 메모 문항 랜덤 복습',
    search: '이 조건으로 랜덤 풀기',
  }[tab]
  const empty = hasFilters
    ? '조건에 맞는 문항이 없어요'
    : {
        wrong: '오답노트가 비어 있어요',
        bookmarks: '저장한 북마크가 없어요',
        memo: '작성한 메모가 없어요',
        search: '검색할 문항이 없어요',
      }[tab]
  const hint = hasFilters
    ? '검색어나 과목, 출제 회차를 바꿔 보세요.'
    : {
        wrong: '틀린 문제와 풀이 중 오답체크한 문제가 여기에 모여요.',
        bookmarks: '풀이 중 북마크를 누르면 다시 보고 싶은 문제가 여기에 모여요.',
        memo: '문제 해설 아래에서 작성한 나만의 메모를 모아 볼 수 있어요.',
        search: '등록된 문제에서 원하는 내용을 검색할 수 있어요.',
      }[tab]

  return (
    <div className="nb-page">
      <header className="nb-title">
        <h1>오답노트</h1>
        <p>다시 볼 문제와 직접 남긴 메모를 모아 보세요.</p>
      </header>
      <section className="panel nb-controls" aria-label="복습 문제 찾기">
        <nav className="nb-tabs" aria-label="노트 종류">
          {notebookTabs.map(({ id, label, icon: Icon }) => (
            <button
              type="button"
              key={id}
              className={id === tab ? 'nb-tab nb-active' : 'nb-tab'}
              aria-pressed={tab === id}
              onClick={() => chooseTab(id)}
            >
              <Icon size={16} />
              <span>
                {label}
                {id !== 'search' && <small> ({counts[id]})</small>}
              </span>
            </button>
          ))}
        </nav>
        <div className="nb-controls-body">
          <label className="nb-search">
            <Search size={19} />
            <input
              type="search"
              value={search}
              aria-label="문제와 메모 검색"
              placeholder="문제, 보기, 해설, 메모 검색"
              onChange={(e) => {
                setSearch(e.target.value)
                resetLimit()
              }}
            />
            {search && (
              <button
                type="button"
                aria-label="검색어 지우기"
                onClick={() => {
                  setSearch('')
                  resetLimit()
                }}
              >
                <X size={16} />
              </button>
            )}
          </label>
          <div className="nb-filter">
            <div className="nb-label">
              <SlidersHorizontal size={15} />
              과목
            </div>
            <div className="nb-chips">
              <button
                type="button"
                aria-pressed={subject === 'all'}
                onClick={() => {
                  setSubject('all')
                  resetLimit()
                }}
              >
                전체
              </button>
              {SUBJECTS.map((s) => (
                <button
                  type="button"
                  key={s.id}
                  aria-pressed={subject === s.id}
                  onClick={() => {
                    setSubject(s.id)
                    resetLimit()
                  }}
                >
                  {s.name}
                </button>
              ))}
            </div>
          </div>
          <div className="nb-selects">
            <label>
              출제 회차
              <select
                value={exam}
                onChange={(e) => {
                  setExam(e.target.value as ExamFilter)
                  resetLimit()
                }}
              >
                <option value="all">전체 회차</option>
                <option value="national">국시 (64~66회)</option>
                <option value="mock">모의 (1~3회차)</option>
                {EXAMS.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              정렬
              <select
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value as Sort)
                  resetLimit()
                }}
              >
                <option value="recent">최근 오답순</option>
                <option value="wrong">많이 틀린 순</option>
                <option value="exam">시험·번호순</option>
              </select>
            </label>
          </div>
          <button type="button" className="nb-cta" onClick={shuffle} disabled={!matches.length}>
            <Shuffle size={18} />
            {cta} ({matches.length}문항)
          </button>
        </div>
      </section>
      <section className="nb-results" aria-label="문제 목록">
        <div className="nb-results-heading">
          <h2>
            {tab === 'search' ? '검색 결과' : '복습 문항'} <b>{matches.length}</b>
          </h2>
          {hasFilters && (
            <button type="button" className="nb-clear" onClick={clearFilters}>
              조건 초기화
            </button>
          )}
        </div>
        {!matches.length && (
          <div className="panel nb-empty">
            <span>{hasFilters ? <SearchX size={28} /> : <BookMarked size={28} />}</span>
            <h3>{empty}</h3>
            <p>{hint}</p>
            {hasFilters ? (
              <button type="button" onClick={clearFilters}>
                검색 조건 초기화
              </button>
            ) : (
              tab !== 'search' && (
                <button type="button" onClick={() => chooseTab('search')}>
                  전체 문제 둘러보기 <ArrowRight size={15} />
                </button>
              )
            )}
          </div>
        )}
        {matches.slice(0, limit).map((q, index) => {
          const r = getRecord(data, q.id)
          const examLabel = EXAMS.find((exam) => exam.id === q.examId)?.name || q.examName
          return (
            <details key={q.id} className="panel nb-item">
              <summary>
                <span className="nb-item-copy">
                  <span className="nb-meta">
                    <span className="nb-subject">{q.subject}</span>
                    <span>
                      {examLabel} · {q.session}교시 {q.number}번
                    </span>
                    {r.wrongCount > 0 && (
                      <span className="nb-wrongs">
                        <Flag size={12} />
                        오답 {r.wrongCount}회
                      </span>
                    )}
                    {r.bookmarked && <Bookmark size={14} className="nb-bookmark" aria-label="북마크됨" />}
                  </span>
                  <strong>{q.stem}</strong>
                </span>
                <ChevronDown size={18} />
              </summary>
              <div className="nb-details">
                <div className="nb-grading">
                  <div>
                    <span>마지막 선택</span>
                    <strong>
                      {r.lastSelected
                        ? `${choiceMarks[r.lastSelected - 1]} ${q.choices[r.lastSelected - 1]}`
                        : '풀이 전'}
                    </strong>
                  </div>
                  <div>
                    <span>
                      <CircleCheck size={14} />
                      정답
                    </span>
                    <strong>
                      {q.answer.map((n) => `${choiceMarks[n - 1]} ${q.choices[n - 1]}`).join(' / ')}
                    </strong>
                  </div>
                </div>
                <h3>
                  <BookOpenText size={16} />
                  해설
                </h3>
                <span className="nb-source">
                  {q.explanationSource === 'official'
                    ? '공식 해설 (한국간호과학회)'
                    : 'AI 핵심 해설 (공식 정답 기준)'}
                </span>
                {sample && <p className="nb-demo">샘플 문항의 출처 배지는 예시입니다.</p>}
                <p className="nb-explanation">{q.explanation}</p>
                <label className="nb-memo">
                  <span>
                    <NotebookPen size={16} />
                    나만의 메모
                  </span>
                  <MemoTextarea
                    rows={2}
                    placeholder="기억할 내용을 적어 두세요."
                    value={r.memo}
                    onFocus={() => setEditingMemoId(q.id)}
                    onBlur={() => setEditingMemoId(null)}
                    onSave={(text) => onChange((previous) => setMemo(previous, q.id, text))}
                  />
                </label>
                <div className="nb-row-actions">
                  <button
                    type="button"
                    aria-pressed={r.inWrongDeck}
                    onClick={() => onChange((previous) => toggleWrong(previous, q.id))}
                  >
                    {r.inWrongDeck ? <CheckCheck size={16} /> : <Flag size={16} />}
                    {r.inWrongDeck ? '오답 졸업' : '오답체크'}
                  </button>
                  <button
                    type="button"
                    aria-pressed={r.bookmarked}
                    onClick={() => onChange((previous) => toggleBookmark(previous, q.id))}
                  >
                    <Bookmark size={16} />
                    북마크
                  </button>
                  <button type="button" className="nb-start" onClick={() => startFrom(index)}>
                    이 문제부터 풀기 <ArrowRight size={15} />
                  </button>
                </div>
              </div>
            </details>
          )
        })}
        {matches.length > limit && (
          <button className="nb-more" type="button" onClick={() => setLimit((value) => value + batch)}>
            <Layers2 size={16} />
            문제 더 보기 ({Math.min(batch, matches.length - limit)}문항)
          </button>
        )}
      </section>
    </div>
  )
}
