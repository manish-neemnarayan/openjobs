import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { insights, theme } from '../src/insights.ts'
import { trackJob } from '../src/jobs.ts'
import { localCommand } from '../src/local.ts'
import { readState, updateState } from '../src/store.ts'
import type { Job } from '../src/types.ts'

const now = new Date('2026-12-22T12:00:00Z')
const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString()

function applied(title: string, status: string, days: number, extra: Partial<Job> = {}) {
  return {id: title + status + days, title, company: 'Example', status, url: 'https://example.invalid', appliedAt: daysAgo(days), updatedAt: daysAgo(days), ...extra} as Job
}

function temp(t: TestContext) {
  const home = mkdtempSync(join(tmpdir(), 'openjobs-insights-'))
  t.after(() => rmSync(home, {recursive: true, force: true}))
  return home
}

test('title themes follow the documented order', () => {
  const cases: [string, string][] = [
    ['Forward Deployed Engineer, AI', 'forward deployed'],
    ['Solutions Engineer', 'forward deployed'],
    ['Senior AI Engineer', 'ai'],
    ['ML Platform Engineer', 'ai'],
    ['Data Engineer', 'data'],
    ['iOS Developer', 'mobile'],
    ['Full-Stack Engineer (Backend heavy)', 'full-stack'],
    ['Frontend Engineer', 'frontend'],
    ['Backend Engineer', 'backend'],
    ['Site Reliability Engineer', 'infra'],
    ['Product Designer', 'other'],
    ['Maintenance Lead', 'other'],
  ]
  for (const [title, expected] of cases) assert.equal(theme(title), expected, title)
})

test('outcomes: replies, silence after 14 days, waiting, and closed postings left out', () => {
  const jobs = [
    applied('Backend Engineer', 'replied', 3),
    applied('Backend Engineer', 'interview', 20),
    applied('Backend Engineer', 'rejected', 25),
    applied('Backend Engineer', 'applied', 15),
    applied('Backend Engineer', 'applied', 13),
    applied('Backend Engineer', 'applied', 20, {liveness: {state: 'gone', reason: '', checkedAt: ''}}),
    applied('Backend Engineer', 'saved', 2),
    applied('Backend Engineer', 'archived', 2),
    applied('Backend Engineer', 'offer', 40),
  ]
  const result = insights(jobs, 30, now)
  assert.deepEqual(result.overall, {name: 'all', applied: 6, replies: 3, silent: 1, waiting: 1, closed: 1, rate: null})
  jobs.push(applied('Backend Engineer', 'applied', 16))
  assert.equal(insights(jobs, 30, now).overall.rate, 60)
  assert.equal(insights(jobs, 7, now).overall.applied, 1)
})

test('older jobs without an applied date fall back to their last update', () => {
  const old = {...applied('AI Engineer', 'interview', 0), appliedAt: undefined, updatedAt: daysAgo(10)}
  assert.equal(insights([old], 30, now).overall.replies, 1)
  assert.equal(insights([{...old, updatedAt: 'not a date'}], 30, now).overall.applied, 0)
})

test('groups by company type and theme, and only names a focus that clears the minimum and beats overall', () => {
  const jobs = [
    ...Array.from({length: 5}, (_, i) => applied('AI Engineer', i < 4 ? 'replied' : 'applied', 20 + i, {companyType: 'startup'})),
    ...Array.from({length: 6}, (_, i) => applied('Backend Engineer', i < 1 ? 'interview' : 'applied', 20 + i, {companyType: 'enterprise'})),
    applied('Designer', 'replied', 2),
  ]
  const result = insights(jobs, 30, now)
  assert.deepEqual(result.byCompanyType.map(item => [item.name, item.applied, item.rate]), [['enterprise', 6, 17], ['startup', 5, 80], ['untagged', 1, null]])
  assert.deepEqual(result.byTheme.map(item => item.name), ['backend', 'ai', 'other'])
  assert.equal(result.overall.rate, 50)
  assert.equal(result.focus, 'startup roles answer 80% of your applications, against 50% overall.')
  assert.match(result.next, /1 of these applications have no company type/)
  assert.equal(insights(jobs.slice(5), 30, now).focus, undefined)
  assert.match(insights([], 30, now).next, /No applications/)
})

test('replied is a status, tracking an application keeps its first date, and tags apply per company', async t => {
  const home = temp(t)
  await localCommand('demo', [], home)
  const job = readState(home).jobs.find(item => item.status === 'saved')!
  await localCommand('track', [job.id, 'applied'], home)
  const first = readState(home).jobs.find(item => item.id === job.id)!.appliedAt
  assert.ok(first)
  await localCommand('track', [job.id, 'replied', '--notes', 'Recruiter emailed'], home)
  const after = readState(home).jobs.find(item => item.id === job.id)!
  assert.equal(after.status, 'replied')
  assert.equal(after.appliedAt, first)
  const plain = {status: 'saved'} as Job
  trackJob(plain, 'prepared')
  assert.equal(plain.appliedAt, undefined)

  const company = job.company.toUpperCase() + ' '
  const tagged = await localCommand('tag', [company, 'startup'], home) as {jobs: number, companyType: string}
  assert.equal(tagged.companyType, 'startup')
  assert.equal(tagged.jobs, readState(home).jobs.filter(item => item.company === job.company).length)
  assert.equal(readState(home).jobs.find(item => item.id === job.id)!.companyType, 'startup')
  await localCommand('tag', [job.company, 'none'], home)
  assert.equal(readState(home).jobs.find(item => item.id === job.id)!.companyType, undefined)
  await assert.rejects(localCommand('tag', [job.company, 'unicorn'], home), /Choose a company type/)
  await assert.rejects(localCommand('tag', ['Nobody Inc', 'startup'], home), /No saved jobs at Nobody Inc/)

  const report = await localCommand('insights', [], home) as ReturnType<typeof insights>
  assert.ok(report.overall.applied >= 1)
  await assert.rejects(localCommand('insights', ['--days', '3'], home), /7 to 365/)
})

test('state files written before this version load and report without the new fields', async t => {
  const home = temp(t)
  await localCommand('demo', [], home)
  updateState(home, state => {
    for (const job of state.jobs) { delete job.appliedAt; delete job.liveness; delete job.companyType }
  })
  const report = await localCommand('insights', ['--days', '30'], home) as ReturnType<typeof insights>
  assert.equal(report.overall.applied, readState(home).jobs.filter(job => ['applied', 'interview'].includes(job.status)).length)
})
