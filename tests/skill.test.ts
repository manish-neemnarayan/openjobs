import { equal, match, throws } from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { installSkill } from '../src/skill.ts'

test('installs the packaged skill locally without replacing any instructions', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'openjobs-skills-'))
  t.after(() => rmSync(root, {recursive: true, force: true}))
  for (const agent of ['codex', 'claude', 'cursor', 'openclaw']) {
    const result = installSkill(['install', agent], root)
    equal(result.changed, true)
    match(readFileSync(result.path, 'utf8'), /^---\nname: openjobs\n/)
    equal(installSkill(['install', agent], root).changed, false)
    writeFileSync(result.path, 'personal instructions')
    throws(() => installSkill(['install', agent], root), /differs/)
    equal(readFileSync(result.path, 'utf8'), 'personal instructions')
  }
  throws(() => installSkill(['install', '../elsewhere'], root), /Use openjobs/)
  if (process.platform !== 'win32') {
    rmSync(join(root, '.agents'), {recursive: true})
    symlinkSync(root, join(root, '.agents'))
    throws(() => installSkill(['install', 'codex'], root), /ordinary/)
  }
})
