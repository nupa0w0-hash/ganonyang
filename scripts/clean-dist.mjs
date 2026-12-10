import { existsSync, readdirSync, rmdirSync, unlinkSync } from 'node:fs'
import { join, resolve } from 'node:path'

function removeTree(target) {
  if (!existsSync(target)) return
  for (const entry of readdirSync(target, { withFileTypes: true })) {
    const child = join(target, entry.name)
    if (entry.isDirectory()) removeTree(child)
    else unlinkSync(child)
  }
  rmdirSync(target)
}

removeTree(resolve('dist'))
