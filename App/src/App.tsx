import { useEffect, useMemo, useState } from 'react'
import { ApplicationBoard } from './components/ApplicationBoard'
import { ApplicationModal } from './components/ApplicationModal'
import { ApplicationTable } from './components/ApplicationTable'
import { EmptyState } from './components/EmptyState'
import { PreferencesModal } from './components/PreferencesModal'
import { SearchBar } from './components/SearchBar'
import { StatusFilter } from './components/StatusFilter'
import { useApplications } from './hooks/useApplications'
import { useSearch } from './hooks/useSearch'
import { cx } from './lib/classNames'
import type {
  Application,
  ApplicationDraft,
  ApplicationSortKey,
  RegularApplicationStatus,
} from './types'
import { KANBAN_STATUS_OPTIONS, REGULAR_STATUS_OPTIONS } from './types'

const textCollator = new Intl.Collator('en', { sensitivity: 'base', numeric: true })

const statusRank = KANBAN_STATUS_OPTIONS.reduce(
  (result, status, index) => {
    result[status] = index
    return result
  },
  {} as Record<Application['status'], number>
)

type SortDirection = 'asc' | 'desc'
type ViewMode = 'table' | 'board'

const parseDate = (value: string) => {
  const timestamp = new Date(value).getTime()
  return Number.isNaN(timestamp) ? 0 : timestamp
}

const compareBySortKey = (left: Application, right: Application, key: ApplicationSortKey) => {
  switch (key) {
    case 'company':
      return textCollator.compare(left.company ?? '', right.company ?? '')
    case 'job_title':
      return textCollator.compare(left.job_title, right.job_title)
    case 'status':
      return statusRank[left.status] - statusRank[right.status]
    case 'evaluation_score':
      return left.evaluation_score - right.evaluation_score
    case 'created_at':
      return parseDate(left.created_at) - parseDate(right.created_at)
    case 'notes':
      return textCollator.compare(left.notes ?? '', right.notes ?? '')
    default:
      return 0
  }
}

