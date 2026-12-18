import type { JobInput } from './jobs.ts'

type Entry = Record<string, unknown>
const object = (value: unknown): Entry =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Entry : {}
const text = (value: unknown) => typeof value === 'string' ? value : ''
const plain = (html: unknown) => text(html)
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/<[^>]{1,500}>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&')
  .replace(/\s+/g, ' ').trim()

// Connectors use the publishers' public job feeds. No résumé or profile data is sent.
interface Feed {
  endpoint: (board: string, query: string, limit: number) => string
  listings: (response: unknown) => unknown
  map: (row: Entry, board: string) => JobInput
  boardRequired?: boolean
}

const feeds: Record<string, Feed> = {
  remotive: {
    endpoint: (_, query, limit) => 'https://remotive.com/api/remote-jobs?' + new URLSearchParams({search: query, limit: String(limit)}),
    listings: response => object(response).jobs,
    map: row => ({
      title: text(row.title), company: text(row.company_name), url: text(row.url),
      location: text(row.candidate_required_location), remote: true, description: plain(row.description),
    }),
  },
  greenhouse: {
    boardRequired: true,
    endpoint: board => `https://boards-api.greenhouse.io/v1/boards/${board}/jobs?content=true`,
    listings: response => object(response).jobs,
    map: (row, board) => ({
      title: plain(row.title), company: board, url: text(row.absolute_url),
      location: text(object(row.location).name), description: plain(row.content),
    }),
  },
  lever: {
    boardRequired: true,
    endpoint: board => `https://api.lever.co/v0/postings/${board}?mode=json`,
    listings: response => response,
    map: (row, board) => ({
      title: text(row.text), company: board, url: text(row.hostedUrl),
      location: text(object(row.categories).location), description: text(row.descriptionPlain) || plain(row.description),
      remote: row.workplaceType ? row.workplaceType === 'remote' : undefined,
    }),
  },
  ashby: {
    boardRequired: true,
    endpoint: board => `https://api.ashbyhq.com/posting-api/job-board/${board}`,
    listings: response => object(response).jobs,
    map: (row, board) => ({
      title: text(row.title), company: board, url: text(row.jobUrl),
      location: text(row.location), description: text(row.descriptionPlain) || plain(row.descriptionHtml),
      remote: typeof row.isRemote === 'boolean' ? row.isRemote : undefined,
    }),
  },
}

export const sources = Object.keys(feeds)

export async function searchFeed(source: string, board: string, query: string, limit: number, request = fetch) {
  if (!Object.hasOwn(feeds, source)) throw new Error('Choose a source from ' + sources.join(', '))
  const feed = feeds[source]
  if (feed.boardRequired && !/^[a-z0-9][a-z0-9_-]{0,100}$/i.test(board)) {
    throw new Error('Provide the company board slug with --board NAME.')
  }
  if (!feed.boardRequired && board) throw new Error('Choose a company feed with --source when supplying --board.')
  const url = feed.endpoint(board, query, limit)
  const failure = `Unable to read ${source}. Check your connection and board name, or import a CSV file.`
  let raw: unknown
  try {
    const response = await request(url, {
      headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(15_000), redirect: 'error',
    })
    if (!response.ok || !response.body) throw new Error(failure)
    const reader = response.body.getReader()
    const chunks: Uint8Array[] = []
    let total = 0
    try {
      while (true) {
        const item = await reader.read()
        if (item.done) break
        total += item.value.byteLength
        if (total > 16 * 1024 * 1024) throw new Error(failure)
        chunks.push(item.value)
      }
    } finally {
      await reader.cancel()
    }
    raw = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new Error(failure)
  }
  const rows = feed.listings(raw)
  if (!Array.isArray(rows)) throw new Error(failure)
  const tokens = query.toLowerCase().trim().split(/\s+/)
  const jobs: JobInput[] = []
  for (const row of rows) {
    const item = feed.map(object(row), board)
    if (!item.title || !URL.canParse(item.url) || new URL(item.url).protocol !== 'https:') continue
    const content = [item.title, item.company, item.description, item.location].join(' ').toLowerCase()
    if (feed.boardRequired && !tokens.every(word => content.includes(word))) continue
    jobs.push({ ...item, source })
    if (jobs.length >= limit) break
  }
  return jobs
}
