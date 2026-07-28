import fs from 'node:fs'
import path from 'node:path'
import { app } from 'electron'

const ALLOWED_FILENAMES = ['non-negotiables.md', 'CV.txt', 'Cover Letter.txt'] as const

const STARTER_TEMPLATES: Record<string, string> = {
  'non-negotiables.md': `# Non-Negotiables
These are hard requirements. Fail any = Do Not Apply.

- **Remote Work**: Position must be fully remote
- **Location**: Must not exclude candidates from North Macedonia
- **Salary**: Minimum EUR 4,500/month (or equivalent)

# Preferences
These improve the score but are not dealbreakers.

- **Team Size**: Prefer smaller teams / startup environment
- **Autonomy**: High ownership, less bureaucracy
- **Flexibility**: Flexible hours, async-friendly culture
- **Tech Stack**: Aligned with my experience = higher success chance
`,
  'CV.txt': '',
  'Cover Letter.txt': '',
}

/**
 * Returns the candidate paths to search for the Portfolio folder.
 * Shared between `shell:openPortfolioFolder` and portfolio IPC handlers.
 */
export function getPortfolioCandidates(): string[] {
  const homePath = app.getPath('home')
  return Array.from(
    new Set([
      path.resolve(process.env.APP_ROOT!, '..', 'Portfolio'),
      path.resolve(process.env.APP_ROOT!, '..', '..', 'Portfolio'),
      path.join(homePath, 'source', 'repos', 'InterviewTrack', 'Portfolio'),
      path.join(homePath, 'Documents', 'GitHub', 'InterviewTrack', 'Portfolio'),
      path.join(homePath, 'GitHub', 'InterviewTrack', 'Portfolio'),
    ])
  )
}

/**
 * Resolve the portfolio directory. If none of the candidates exist,
 * create a fallback at ~/Documents/InterviewTrack/Portfolio.
 */
export function resolvePortfolioPath(): string {
  const candidates = getPortfolioCandidates()

  const existing = candidates.find((candidate) => {
    try {
      return fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()
    } catch {
      return false
    }
  })

  if (existing) {
    return existing
  }

  // Create fallback directory
  const fallback = path.join(app.getPath('home'), 'Documents', 'InterviewTrack', 'Portfolio')
  fs.mkdirSync(fallback, { recursive: true })
  return fallback
}

function validateFilename(filename: string): void {
  if (!(ALLOWED_FILENAMES as readonly string[]).includes(filename)) {
    throw new Error(`File "${filename}" is not in the allowed list.`)
  }
}

/**
 * Load a portfolio file. If the file doesn't exist, create it
 * with the starter template and return that content.
 */
export function loadPortfolioFile(filename: string): string {
  validateFilename(filename)

  const dir = resolvePortfolioPath()
  const filePath = path.join(dir, filename)

  if (!fs.existsSync(filePath)) {
    const template = STARTER_TEMPLATES[filename] ?? ''
    fs.writeFileSync(filePath, template, 'utf-8')
    return template
  }

  return fs.readFileSync(filePath, 'utf-8')
}

/**
 * Save content to a portfolio file.
 */
export function savePortfolioFile(filename: string, content: string): void {
  validateFilename(filename)

  const dir = resolvePortfolioPath()
  const filePath = path.join(dir, filename)
  fs.writeFileSync(filePath, content, 'utf-8')
}
