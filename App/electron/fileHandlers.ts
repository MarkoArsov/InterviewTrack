import { spawn } from 'node:child_process'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { app } from 'electron'

type ApplicationRecord = Record<string, unknown>
type ActorType = 'ai_agent' | 'human_ui'

const VALID_STATUSES = new Set(['Evaluating', 'Applied', 'Interviewing', 'Rejected', 'Offer', 'Withdrawn'])
const VALID_RECOMMENDATIONS = new Set(['APPLY', 'DO NOT APPLY'])

class StorageScriptError extends Error {
  code?: string
  details?: unknown

  constructor(message: string, code?: string, details?: unknown) {
    super(message)
    this.code = code
    this.details = details
  }
}

interface ScriptSuccess<T> {
  ok: true
  [key: string]: unknown
  applications?: T[]
  application?: T
}

interface ScriptErrorPayload {
  ok?: false
  error_code?: string
  message?: string
  details?: unknown
}

interface ScriptInvocation {
  command: string
  args: string[]
}

const SCRIPT_TIMEOUT_MS = 30000

const getStorageDir = () => path.join(app.getPath('appData'), 'InterviewTrack')
export const getEventsPath = () => path.join(getStorageDir(), 'events.jsonl')
export const getReadModelPath = () => path.join(getStorageDir(), 'applications.current.json')

export function getDataPath() {
  return getReadModelPath()
}

const parseJson = (raw: string): unknown => {
  const trimmed = raw.trim()
  if (!trimmed) {
    return null
  }
  try {
    return JSON.parse(trimmed)
  } catch {
    return null
  }
}

const resolveScriptPath = (scriptName: string) => {
  const appRoot = process.env.APP_ROOT
  if (!appRoot) {
    throw new Error('APP_ROOT is not defined.')
  }

  const directPath = path.join(appRoot, 'scripts', scriptName)
  if (appRoot.includes('app.asar')) {
    const unpackedRoot = appRoot.replace('app.asar', 'app.asar.unpacked')
    return path.join(unpackedRoot, 'scripts', scriptName)
  }

  return directPath
}

const getPythonInvocations = (scriptPath: string): ScriptInvocation[] => {
  const configured = process.env.INTERVIEWTRACK_PYTHON_EXEC?.trim()
  const invocations: ScriptInvocation[] = []

  if (configured) {
    invocations.push({ command: configured, args: [scriptPath] })
  }

  invocations.push({ command: 'python', args: [scriptPath] })

  if (process.platform === 'win32') {
    invocations.push({ command: 'py', args: ['-3', scriptPath] })
  }

  return invocations
}

const executeInvocation = async <T>(invocation: ScriptInvocation, input: Record<string, unknown>) => {
  const stdinPayload = JSON.stringify(input)

  return await new Promise<ScriptSuccess<T>>((resolve, reject) => {
    const child = spawn(invocation.command, invocation.args, {
      windowsHide: true,
      env: {
        ...process.env,
        INTERVIEWTRACK_DATA_DIR: getStorageDir(),
      },
    })

    const timeoutHandle = setTimeout(() => {
      child.kill()
      reject(new StorageScriptError('Storage script timed out.', 'ERR_SCRIPT_TIMEOUT'))
    }, SCRIPT_TIMEOUT_MS)

    let stdout = ''
    let stderr = ''

    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')

    child.stdout.on('data', (chunk) => {
      stdout += chunk
    })

    child.stderr.on('data', (chunk) => {
      stderr += chunk
    })

    child.on('error', (error) => {
      clearTimeout(timeoutHandle)
      reject(error)
    })

    child.on('close', (code) => {
      clearTimeout(timeoutHandle)

      const parsedStdout = parseJson(stdout)
      if (code === 0) {
        if (!parsedStdout || typeof parsedStdout !== 'object') {
          reject(new StorageScriptError('Storage script returned invalid JSON.', 'ERR_BAD_RESPONSE'))
          return
        }
        resolve(parsedStdout as ScriptSuccess<T>)
        return
      }

      const parsedError = parsedStdout && typeof parsedStdout === 'object' ? (parsedStdout as ScriptErrorPayload) : {}
      const fallbackError = parseJson(stderr)
      const structuredFallback =
        fallbackError && typeof fallbackError === 'object' ? (fallbackError as ScriptErrorPayload) : {}

      const errorCode = parsedError.error_code || structuredFallback.error_code || 'ERR_SCRIPT_FAILED'
      const message =
        parsedError.message || structuredFallback.message || stderr.trim() || `Storage script failed (${code}).`

      reject(new StorageScriptError(message, errorCode, parsedError.details || structuredFallback.details))
    })

    child.stdin.setDefaultEncoding('utf8')
    child.stdin.end(stdinPayload)
  })
}

