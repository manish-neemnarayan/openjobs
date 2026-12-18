export const STATUSES = ['saved', 'shortlisted', 'prepared', 'applying', 'applied', 'interview', 'offer', 'rejected', 'archived'] as const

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
}

export interface State {
  profile: Profile
  jobs: Job[]
}
