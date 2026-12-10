import { afterEach, describe, expect, it, vi } from 'vitest'
import type { QuizQuestion } from '../src/types/quiz'
import {
  exportBackup,
  getRecord,
  importBackup,
  initialState,
  loadStudy,
  recordAnswer,
  saveStudy,
  setMemo,
  startSession,
  storageScope,
  toggleBookmark,
  toggleWrong,
  type Graduation,
} from '../src/lib/storage'

const question: QuizQuestion = {
  id: 'nat64-1-1',
  examId: 'nat64',
  examName: '제64회',
  examType: 'national',
  session: 1,
  number: 1,
  subjectId: 'adult',
  subject: '성인간호학',
  stem: '해당하는 선택지는?',
  choices: ['가', '나', '다', '라', '마'],
  answer: [2, 4],
  explanation: '설명',
  explanationSource: 'ai',
}
const { id } = question
const now = new Date(2026, 11, 10, 12)

function withWrong(graduation: Graduation) {
  const state = initialState()
  state.settings.graduation = graduation
  return recordAnswer(state, question, 1, now)
}

describe('오답노트와 학습 기록', () => {
  it('오답을 기록하고 처음 푼 문제를 오답노트에 추가한다', () => {
    const state = withWrong('auto1')
    expect(getRecord(state, id)).toMatchObject({
      attempts: 1,
      wrongCount: 1,
      correctStreak: 0,
      inWrongDeck: true,
      lastSelected: 1,
      lastCorrect: false,
      lastWrongAt: now.toISOString(),
      lastAnsweredAt: now.toISOString(),
    })
    expect(state.daily).toEqual({ '2026-12-10': 1 })
  })
  it('auto1은 한 번 맞히면 졸업시키고 과거 오답 이력을 보존한다', () => {
    const state = recordAnswer(withWrong('auto1'), question, 4)
    expect(getRecord(state, id)).toMatchObject({
      attempts: 2,
      wrongCount: 1,
      correctStreak: 1,
      inWrongDeck: false,
      lastSelected: 4,
      lastCorrect: true,
      lastWrongAt: now.toISOString(),
    })
  })
  it('auto2는 오답 이후 연속 정답 두 번을 요구한다', () => {
    let state = recordAnswer(withWrong('auto2'), question, 2)
    expect(getRecord(state, id).inWrongDeck).toBe(true)
    state = recordAnswer(state, question, 1)
    expect(getRecord(state, id).correctStreak).toBe(0)
    state = recordAnswer(state, question, 4)
    expect(getRecord(state, id).inWrongDeck).toBe(true)
    state = recordAnswer(state, question, 2)
    expect(getRecord(state, id)).toMatchObject({ inWrongDeck: false, correctStreak: 2, wrongCount: 2 })
  })
  it('수동 졸업은 연속 정답과 관계없이 오답체크 버튼을 따르고 이력을 보존한다', () => {
    const state = recordAnswer(recordAnswer(withWrong('manual'), question, 2), question, 4)
    expect(getRecord(state, id).inWrongDeck).toBe(true)
    const graduated = toggleWrong(state, id)
    expect(getRecord(graduated, id)).toMatchObject({ inWrongDeck: false, correctStreak: 2, wrongCount: 1 })
    const again = toggleWrong(graduated, id)
    expect(getRecord(again, id)).toMatchObject({ inWrongDeck: true, correctStreak: 0, wrongCount: 1 })
  })
  it('미응답 문항과 맞힌 문항도 수동 오답체크할 수 있다', () => {
    const empty = initialState()
    expect(getRecord(toggleWrong(empty, id), id)).toMatchObject({
      inWrongDeck: true,
      attempts: 0,
      wrongCount: 0,
    })
    const guessed = recordAnswer(empty, question, 2)
    expect(getRecord(toggleWrong(guessed, id), id)).toMatchObject({
      inWrongDeck: true,
      lastCorrect: true,
      wrongCount: 0,
    })
    expect(empty.records).toEqual({})
  })
  it('현재 세션 답은 한 번만 채점하며 저장 후에도 중복 채점을 막는다', () => {
    const active = startSession(initialState(), [id, id, 'nat65-1-2'])
    const answered = recordAnswer(active, question, 2, now)
    expect(answered.session?.answers[id]).toBe(2)
    expect(answered.session?.ids).toEqual([id, 'nat65-1-2'])
    const restored = importBackup(exportBackup(answered))
    expect(recordAnswer(restored, question, 1)).toBe(restored)
    expect(recordAnswer(restored, { ...question, id: 'not-in-session' }, 1)).toBe(restored)
    const replay = startSession(restored, [id])
    expect(getRecord(recordAnswer(replay, question, 1), id).attempts).toBe(2)
  })
})

