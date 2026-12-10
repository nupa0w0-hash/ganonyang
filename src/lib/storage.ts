import type { QuizQuestion } from '../types/quiz'

export type Theme = 'system' | 'light' | 'dark'
export type FontSize = 'small' | 'normal' | 'large'
export type Graduation = 'auto1' | 'auto2' | 'manual'

export interface StudySettings {
  theme: Theme
  fontSize: FontSize
  graduation: Graduation
}

export interface QuestionRecord {
  attempts: number
  wrongCount: number
  correctStreak: number
  inWrongDeck: boolean
  lastSelected: number | null
  lastCorrect: boolean | null
  lastAnsweredAt: string | null
  lastWrongAt: string | null
  bookmarked: boolean
  memo: string
}

export interface QuizSession {
  ids: string[]
  index: number
  answers: Record<string, number>
  eliminated: Record<string, number[]>
  startedAt: string
}

export interface StudyState {
  version: 1
  records: Record<string, QuestionRecord>
  daily: Record<string, number>
  settings: StudySettings
  session: QuizSession | null
}

export function initialState(): StudyState {
  return {
    version: 1,
    records: {},
    daily: {},
    settings: { theme: 'system', fontSize: 'normal', graduation: 'auto2' },
    session: null,
  }
}

export function getRecord(state: StudyState, id: string): QuestionRecord {
  if (Object.prototype.hasOwnProperty.call(state.records, id)) return state.records[id]
  return {
    attempts: 0,
    wrongCount: 0,
    correctStreak: 0,
    inWrongDeck: false,
    lastSelected: null,
    lastCorrect: null,
    lastAnsweredAt: null,
    lastWrongAt: null,
    bookmarked: false,
    memo: '',
  }
}

function updateRecord(state: StudyState, id: string, record: QuestionRecord): StudyState {
  return { ...state, records: { ...state.records, [id]: record } }
}

export function toggleWrong(state: StudyState, id: string): StudyState {
  const record = getRecord(state, id)
  // Starting a new review cycle requires fresh correct answers to graduate.
  return updateRecord(state, id, {
    ...record,
    inWrongDeck: !record.inWrongDeck,
    correctStreak: record.inWrongDeck ? record.correctStreak : 0,
  })
}

export function toggleBookmark(state: StudyState, id: string): StudyState {
  const record = getRecord(state, id)
  return updateRecord(state, id, { ...record, bookmarked: !record.bookmarked })
}

export function setMemo(state: StudyState, id: string, memo: string): StudyState {
  return updateRecord(state, id, { ...getRecord(state, id), memo })
}

/** Calendar day in the learner's local time zone. */
export function localDay(date = new Date()): string {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
}

export function startSession(state: StudyState, ids: string[], now = new Date()): StudyState {
  const unique = Array.from(new Set(ids))
  if (!unique.length) return state
  return {
    ...state,
    session: { ids: unique, index: 0, answers: {}, eliminated: {}, startedAt: now.toISOString() },
  }
}

export function recordAnswer(
  state: StudyState,
  question: QuizQuestion,
  selected: number,
  now = new Date(),
): StudyState {
  const { id } = question
  if (!choice(selected)) throw new Error('선택지는 1번부터 5번까지입니다.')
  const session = state.session
  if (session && (!session.ids.includes(id) || Object.prototype.hasOwnProperty.call(session.answers, id)))
    return state

  const before = getRecord(state, id)
  const correct = question.answer.includes(selected)
  const correctStreak = correct ? before.correctStreak + 1 : 0
  const graduation = state.settings.graduation
  const graduated = correct && (graduation === 'auto1' || (graduation === 'auto2' && correctStreak >= 2))
  const timestamp = now.toISOString()
  const withRecord = updateRecord(state, id, {
    ...before,
    attempts: before.attempts + 1,
    wrongCount: before.wrongCount + (correct ? 0 : 1),
    correctStreak,
    inWrongDeck: !correct || (before.inWrongDeck && !graduated),
    lastSelected: selected,
    lastCorrect: correct,
    lastAnsweredAt: timestamp,
    lastWrongAt: correct ? before.lastWrongAt : timestamp,
  })
  const day = localDay(now)
  return {
    ...withRecord,
    daily: { ...state.daily, [day]: (state.daily[day] ?? 0) + 1 },
    session: session ? { ...session, answers: { ...session.answers, [id]: selected } } : null,
  }
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function count(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function choice(value: unknown): value is number {
  return count(value) && value >= 1 && value <= 5
}

function validId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.trim().length > 0 &&
    value !== '__proto__' &&
    !(value in Object.prototype)
  )
}

