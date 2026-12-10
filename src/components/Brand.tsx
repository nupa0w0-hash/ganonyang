import {
  Activity,
  Baby,
  BookOpen,
  Brain,
  Building2,
  ClipboardPlus,
  Cross,
  HeartPulse,
  LibraryBig,
  Scale,
  Sprout,
  Stethoscope,
} from 'lucide-react'
import type { SubjectId } from '../types/quiz'

const subjects = {
  adult: [HeartPulse, 'coral'],
  maternity: [Sprout, 'sage'],
  pediatric: [Baby, 'ochre'],
  community: [Building2, 'blue'],
  psychiatric: [Brain, 'lilac'],
  management: [ClipboardPlus, 'ochre'],
  fundamental: [Stethoscope, 'teal'],
  law: [Scale, 'blue'],
} as const

export function SubjectIcon({ id }: { id: SubjectId }) {
  const [Icon, color] = subjects[id]
  return (
    <span className={'subject-icon ' + color}>
      <Icon size={19} strokeWidth={1.8} aria-hidden="true" />
    </span>
  )
}

export function Brand() {
  return (
    <div className="brand">
      <img src={import.meta.env.BASE_URL + 'favicon.svg'} alt="" width={37} height={37} />
      <span>가노냥</span>
    </div>
  )
}

export function Hero({
  total,
  subjects = 8,
  exams = 6,
}: {
  total?: number
  subjects?: number
  exams?: number
}) {
  return (
    <section className="hero">
      <div className="hero-inner">
        <div className="hero-kicker">
          <Cross size={13} strokeWidth={2.7} /> 간호사 국가시험
        </div>
        <h1>{total === undefined ? '가노냥 스터디 노트' : '나의 스터디 노트'}</h1>
        <p>
          {total === undefined
            ? '문제 풀이부터 오답 복습까지, 한 권에 담은 나의 국시 준비.'
            : '오늘의 문제를 풀고, 기억하고 싶은 내용을 기록하세요.'}
        </p>
        <div className="hero-facts">
          <span>
            <BookOpen size={15} />
            {subjects}개 과목
          </span>
          <i />
          <span>
            <LibraryBig size={15} />
            {exams}개 시험
          </span>
          {total !== undefined && (
            <>
              <i />
              <span>{total}문항</span>
            </>
          )}
        </div>
      </div>
      <div className="hero-art" aria-hidden="true">
        <div className="grid-disc" />
        <Activity className="hero-pulse" size={36} />
        <img src={import.meta.env.BASE_URL + 'study-cat.svg'} alt="" />
      </div>
    </section>
  )
}
