import { createCipheriv, createDecipheriv, pbkdf2Sync, randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { gunzipSync, gzipSync } from 'node:zlib'

const magic = Buffer.from('GNQ1', 'ascii')
const MIN_ITERATIONS = 10000
const MAX_ITERATIONS = 2000000
export const DEFAULT_ITERATIONS = 310000

function checkedIterations(value) {
  if (!Number.isSafeInteger(value) || value < MIN_ITERATIONS || value > MAX_ITERATIONS) {
    throw new Error(`--iterations에는 ${MIN_ITERATIONS}~${MAX_ITERATIONS} 범위의 정수를 입력하세요.`)
  }
  return value
}

function decryptForVerification(file, passcode) {
  if (!file.subarray(0, 4).equals(magic) || file.length < 52) {
    throw new Error('GNQ1 헤더를 확인할 수 없습니다.')
  }
  const key = pbkdf2Sync(passcode, file.subarray(8, 24), checkedIterations(file.readUInt32BE(4)), 32, 'sha256')
  const decipher = createDecipheriv('aes-256-gcm', key, file.subarray(24, 36))
  decipher.setAuthTag(file.subarray(-16))
  return gunzipSync(Buffer.concat([decipher.update(file.subarray(36, -16)), decipher.final()]))
}

export function encryptBundleFile(input, output, passcode, iterations = DEFAULT_ITERATIONS) {
  if (!passcode) throw new Error('--passcode 또는 QUIZ_PASSCODE가 필요합니다.')
  checkedIterations(iterations)
  if (resolve(input) === resolve(output)) throw new Error('입력과 출력 파일 경로는 달라야 합니다.')
  const json = readFileSync(input)
  JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(json))

  const salt = randomBytes(16)
  const iv = randomBytes(12)
  const key = pbkdf2Sync(passcode, salt, iterations, 32, 'sha256')
  const header = Buffer.alloc(36)
  magic.copy(header)
  header.writeUInt32BE(iterations, 4)
  salt.copy(header, 8)
  iv.copy(header, 24)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const ciphertext = Buffer.concat([cipher.update(gzipSync(json)), cipher.final()])
  const envelope = Buffer.concat([header, ciphertext, cipher.getAuthTag()])

  mkdirSync(dirname(output), { recursive: true })
  const pending = output + '.' + randomBytes(8).toString('hex') + '.tmp'
  try {
    writeFileSync(pending, envelope, { flag: 'wx' })
    if (!decryptForVerification(readFileSync(pending), passcode).equals(json)) {
      throw new Error('복호화 검증에 실패했습니다. JSON 원본과 일치하지 않습니다.')
    }
    renameSync(pending, output)
  } catch (error) {
    if (existsSync(pending)) unlinkSync(pending)
    throw error
  }
  return { jsonBytes: json.length, encryptedBytes: envelope.length }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const { values } = parseArgs({
      options: {
        input: { type: 'string' },
        output: { type: 'string' },
        passcode: { type: 'string' },
        iterations: { type: 'string' },
      },
    })
    if (!values.input || !values.output) {
      throw new Error(
        'Usage: node scripts/encrypt-bundle.mjs --input <jsonPath> --output <encPath> [--passcode <pass> | QUIZ_PASSCODE env] [--iterations 310000]',
      )
    }
    const result = encryptBundleFile(
      values.input,
      values.output,
      values.passcode ?? process.env.QUIZ_PASSCODE,
      values.iterations === undefined ? DEFAULT_ITERATIONS : Number(values.iterations),
    )
    console.log(
      'GNQ1 verified: %d JSON bytes → %d encrypted bytes (%s)',
      result.jsonBytes,
      result.encryptedBytes,
      values.output,
    )
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
