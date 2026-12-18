import { lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const folders: Record<string, string[]> = {
  codex: ['.agents', 'skills'],
  claude: ['.claude', 'skills'],
  cursor: ['.cursor', 'skills'],
  openclaw: ['skills'],
}

// Only write a fixed workspace-relative destination. Do not change global settings or
// replace an edited skill. A different project can use an independent version.
export function installSkill(args: string[], cwd = process.cwd()) {
  const [action, client] = args
  if (args.length !== 2 || action !== 'install' || !Object.hasOwn(folders, client)) {
    throw new Error('Use openjobs skill install codex|claude|cursor|openclaw from your agent workspace.')
  }
  const body = readFileSync(new URL('../skills/openjobs/SKILL.md', import.meta.url), 'utf8')
  let dir = cwd
  for (const part of [...folders[client], 'openjobs']) {
    dir = join(dir, part)
    if (!lstatSync(dir, {throwIfNoEntry: false})) mkdirSync(dir, {mode: 0o700})
    if (!lstatSync(dir).isDirectory()) throw new Error('Expected an ordinary skill directory. No links or files allowed.')
  }
  const path = join(dir, 'SKILL.md')
  const existing = lstatSync(path, {throwIfNoEntry: false})
  if (existing) {
    if (!existing.isFile() || existing.size !== Buffer.byteLength(body) || readFileSync(path, 'utf8') !== body) {
      throw new Error('An existing skill differs. Save your edits and move it aside before installing.')
    }
  } else {
    writeFileSync(path, body, {flag: 'wx', mode: 0o600})
  }
  return {client, path, installed: true, changed: !existing, next: 'Make openjobs available on PATH in this workspace, then start a new agent session.'}
}