function timestamp(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d\d-\d\dT/.test(value) && Number.isFinite(Date.parse(value))
}

function calendarDay(value: string): boolean {
  if (!/^\d{4}-\d\d-\d\d$/.test(value)) return false
  const date = new Date(`${value}T00:00:00.000Z`)
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value)
}

function validRecord(value: unknown): value is QuestionRecord {
  if (!object(value) || !count(value.attempts) || !count(value.wrongCount) || !count(value.correctStreak))
    return false
  if (
    value.wrongCount + value.correctStreak > value.attempts ||
    typeof value.inWrongDeck !== 'boolean' ||
    typeof value.bookmarked !== 'boolean' ||
    typeof value.memo !== 'string'
  )
    return false
  if (value.wrongCount ? !timestamp(value.lastWrongAt) : value.lastWrongAt !== null) return false
  if (!value.attempts)
    return value.lastSelected === null && value.lastCorrect === null && value.lastAnsweredAt === null
  return (
    choice(value.lastSelected) && typeof value.lastCorrect === 'boolean' && timestamp(value.lastAnsweredAt)
  )
}

function validSession(value: unknown): value is QuizSession {
  if (
    !object(value) ||
    !Array.isArray(value.ids) ||
    !value.ids.length ||
    !value.ids.every(validId) ||
    !count(value.index) ||
    value.index >= value.ids.length ||
    !timestamp(value.startedAt)
  )
    return false
  const ids = new Set(value.ids)
  if (ids.size !== value.ids.length || !object(value.answers) || !object(value.eliminated)) return false
  return (
    Object.entries(value.answers).every(([id, answer]) => ids.has(id) && choice(answer)) &&
    Object.entries(value.eliminated).every(
      ([id, choices]) =>
        ids.has(id) &&
        Array.isArray(choices) &&
        choices.every(choice) &&
        new Set(choices).size === choices.length,
    )
  )
}

function isStudyState(value: unknown): value is StudyState {
  if (
    !object(value) ||
    value.version !== 1 ||
    !object(value.settings) ||
    !object(value.records) ||
    !object(value.daily)
  )
    return false
  const { theme, fontSize, graduation } = value.settings
  return (
    (theme === 'system' || theme === 'light' || theme === 'dark') &&
    (fontSize === 'small' || fontSize === 'normal' || fontSize === 'large') &&
    (graduation === 'auto1' || graduation === 'auto2' || graduation === 'manual') &&
    Object.entries(value.records).every(([id, record]) => validId(id) && validRecord(record)) &&
    Object.entries(value.daily).every(([day, solved]) => calendarDay(day) && count(solved)) &&
    (value.session === null || validSession(value.session))
  )
}

export function exportBackup(state: StudyState): string {
  return JSON.stringify(state, null, 2)
}

export function importBackup(json: string): StudyState {
  let data: unknown
  try {
    data = JSON.parse(json)
  } catch {
    throw new Error('JSON 형식을 읽을 수 없습니다. 백업 파일을 확인해 주세요.')
  }
  if (!isStudyState(data)) throw new Error('가노냥 학습 기록의 형식이나 버전이 올바르지 않습니다.')
  return data
}

export function storageScope(): string {
  const path = typeof location === 'undefined' ? '/' : location.pathname
  if (/\.html?$/i.test(path)) return path.slice(0, path.lastIndexOf('/') + 1)
  return path.endsWith('/') ? path : path + '/'
}