const runStorageScript = async <T>(scriptName: string, input: Record<string, unknown>) => {
  const scriptPath = resolveScriptPath(scriptName)
  const invocations = getPythonInvocations(scriptPath)
  let lastError: unknown

  for (const invocation of invocations) {
    try {
      return await executeInvocation<T>(invocation, input)
    } catch (error) {
      lastError = error
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        continue
      }

      if (error instanceof StorageScriptError && error.code === 'ERR_SCRIPT_TIMEOUT') {
        throw error
      }

      if (error instanceof StorageScriptError) {
        throw error
      }
    }
  }

  if (lastError instanceof StorageScriptError) {
    throw lastError
  }

  throw new StorageScriptError('Python runtime was not found for storage scripts.', 'ERR_PYTHON_NOT_FOUND')
}

const toIsoNow = () => new Date().toISOString()

const toOptionalTrimmed = (value: unknown) => {
  if (typeof value !== 'string') {
    return undefined
  }
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : undefined
}

const normalizeScore = (value: unknown) => {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    return 5
  }
  return Math.max(1, Math.min(10, Math.round(value)))
}

const normalizeRecommendation = (value: unknown, score: number) => {
  if (typeof value === 'string') {
    const recommendation = value.trim().toUpperCase()
    if (VALID_RECOMMENDATIONS.has(recommendation)) {
      return recommendation
    }
  }
  return score >= 6 ? 'APPLY' : 'DO NOT APPLY'
}

const normalizeStatus = (value: unknown) => {
  if (typeof value !== 'string') {
    return 'Evaluating'
  }
  const status = value.trim()
  if (!VALID_STATUSES.has(status)) {
    return 'Evaluating'
  }
  return status
}

const normalizeListingUrl = (value: unknown) => {
  const trimmed = toOptionalTrimmed(value)
  return trimmed ?? 'No link available'
}

const requireNonEmptyString = (value: unknown, field: string) => {
  if (typeof value !== 'string' || !value.trim()) {
    throw new StorageScriptError(`${field} is required.`, 'ERR_INVALID_INPUT')
  }
  return value.trim()
}

export async function loadApplications() {
  const result = await runStorageScript<ApplicationRecord>('read_listings.py', {
    include_archived: true,
  })
  return Array.isArray(result.applications) ? result.applications : []
}

export async function searchApplications(input: {
  query: string
  statuses?: string[]
  recencyDays?: number
  includeArchived?: boolean
}) {
  const result = await runStorageScript<ApplicationRecord>('search_listings.py', {
    query: input.query,
    statuses: input.statuses,
    recency_days: input.recencyDays,
    include_archived: input.includeArchived ?? true,
  })
  return Array.isArray(result.matches) ? (result.matches as ApplicationRecord[]) : []
}

export async function checkDuplicate(input: {
  jobTitle: string
  company?: string
  listingUrl?: string
  windowDays?: number
}) {
  const result = await runStorageScript<Record<string, unknown>>('check_duplicate.py', {
    job_title: input.jobTitle,
    company: input.company,
    listing_url: input.listingUrl,
    window_days: input.windowDays ?? 30,
  })
  return {
    duplicateFound: Boolean(result.duplicate_found),
    matches: Array.isArray(result.matches) ? result.matches : [],
    meta: result.meta,
  }
}

