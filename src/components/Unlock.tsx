import { useState, useRef, type FormEvent } from 'react'
import {
  ArrowRight,
  BookOpen,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  LoaderCircle,
  LockKeyhole,
  ShieldCheck,
} from 'lucide-react'
import { SUBJECTS } from '../lib/quiz'
import { SubjectIcon, Hero } from './Brand'

interface UnlockProps {
  onUnlock: (passcode: string, remember: boolean) => Promise<void>
  checking: boolean
}

export function Unlock({ onUnlock, checking }: UnlockProps) {
  const [passcode, setPasscode] = useState('')
  const [visible, setVisible] = useState(false)
  const [remember, setRemember] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!passcode || busy || checking) return
    setBusy(true)
    setError('')
    try {
      await onUnlock(passcode, remember)
    } catch (err) {
      setError(err instanceof Error ? err.message : '노트를 열 수 없어요. 다시 시도해 주세요.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Hero />
      <div className="unlock-grid">
        <section className="panel unlock-panel">
          <div className="card-heading">
            <span className="title-icon">
              <LockKeyhole size={23} />
            </span>
            <div>
              <h2>학습 노트 열기</h2>
              <p>패스코드를 입력해 나의 학습 공간에 들어가세요.</p>
            </div>
          </div>
          <form onSubmit={submit}>
            <label htmlFor="passcode" className="field-label">
              패스코드
            </label>
            <div className={'pass-field' + (error ? ' invalid' : '')}>
              <KeyRound size={18} aria-hidden="true" />
              <input
                id="passcode"
                type={visible ? 'text' : 'password'}
                value={passcode}
                onChange={(e) => {
                  setPasscode(e.target.value)
                  setError('')
                }}
                placeholder="패스코드를 입력하세요"
                autoComplete="current-password"
                autoCapitalize="off"
                spellCheck={false}
                ref={input}
                aria-invalid={!!error}
                aria-describedby={error ? 'unlock-error' : undefined}
                required
              />
              <button
                type="button"
                className="eye"
                aria-label={visible ? '패스코드 숨기기' : '패스코드 보기'}
                aria-pressed={visible}
                onClick={() => setVisible(!visible)}
              >
                {visible ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            {error && (
              <p className="error" id="unlock-error" role="alert">
                {error}
              </p>
            )}
            <label className="remember">
              <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
              <span className="checkpaint">
                <Check size={13} />
              </span>
              이 기기에서 잠금 해제 유지
            </label>
            <button className="btn primary enter" disabled={busy || checking}>
              <span>
                {busy || checking ? <LoaderCircle className="spin" size={18} /> : <BookOpen size={18} />}
                {busy || checking ? '노트를 여는 중…' : '학습 노트 열기'}
              </span>
              <ArrowRight size={19} />
            </button>
          </form>
        </section>
        <section className="panel subject-preview">
          <div className="preview-title">
            <h2>
              <span className="section-tab" />
              수록 과목
            </h2>
            <span className="count-pill">8과목</span>
          </div>
          <div className="preview-subjects">
            {SUBJECTS.map((s) => (
              <div key={s.id}>
                <SubjectIcon id={s.id} />
                <span>{s.name}</span>
              </div>
            ))}
          </div>
          <div className="preview-foot">
            <ShieldCheck size={17} />
            <span>학습 기록은 이 기기에 저장돼요.</span>
          </div>
        </section>
      </div>
    </>
  )
}
