import { COMPANY_TYPES, SUBMITTED, type Job } from './types.ts'

// Which kinds of application get answers. Everything is computed from the local tracker, on
// this computer, with plain rules a person can read. No model and no network.

/** Days without an answer before an application counts as unanswered. */
export const SILENCE_DAYS = 14
/** Applications with a known outcome needed before a group shows a reply rate. */
export const MIN_DECIDED = 5

// Title themes, first match wins: forward deployed before AI, AI before data, full-stack before
// frontend and backend. Anything else is "other".
export const THEMES: [string, RegExp][] = [
  ['forward deployed', /\b(forward[ -]deployed|fde|solutions? (engineer|architect)|customer engineer)\b/],
  ['ai', /\b(ai|ml|llm|genai|machine learning|deep learning|nlp|computer vision|applied scientist|agents?)\b/],
  ['data', /\b(data|analytics|etl|bi)\b/],
  ['mobile', /\b(ios|android|mobile|flutter|react native)\b/],
  ['full-stack', /\b(full[ -]?stack)\b/],
  ['frontend', /\b(front[ -]?end|ui engineer|web developer)\b/],
  ['backend', /\b(back[ -]?end|api|platform|server|distributed systems)\b/],
  ['infra', /\b(devops|sre|site reliability|infrastructure|infra|cloud|security)\b/],
]

export function theme(title: string) {
  const text = title.toLowerCase()
  return THEMES.find(([, rule]) => rule.test(text))?.[0] ?? 'other'
}

type Outcome = 'reply' | 'silent' | 'waiting' | 'closed'

function outcome(job: Job, applied: number, now: Date): Outcome {
  if (job.status !== 'applied') return 'reply'
  // A posting the employer took down is not the employer ignoring you.
  if (job.liveness?.state === 'gone') return 'closed'
  return now.getTime() - applied >= SILENCE_DAYS * 86_400_000 ? 'silent' : 'waiting'
}

export interface Group {
  name: string
  applied: number
  replies: number
  silent: number
  waiting: number
  closed: number
  /** Replies as a percentage of replies plus unanswered, once there are enough of them. */
  rate: number | null
}

function group(name: string, outcomes: Outcome[]): Group {
  const count = (value: Outcome) => outcomes.filter(item => item === value).length
  const replies = count('reply')
  const silent = count('silent')
  const decided = replies + silent
  return {
    name, applied: outcomes.length, replies, silent, waiting: count('waiting'), closed: count('closed'),
    rate: decided >= MIN_DECIDED ? Math.round(replies / decided * 100) : null,
  }
}

function groups(rows: {key: string, outcome: Outcome}[], order: readonly string[]) {
  const names = [...new Set(rows.map(row => row.key))].sort((a, b) => {
    const rank = (name: string) => order.includes(name) ? order.indexOf(name) : order.length
    return rank(a) - rank(b) || a.localeCompare(b)
  })
  return names.map(name => group(name, rows.filter(row => row.key === name).map(row => row.outcome)))
    .sort((a, b) => b.applied - a.applied)
}

export function insights(jobs: Job[], days: number, now = new Date()) {
  const since = now.getTime() - days * 86_400_000
  const rows = jobs.flatMap(job => {
    if (!SUBMITTED.some(value => value === job.status)) return []
    // Jobs applied to before this version have no applied date. Their last update is the closest record.
    const applied = Date.parse(job.appliedAt ?? job.updatedAt)
    if (Number.isNaN(applied) || applied < since) return []
    return [{job, outcome: outcome(job, applied, now)}]
  })
  const overall = group('all', rows.map(row => row.outcome))
  const byCompanyType = groups(rows.map(row => ({key: row.job.companyType ?? 'untagged', outcome: row.outcome})), [...COMPANY_TYPES, 'untagged'])
  const byTheme = groups(rows.map(row => ({key: theme(row.job.title), outcome: row.outcome})), [...THEMES.map(([name]) => name), 'other'])
  // Only point somewhere when a named group has enough outcomes and beats the overall rate.
  const best = [...byCompanyType.filter(item => item.name !== 'untagged'), ...byTheme.filter(item => item.name !== 'other')]
    .filter(item => item.rate !== null && overall.rate !== null && item.rate > overall.rate)
    .sort((a, b) => b.rate! - a.rate! || b.applied - a.applied)[0]
  const untagged = byCompanyType.find(item => item.name === 'untagged')?.applied ?? 0
  return {
    days, since: new Date(since).toISOString().slice(0, 10), silenceDays: SILENCE_DAYS, minimum: MIN_DECIDED,
    overall, byCompanyType, byTheme,
    focus: best ? `${best.name} roles answer ${best.rate}% of your applications, against ${overall.rate}% overall.` : undefined,
    next: !rows.length ? 'No applications in this window. Mark jobs applied with openjobs track ID applied, and replies with openjobs track ID replied.'
      : overall.rate === null ? `Rates appear once ${MIN_DECIDED} applications have an answer or ${SILENCE_DAYS} days of silence.`
      : untagged ? `${untagged} of these applications have no company type. Add one with openjobs tag COMPANY ${COMPANY_TYPES.join('|')}.`
      : 'Log every reply with openjobs track ID replied, including replies by phone or LinkedIn, or they count as silence.',
  }
}
