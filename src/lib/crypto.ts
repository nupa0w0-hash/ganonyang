import { gunzipSync } from 'fflate'
import type { QuizBundle, QuizQuestion } from '../types/quiz'
import { storageScope } from './storage'

const legacyKeyName = 'ganonyang.unlock.v1'
const MIN_ITERATIONS = 10000
const MAX_ITERATIONS = 2000000

interface RememberedKey {
  signature: string
  key: CryptoKey
}

// A null override also prevents a failed IndexedDB deletion from reopening this tab.
const memoryKeys = new Map<string, RememberedKey | null>()
let pendingKeyWrite: Promise<void> = Promise.resolve()
let lockGeneration = 0

function clearLegacyKey() {
  try {
    localStorage.removeItem(legacyKeyName)
  } catch {
    /* Storage may be unavailable. */
  }
}

// Only a revocation marker goes in localStorage. It covers a reload before IDB finishes deleting.
function revocationMarker(scope: string, value?: string | null): string | null {
  const name = 'ganonyang.unlock.revoked:' + scope
  try {
    if (value === undefined) return localStorage.getItem(name)
    if (value === null) localStorage.removeItem(name)
    else localStorage.setItem(name, value)
  } catch {
    /* IndexedDB and tab-local invalidation remain available independently. */
  }
  return null
}

