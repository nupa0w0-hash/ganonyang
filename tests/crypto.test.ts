import { execFileSync, spawnSync } from 'node:child_process'
import { webcrypto } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { gunzipSync } from 'fflate'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { QuizBundle } from '../src/types/quiz'

const passcode = '테스트🔐123'
const bundle: QuizBundle = {
  version: 1,
  generatedAt: '2026-01-01T00:00:00.000Z',
  totalQuestions: 1,
  questions: [
    {
      id: 'nat64-1-1',
      examId: 'nat64',
      examName: '제64회 국가시험 (2024)',
      examType: 'national',
      session: 1,
      number: 1,
      subjectId: 'adult',
      subject: '성인간호학',
      stem: '연습 문제?',
      choices: ['가', '나', '다', '라', '마'],
      answer: [2],
      explanation: '첫 문단.\n\n둘째 문단.',
      explanationSource: 'ai',
    },
  ],
}
const text = JSON.stringify(bundle, null, 4) + '\r\n'
let directory: string
let encrypted: Uint8Array<ArrayBuffer>
let stored: Map<string, string>
let database: ReturnType<typeof keyDatabase>
let device: typeof import('../src/lib/crypto')

// Model IDB's structured cloning and asynchronous transaction completion.
function keyDatabase() {
  type StoredKey = { signature: string; key: CryptoKey }
  const records = new Map<string, StoredKey>()
  const store = {
    put: (value: StoredKey, scope: string) => records.set(scope, structuredClone(value)),
    get: (scope: string) => ({ result: structuredClone(records.get(scope)) }),
    delete: (scope: string) => records.delete(scope),
  }
  let initialized = false
  const db = {
    close() {},
    createObjectStore: () => store,
    transaction() {
      const tx = {
        objectStore: () => store,
        oncomplete: undefined as (() => void) | undefined,
      }
      queueMicrotask(() => tx.oncomplete?.())
      return tx
    },
  }
  return {
    records,
    open() {
      const request = {
        result: db,
        onupgradeneeded: undefined as (() => void) | undefined,
        onsuccess: undefined as (() => void) | undefined,
      }
      queueMicrotask(() => {
        if (!initialized) request.onupgradeneeded?.()
        initialized = true
        request.onsuccess?.()
      })
      return request
    },
  }
}

function freshDevice() {
  vi.resetModules()
  return import('../src/lib/crypto')
}

function serve(payload = encrypted) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(payload, { status: 200 })),
  )
}

function delayFetch() {
  let finish!: () => void
  const started = new Promise<void>((notify) => {
    vi.stubGlobal('fetch', () =>
      new Promise<Response>((resolve) => {
        finish = () => resolve(new Response(encrypted))
        notify()
      }),
    )
  })
  return { started, finish: () => finish() }
}