const DB_NAME = `ganonyang-study-v1:${storageScope()}`
const STORE = 'study'
const KEY = 'personal'
const FALLBACK_KEY = `ganonyang.study.fallback.v1:${storageScope()}`

interface Snapshot {
  savedAt: number
  data: StudyState
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    let blocked = false
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onerror = () => reject(request.error)
    request.onblocked = () => {
      blocked = true
      reject(new Error('학습 기록 저장소가 사용 중입니다.'))
    }
    request.onsuccess = () => {
      if (blocked) request.result.close()
      else resolve(request.result)
    }
  })
}

async function accessDatabase(snapshot?: Snapshot): Promise<unknown> {
  const db = await openDatabase()
  try {
    return await new Promise<unknown>((resolve, reject) => {
      const transaction = db.transaction(STORE, snapshot ? 'readwrite' : 'readonly')
      const store = transaction.objectStore(STORE)
      const request = snapshot ? store.put(snapshot, KEY) : store.get(KEY)
      transaction.oncomplete = () => resolve(request.result)
      transaction.onabort = () => reject(transaction.error ?? new Error('학습 기록 저장이 중단되었습니다.'))
      transaction.onerror = () => reject(transaction.error)
    })
  } finally {
    db.close()
  }
}

function snapshotValue(value: unknown): Snapshot | null {
  if (value === undefined || value === null) return null
  if (!object(value) || !count(value.savedAt) || !isStudyState(value.data))
    throw new Error('저장된 학습 기록을 읽을 수 없습니다.')
  return { savedAt: value.savedAt, data: value.data }
}

let pending: Promise<void> = Promise.resolve()
let latestTime = 0

export async function loadStudy(): Promise<StudyState> {
  await pending.catch(() => undefined)
  let primary: unknown
  let readFailed = false
  let fallbackText: string | null = null
  if (typeof indexedDB !== 'undefined') {
    try {
      primary = await accessDatabase()
    } catch {
      readFailed = true
    }
  }
  try {
    fallbackText = localStorage.getItem(FALLBACK_KEY)
  } catch {
    /* IndexedDB remains usable. */
  }
  let fromIdb: Snapshot | null = null
  let fromFallback: Snapshot | null = null
  let invalid = false
  try {
    fromIdb = snapshotValue(primary)
  } catch {
    invalid = true
  }
  try {
    if (fallbackText !== null) fromFallback = snapshotValue(JSON.parse(fallbackText))
  } catch {
    invalid = true
  }
  const latest =
    fromFallback && (!fromIdb || fromFallback.savedAt >= fromIdb.savedAt) ? fromFallback : fromIdb
  if (readFailed && !fromFallback)
    throw new Error('저장된 학습 기록을 불러오지 못했어요. 페이지를 새로고침해 주세요.')
  if (!latest && invalid) throw new Error('학습 기록이 손상되었습니다. 백업 파일을 확인해 주세요.')
  if (latest) latestTime = Math.max(latestTime, latest.savedAt)
  return latest?.data ?? initialState()
}

export function saveStudy(data: StudyState): Promise<void> {
  latestTime = Math.max(Date.now(), latestTime + 1)
  const snapshot = { savedAt: latestTime, data }
  const persist = async () => {
    try {
      await accessDatabase(snapshot)
    } catch {
      try {
        localStorage.setItem(FALLBACK_KEY, JSON.stringify(snapshot))
        return
      } catch {
        throw new Error('학습 기록을 저장할 수 없습니다. 브라우저 저장 공간을 확인해 주세요.')
      }
    }
    // Remove older fallback copies after that data has safely reached IndexedDB.
    try {
      const old = localStorage.getItem(FALLBACK_KEY)
      if (old && JSON.parse(old).savedAt <= snapshot.savedAt) localStorage.removeItem(FALLBACK_KEY)
    } catch {
      /* IndexedDB already committed. */
    }
  }
  pending = pending.catch(() => undefined).then(persist)
  return pending
}
