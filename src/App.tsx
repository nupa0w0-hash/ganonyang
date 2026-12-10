import { useCallback, useEffect, useRef, useState } from 'react'
import { ChartNoAxesCombined, House, LockKeyhole, Moon, NotebookPen, ShieldCheck, Sun } from 'lucide-react'
import { Brand } from './components/Brand'
import { Unlock } from './components/Unlock'
import { Home } from './components/Home'
import { QuizRunner } from './components/QuizRunner'
import { SessionSummary } from './components/SessionSummary'
import { Notebook } from './components/Notebook'
import { Settings } from './components/Settings'
import { lockDevice, tryAutoUnlock, unlockWithPasscode } from './lib/crypto'
import {
  initialState,
  loadStudy,
  saveStudy,
  startSession,
  storageScope,
  type QuizSession,
  type StudyState,
} from './lib/storage'
import type { QuizBundle } from './types/quiz'

type Tab = 'home' | 'notebook' | 'settings'
type View = Tab | 'runner' | 'summary'
type StudyEdit = (state: StudyState) => StudyState
const channelName = 'ganonyang-study:' + storageScope()
const writeLockName = 'ganonyang-study-write:' + storageScope()
const tabs = [
  { key: 'home', label: '홈', Icon: House },
  { key: 'notebook', label: '오답노트', Icon: NotebookPen },
  { key: 'settings', label: '통계·설정', Icon: ChartNoAxesCombined },
] as const

