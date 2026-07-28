import { useCallback, useEffect, useState } from 'react'
import { cx } from '../lib/classNames'

interface PreferencesModalProps {
  isOpen: boolean
  onClose: () => void
}

const FILENAMES = ['non-negotiables.md', 'CV.txt', 'Cover Letter.txt'] as const
type PortfolioFilename = (typeof FILENAMES)[number]

interface FileState {
  content: string
  original: string
  loading: boolean
}

type FilesMap = Record<PortfolioFilename, FileState>

const defaultFileState: FileState = { content: '', original: '', loading: true }

const TAB_LABELS: Record<PortfolioFilename, string> = {
  'non-negotiables.md': 'Non-Negotiables',
  'CV.txt': 'CV',
  'Cover Letter.txt': 'Cover Letter',
}

export function PreferencesModal({ isOpen, onClose }: PreferencesModalProps) {
  const [activeTab, setActiveTab] = useState<PortfolioFilename>(FILENAMES[0])
  const [files, setFiles] = useState<FilesMap>(() => ({
    'non-negotiables.md': { ...defaultFileState },
    'CV.txt': { ...defaultFileState },
    'Cover Letter.txt': { ...defaultFileState },
  }))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [portfolioPath, setPortfolioPath] = useState<string>('')

  const isDirty = useCallback(() => {
    return FILENAMES.some((name) => files[name].content !== files[name].original)
  }, [files])

  // Load all files when modal opens
  useEffect(() => {
    if (!isOpen) {
      return
    }

    setError(null)
    setSaving(false)
    setActiveTab(FILENAMES[0])

    const loadAll = async () => {
      try {
        const resolvedPath = await window.api.resolvePortfolioPath()
        setPortfolioPath(resolvedPath)
      } catch {
        setPortfolioPath('')
      }

      for (const filename of FILENAMES) {
        setFiles((prev) => ({
          ...prev,
          [filename]: { ...defaultFileState, loading: true },
        }))

        try {
          const content = await window.api.loadPortfolioFile(filename)
          setFiles((prev) => ({
            ...prev,
            [filename]: { content, original: content, loading: false },
          }))
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Failed to load file'
          setError(`Error loading ${filename}: ${message}`)
          setFiles((prev) => ({
            ...prev,
            [filename]: { content: '', original: '', loading: false },
          }))
        }
      }
    }

    void loadAll()
  }, [isOpen])

  if (!isOpen) {
    return null
  }

  const handleContentChange = (filename: PortfolioFilename, value: string) => {
    setFiles((prev) => ({
      ...prev,
      [filename]: { ...prev[filename], content: value },
    }))
  }

  const handleSave = async () => {
    setError(null)
    setSaving(true)

    try {
      for (const filename of FILENAMES) {
        const file = files[filename]
        if (file.content !== file.original) {
          await window.api.savePortfolioFile(filename, file.content)
          setFiles((prev) => ({
            ...prev,
            [filename]: { ...prev[filename], original: file.content },
          }))
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save'
      setError(`Save error: ${message}`)
    } finally {
      setSaving(false)
    }
  }

  const handleClose = () => {
    if (isDirty()) {
      const confirmed = window.confirm(
        'You have unsaved changes. Are you sure you want to close?'
      )
      if (!confirmed) {
        return
      }
    }
    onClose()
  }

  const activeFile = files[activeTab]
  const anyLoading = FILENAMES.some((name) => files[name].loading)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-3 backdrop-blur-[2px] sm:p-6">
      <div className="flex max-h-[calc(100vh-1.5rem)] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl sm:max-h-[calc(100vh-3rem)]">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-6 py-5 sm:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
              Portfolio files
            </p>
            <h2 className="mt-1.5 font-display text-2xl font-semibold text-slate-900">
              Preferences
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-md border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-500 hover:border-slate-300"
          >
            Close
          </button>
        </div>

        {/* Tab switcher */}
        <div className="flex gap-1 border-b border-slate-200 px-6 sm:px-8">
          {FILENAMES.map((filename) => {
            const isActive = activeTab === filename
            const fileDirty = files[filename].content !== files[filename].original
            return (
              <button
                key={filename}
                type="button"
                onClick={() => setActiveTab(filename)}
                className={cx(
                  'relative px-4 py-3 text-xs font-semibold transition-colors',
                  isActive
                    ? 'text-teal-700'
                    : 'text-slate-500 hover:text-slate-700'
                )}
              >
                {TAB_LABELS[filename]}
                {fileDirty ? (
                  <span className="ml-1.5 inline-block h-1.5 w-1.5 rounded-full bg-teal-500" />
                ) : null}
                {isActive ? (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 bg-teal-600" />
                ) : null}
              </button>
            )
          })}
        </div>

        {/* Editor body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 sm:px-8">
          {error ? (
            <div className="mb-4 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600">
              {error}
            </div>
          ) : null}

          {activeFile.loading ? (
            <div className="py-8 text-center text-sm text-slate-400">Loading...</div>
          ) : (
            <textarea
              value={activeFile.content}
              onChange={(e) => handleContentChange(activeTab, e.target.value)}
              spellCheck={false}
              className="h-[400px] w-full resize-y rounded-md border border-slate-200 bg-slate-50 px-4 py-3 font-mono text-sm text-slate-700 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-100"
            />
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-slate-200 px-6 py-4 sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-md truncate text-[11px] text-slate-400" title={portfolioPath}>
              {portfolioPath || 'Resolving path...'}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleClose}
                className="rounded-md border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:border-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={saving || anyLoading || !isDirty()}
                className={cx(
                  'rounded-md px-5 py-2 text-xs font-semibold text-white transition',
                  saving || anyLoading || !isDirty()
                    ? 'cursor-not-allowed bg-slate-300'
                    : 'bg-teal-600 hover:bg-teal-700'
                )}
              >
                {saving ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