describe('GNQ1 Node ↔ WebCrypto interoperability', () => {
  beforeAll(() => {
    directory = mkdtempSync(resolve('.gnq-test-'))
    const input = join(directory, 'source.json')
    const output = join(directory, 'bundle.enc')
    writeFileSync(input, text)
    execFileSync(
      process.execPath,
      ['scripts/encrypt-bundle.mjs', '--input', input, '--output', output, '--iterations', '10000'],
      {
        env: { ...process.env, QUIZ_PASSCODE: passcode },
      },
    )
    encrypted = Uint8Array.from(readFileSync(output))
  })

  beforeEach(async () => {
    stored = new Map()
    database = keyDatabase()
    vi.stubGlobal('indexedDB', database)
    vi.stubGlobal('location', { pathname: '/quiz/index.html' })
    vi.stubGlobal('crypto', webcrypto)
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => {
        stored.set(key, value)
      },
      removeItem: (key: string) => {
        stored.delete(key)
      },
    })
    serve()
    device = await freshDevice()
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })
  afterAll(() => {
    for (const name of ['source.json', 'bundle.enc']) {
      const path = join(directory, name)
      if (existsSync(path)) unlinkSync(path)
    }
    rmdirSync(directory)
  })

  it('uses the contracted GNQ1 offsets, authenticates the appended tag, and preserves exact JSON bytes', async () => {
    expect(new TextDecoder().decode(encrypted.slice(0, 4))).toBe('GNQ1')
    const iterations = new DataView(encrypted.buffer).getUint32(4, false)
    expect(iterations).toBe(10000)
    const material = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(passcode),
      'PBKDF2',
      false,
      ['deriveKey'],
    )
    const key = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', hash: 'SHA-256', salt: encrypted.slice(8, 24), iterations },
      material,
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt'],
    )
    const compressed = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: encrypted.slice(24, 36), tagLength: 128 },
      key,
      encrypted.slice(36),
    )
    expect(gunzipSync(new Uint8Array(compressed))).toEqual(new TextEncoder().encode(text))
  })

  it('rejects an incorrect passcode and saves no credentials', async () => {
    await expect(device.unlockWithPasscode('incorrect', true)).rejects.toThrow('잠금 코드')
    expect(stored.size).toBe(0)
    expect(database.records.size).toBe(0)
  })

  it('rejects tampered ciphertext and an invalid header', async () => {
    const changed = encrypted.slice()
    changed[changed.length - 1] ^= 1
    serve(changed)
    await expect(device.unlockWithPasscode(passcode, false)).rejects.toThrow()
    changed[0] ^= 1
    await expect(device.unlockWithPasscode(passcode, false)).rejects.toThrow('파일 형식')
  })

  it.each([9999, 2000001])('rejects %i iterations before deriving a key or writing a file', async (count) => {
    const changed = encrypted.slice()
    new DataView(changed.buffer).setUint32(4, count, false)
    serve(changed)
    const derive = vi.spyOn(crypto.subtle, 'deriveKey')
    await expect(device.unlockWithPasscode(passcode, true)).rejects.toThrow('암호화 설정')
    expect(derive).not.toHaveBeenCalled()

    const output = join(directory, 'invalid.enc')
    const result = spawnSync(
      process.execPath,
      ['scripts/encrypt-bundle.mjs', '--input', join(directory, 'source.json'), '--output', output, '--iterations', String(count)],
      { encoding: 'utf8', env: { ...process.env, QUIZ_PASSCODE: passcode } },
    )
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('10000~2000000')
    expect(existsSync(output)).toBe(false)
  })

  it('uses a non-extractable key without device opt-in', async () => {
    const derive = vi.spyOn(crypto.subtle, 'deriveKey')
    expect(await device.unlockWithPasscode(passcode, false)).toEqual(bundle)
    expect(derive.mock.calls[0][3]).toBe(false)
    expect(stored.size).toBe(0)
    expect(database.records.size).toBe(0)
    expect(await device.tryAutoUnlock()).toBeNull()
  })

  it('auto-unlocks after reload with a scoped non-extractable IndexedDB key, then forgets it on lock', async () => {
    expect(await device.unlockWithPasscode(passcode, true)).toEqual(bundle)
    expect(stored.size).toBe(0)
    const saved = database.records.get('/quiz/')!
    expect(Object.keys(saved).sort()).toEqual(['key', 'signature'])
    expect(saved.signature).toBe(Buffer.from(encrypted.slice(0, 36)).toString('hex'))
    expect(saved.key).toMatchObject({ extractable: false, usages: ['decrypt'] })
    await expect(crypto.subtle.exportKey('raw', saved.key)).rejects.toThrow()

    device = await freshDevice()
    expect(await device.tryAutoUnlock()).toEqual(bundle)
    vi.stubGlobal('location', { pathname: '/another-quiz/index.html' })
    expect(await device.tryAutoUnlock()).toBeNull()
    await device.lockDevice()
    expect(database.records.has('/quiz/')).toBe(true)
    vi.stubGlobal('location', { pathname: '/quiz/' })
    stored.set('ganonyang.unlock.v1', 'legacy raw credential')
    await device.lockDevice()
    expect(stored.size).toBe(0)
    expect(database.records.size).toBe(0)
    expect(await (await freshDevice()).tryAutoUnlock()).toBeNull()
  })

  it('preserves the key on network failure and invalidates it when the bundle rotates', async () => {
    await device.unlockWithPasscode(passcode, true)
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('offline')
      }),
    )
    expect(await device.tryAutoUnlock()).toBeNull()
    expect(database.records.size).toBe(1)
    const updated = encrypted.slice()
    updated[8] ^= 1
    serve(updated)
    expect(await device.tryAutoUnlock()).toBeNull()
    expect(database.records.size).toBe(0)
  })

  it('uses memory only when IndexedDB is unavailable', async () => {
    vi.stubGlobal('indexedDB', undefined)
    await device.unlockWithPasscode(passcode, true)
    expect(stored.size).toBe(0)
    expect(await device.tryAutoUnlock()).toEqual(bundle)
    expect(await (await freshDevice()).tryAutoUnlock()).toBeNull()
    await device.lockDevice()
    expect(await device.tryAutoUnlock()).toBeNull()
  })

  it('keeps a lock effective across reload if deleting the IndexedDB key fails', async () => {
    await device.unlockWithPasscode(passcode, true)
    vi.stubGlobal('indexedDB', undefined)
    await device.lockDevice()
    expect(database.records.size).toBe(1)
    await device.unlockWithPasscode(passcode, true) // This opt-in can only succeed in memory.
    expect(await device.tryAutoUnlock()).toEqual(bundle)

    vi.stubGlobal('indexedDB', database)
    device = await freshDevice()
    expect(await device.tryAutoUnlock()).toBeNull()
    await device.unlockWithPasscode(passcode, true)
    expect(stored.size).toBe(0)
    expect(await (await freshDevice()).tryAutoUnlock()).toEqual(bundle)
  })

  it('invalidates an in-flight auto-unlock when locked', async () => {
    await device.unlockWithPasscode(passcode, true)
    const download = delayFetch()
    const automatic = device.tryAutoUnlock()
    await download.started
    await device.lockDevice()
    download.finish()
    expect(await automatic).toBeNull()
    expect(database.records.size).toBe(0)
  })

  it('prevents an earlier passcode attempt from remembering a key after lock', async () => {
    const download = delayFetch()
    const manual = device.unlockWithPasscode(passcode, true)
    await download.started
    await device.lockDevice()
    download.finish()
    await expect(manual).rejects.toThrow('취소')
    expect(database.records.size).toBe(0)
  })
})
