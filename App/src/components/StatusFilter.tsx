import type { RegularApplicationStatus } from '../types'
import { cx } from '../lib/classNames'

interface StatusFilterProps {
  statuses: RegularApplicationStatus[]
  selected: RegularApplicationStatus | null
  counts: Record<RegularApplicationStatus, number>
  totalCount: number
  onChange: (next: RegularApplicationStatus | null) => void
}

export function StatusFilter({ statuses, selected, counts, totalCount, onChange }: StatusFilterProps) {
  const isAllActive = selected === null

  const handleAllClick = () => {
    onChange(null)
  }

  const handleStatusClick = (status: RegularApplicationStatus) => {
    if (selected === status) {
      return
    }
    onChange(status)
  }

  const baseButton =
    'group inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors'

  const countBadgeClass =
    'inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold'

  return (
    <div className="min-w-0">
      <div
        className="flex max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto rounded-md border border-slate-200 bg-slate-50 p-1"
        role="group"
        aria-label="Filter applications by status"
      >
        <button
          type="button"
          onClick={handleAllClick}
          className={cx(
            baseButton,
            isAllActive
              ? 'border-teal-200 bg-white text-teal-700 shadow-sm'
              : 'border-transparent bg-transparent text-slate-600 hover:border-slate-300 hover:bg-white hover:text-slate-800'
          )}
        >
          <span>All</span>
          <span
            className={cx(
              countBadgeClass,
              isAllActive
                ? 'bg-teal-50 text-teal-700'
                : 'bg-slate-200 text-slate-600 group-hover:bg-slate-300'
            )}
          >
            {totalCount}
          </span>
        </button>
        {statuses.map((status) => {
          const isActive = selected === status
          return (
            <button
              key={status}
              type="button"
              onClick={() => handleStatusClick(status)}
              className={cx(
                baseButton,
                isActive
                  ? 'border-teal-200 bg-white text-teal-700 shadow-sm'
                  : 'border-transparent bg-transparent text-slate-600 hover:border-slate-300 hover:bg-white hover:text-slate-800'
              )}
            >
              <span>{status}</span>
              <span
                className={cx(
                  countBadgeClass,
                  isActive
                    ? 'bg-teal-50 text-teal-700'
                    : 'bg-slate-200 text-slate-600 group-hover:bg-slate-300'
                )}
              >
                {counts[status] ?? 0}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
