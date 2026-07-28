import { useMemo, useState } from 'react'
import type { DragEvent } from 'react'
import type { Application } from '../types'
import { KANBAN_STATUS_OPTIONS } from '../types'
import { cx } from '../lib/classNames'
import { formatDate } from '../lib/format'

interface ApplicationBoardProps {
  applications: Application[]
  onSelect: (application: Application) => void
  onStatusChange: (application: Application, status: Application['status']) => Promise<boolean>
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
    case 'Withdrawn':
      return 'bg-slate-200 text-slate-700'
    default:
      return 'bg-slate-100 text-slate-600'
  }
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

const columnTone = (status: Application['status']) => {
  switch (status) {
    case 'Applied':
      return 'border-sky-200 bg-sky-50/60'
    case 'Interviewing':
      return 'border-amber-200 bg-amber-50/70'
    case 'Rejected':
      return 'border-rose-200 bg-rose-50/70'
    case 'Offer':
      return 'border-emerald-200 bg-emerald-50/70'
    case 'Withdrawn':
      return 'border-slate-300 bg-slate-100/80'
    default:
      return 'border-slate-200 bg-slate-50/80'
  }
}

export function ApplicationBoard({ applications, onSelect, onStatusChange }: ApplicationBoardProps) {
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [activeDropStatus, setActiveDropStatus] = useState<Application['status'] | null>(null)
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [statusError, setStatusError] = useState<string | null>(null)

  const applicationsByStatus = useMemo(() => {
    const initial = KANBAN_STATUS_OPTIONS.reduce(
      (accumulator, status) => {
        accumulator[status] = []
        return accumulator
      },
      {} as Record<Application['status'], Application[]>
    )

    for (const application of applications) {
      initial[application.status].push(application)
    }

    return initial
  }, [applications])

  const handleDragStart = (event: DragEvent<HTMLButtonElement>, applicationId: string) => {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', applicationId)
    setDraggingId(applicationId)
  }

  const handleDragEnd = () => {
    setDraggingId(null)
    setActiveDropStatus(null)
  }

  const handleDragOverColumn = (event: DragEvent<HTMLDivElement>, status: Application['status']) => {
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    setActiveDropStatus(status)
  }

  const handleDragLeaveColumn = (event: DragEvent<HTMLDivElement>) => {
    const nextTarget = event.relatedTarget as Node | null
    if (nextTarget && event.currentTarget.contains(nextTarget)) {
      return
    }
    setActiveDropStatus(null)
  }

  const handleDropOnColumn = async (event: DragEvent<HTMLDivElement>, status: Application['status']) => {
    event.preventDefault()
    const droppedId = draggingId ?? event.dataTransfer.getData('text/plain')
    setActiveDropStatus(null)
    setDraggingId(null)

    if (!droppedId) {
      return
    }

    const application = applications.find((item) => item.id === droppedId)
    if (!application || application.status === status) {
      return
    }

    setStatusError(null)
    setUpdatingId(application.id)
    const ok = await onStatusChange(application, status)
    if (!ok) {
      const label = application.company || application.job_title
      setStatusError(`Couldn't move ${label} to ${status}.`)
    }
    setUpdatingId((current) => (current === application.id ? null : current))
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-card">
      {statusError ? (
        <div className="mb-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600">
          {statusError}
        </div>
      ) : null}
      <div className="flex gap-3 overflow-x-auto pb-1">
        {KANBAN_STATUS_OPTIONS.map((status) => {
          const items = applicationsByStatus[status]
          const isDropActive = activeDropStatus === status

          return (
            <div
              key={status}
              className={cx(
                'flex min-h-[420px] w-[280px] shrink-0 flex-col rounded-xl border p-2.5 transition-colors',
                columnTone(status),
                isDropActive ? 'ring-2 ring-teal-300' : ''
              )}
              onDragOver={(event) => handleDragOverColumn(event, status)}
              onDragLeave={handleDragLeaveColumn}
              onDrop={(event) => void handleDropOnColumn(event, status)}
            >
              <div className="mb-2 flex items-center justify-between px-1.5">
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-600">{status}</p>
                <span className="rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                  {items.length}
                </span>
              </div>

              <div className="flex min-h-[340px] flex-1 flex-col gap-2 overflow-y-auto pr-0.5">
                {items.length === 0 ? (
                  <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-slate-300/80 bg-white/60 px-3 py-6 text-center text-xs text-slate-400">
                    Drop application here
                  </div>
                ) : (
                  items.map((application) => {
                    const isUpdating = updatingId === application.id

                    return (
                      <button
                        key={application.id}
                        type="button"
                        onClick={() => onSelect(application)}
                        draggable={!isUpdating}
                        onDragStart={(event) => handleDragStart(event, application.id)}
                        onDragEnd={handleDragEnd}
                        className={cx(
                          'group flex cursor-pointer flex-col gap-2 rounded-lg border border-white/80 bg-white p-3 text-left shadow-sm transition',
                          isUpdating
                            ? 'cursor-wait opacity-70'
                            : 'hover:-translate-y-0.5 hover:border-teal-200 hover:shadow'
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                              {application.company || 'Independent'}
                            </p>
                            <p className="mt-1 text-sm font-semibold text-slate-900">{application.job_title}</p>
                          </div>
                          <span
                            className={cx(
                              'inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold',
                              scoreTone(application.evaluation_score)
                            )}
                          >
                            {application.evaluation_score}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span className={cx('rounded-full px-2 py-0.5 font-semibold', statusTone(application.status))}>
                            {application.status}
                          </span>
                          <span className="text-slate-400">Updated {formatDate(application.updated_at)}</span>
                        </div>

                        <p className="line-clamp-3 text-xs text-slate-500">
                          {application.notes?.trim() || application.listing_text}
                        </p>
                      </button>
                    )
                  })
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