describe('학습 백업', () => {
  it('설정·일별 기록·메모·북마크·진행 중 퀴즈를 정확히 복원한다', () => {
    let state = startSession(withWrong('manual'), [id])
    state = setMemo(toggleBookmark(state, id), id, '용어 정리\n다시 확인')
    state.session!.eliminated[id] = [1, 5]
    expect(importBackup(exportBackup(state))).toEqual(state)
  })
  it('손상된 JSON, 지원하지 않는 버전, 잘못된 세부 필드를 거부한다', () => {
    expect(() => importBackup('{')).toThrow(/JSON/)
    const state = withWrong('manual')
    const record = getRecord(state, id)
    for (const bad of [
      null,
      [],
      { ...state, version: 2 },
      { ...state, settings: {} },
      { ...state, records: { [id]: { ...record, lastSelected: 6 } } },
      { ...state, records: { [id]: { ...record, wrongCount: -1 } } },
      { ...state, records: { [id]: { ...record, wrongCount: 20 } } },
      { ...state, daily: { '2026-02-30': 1 } },
      { ...state, daily: { '2026-12-10': 0.2 } },
      {
        ...state,
        session: { ids: [id], index: 1, answers: {}, eliminated: {}, startedAt: now.toISOString() },
      },
      {
        ...state,
        session: { ids: [id], index: 0, answers: { other: 2 }, eliminated: {}, startedAt: now.toISOString() },
      },
      { ...state, records: { constructor: record } },
    ])
      expect(() => importBackup(JSON.stringify(bad))).toThrow(/형식|버전/)
  })
})

describe('브라우저 저장소', () => {
  afterEach(() => vi.unstubAllGlobals())
  it.each([null, '{', 'null', JSON.stringify({ savedAt: 1, data: {} })])(
    'IndexedDB 읽기 실패 후 유효한 대체 사본이 없으면 빈 기록 대신 오류를 반환한다 (%s)',
    async (fallback) => {
      const db = {
        transaction: () => {
          throw new Error('read failed')
        },
        close: vi.fn(),
      }
      vi.stubGlobal('indexedDB', {
        open: () => {
          const request = { result: db, onsuccess: () => {} }
          queueMicrotask(() => request.onsuccess())
          return request
        },
      })
      vi.stubGlobal('localStorage', { getItem: () => fallback })
      await expect(loadStudy()).rejects.toThrow(
        '저장된 학습 기록을 불러오지 못했어요. 페이지를 새로고침해 주세요.',
      )
      expect(db.close).toHaveBeenCalledOnce()
    },
  )
  it('IndexedDB 읽기 실패 시 같은 배포 경로의 유효한 대체 사본만 복원한다', async () => {
    const open = vi.fn((_name: string) => {
      throw new Error('storage unavailable')
    })
    const local = new Map<string, string>()
    vi.stubGlobal('indexedDB', { open })
    vi.stubGlobal('localStorage', {
      setItem: (key: string, value: string) => local.set(key, value),
      getItem: (key: string) => local.get(key) ?? null,
    })
    async function openDeployment(pathname: string) {
      vi.stubGlobal('location', { pathname })
      vi.resetModules()
      return import('../src/lib/storage')
    }

    const first = await openDeployment('/first.v1/')
    const progress = withWrong('manual')
    await first.saveStudy(progress)
    const firstDatabase = open.mock.calls[0][0]

    const second = await openDeployment('/second/')
    await expect(second.loadStudy()).rejects.toThrow('새로고침')
    expect(open.mock.lastCall?.[0]).not.toBe(firstDatabase)
    await second.saveStudy(initialState())
    expect(local.size).toBe(2)

    for (const path of ['/first.v1/index.html', '/first.v1']) {
      const reopened = await openDeployment(path)
      expect(storageScope()).toBe('/first.v1/')
      expect(await reopened.loadStudy()).toEqual(progress)
      expect(open.mock.lastCall?.[0]).toBe(firstDatabase)
    }
  })

  it('IndexedDB 사용이 제한되어도 최신 상태를 순서대로 저장하고 불러온다', async () => {
    const local = new Map<string, string>()
    vi.stubGlobal('indexedDB', undefined)
    vi.stubGlobal('localStorage', {
      setItem: (key: string, value: string) => local.set(key, value),
      getItem: (key: string) => local.get(key) ?? null,
    })
    const first = withWrong('auto1')
    const latest = setMemo(first, id, '두 번째 기록')
    await Promise.all([saveStudy(first), saveStudy(latest)])
    expect(await loadStudy()).toEqual(latest)
  })
  it('저장소가 모두 막히면 사용자에게 알릴 오류를 반환한다', async () => {
    vi.stubGlobal('indexedDB', undefined)
    vi.stubGlobal('localStorage', undefined)
    await expect(saveStudy(initialState())).rejects.toThrow('저장할 수 없습니다')
  })
})