function App() {
  const { applications, loading, error, reload, addApplication, updateApplication, archiveApplication } =
    useApplications()
  const [appVersion, setAppVersion] = useState<string | null>(null)
  const [shellError, setShellError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [selectedStatus, setSelectedStatus] = useState<RegularApplicationStatus | null>(null)
  const [sortKey, setSortKey] = useState<ApplicationSortKey | null>(null)
  const [sortDirection, setSortDirection] = useState<SortDirection | null>(null)
  const [viewMode, setViewMode] = useState<ViewMode>('table')
  const [activeApplication, setActiveApplication] = useState<Application | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [preferencesOpen, setPreferencesOpen] = useState(false)

  useEffect(() => {
    window.api
      .getAppVersion()
      .then((version) => setAppVersion(version))
      .catch(() => setAppVersion(null))
  }, [])

  useEffect(() => {
    const refreshSilently = () => {
      void reload({ silent: true })
    }

    const intervalId = window.setInterval(refreshSilently, 4000)
    const handleFocus = () => refreshSilently()
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        refreshSilently()
      }
    }

    window.addEventListener('focus', handleFocus)
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      window.clearInterval(intervalId)
      window.removeEventListener('focus', handleFocus)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [reload])

  const sortedApplications = useMemo(() => {
    return [...applications].sort(
      (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
    )
  }, [applications])

  const tableApplications = useMemo(
    () => sortedApplications.filter((application) => application.status !== 'Withdrawn'),
    [sortedApplications]
  )

  const statusFiltered = useMemo(() => {
    if (!selectedStatus) {
      return tableApplications
    }
    return tableApplications.filter((application) => application.status === selectedStatus)
  }, [selectedStatus, tableApplications])

  const searchedTableApplications = useSearch(statusFiltered, query)
  const searchedBoardApplications = useSearch(sortedApplications, query)

  const visibleApplications = useMemo(() => {
    if (!sortKey || !sortDirection) {
      return searchedTableApplications
    }

    const direction = sortDirection === 'asc' ? 1 : -1
    return [...searchedTableApplications].sort(
      (left, right) => compareBySortKey(left, right, sortKey) * direction
    )
  }, [searchedTableApplications, sortDirection, sortKey])

  const visibleBoardApplications = searchedBoardApplications

  const totalCount = viewMode === 'table' ? tableApplications.length : sortedApplications.length
  const visibleCount = viewMode === 'table' ? visibleApplications.length : visibleBoardApplications.length

  const statusCounts = useMemo(() => {
    const result = REGULAR_STATUS_OPTIONS.reduce(
      (accumulator, status) => {
        accumulator[status] = 0
        return accumulator
      },
      {} as Record<RegularApplicationStatus, number>
    )

    for (const application of tableApplications) {
      result[application.status as RegularApplicationStatus] += 1
    }

    return result
  }, [tableApplications])

  const handleSortChange = (key: ApplicationSortKey) => {
    if (sortKey !== key) {
      setSortKey(key)
      setSortDirection('asc')
      return
    }

    if (sortDirection === 'asc') {
      setSortDirection('desc')
      return
    }

    setSortKey(null)
    setSortDirection(null)
  }

  const handleNew = () => {
    setActiveApplication(null)
    setModalOpen(true)
  }

  const handleSelect = (application: Application) => {
    setActiveApplication(application)
    setModalOpen(true)
  }

  const handleSave = async (draft: ApplicationDraft) => {
    if (draft.id) {
      return updateApplication(draft.id, draft)
    }
    return addApplication(draft)
  }

  const handleStatusChange = async (application: Application, status: Application['status']) => {
    return updateApplication(application.id, { status })
  }

  const handleArchive = async (id: string) => {
    await archiveApplication(id)
  }

  const handleOpenPortfolio = async () => {
    const result = await window.api.openPortfolioFolder()
    setShellError(result)
  }

  const hasActiveFilters = query.length > 0 || selectedStatus !== null

  return (
    <div className="min-h-screen bg-slate-100">
      <div className="mx-auto flex max-w-[1700px] flex-col gap-4 px-3 py-3 md:px-5 md:py-5">
        <header className="animate-fade-in rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-baseline gap-2.5">
              <p className="font-display text-xl font-semibold text-slate-900">InterviewTrack</p>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                Applications{appVersion ? ` v${appVersion}` : ''}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className={cx(
                    'rounded px-2.5 py-1.5 font-semibold transition-colors',
                    viewMode === 'table'
                      ? 'bg-white text-teal-700 shadow-sm'
                      : 'text-slate-500 hover:text-slate-700'
                  )}
                >
                  Table
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('board')}
                  className={cx(
                    'rounded px-2.5 py-1.5 font-semibold transition-colors',
                    viewMode === 'board'
                      ? 'bg-white text-teal-700 shadow-sm'
                      : 'text-slate-500 hover:text-slate-700'
                  )}
                >
                  Board
                </button>
              </div>
              <div className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-slate-500">
                Total <span className="font-semibold text-teal-700">{totalCount}</span>
              </div>
              <div className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-slate-500">
                Showing <span className="font-semibold text-teal-700">{visibleCount}</span>
              </div>
            </div>
          </div>
        </header>

        <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-card">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <SearchBar value={query} onChange={setQuery} />
            <div className="flex flex-col gap-2 xl:flex-row xl:items-center xl:gap-3">
              {viewMode === 'table' ? (
                <StatusFilter
                  statuses={REGULAR_STATUS_OPTIONS}
                  selected={selectedStatus}
                  counts={statusCounts}
                  totalCount={tableApplications.length}
                  onChange={setSelectedStatus}
                />
              ) : null}
              <div className="flex flex-wrap items-center gap-2 xl:border-l xl:border-slate-200 xl:pl-3">
                <button
                  type="button"
                  onClick={() => void reload()}
                  className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:border-teal-300 hover:text-teal-700"
                >
                  Refresh
                </button>
                <button
                  type="button"
                  onClick={() => void handleOpenPortfolio()}
                  className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:border-teal-300 hover:text-teal-700"
                >
                  Open CV Folder
                </button>
                <button
                  type="button"
                  onClick={() => setPreferencesOpen(true)}
                  className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:border-teal-300 hover:text-teal-700"
                >
                  Preferences
                </button>
                <button
                  type="button"
                  onClick={handleNew}
                  className="rounded-md bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                >
                  + New Application
                </button>
              </div>
            </div>
          </div>
        </section>

        {error ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-600">
            {error}
            <button
              type="button"
              onClick={() => void reload()}
              className="ml-3 font-semibold text-rose-700 underline"
            >
              Retry
            </button>
          </div>
        ) : null}

        {shellError ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-600">
            {shellError}
          </div>
        ) : null}

        <section className="grid gap-4">
          {loading ? (
            <div className="rounded-2xl border border-slate-200/70 bg-white p-8 text-sm text-slate-500">
              Loading applications...
            </div>
          ) : viewMode === 'table' && visibleApplications.length === 0 ? (
            <EmptyState
              title={hasActiveFilters ? 'No matches found' : 'No applications yet'}
              description={
                hasActiveFilters
                  ? 'Try adjusting your search or filters to reveal more listings.'
                  : 'Start by adding a listing you are evaluating.'
              }
              action={
                <button
                  type="button"
                  onClick={handleNew}
                  className="rounded-md bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                >
                  Add first listing
                </button>
              }
            />
          ) : viewMode === 'board' && visibleBoardApplications.length === 0 ? (
            <EmptyState
              title={query.length > 0 ? 'No matches found' : 'No applications yet'}
              description={
                query.length > 0
                  ? 'Try adjusting your search to reveal more listings.'
                  : 'Start by adding a listing you are evaluating.'
              }
              action={
                <button
                  type="button"
                  onClick={handleNew}
                  className="rounded-md bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                >
                  Add first listing
                </button>
              }
            />
          ) : (
            <>
              {viewMode === 'table' ? (
                <ApplicationTable
                  applications={visibleApplications}
                  onSelect={handleSelect}
                  onStatusChange={handleStatusChange}
                  sortKey={sortKey}
                  sortDirection={sortDirection}
                  onSortChange={handleSortChange}
                />
              ) : (
                <ApplicationBoard
                  applications={visibleBoardApplications}
                  onSelect={handleSelect}
                  onStatusChange={handleStatusChange}
                />
              )}
            </>
          )}
        </section>
      </div>

      <ApplicationModal
        isOpen={modalOpen}
        application={activeApplication}
        onClose={() => setModalOpen(false)}
        onSave={handleSave}
        onArchive={handleArchive}
      />

      <PreferencesModal
        isOpen={preferencesOpen}
        onClose={() => setPreferencesOpen(false)}
      />
    </div>
  )
}

export default App
