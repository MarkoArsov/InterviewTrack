import { useCallback, useEffect, useState } from 'react'
import type { Application, ApplicationDraft, ApplicationStatus } from '../types'
import { KANBAN_STATUS_OPTIONS } from '../types'

const DEFAULT_SCORE = 5

const clampScore = (score?: number) => {
  const value = Number.isFinite(score ?? NaN) ? (score as number) : DEFAULT_SCORE
  return Math.min(10, Math.max(1, Math.round(value)))
}

const normalizeStatus = (status?: ApplicationStatus) => {
  if (!status || !KANBAN_STATUS_OPTIONS.includes(status)) {
    return 'Evaluating'
  }
  return status
}

const normalizeCompensation = (value: string | undefined, fallback?: string) => {
  if (value === undefined) {
    return fallback
  }
  const trimmed = value.trim()
  return trimmed.length ? trimmed : 'Unknown'
}

const validStatuses = new Set<ApplicationStatus>(KANBAN_STATUS_OPTIONS)

const isValidRecommendation = (value: unknown): value is Application['recommendation'] => {
  return value === 'APPLY' || value === 'DO NOT APPLY'
}

const recommendationForScore = (score: number): Application['recommendation'] => {
  return score >= 6 ? 'APPLY' : 'DO NOT APPLY'
}

export function useApplications() {
  const [applications, setApplications] = useState<Application[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadApplications = useCallback(async (options?: { silent?: boolean }) => {
    const silent = options?.silent ?? false
    if (!silent) {
      setLoading(true)
    }
    try {
      const data = await window.api.loadApplications()
      const safe = Array.isArray(data) ? data.filter(isApplication) : []
      setApplications(safe)
      setError(null)
    } catch {
      setError('Unable to load applications. Please restart the app and try again.')
      setApplications([])
    } finally {
      if (!silent) {
        setLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    void loadApplications()
  }, [loadApplications])

  const addApplication = useCallback(
    async (draft: ApplicationDraft) => {
      const listingText = draft.listing_text?.trim()
      const jobTitle = draft.job_title?.trim()
      if (!listingText || !jobTitle) {
        setError('Job title and listing text are required to save an application.')
        return false
      }

      const score = clampScore(draft.evaluation_score)
      const recommendation = isValidRecommendation(draft.recommendation)
        ? draft.recommendation
        : recommendationForScore(score)

      try {
        const created = await window.api.addApplication({
          id: draft.id,
          job_title: jobTitle,
          company: draft.company?.trim() || undefined,
          listing_text: listingText,
          listing_url: draft.listing_url?.trim() || undefined,
          compensation: normalizeCompensation(draft.compensation, 'Unknown'),
          evaluation_score: score,
          recommendation,
          notes: draft.notes?.trim() || undefined,
          status: normalizeStatus(draft.status),
          created_at: draft.created_at,
          updated_at: draft.updated_at,
        })

        if (!isApplication(created)) {
          throw new Error('Invalid response')
        }

        setApplications((current) => [created, ...current.filter((item) => item.id !== created.id)])
        setError(null)
        return true
      } catch {
        setError('Unable to save changes. Your edits may not be persisted.')
        return false
      }
    },
    []
  )

  const updateApplication = useCallback(async (id: string, updates: Partial<ApplicationDraft>) => {
    const hasOwn = (key: string) => Object.prototype.hasOwnProperty.call(updates, key)
    const payload: Record<string, unknown> = {}

    if (hasOwn('job_title') && typeof updates.job_title === 'string') {
      payload.job_title = updates.job_title.trim()
    }
    if (hasOwn('listing_text') && typeof updates.listing_text === 'string') {
      payload.listing_text = updates.listing_text.trim()
    }
    if (hasOwn('company')) {
      if (typeof updates.company === 'string' && updates.company.trim().length > 0) {
        payload.company = updates.company.trim()
      } else {
        payload.company = null
      }
    }
    if (hasOwn('listing_url')) {
      if (typeof updates.listing_url === 'string' && updates.listing_url.trim().length > 0) {
        payload.listing_url = updates.listing_url.trim()
      } else {
        payload.listing_url = 'No link available'
      }
    }
    if (hasOwn('compensation')) {
      if (typeof updates.compensation === 'string' && updates.compensation.trim().length > 0) {
        payload.compensation = updates.compensation.trim()
      } else {
        payload.compensation = null
      }
    }
    if (hasOwn('notes')) {
      if (typeof updates.notes === 'string' && updates.notes.trim().length > 0) {
        payload.notes = updates.notes
      } else {
        payload.notes = null
      }
    }
    if (hasOwn('status') && updates.status) {
      payload.status = normalizeStatus(updates.status)
    }

    if (hasOwn('evaluation_score') && typeof updates.evaluation_score === 'number') {
      const score = clampScore(updates.evaluation_score)
      payload.evaluation_score = score
      payload.recommendation = isValidRecommendation(updates.recommendation)
        ? updates.recommendation
        : recommendationForScore(score)
    } else if (hasOwn('recommendation') && isValidRecommendation(updates.recommendation)) {
      payload.recommendation = updates.recommendation
    }

    try {
      const updated = await window.api.updateApplication(id, payload)
      if (!isApplication(updated)) {
        throw new Error('Invalid response')
      }

      setApplications((current) =>
        current.map((application) => (application.id === id ? updated : application))
      )
      setError(null)
      return true
    } catch {
      setError('Unable to save changes. Your edits may not be persisted.')
      return false
    }
  }, [])

  const archiveApplication = useCallback(async (id: string) => {
    try {
      const archived = await window.api.archiveApplication(id)
      if (!isApplication(archived)) {
        throw new Error('Invalid response')
      }

      setApplications((current) =>
        current.map((application) => (application.id === id ? archived : application))
      )
      setError(null)
      return true
    } catch {
      setError('Unable to archive this application right now.')
      return false
    }
  }, [])

  return {
    applications,
    loading,
    error,
    reload: loadApplications,
    addApplication,
    updateApplication,
    archiveApplication,
  }
}

function isApplication(value: unknown): value is Application {
  if (!value || typeof value !== 'object') {
    return false
  }
  const record = value as Record<string, unknown>
  const recommendation = record.recommendation
  return (
    typeof record.id === 'string' &&
    typeof record.job_title === 'string' &&
    typeof record.listing_text === 'string' &&
    typeof record.evaluation_score === 'number' &&
    typeof record.status === 'string' &&
    validStatuses.has(record.status as ApplicationStatus) &&
    typeof record.created_at === 'string' &&
    typeof record.updated_at === 'string' &&
    (recommendation === undefined || isValidRecommendation(recommendation))
  )
}
