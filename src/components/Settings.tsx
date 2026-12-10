import { useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import {
  Activity,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpFromLine,
  BarChart3,
  BookOpen,
  CalendarDays,
  Check,
  ChevronDown,
  CircleAlert,
  Crosshair,
  Flag,
  FolderArchive,
  GraduationCap,
  LockKeyhole,
  Monitor,
  Moon,
  RotateCcw,
  Settings2,
  ShieldCheck,
  Smartphone,
  Sun,
  Type,
} from 'lucide-react'
import { EXAMS, SUBJECTS, getStats, localDay, selectQuestions } from '../lib/quiz'
import { exportBackup, importBackup, initialState, type StudySettings, type StudyState } from '../lib/storage'
import type { ExamId, QuizQuestion } from '../types/quiz'
import '../settings.css'

interface Props {
  questions: QuizQuestion[]
  data: StudyState
  onChange: (update: (previous: StudyState) => StudyState) => void
  onReplace: (update: (previous: StudyState) => StudyState) => Promise<boolean>
  onStart: (ids: string[]) => void
  onLock: () => void
}

function SettingGroup<T extends string>({
  label,
  selected,
  options,
  change,
}: {
  label: string
  selected: T
  options: { value: T; label: string; icon?: ReactNode }[]
  change: (value: T) => void
}) {
  return (
    <fieldset className="st-group">
      <legend>{label}</legend>
      <div className="st-options">
        {options.map((option) => (
          <label key={option.value} className={`st-option ${selected === option.value ? 'st-chosen' : ''}`}>
            <input
              type="radio"
              name={label}
              value={option.value}
              checked={selected === option.value}
              onChange={() => change(option.value)}
            />
            {option.icon}
            <span>{option.label}</span>
            {selected === option.value && <Check size={14} className="st-check" aria-hidden="true" />}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

const examTitles: Record<ExamId, string> = {
  nat64: '제64회 국가시험',
  nat65: '제65회 국가시험',
  nat66: '제66회 국가시험',
  mock1: '모의고사 1회차',
  mock2: '모의고사 2회차',
  mock3: '모의고사 3회차',
}

function ProgressBar({ label, value, max }: { label: string; value: number; max: number }) {
  return (
    <div
      className="st-progress"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuenow={value}
      aria-valuemax={max || 1}
      aria-valuetext={`${max}문제 중 ${value}문제 풀이`}
    >
      <i style={{ width: `${max ? (100 * value) / max : 0}%` }} />
    </div>
  )
}

function Mastery({ questions, data, onStart }: Pick<Props, 'questions' | 'data' | 'onStart'>) {
  const overall = getStats(questions, data)
  const subjects = SUBJECTS.map((subject) => ({
    ...subject,
    ...getStats(
      questions.filter((q) => q.subjectId === subject.id),
      data,
    ),
  }))
  const attempted = subjects.filter((s) => s.attempts && s.correct < s.attempts)
  const lowest = Math.min(...attempted.map((s) => s.correct / s.attempts))
  const weakest = attempted.filter((s) => s.correct / s.attempts === lowest).map((s) => s.id)

  return (
    <div className="st-content">
      <section className="panel st-overview" aria-label="전체 학습 기록">
        <div className="st-main-metric">
          <div className="st-metric-heading">
            <Activity size={18} />
            전체 정답률
          </div>
          <strong>
            {overall.attempts ? overall.accuracy : '—'}
            <small>%</small>
          </strong>
        </div>
        <dl>
          <div>
            <dt>
              <BookOpen size={15} />
              풀이한 문항
            </dt>
            <dd>
              {overall.solved}
              <small> / {overall.total}</small>
            </dd>
          </div>
          <div>
            <dt>
              <CalendarDays size={15} />
              연속 학습
            </dt>
            <dd>
              {overall.streak}
              <small>일</small>
            </dd>
          </div>
          <div>
            <dt>
              <Flag size={15} />
              오답노트
            </dt>
            <dd>
              {overall.wrong}
              <small>문항</small>
            </dd>
          </div>
        </dl>
      </section>
      <section aria-labelledby="st-subject-title">
        <div className="st-section-heading">
          <h2 id="st-subject-title">과목별 학습 현황</h2>
          <span>8과목</span>
        </div>
        <div className="st-subject-grid">
          {subjects.map((s) => (
            <article className={`panel st-subject ${weakest.includes(s.id) ? 'st-weak' : ''}`} key={s.id}>
              <div className="st-subject-heading">
                <h3>{s.name}</h3>
                {weakest.includes(s.id) && <span className="st-weak-label">집중 복습</span>}
              </div>
              <div className="st-subject-solved">
                <b>{s.solved}</b>
                <span>/ {s.total}문항 풀이</span>
              </div>
              <ProgressBar label={`${s.name} 풀이 진도`} value={s.solved} max={s.total} />
              <div className="st-subject-foot">
                <span>
                  정답률 <b>{s.attempts ? `${s.accuracy}%` : '—'}</b>
                </span>
                <span>
                  오답 <b>{s.wrong}</b>
                </span>
              </div>
            </article>
          ))}
        </div>
        <div className="st-weak-action">
          <div>
            <Crosshair aria-hidden="true" size={21} />
            <span>
              {weakest.length
                ? `정답률이 가장 낮은 과목 · ${subjects
                    .filter((s) => weakest.includes(s.id))
                    .map((s) => s.name)
                    .join(', ')}`
                : '틀린 문항이 쌓이면 정답률이 낮은 과목을 모아 풀 수 있어요.'}
            </span>
          </div>
          <button
            type="button"
            className="btn primary"
            disabled={!weakest.length}
            onClick={() =>
              onStart(
                selectQuestions(questions, data, { subjects: weakest, order: 'random' }).map((q) => q.id),
              )
            }
          >
            약점 과목 집중 풀기
            <ArrowRight size={17} />
          </button>
        </div>
      </section>
      <section aria-labelledby="st-exam-title">
        <div className="st-section-heading">
          <h2 id="st-exam-title">회차별 학습 현황</h2>
          <span>6회차</span>
        </div>
        <div className="panel st-exams">
          {EXAMS.map((exam) => {
            const stats = getStats(
              questions.filter((q) => q.examId === exam.id),
              data,
            )
            return (
              <div className="st-exam" key={exam.id}>
                <div className="st-exam-top">
                  <h3>{examTitles[exam.id]}</h3>
                  <span>
                    <b>{stats.solved}</b> / {stats.total}문항
                  </span>
                </div>
                <ProgressBar
                  label={`${examTitles[exam.id]} 풀이 진도`}
                  value={stats.solved}
                  max={stats.total}
                />
                <div className="st-exam-bottom">정답률 {stats.attempts ? `${stats.accuracy}%` : '—'}</div>
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}

function compatibleSession(state: StudyState, questions: QuizQuestion[]): StudyState {
  const { session } = state
  if (!session) return state
  const bank = new Set(questions.map((q) => q.id))
  const ids = session.ids.filter((id) => bank.has(id))
  if (ids.length === session.ids.length) return state
  if (!ids.length) return { ...state, session: null }
  const nextId = session.ids.slice(session.index).find((id) => bank.has(id)) ?? ids[ids.length - 1]
  return {
    ...state,
    session: {
      ...session,
      ids,
      index: ids.indexOf(nextId),
      answers: Object.fromEntries(Object.entries(session.answers).filter(([id]) => bank.has(id))),
      eliminated: Object.fromEntries(Object.entries(session.eliminated).filter(([id]) => bank.has(id))),
    },
  }
}

function Preferences({ questions, data, onChange, onReplace, onLock }: Omit<Props, 'onStart'>) {
  const [resetStep, setResetStep] = useState(0)
  const [backup, setBackup] = useState<StudyState | null>(null)
  const [reading, setReading] = useState(false)
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const updateSetting = <K extends keyof StudySettings>(key: K, value: StudySettings[K]) => {
    onChange((state) => ({ ...state, settings: { ...state.settings, [key]: value } }))
  }

  const download = () => {
    setNotice(null)
    try {
      const blob = new Blob([exportBackup(data)], { type: 'application/json;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `가노냥-학습기록-${localDay()}.json`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 3000)
      setNotice({ text: '학습 기록 백업 파일을 내려받습니다.' })
    } catch {
      setNotice({ text: '백업 파일을 내려받을 수 없습니다. 다시 시도해 주세요.', error: true })
    }
  }

  const readFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setReading(true)
    setBackup(null)
    setNotice(null)
    setResetStep(0)
    try {
      setBackup(compatibleSession(importBackup((await file.text()).replace(/^\uFEFF/, '')), questions))
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : '백업 파일을 열 수 없습니다.', error: true })
    } finally {
      setReading(false)
    }
  }

  return (
    <div className="st-content st-preferences">
      <section className="panel st-settings-panel">
        <h2>
          <Settings2 />
          화면과 학습
        </h2>
        <SettingGroup
          label="화면 테마"
          selected={data.settings.theme}
          change={(v) => updateSetting('theme', v)}
          options={[
            { value: 'system', label: '시스템', icon: <Monitor size={16} /> },
            { value: 'light', label: '라이트', icon: <Sun size={16} /> },
            { value: 'dark', label: '다크', icon: <Moon size={16} /> },
          ]}
        />
        <SettingGroup
          label="문제 글자 크기"
          selected={data.settings.fontSize}
          change={(v) => updateSetting('fontSize', v)}
          options={[
            { value: 'small', label: '작게', icon: <Type size={13} /> },
            { value: 'normal', label: '보통', icon: <Type size={16} /> },
            { value: 'large', label: '크게', icon: <Type size={19} /> },
          ]}
        />
        <SettingGroup
          label="오답노트 졸업 기준"
          selected={data.settings.graduation}
          change={(v) => updateSetting('graduation', v)}
          options={[
            { value: 'auto1', label: '1회 정답 시 자동 졸업' },
            { value: 'auto2', label: '2연속 정답 시 졸업' },
            { value: 'manual', label: '수동 졸업' },
          ]}
        />
      </section>
      <section className="panel st-settings-panel">
        <h2>
          <FolderArchive />
          학습 기록 백업
        </h2>
        <p className="st-copy">
          풀이 기록, 북마크, 메모, 설정을 JSON 파일로 보관하고 다른 기기에서 이어서 공부할 수 있어요.
        </p>
        <div className="st-buttons">
          <button type="button" className="btn secondary" onClick={download}>
            <ArrowDownToLine size={17} />
            백업 내려받기
          </button>
          <button
            type="button"
            className="btn secondary"
            disabled={reading}
            onClick={() => fileRef.current?.click()}
          >
            <ArrowUpFromLine size={17} />
            {reading ? '읽는 중…' : '백업 가져오기'}
          </button>
          <input
            ref={fileRef}
            hidden
            type="file"
            accept=".json,application/json"
            aria-label="학습 기록 JSON 파일"
            onChange={readFile}
          />
        </div>
        {backup && (
          <div className="st-confirm">
            <h3>백업 기록으로 복원할까요?</h3>
            <p>
              풀이한 문항 {Object.values(backup.records).filter((r) => r.attempts > 0).length}개와 설정이 현재
              학습 기록을 대체해요.
            </p>
            <div className="st-buttons">
              <button
                type="button"
                className="btn primary"
                onClick={async () => {
                  if (!(await onReplace(() => backup))) return
                  setBackup(null)
                  setNotice({ text: '백업에서 학습 기록을 복원했어요.' })
                }}
              >
                기록 복원
              </button>
              <button type="button" className="btn secondary" onClick={() => setBackup(null)}>
                취소
              </button>
            </div>
          </div>
        )}
        {notice && (
          <p
            className={`st-notice ${notice.error ? 'st-error' : ''}`}
            role={notice.error ? 'alert' : 'status'}
          >
            {notice.error ? <CircleAlert size={16} /> : <Check size={16} />}
            {notice.text}
          </p>
        )}
      </section>
      <section className="panel st-settings-panel">
        <h2>
          <ShieldCheck />
          앱과 보안
        </h2>
        <div className="st-security-row">
          <div>
            <h3>앱 잠금</h3>
            <p>다음에 열 때 비밀번호를 다시 입력해요.</p>
          </div>
          <button type="button" className="btn secondary" onClick={onLock}>
            <LockKeyhole size={16} />
            지금 잠그기
          </button>
        </div>
        <details className="st-install">
          <summary>
            <Smartphone size={17} />
            <span>스마트폰 홈 화면에 앱처럼 추가하기</span>
            <ChevronDown size={16} />
          </summary>
          <div>
            <h4>iPhone · Safari</h4>
            <p>공유 버튼을 누르고 ‘홈 화면에 추가’를 선택한 뒤 ‘추가’를 눌러 주세요.</p>
            <h4>Android · Chrome</h4>
            <p>오른쪽 위 메뉴(⋮)에서 ‘앱 설치’ 또는 ‘홈 화면에 추가’를 선택해 주세요.</p>
          </div>
        </details>
        <div className="st-security-row">
          <div>
            <h3>학습 기록 초기화</h3>
            <p>풀이 기록, 오답, 북마크, 메모와 진행 중 퀴즈를 지워요.</p>
          </div>
          {!resetStep && (
            <button
              type="button"
              className="btn secondary st-destructive"
              onClick={() => {
                setResetStep(1)
                setBackup(null)
                setNotice(null)
              }}
            >
              <RotateCcw size={15} />
              초기화
            </button>
          )}
        </div>
        {resetStep > 0 && (
          <div className="st-confirm st-danger">
            <h3>{resetStep === 1 ? '학습 기록을 초기화할까요?' : '모든 학습 기록을 삭제할까요?'}</h3>
            <p>
              {resetStep === 1
                ? '기록을 보관하려면 먼저 위에서 백업 파일을 내려받으세요.'
                : '삭제 후에는 백업 파일이 있어야 복원할 수 있어요.'}
            </p>
            <div className="st-buttons">
              <button type="button" className="btn secondary" onClick={() => setResetStep(0)}>
                취소
              </button>
              <button
                type="button"
                className="btn st-delete"
                onClick={async () => {
                  if (resetStep === 1) {
                    setResetStep(2)
                    return
                  }
                  const saved = await onReplace((previous) => ({ ...initialState(), settings: previous.settings }))
                  if (!saved) return
                  setResetStep(0)
                  setNotice({ text: '학습 기록을 초기화했어요.' })
                }}
              >
                {resetStep === 1 ? '초기화 계속' : '모든 학습 기록 삭제'}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}

export function Settings(props: Props) {
  const [view, setView] = useState<'stats' | 'settings'>('stats')
  return (
    <div className="st-page">
      <div className="st-page-heading">
        <span className="eyebrow">
          <GraduationCap size={16} />
          나의 학습 기록
        </span>
        <h1>통계·설정</h1>
      </div>
      <nav className="st-switch" aria-label="통계·설정 화면 선택">
        <button type="button" aria-pressed={view === 'stats'} onClick={() => setView('stats')}>
          <BarChart3 size={17} />
          학습 통계
        </button>
        <button type="button" aria-pressed={view === 'settings'} onClick={() => setView('settings')}>
          <Settings2 size={17} />
          환경 설정
        </button>
      </nav>
      {view === 'stats' ? <Mastery {...props} /> : <Preferences {...props} />}
    </div>
  )
}