async function accessKey(
  scope: string,
  replacement?: RememberedKey | null,
): Promise<RememberedKey | undefined> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open('ganonyang.unlock.v2', 1)
    let blocked = false
    open.onupgradeneeded = () => open.result.createObjectStore('keys')
    open.onerror = () => reject(open.error)
    open.onblocked = () => {
      blocked = true
      reject(new Error('잠금 키 저장소가 사용 중입니다.'))
    }
    open.onsuccess = () => {
      if (blocked) open.result.close()
      else resolve(open.result)
    }
  })
  try {
    return await new Promise<RememberedKey | undefined>((resolve, reject) => {
      const tx = db.transaction('keys', replacement === undefined ? 'readonly' : 'readwrite')
      const store = tx.objectStore('keys')
      let read: IDBRequest<RememberedKey | undefined> | undefined
      if (replacement === undefined) read = store.get(scope)
      else if (replacement === null) store.delete(scope)
      else store.put(replacement, scope)
      tx.oncomplete = () => resolve(read?.result)
      tx.onabort = tx.onerror = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

function replaceKey(scope: string, saved: RememberedKey | null): Promise<void> {
  const generation = lockGeneration
  const marker = saved ? revocationMarker(scope) : `${Date.now()}-${Math.random()}`
  if (!saved) revocationMarker(scope, marker)
  // Order an explicit lock after any earlier put, even when the database is still opening.
  pendingKeyWrite = pendingKeyWrite.then(async () => {
    try {
      await accessKey(scope, saved)
      memoryKeys.delete(scope)
      // An older transaction must not clear a more recent lock from this or another tab.
      if (marker && generation === lockGeneration && revocationMarker(scope) === marker)
        revocationMarker(scope, null)
    } catch {
      memoryKeys.set(scope, saved)
    }
  })
  return pendingKeyWrite
}

const subjects = new Set([
  'adult',
  'maternity',
  'pediatric',
  'community',
  'psychiatric',
  'management',
  'fundamental',
  'law',
])
const exams = new Set(['nat64', 'nat65', 'nat66', 'mock1', 'mock2', 'mock3'])

async function fetchEnvelope() {
  let response: Response
  try {
    response = await fetch(`${import.meta.env.BASE_URL}data/bundle.enc`)
  } catch {
    throw new Error('문제집을 불러올 수 없어요. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.')
  }
  if (!response.ok) throw new Error('문제집 파일을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.')
  const bytes = await response.arrayBuffer()
  if (bytes.byteLength < 52 || new TextDecoder().decode(bytes.slice(0, 4)) !== 'GNQ1') {
    throw new Error('문제집 파일 형식을 확인해 주세요.')
  }
  const iterations = new DataView(bytes).getUint32(4, false)
  if (iterations < MIN_ITERATIONS || iterations > MAX_ITERATIONS)
    throw new Error('문제집 암호화 설정을 읽을 수 없어요.')
  return {
    salt: bytes.slice(8, 24),
    iv: bytes.slice(24, 36),
    ciphertext: bytes.slice(36),
    iterations,
    signature: Array.from(new Uint8Array(bytes, 0, 36), (b) => b.toString(16).padStart(2, '0')).join(''),
  }
}

function isQuestion(value: unknown): value is QuizQuestion {
  if (!value || typeof value !== 'object') return false
  const q = value as Record<string, unknown>
  return (
    typeof q.id === 'string' &&
    q.id.length > 0 &&
    typeof q.examId === 'string' &&
    exams.has(q.examId) &&
    typeof q.examName === 'string' &&
    (q.examType === 'national' || q.examType === 'mock') &&
    (q.session === 1 || q.session === 2 || q.session === 3) &&
    typeof q.number === 'number' &&
    Number.isSafeInteger(q.number) &&
    q.number > 0 &&
    typeof q.subjectId === 'string' &&
    subjects.has(q.subjectId) &&
    typeof q.subject === 'string' &&
    typeof q.stem === 'string' &&
    (q.passage === undefined || typeof q.passage === 'string') &&
    Array.isArray(q.choices) &&
    q.choices.length === 5 &&
    q.choices.every((c) => typeof c === 'string') &&
    Array.isArray(q.answer) &&
    q.answer.length > 0 &&
    q.answer.every((n) => Number.isInteger(n) && n >= 1 && n <= 5) &&
    typeof q.explanation === 'string' &&
    (q.explanationSource === 'official' || q.explanationSource === 'ai') &&
    (q.figureDesc === undefined || typeof q.figureDesc === 'string') &&
    (q.figureDataUrl === undefined || typeof q.figureDataUrl === 'string')
  )
}

async function readBundle(
  envelope: Awaited<ReturnType<typeof fetchEnvelope>>,
  key: CryptoKey,
): Promise<QuizBundle> {
  let compressed: ArrayBuffer
  try {
    compressed = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: envelope.iv, tagLength: 128 },
      key,
      envelope.ciphertext,
    )
  } catch {
    throw new Error('잠금 코드가 맞지 않아요. 코드를 확인하고 다시 입력해 주세요.')
  }
  try {
    const value = JSON.parse(
      new TextDecoder('utf-8', { fatal: true }).decode(gunzipSync(new Uint8Array(compressed))),
    )
    if (
      !value ||
      !Number.isSafeInteger(value.version) ||
      value.version < 1 ||
      typeof value.generatedAt !== 'string' ||
      !Number.isFinite(Date.parse(value.generatedAt)) ||
      !Array.isArray(value.questions) ||
      value.totalQuestions !== value.questions.length ||
      !value.questions.every(isQuestion) ||
      new Set(value.questions.map((q: QuizQuestion) => q.id)).size !== value.questions.length
    ) {
      throw new Error('schema')
    }
    return value as QuizBundle
  } catch {
    throw new Error('문제집 내용을 읽을 수 없어요. 올바른 문제집 파일인지 확인해 주세요.')
  }
}

export async function unlockWithPasscode(passcode: string, rememberDevice: boolean): Promise<QuizBundle> {
  if (!globalThis.crypto?.subtle) throw new Error('잠금을 해제하려면 HTTPS 보안 연결로 접속해 주세요.')
  const started = lockGeneration
  const scope = storageScope()
  const envelope = await fetchEnvelope()
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(passcode), 'PBKDF2', false, [
    'deriveKey',
  ])
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: envelope.salt, iterations: envelope.iterations },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt'],
  )
  const bundle = await readBundle(envelope, key)
  if (started !== lockGeneration) throw new Error('잠금 해제가 취소되었어요.')
  const committing = ++lockGeneration
  clearLegacyKey()
  await replaceKey(scope, rememberDevice ? { signature: envelope.signature, key } : null)
  if (committing !== lockGeneration) throw new Error('잠금 해제가 취소되었어요.')
  return bundle
}

export async function tryAutoUnlock(): Promise<QuizBundle | null> {
  const started = lockGeneration
  const scope = storageScope()
  clearLegacyKey()
  await pendingKeyWrite
  let saved: RememberedKey | null | undefined
  try {
    if (memoryKeys.has(scope)) saved = memoryKeys.get(scope)
    else if (revocationMarker(scope)) return null
    else saved = await accessKey(scope)
  } catch {
    return null
  }
  if (!saved || started !== lockGeneration) return null
  // Keep the saved key when a transient network error prevents a download.
  let envelope: Awaited<ReturnType<typeof fetchEnvelope>>
  try {
    envelope = await fetchEnvelope()
  } catch {
    return null
  }
  try {
    if (started !== lockGeneration) return null
    if (saved.signature !== envelope.signature || saved.key?.extractable !== false) throw new Error('key')
    const bundle = await readBundle(envelope, saved.key)
    return started === lockGeneration ? bundle : null
  } catch {
    if (started === lockGeneration) await replaceKey(scope, null)
    return null
  }
}

export function lockDevice(): Promise<void> {
  ++lockGeneration
  clearLegacyKey()
  const scope = storageScope()
  memoryKeys.set(scope, null)
  return replaceKey(scope, null)
}