export async function addApplication(draft: ApplicationRecord, actorType: ActorType = 'human_ui') {
  const timestamp = toIsoNow()
  const score = normalizeScore(draft.evaluation_score)
  const payload = {
    id:
      typeof draft.id === 'string' && draft.id.trim().length > 0
        ? draft.id.trim()
        : randomUUID(),
    job_title: requireNonEmptyString(draft.job_title, 'job_title'),
    company: toOptionalTrimmed(draft.company),
    listing_text: requireNonEmptyString(draft.listing_text, 'listing_text'),
    listing_url: normalizeListingUrl(draft.listing_url),
    compensation: toOptionalTrimmed(draft.compensation),
    evaluation_score: score,
    recommendation: normalizeRecommendation(draft.recommendation, score),
    status: normalizeStatus(draft.status),
    notes: typeof draft.notes === 'string' ? draft.notes.trim() : '',
    evaluation_notes: toOptionalTrimmed(draft.evaluation_notes),
    created_at: typeof draft.created_at === 'string' ? draft.created_at : timestamp,
    updated_at: typeof draft.updated_at === 'string' ? draft.updated_at : timestamp,
  }

  const result = await runStorageScript<ApplicationRecord>('append_event.py', {
    event_type: 'application_added',
    actor_type: actorType,
    payload,
  })

  if (!result.application || typeof result.application !== 'object') {
    throw new StorageScriptError('Storage add operation did not return an application.', 'ERR_BAD_RESPONSE')
  }
  return result.application
}

export async function updateApplication(
  id: string,
  updates: Partial<ApplicationRecord>,
  actorType: ActorType = 'human_ui'
) {
  const normalizedUpdates: Record<string, unknown> = {}
  const hasOwn = (key: string) => Object.prototype.hasOwnProperty.call(updates, key)

  if (hasOwn('job_title') && typeof updates.job_title === 'string') {
    normalizedUpdates.job_title = updates.job_title.trim()
  }
  if (hasOwn('company')) {
    normalizedUpdates.company = toOptionalTrimmed(updates.company) ?? null
  }
  if (hasOwn('listing_text') && typeof updates.listing_text === 'string') {
    normalizedUpdates.listing_text = updates.listing_text.trim()
  }
  if (hasOwn('listing_url')) {
    normalizedUpdates.listing_url = normalizeListingUrl(updates.listing_url)
  }
  if (hasOwn('compensation')) {
    normalizedUpdates.compensation = toOptionalTrimmed(updates.compensation) ?? null
  }
  if (hasOwn('evaluation_score') && typeof updates.evaluation_score === 'number') {
    const score = normalizeScore(updates.evaluation_score)
    normalizedUpdates.evaluation_score = score
    normalizedUpdates.recommendation = normalizeRecommendation(updates.recommendation, score)
  }
  if (
    hasOwn('recommendation') &&
    typeof updates.recommendation === 'string' &&
    typeof updates.evaluation_score !== 'number'
  ) {
    normalizedUpdates.recommendation = normalizeRecommendation(updates.recommendation, 5)
  }
  if (hasOwn('status') && typeof updates.status === 'string') {
    normalizedUpdates.status = normalizeStatus(updates.status)
  }
  if (hasOwn('notes')) {
    normalizedUpdates.notes = typeof updates.notes === 'string' ? updates.notes : null
  }
  if (hasOwn('evaluation_notes')) {
    normalizedUpdates.evaluation_notes = toOptionalTrimmed(updates.evaluation_notes) ?? null
  }

  normalizedUpdates.updated_at = toIsoNow()

  const result = await runStorageScript<ApplicationRecord>('append_event.py', {
    event_type: 'application_updated',
    actor_type: actorType,
    payload: {
      id,
      updates: normalizedUpdates,
    },
  })

  if (!result.application || typeof result.application !== 'object') {
    throw new StorageScriptError('Storage update operation did not return an application.', 'ERR_BAD_RESPONSE')
  }
  return result.application
}

export async function archiveApplication(id: string, actorType: ActorType = 'human_ui') {
  const result = await runStorageScript<ApplicationRecord>('append_event.py', {
    event_type: 'application_archived',
    actor_type: actorType,
    payload: {
      id,
      archived_at: toIsoNow(),
    }
  })

  if (!result.application || typeof result.application !== 'object') {
    throw new StorageScriptError('Storage archive operation did not return an application.', 'ERR_BAD_RESPONSE')
  }
  return result.application
}
