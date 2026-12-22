export const STATUSES = ['saved', 'shortlisted', 'prepared', 'applying', 'applied', 'replied', 'interview', 'offer', 'rejected', 'archived'] as const

/** Statuses that mean an application went out. */
export const SUBMITTED = ['applied', 'replied', 'interview', 'offer', 'rejected'] as const

/** Kinds of employer, set with openjobs tag, so insights can show which kinds reply. */
export const COMPANY_TYPES = ['startup', 'growth', 'enterprise', 'agency'] as const

export interface Profile {
  name: string
  email: string
  phone: string
  resume: string
  resumePath: string
  keywords: string[]
  location: string
  remote: boolean
  minSalary: number
}

export interface Job {
  id: string
  title: string
  company: string
  url: string
  description: string
  source: string
  location: string
  remote: boolean
  salaryMin: number
  salaryMax: number
  score: number
  reasons: string[]
  gaps?: string[]
  remoteKnown?: boolean
  status: string
  notes: string
  createdAt: string
  updatedAt: string
  applicationId?: string
  applicationAttempt?: number
  applicationMember?: string
  applicationEnvironment?: 'sandbox' | 'live'
  /** A Tsenta jobs database listing: its ID, whether Tsenta can apply to it, and the environment it came from. */
  listingId?: string
  canApply?: boolean
  listingEnvironment?: 'sandbox' | 'live'
  /** What the person's own AI agent recorded with openjobs record. OpenJobs makes no model calls. */
  agent?: AgentRecord
  /** When the application went out: the first time the job reached a submitted status. */
  appliedAt?: string
  /** The kind of employer, from openjobs tag. */
  companyType?: typeof COMPANY_TYPES[number]
  /** Whether the posting is still open on the employer's own system, from openjobs verify. */
  liveness?: Liveness
}

export const LIVENESS = ['live', 'gone', 'reposted', 'unknown'] as const

export interface Liveness {
  state: typeof LIVENESS[number]
  /** One sentence a person can check against the posting. */
  reason: string
  checkedAt: string
  /** Where it was checked: greenhouse, lever, ashby, smartrecruiters, workday or page. */
  system?: string
  /** When the employer's system says the posting went up, if it says. */
  postedAt?: string
  /** The employer system's ID for the posting that was found. */
  postingId?: string
  /** For a repost, the link where the same role is listed now. */
  url?: string
}

export interface AgentFit {
  /** A hash of the résumé this part was checked against. A new résumé makes it stale. */
  resumeVersion?: string
  score: number
  decision: 'apply' | 'skip'
  reasons: string[]
  strengths: {requirement: string, evidence: string}[]
  gaps: {requirement: string, note: string}[]
}

export interface AgentDraft {
  resumeVersion?: string
  text: string
  claims: {claim: string, evidence: string}[]
}

export interface AgentRecord {
  by?: string
  fit?: AgentFit
  resume?: AgentDraft
  letter?: AgentDraft
  interview?: AgentDraft
  updatedAt: string
}

export interface State {
  profile: Profile
  jobs: Job[]
}
