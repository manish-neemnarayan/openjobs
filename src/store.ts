import { closeSync, existsSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import type { State } from './types.ts'

export function readState(home: string): State {
  let data: string
  try {
    data = readFileSync(join(home, 'state.json'), 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    return {
      profile: { name: '', email: '', phone: '', resume: '', resumePath: '', keywords: [], location: '', remote: false, minSalary: 0 },
      jobs: [],
    }
  }
  try {
    const state = JSON.parse(data)
    if (state.profile && Array.isArray(state.jobs) && Array.isArray(state.profile.keywords)) return state
  } catch { /* Decline to replace the user's existing file. */ }
  throw new Error('Cannot open state.json. Restore a backup or choose a new --home directory.')
}

// Hold the lock only around synchronous edits. Network calls always happen before or after.
export function updateState(home: string, edit: (state: State) => void): State {
  mkdirSync(home, { recursive: true, mode: 0o700 })
  const lock = join(home, 'state.lock')
  const temp = join(home, `.state-${randomUUID()}.tmp`)
  try {
    closeSync(openSync(lock, 'wx', 0o600))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
    throw new Error('Another edit is in progress. Retry shortly. Remove state.lock only if no process is editing this workspace.')
  }
  try {
    const state = readState(home)
    const before = existsSync(join(home, 'state.json')) ? JSON.stringify(state) : null
    const result = edit(state) as unknown
    if (result instanceof Promise) throw new Error('State updates must be synchronous.')
    if (before !== null && before === JSON.stringify(state)) return state
    writeFileSync(temp, JSON.stringify(state, null, 2) + '\n', { mode: 0o600, flag: 'wx' })
    renameSync(temp, join(home, 'state.json'))
    return state
  } finally {
    rmSync(temp, { force: true })
    rmSync(lock, { force: true })
  }
}
