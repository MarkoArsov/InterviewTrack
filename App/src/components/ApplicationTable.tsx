import { useState } from 'react'
import type { Application, ApplicationSortKey } from '../types'
import { REGULAR_STATUS_OPTIONS } from '../types'
import { cx } from '../lib/classNames'
import { formatDate } from '../lib/format'

interface ApplicationTableProps {
  applications: Application[]
  onSelect: (application: Application) => void
  onStatusChange: (application: Application, status: Application['status']) => Promise<boolean>
  sortKey: ApplicationSortKey | null
  sortDirection: 'asc' | 'desc' | null
  onSortChange: (key: ApplicationSortKey) => void
}

const scoreTone = (score: number) => {
  if (score >= 7) {
    return 'border border-emerald-200 bg-emerald-50 text-emerald-700'
  }
  if (score >= 4) {
    return 'border border-amber-200 bg-amber-50 text-amber-700'
  }
  return 'border border-rose-200 bg-rose-50 text-rose-700'
}

const statusTone = (status: Application['status']) => {
  switch (status) {
    case 'Applied':
      return 'border-sky-200 bg-sky-50 text-sky-700'
    case 'Interviewing':
      return 'border-amber-200 bg-amber-50 text-amber-700'
    case 'Rejected':
      return 'border-rose-200 bg-rose-50 text-rose-700'
    case 'Offer':
      return 'border-emerald-200 bg-emerald-50 text-emerald-700'
    case 'Withdrawn':
      return 'border-slate-300 bg-slate-100 text-slate-500'
    default:
      return 'border-slate-200 bg-slate-50 text-slate-600'
  }
}

