import type { Application } from '../types'
import { cx } from '../lib/classNames'
import { formatDate } from '../lib/format'

interface ApplicationCardProps {
  application: Application
  onClick: () => void
  index: number
}

const scoreTone = (score: number) => {
  if (score >= 7) {
    return 'bg-emerald-100 text-emerald-800'
  }
  if (score >= 4) {
    return 'bg-amber-100 text-amber-800'
  }
  return 'bg-rose-100 text-rose-800'
}

const statusTone = (status: Application['status']) => {
  switch (status) {
    case 'Applied':
      return 'bg-sky-100 text-sky-700'
    case 'Interviewing':
      return 'bg-amber-100 text-amber-700'
    case 'Rejected':
      return 'bg-rose-100 text-rose-700'
    case 'Offer':
      return 'bg-emerald-100 text-emerald-700'
    default:
      return 'bg-slate-100 text-slate-600'
  }
}

export function ApplicationCard({ application, onClick, index }: ApplicationCardProps) {
  const compensation = application.compensation?.trim()
  const compensationLabel = compensation && compensation.length ? compensation : 'Unknown'

  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative flex w-full flex-col gap-4 rounded-3xl border border-white/60 bg-white/80 p-6 text-left shadow-card transition hover:-translate-y-1 hover:border-white animate-rise"
      style={{ animationDelay: `${index * 40}ms` }}
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">
            {application.company || 'Independent'}
          </p>
          <h3 className="mt-2 font-display text-lg font-semibold text-slate-900">
            {application.job_title}
          </h3>
        </div>
        <span
          className={cx(
            'flex h-10 w-10 items-center justify-center rounded-full text-sm font-semibold',
            scoreTone(application.evaluation_score)
          )}
        >
          {application.evaluation_score}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-xs">
        <span className={cx('rounded-full px-3 py-1 font-semibold', statusTone(application.status))}>
          {application.status}
        </span>
        <span className="rounded-full bg-slate-100 px-3 py-1 font-semibold text-slate-600">
          Comp: {compensationLabel}
        </span>
        <span className="text-slate-400">Updated {formatDate(application.updated_at)}</span>
      </div>

      <p className="line-clamp-3 text-sm text-slate-500">
        {application.notes || application.listing_text}
      </p>
    </button>
  )
}
