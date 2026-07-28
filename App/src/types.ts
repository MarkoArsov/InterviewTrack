export type ApplicationStatus =
  | 'Evaluating'
  | 'Applied'
  | 'Interviewing'
  | 'Rejected'
  | 'Offer'
  | 'Withdrawn'

export type ApplicationRecommendation = 'APPLY' | 'DO NOT APPLY'

export type RegularApplicationStatus = Exclude<ApplicationStatus, 'Withdrawn'>

export type ApplicationSortKey =
  | 'company'
  | 'job_title'
  | 'status'
  | 'evaluation_score'
  | 'created_at'
  | 'notes'

export interface Application {
  id: string
  job_title: string
  company?: string
  listing_text: string
  listing_url?: string
  compensation?: string
  evaluation_score: number
  recommendation?: ApplicationRecommendation
  status: ApplicationStatus
  notes?: string
  archived_at?: string
  created_at: string
  updated_at: string
}

export type ApplicationDraft = Omit<Application, 'id' | 'created_at' | 'updated_at'> & {
  id?: string
  created_at?: string
  updated_at?: string
}

export const REGULAR_STATUS_OPTIONS: RegularApplicationStatus[] = [
  'Evaluating',
  'Applied',
  'Interviewing',
  'Rejected',
  'Offer',
]

export const KANBAN_STATUS_OPTIONS: ApplicationStatus[] = [...REGULAR_STATUS_OPTIONS, 'Withdrawn']
