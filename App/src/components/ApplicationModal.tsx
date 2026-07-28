import { useEffect, useMemo, useState } from 'react'
import type { Application, ApplicationDraft } from '../types'
import { REGULAR_STATUS_OPTIONS } from '../types'
import { cx } from '../lib/classNames'

interface ApplicationModalProps {
  isOpen: boolean
  application: Application | null
  onClose: () => void
  onSave: (draft: ApplicationDraft) => Promise<boolean> | boolean
  onArchive: (id: string) => Promise<void> | void
}

const defaultDraft: ApplicationDraft = {
  job_title: '',
  company: '',
  listing_text: '',
  listing_url: '',
  compensation: 'Unknown',
  evaluation_score: 5,
  status: 'Evaluating',
  notes: '',
}

export function ApplicationModal({
  isOpen,
  application,
  onClose,
  onSave,
  onArchive,
}: ApplicationModalProps) {
  const [draft, setDraft] = useState<ApplicationDraft>(defaultDraft)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen) {
      return
    }

    setDraft(application ? { ...defaultDraft, ...application } : { ...defaultDraft })
    setError(null)
  }, [application, isOpen])

  const isEditing = Boolean(application?.id)

  const listingUrl = useMemo(() => {
    const raw = (draft.listing_url ?? '').trim()
    if (!raw) {
      return null
    }
    return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`
  }, [draft.listing_url])

  const canSave = useMemo(() => {
    return draft.job_title.trim().length > 0 && draft.listing_text.trim().length > 0
  }, [draft.job_title, draft.listing_text])

  const isWithdrawn = draft.status === 'Withdrawn'

  if (!isOpen) {
    return null
  }

  const handleSave = async () => {
    if (!canSave) {
      setError('Job title and full listing text are required.')
      return
    }

    const result = await onSave(draft)
    if (result !== false) {
      onClose()
    }
  }

  const handleArchive = async () => {
    if (!application?.id) {
      return
    }
    const confirmed = window.confirm('Archive this application? You can restore it from the board later.')
    if (!confirmed) {
      return
    }
    await onArchive(application.id)
    onClose()
  }

  const inputClassName =
    'rounded-md border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-100'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-3 backdrop-blur-[2px] sm:p-6">
      <div className="flex max-h-[calc(100vh-1.5rem)] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl sm:max-h-[calc(100vh-3rem)]">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-6 py-5 sm:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
              {isEditing ? 'Application details' : 'New application'}
            </p>
            <h2 className="mt-1.5 font-display text-2xl font-semibold text-slate-900">
              {draft.job_title || 'Untitled role'}
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {listingUrl ? (
              <button
                type="button"
                onClick={() => void window.api.openExternal(listingUrl)}
                className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:border-teal-300 hover:text-teal-700"
              >
                Visit listing
              </button>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-500 hover:border-slate-300"
            >
              Close
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-6 sm:px-8">
          <div className="grid gap-5">
            <div className="grid gap-4 md:grid-cols-2">
              <label className="flex flex-col gap-2 text-sm font-semibold text-slate-600">
                Job title
                <input
                  value={draft.job_title}
                  onChange={(event) => setDraft({ ...draft, job_title: event.target.value })}
                  className={inputClassName}
                />
              </label>
              <label className="flex flex-col gap-2 text-sm font-semibold text-slate-600">
                Company
                <input
                  value={draft.company ?? ''}
                  onChange={(event) => setDraft({ ...draft, company: event.target.value })}
                  className={inputClassName}
                />
              </label>
            </div>

            <label className="flex flex-col gap-2 text-sm font-semibold text-slate-600">
              Listing URL
              <input
                value={draft.listing_url ?? ''}
                onChange={(event) => setDraft({ ...draft, listing_url: event.target.value })}
                className={inputClassName}
              />
            </label>

            <label className="flex flex-col gap-2 text-sm font-semibold text-slate-600">
              Compensation
              <input
                value={draft.compensation ?? ''}
                onChange={(event) => setDraft({ ...draft, compensation: event.target.value })}
                placeholder="Unknown"
                className={inputClassName}
              />
            </label>

            <label className="flex flex-col gap-2 text-sm font-semibold text-slate-600">
              Full listing text
              <textarea
                value={draft.listing_text}
                onChange={(event) => setDraft({ ...draft, listing_text: event.target.value })}
                rows={8}
                className={inputClassName}
              />
            </label>

            <div className="grid gap-4 md:grid-cols-2">
              <label className="flex flex-col gap-2 text-sm font-semibold text-slate-600">
                Status
                {isWithdrawn ? (
                  <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-500">
                    Withdrawn (managed in Board view)
                  </div>
                ) : (
                  <select
                    value={draft.status}
                    onChange={(event) =>
                      setDraft({ ...draft, status: event.target.value as Application['status'] })
                    }
                    className={inputClassName}
                  >
                    {REGULAR_STATUS_OPTIONS.map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                )}
              </label>
              <label className="flex flex-col gap-2 text-sm font-semibold text-slate-600">
                Evaluation score
                <div className="flex items-center gap-4">
                  <input
                    type="range"
                    min={1}
                    max={10}
                    value={draft.evaluation_score ?? 5}
                    onChange={(event) =>
                      setDraft({ ...draft, evaluation_score: Number(event.target.value) })
                    }
                    className="w-full accent-teal-600"
                  />
                  <span className="rounded-md bg-teal-600 px-3 py-1 text-sm font-semibold text-white">
                    {draft.evaluation_score ?? 5}
                  </span>
                </div>
              </label>
            </div>

            <label className="flex flex-col gap-2 text-sm font-semibold text-slate-600">
              Notes
              <textarea
                value={draft.notes ?? ''}
                onChange={(event) => setDraft({ ...draft, notes: event.target.value })}
                rows={4}
                className={inputClassName}
              />
            </label>
          </div>
        </div>

        <div className="border-t border-slate-200 px-6 py-5 sm:px-8">
          {error ? <p className="mb-4 text-sm font-semibold text-rose-500">{error}</p> : null}

          <div className="flex flex-wrap items-center justify-between gap-4">
            {isEditing ? (
              <button
                type="button"
                onClick={handleArchive}
                className="rounded-md border border-rose-200 px-4 py-2 text-xs font-semibold text-rose-500 hover:border-rose-300"
              >
                Archive
              </button>
            ) : (
              <span className="text-xs font-semibold text-slate-400">
                Drafting new entry
              </span>
            )}
            <button
              type="button"
              onClick={handleSave}
              disabled={!canSave}
              className={cx(
                'rounded-md px-5 py-2.5 text-xs font-semibold text-white transition',
                canSave
                  ? 'bg-teal-600 hover:bg-teal-700'
                  : 'cursor-not-allowed bg-slate-300'
              )}
            >
              {isEditing ? 'Save changes' : 'Save application'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
