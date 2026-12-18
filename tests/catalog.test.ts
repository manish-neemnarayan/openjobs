import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { catalogEnvironment, catalogJob, searchCatalog } from '../src/catalog.ts'
import { localCommand } from '../src/local.ts'

const row = (id: string, extra: Record<string, unknown> = {}) => ({
  listingId: id, url: `https://boards.example.invalid/jobs/${id}`, title: 'Data Scientist', companyName: 'Example Co',
  roleFamily: 'DATA_SCIENCE', seniorityLevel: 'SENIOR', jobType: 'EXPERIENCED', employmentType: 'FULL_TIME',
  workplaceType: 'REMOTE', locations: ['Remote, United States'], sponsorship: 'SPONSORS',
  salaryMin: 150000, salaryMax: 190000, salaryCurrency: 'USD', salaryPeriod: 'YEAR', ...extra,
})

test('maps a Tsenta catalog job to a tracker job from its structured fields', () => {
  const job = catalogJob(row('a1'))
  assert.equal(job.source, 'tsenta')
  assert.equal(job.company, 'Example Co')
  assert.equal(job.location, 'Remote, United States')
  assert.equal(job.remote, true)
  assert.equal(job.salaryMin, 150000)
  assert.match(job.description ?? '', /data science · senior · full time · remote · visa: sponsors/)
  // Hourly or non-USD pay is not read as an annual salary.
  assert.equal(catalogJob(row('a2', { salaryPeriod: 'HOUR' })).salaryMin, undefined)
  assert.equal(catalogJob(row('a3', { salaryCurrency: 'EUR' })).salaryMax, undefined)
  assert.equal(catalogJob(row('a4', { workplaceType: 'ONSITE' })).remote, false)
})

test('searches pages up to the limit, and reads details only when asked', async () => {
  const calls: string[] = []
  const api = async (path: string) => {
    calls.push(path)
    if (path.startsWith('/partner/catalog/jobs/')) {
      return { jobSummary: 'Build models.', qualificationsMustHave: ['Python', 'SQL'], skillTags: ['ml'] }
    }
    const cursor = new URLSearchParams(path.split('?')[1]).get('cursor')
    return cursor
      ? { jobs: [row('b2'), row('b3')], pagination: { limit: 2, hasMore: true, nextCursor: 'c2' } }
      : { jobs: [row('b1'), { listingId: 'bad', url: 'http://insecure.invalid', title: 'x' }], pagination: { limit: 2, hasMore: true, nextCursor: 'c1' } }
  }
  const jobs = await searchCatalog('data scientist', 2, { env: 'sandbox', home: '/nonexistent', api })
  assert.deepEqual(jobs.map(job => job.url.split('/').pop()), ['b1', 'b2'])
  assert.match(calls[0], /^\/partner\/catalog\/jobs\?q=data\+scientist&limit=2$/)
  assert.match(calls[1], /cursor=c1/)
  assert.ok(!calls.some(path => path.startsWith('/partner/catalog/jobs/')))

  calls.length = 0
  const detailed = await searchCatalog('data scientist', 1, { env: 'sandbox', home: '/nonexistent', api, details: true })
  assert.deepEqual(calls, ['/partner/catalog/jobs?q=data+scientist&limit=1', '/partner/catalog/jobs/b1'])
  assert.match(detailed[0].description ?? '', /Build models\.\nMust have: Python; SQL\nSkills: ml/)
  await assert.rejects(searchCatalog('x', 5, { env: 'sandbox', home: '/nonexistent', api }), /2 to 120/)
})

test('keeps the listing ID and canApply, and --can-apply asks the catalog for applyable jobs only', async () => {
  const calls: string[] = []
  const api = async (path: string) => {
    calls.push(path)
    return { jobs: [row('c1', { canApply: true }), row('c2', { canApply: false })], pagination: { limit: 2, hasMore: false, nextCursor: null } }
  }
  const jobs = await searchCatalog('designer', 2, { env: 'live', home: '/nonexistent', api, canApply: true })
  assert.match(calls[0], /canApply=true/)
  assert.deepEqual(jobs.map(job => [job.listingId, job.canApply, job.listingEnvironment]), [['c1', true, 'live'], ['c2', false, 'live']])
  const home = mkdtempSync(join(tmpdir(), 'openjobs-catalog-list-'))
  try {
    const { addJobs } = await import('../src/jobs.ts')
    const { updateState } = await import('../src/store.ts')
    updateState(home, state => { addJobs(state, [...jobs, { ...jobs[0], url: 'https://x.invalid/bad', listingId: 'has spaces' }]) })
    const list = await localCommand('list', [], home) as { jobs: { listingId?: string, canApply?: boolean }[] }
    assert.deepEqual(list.jobs.map(job => job.listingId).sort(), ['c1', 'c2', undefined].sort())
    const text = await localCommand('export', ['--format', 'text'], home)
    assert.ok(typeof text === 'string')
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})

test('picks the key environment and explains how to search without a key', async () => {
  const home = mkdtempSync(join(tmpdir(), 'openjobs-catalog-'))
  const saved = process.env.TSENTA_PARTNER_KEY
  try {
    delete process.env.TSENTA_PARTNER_KEY
    assert.throws(() => catalogEnvironment(home), /needs an API key.*--source greenhouse/s)
    assert.equal(catalogEnvironment(home, 'live'), 'live')
    process.env.TSENTA_PARTNER_KEY = 'sk_live_example'
    assert.equal(catalogEnvironment(home), 'live')
    process.env.TSENTA_PARTNER_KEY = 'sk_test_example'
    assert.equal(catalogEnvironment(home), 'sandbox')
    delete process.env.TSENTA_PARTNER_KEY
    await assert.rejects(localCommand('search', ['engineer'], home), /needs an API key/)
    await assert.rejects(localCommand('search', ['engineer', '--board', 'stripe'], home), /--board applies/)
    await assert.rejects(localCommand('search', ['engineer', '--source', 'greenhouse', '--board', 'x', '--details'], home), /only to the Tsenta/)
  } finally {
    if (saved === undefined) delete process.env.TSENTA_PARTNER_KEY
    else process.env.TSENTA_PARTNER_KEY = saved
    rmSync(home, { recursive: true, force: true })
  }
})