export default function App() {
  const [data, setData] = useState(initialState)
  const live = useRef(data)
  const saveQueue = useRef(Promise.resolve(true))
  const revision = useRef(0)
  const writes = useRef(0)
  const unsavedEdits = useRef<StudyEdit[]>([])
  const storageReady = useRef(false)
  const lockEpoch = useRef(0)
  const channel = useRef<BroadcastChannel | null>(null)
  const [bundle, setBundle] = useState<QuizBundle | null>(null)
  const [view, setView] = useState<View>('home')
  const [checking, setChecking] = useState(true)
  const [error, setError] = useState('')
  const [finished, setFinished] = useState<QuizSession | null>(null)
  const [builderFirst, setBuilderFirst] = useState(false)
  const [systemDark, setSystemDark] = useState(
    () => window.matchMedia('(prefers-color-scheme: dark)').matches,
  )
  const dark = data.settings.theme === 'dark' || (data.settings.theme === 'system' && systemDark)
  const sample = !!bundle && 'sample' in bundle && bundle.sample === true

  useEffect(() => {
    let active = true
    const bus = typeof BroadcastChannel === 'function' ? new BroadcastChannel(channelName) : null
    channel.current = bus
    async function refresh() {
      if (writes.current || unsavedEdits.current.length) return
      const at = revision.current
      try {
        const saved = await loadStudy()
        if (active && at === revision.current) {
          if (!storageReady.current) setError('')
          storageReady.current = true
          live.current = saved
          setData(saved)
        }
      } catch (err) {
        if (active && !storageReady.current)
          setError(err instanceof Error ? err.message : '저장된 학습 기록을 불러오지 못했어요.')
      }
    }
    if (bus)
      bus.onmessage = (event) => {
        if (event.data === 'locked') {
          ++lockEpoch.current
          void lockDevice()
          setBundle(null)
          setFinished(null)
          setView('home')
        }
        if (event.data === 'saved') void refresh()
      }
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    async function initialize() {
      const epoch = lockEpoch.current
      try {
        const [, automatic] = await Promise.all([refresh(), tryAutoUnlock()])
        if (active && lockEpoch.current === epoch) setBundle(automatic)
      } catch (err) {
        if (active && lockEpoch.current === epoch)
          setError(err instanceof Error ? err.message : '잠금 해제 상태를 확인하지 못했어요.')
      } finally {
        if (active) setChecking(false)
      }
    }
    void initialize()
    const scheme = window.matchMedia('(prefers-color-scheme: dark)')
    const listen = () => setSystemDark(scheme.matches)
    scheme.addEventListener('change', listen)
    return () => {
      active = false
      scheme.removeEventListener('change', listen)
      document.removeEventListener('visibilitychange', onVisible)
      channel.current = null
      bus?.close()
    }
  }, [])
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  }, [dark])

  const change = useCallback((update: StudyEdit, expectedSession?: string, replace = false) => {
    if (!storageReady.current && !replace) {
      setError('학습 기록을 변경하려면 페이지를 새로고침하거나 통계·설정에서 백업을 복원해 주세요.')
      return Promise.resolve(false)
    }
    const apply = (state: StudyState) =>
      expectedSession && state.session?.startedAt !== expectedSession ? state : update(state)
    const next = apply(live.current)
    if (!replace) {
      if (next === live.current) return Promise.resolve(true)
      live.current = next
      setData(next)
    }
    const ticket = ++revision.current
    writes.current++
    async function commit() {
      let current = next
      if (replace) {
        // Only a confirmed reset or backup import may replace an unreadable snapshot.
        await saveStudy(next)
      } else {
        const saved = await loadStudy()
        // Reapply failed edits to fresh data so a retry preserves other tabs' changes.
        current = apply(unsavedEdits.current.reduce((state, edit) => edit(state), saved))
        if (current !== saved) await saveStudy(current)
      }
      if (!storageReady.current || unsavedEdits.current.length) setError('')
      storageReady.current = true
      unsavedEdits.current = []
      if (ticket === revision.current) {
        live.current = current
        setData(current)
      }
      channel.current?.postMessage('saved')
      return true
    }
    saveQueue.current = saveQueue.current
      .then(() => (navigator.locks ? navigator.locks.request(writeLockName, commit) : commit()))
      .catch(() => {
        if (!replace) unsavedEdits.current.push(apply)
        setError('학습 기록을 저장하지 못했어요. 통계·설정에서 JSON 백업을 받아 주세요.')
        return false
      })
      .finally(() => {
        writes.current--
      })
    return saveQueue.current
  }, [])
  useEffect(() => {
    if (!bundle || !data.session) return
    const ids = new Set(bundle.questions.map((q) => q.id))
    if (!data.session.ids.every((id) => ids.has(id))) {
      change((s) => ({ ...s, session: null }))
      setError('문제집이 바뀌어 이전 퀴즈를 종료했어요. 새 퀴즈를 만들 수 있어요.')
      setView('home')
    }
  }, [bundle, data.session, change])

  function go(next: View, focusBuilder = false) {
    setView(next)
    setBuilderFirst(focusBuilder)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  function start(ids: string[]) {
    if (!ids.length) return
    const now = new Date()
    change((s) => startSession(s, ids, now))
    if (storageReady.current) {
      setFinished(null)
      go('runner')
    }
  }
  function lock() {
    ++lockEpoch.current
    void lockDevice()
    channel.current?.postMessage('locked')
    setBundle(null)
    setFinished(null)
    go('home')
  }
  async function unlock(passcode: string, remember: boolean) {
    const epoch = lockEpoch.current
    try {
      const value = await unlockWithPasscode(passcode, remember)
      if (lockEpoch.current === epoch) {
        setBundle(value)
        go('home')
      }
    } catch (err) {
      if (lockEpoch.current === epoch) throw err
    }
  }
  function navigation(mobile: boolean) {
    return (
      <nav
        className={mobile ? 'mobile-tabs' : 'desktop-tabs'}
        aria-label={mobile ? '모바일 주 메뉴' : '주 메뉴'}
      >
        {tabs.map(({ key, label, Icon }) => (
          <button key={key} aria-current={view === key ? 'page' : undefined} onClick={() => go(key)}>
            <Icon size={18} />
            {label}
          </button>
        ))}
      </nav>
    )
  }
  const alert = error && (
    <div className="global-error" role="alert">
      {error}
      <button onClick={() => setError('')}>닫기</button>
    </div>
  )
  if (bundle && view === 'runner' && data.session)
    return (
      <>
        {alert}
        <QuizRunner
          questions={bundle.questions}
          data={data}
          sample={sample}
          onChange={(update) => change(update, data.session!.startedAt)}
          onMemoChange={change}
          onExit={() => go('home')}
          onComplete={(session) => {
            setFinished(session)
            go('summary')
          }}
        />
      </>
    )
  if (bundle && view === 'summary' && finished)
    return (
      <>
        {alert}
        <SessionSummary
          questions={bundle.questions}
          session={finished}
          onRetry={start}
          onNewQuiz={() => go('home', true)}
          onHome={() => go('home')}
        />
      </>
    )
  return (
    <div className={'app-shell' + (bundle ? ' unlocked' : '')}>
      <a
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:rounded-lg focus:bg-white focus:p-3 focus:text-teal-800"
        href="#main-content"
      >
        본문으로 바로가기
      </a>
      <header className="site-header">
        <div className="header-inner">
          <div className="brand-area">
            <Brand />
            <span className="brand-descriptor">간호사 국시 퀴즈 노트</span>
          </div>
          {bundle && navigation(false)}
          <div className="utility">
            {!bundle && (
              <span className="lock-state">
                <LockKeyhole size={13} />
                잠긴 노트
              </span>
            )}
            <button
              className="theme-button"
              disabled={checking}
              aria-label={dark ? '라이트 모드로 전환' : '다크 모드로 전환'}
              title={dark ? '라이트 모드' : '다크 모드'}
              onClick={() =>
                change((s) => ({ ...s, settings: { ...s.settings, theme: dark ? 'light' : 'dark' } }))
              }
            >
              {dark ? <Sun size={19} /> : <Moon size={18} />}
            </button>
          </div>
        </div>
      </header>
      {alert}
      <main id="main-content" className="page-content" tabIndex={-1}>
        {!bundle ? (
          <Unlock checking={checking} onUnlock={unlock} />
        ) : view === 'notebook' ? (
          <Notebook
            questions={bundle.questions}
            data={data}
            onChange={change}
            onStart={start}
            sample={sample}
          />
        ) : view === 'settings' ? (
          <Settings
            questions={bundle.questions}
            data={data}
            onChange={change}
            onStart={start}
            onLock={lock}
            onReplace={(update) => change(update, undefined, true)}
          />
        ) : (
          <Home
            questions={bundle.questions}
            data={data}
            onStart={start}
            onResume={() => go('runner')}
            builderFirst={builderFirst}
            sample={sample}
          />
        )}
      </main>
      <footer className="site-footer">
        <div>
          <img src={import.meta.env.BASE_URL + 'favicon.svg'} alt="" width={17} height={17} />
          <b>가노냥</b>
          <span>간호사 국시 개인 퀴즈 노트</span>
        </div>
        <span>
          <ShieldCheck size={14} />
          기기 내 암호화 문제집
        </span>
      </footer>
      {bundle && navigation(true)}
    </div>
  )
}