const normalizeListingUrl = (value?: string) => {
  const raw = (value ?? '').trim()
  if (!raw) {
    return null
  }

  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`
  return withScheme
}

export function ApplicationTable({
  applications,
  onSelect,
  onStatusChange,
  sortKey,
  sortDirection,
  onSortChange,
}: ApplicationTableProps) {
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [statusError, setStatusError] = useState<string | null>(null)

  const sortIndicator = (column: ApplicationSortKey) => {
    if (sortKey !== column || !sortDirection) {
      return '↕'
    }

    return sortDirection === 'asc' ? '↑' : '↓'
  }

  const headerClassName =
    'whitespace-nowrap border-b border-slate-200 px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.13em] text-slate-500'

  const handleStatusChange = async (
    application: Application,
    nextStatus: Application['status']
  ) => {
    if (nextStatus === application.status) {
      return
    }

    setStatusError(null)
    setUpdatingId(application.id)
    const ok = await onStatusChange(application, nextStatus)
    if (!ok) {
      const label = application.company || application.job_title
      setStatusError(`Couldn't update status for ${label}.`)
    }
    setUpdatingId((current) => (current === application.id ? null : current))
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
      {statusError ? (
        <div className="border-b border-rose-100 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-600">
          {statusError}
        </div>
      ) : null}
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm text-slate-700">
          <thead className="bg-gray-50">
            <tr>
              <th scope="col" className={headerClassName}>
                <button
                  type="button"
                  onClick={() => onSortChange('company')}
                  className={cx(
                    'inline-flex items-center gap-1.5 transition hover:text-teal-700',
                    sortKey === 'company' ? 'text-teal-700' : ''
                  )}
                  aria-label="Sort by company"
                >
                  Company <span className="text-[10px]">{sortIndicator('company')}</span>
                </button>
              </th>
              <th scope="col" className={headerClassName}>
                <button
                  type="button"
                  onClick={() => onSortChange('job_title')}
                  className={cx(
                    'inline-flex items-center gap-1.5 transition hover:text-teal-700',
                    sortKey === 'job_title' ? 'text-teal-700' : ''
                  )}
                  aria-label="Sort by role"
                >
                  Role <span className="text-[10px]">{sortIndicator('job_title')}</span>
                </button>
              </th>
              <th scope="col" className={headerClassName}>
                <button
                  type="button"
                  onClick={() => onSortChange('status')}
                  className={cx(
                    'inline-flex items-center gap-1.5 transition hover:text-teal-700',
                    sortKey === 'status' ? 'text-teal-700' : ''
                  )}
                  aria-label="Sort by status"
                >
                  Status <span className="text-[10px]">{sortIndicator('status')}</span>
                </button>
              </th>
              <th scope="col" className={headerClassName}>
                <button
                  type="button"
                  onClick={() => onSortChange('evaluation_score')}
                  className={cx(
                    'inline-flex items-center gap-1.5 transition hover:text-teal-700',
                    sortKey === 'evaluation_score' ? 'text-teal-700' : ''
                  )}
                  aria-label="Sort by score"
                >
                  Score <span className="text-[10px]">{sortIndicator('evaluation_score')}</span>
                </button>
              </th>
              <th scope="col" className={headerClassName}>
                <button
                  type="button"
                  onClick={() => onSortChange('created_at')}
                  className={cx(
                    'inline-flex items-center gap-1.5 transition hover:text-teal-700',
                    sortKey === 'created_at' ? 'text-teal-700' : ''
                  )}
                  aria-label="Sort by applied date"
                >
                  Applied Date <span className="text-[10px]">{sortIndicator('created_at')}</span>
                </button>
              </th>
              <th scope="col" className={headerClassName}>
                <button
                  type="button"
                  onClick={() => onSortChange('notes')}
                  className={cx(
                    'inline-flex items-center gap-1.5 transition hover:text-teal-700',
                    sortKey === 'notes' ? 'text-teal-700' : ''
                  )}
                  aria-label="Sort by notes"
                >
                  Notes <span className="text-[10px]">{sortIndicator('notes')}</span>
                </button>
              </th>
              <th
                scope="col"
                className="whitespace-nowrap border-b border-slate-200 px-4 py-3 text-right text-[11px] font-semibold uppercase tracking-[0.13em] text-slate-500"
              >
                Link
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {applications.map((application) => {
              const listingUrl = normalizeListingUrl(application.listing_url)
              const isUpdating = updatingId === application.id
              return (
                <tr
                  key={application.id}
                  className="cursor-pointer bg-white transition hover:bg-teal-50/30"
                  onClick={() => onSelect(application)}
                >
                  <td className="px-4 py-3 text-sm font-semibold text-slate-900">
                    {application.company || 'Independent'}
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-700">{application.job_title}</td>
                  <td className="px-4 py-3" onClick={(event) => event.stopPropagation()}>
                    <select
                      value={application.status}
                      onChange={(event) =>
                        void handleStatusChange(application, event.target.value as Application['status'])
                      }
                      disabled={isUpdating}
                      className={cx(
                        'rounded-md border px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-200',
                        statusTone(application.status),
                        isUpdating ? 'cursor-wait opacity-70' : 'cursor-pointer border-slate-200'
                      )}
                    >
                      {REGULAR_STATUS_OPTIONS.map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={cx(
                        'inline-flex min-w-10 items-center justify-center rounded-md px-2.5 py-1 text-xs font-semibold',
                        scoreTone(application.evaluation_score)
                      )}
                    >
                      {application.evaluation_score}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-sm text-slate-500">
                    {formatDate(application.created_at)}
                  </td>
                  <td className="max-w-[460px] px-4 py-3 text-sm text-slate-500">
                    <p className="truncate">{application.notes?.trim() || 'No notes yet.'}</p>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {listingUrl ? (
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation()
                          void window.api.openExternal(listingUrl)
                        }}
                        className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:border-teal-300 hover:text-teal-700"
                        title="Open listing in browser"
                      >
                        View
                      </button>
                    ) : (
                      <span className="text-xs font-semibold text-slate-300">N/A</span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
