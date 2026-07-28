import { app, BrowserWindow, ipcMain, shell } from 'electron'
import { fileURLToPath } from 'node:url'
import fs from 'node:fs'
import path from 'node:path'
import {
  addApplication,
  archiveApplication,
  checkDuplicate,
  getDataPath,
  loadApplications,
  searchApplications,
  updateApplication,
} from './fileHandlers'
import {
  getPortfolioCandidates,
  resolvePortfolioPath,
  loadPortfolioFile,
  savePortfolioFile,
} from './portfolioHandlers'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// The built directory structure
//
// ├─┬─┬ dist
// │ │ └── index.html
// │ │
// │ ├─┬ dist-electron
// │ │ ├── main.js
// │ │ └── preload.mjs
// │
process.env.APP_ROOT = path.join(__dirname, '..')

// 🚧 Use ['ENV_NAME'] avoid vite:define plugin - Vite@2.x
export const VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL']
export const MAIN_DIST = path.join(process.env.APP_ROOT, 'dist-electron')
export const RENDERER_DIST = path.join(process.env.APP_ROOT, 'dist')

process.env.VITE_PUBLIC = VITE_DEV_SERVER_URL ? path.join(process.env.APP_ROOT, 'public') : RENDERER_DIST

// Use a consistent userData folder in dev and packaged builds.
app.setName('InterviewTrack')

let win: BrowserWindow | null

function createWindow() {
  const appIcon = path.join(process.env.APP_ROOT, 'build', 'icon.ico')

  win = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 1040,
    minHeight: 720,
    show: false,
    icon: appIcon,
    webPreferences: {
      preload: path.join(__dirname, 'preload.mjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  win.once('ready-to-show', () => {
    if (!win) {
      return
    }
    win.maximize()
    win.show()
  })

  if (VITE_DEV_SERVER_URL) {
    win.loadURL(VITE_DEV_SERVER_URL)
  } else {
    // win.loadFile('dist/index.html')
    win.loadFile(path.join(RENDERER_DIST, 'index.html'))
  }
}

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
    win = null
  }
})

app.on('activate', () => {
  // On OS X it's common to re-create a window in the app when the
  // dock icon is clicked and there are no other windows open.
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow()
  }
})

app.whenReady().then(() => {
  ipcMain.handle('applications:load', () => loadApplications())
  ipcMain.handle('applications:add', (_event, draft: Record<string, unknown>) =>
    addApplication(draft, 'human_ui')
  )
  ipcMain.handle('applications:update', (_event, id: string, updates: Record<string, unknown>) =>
    updateApplication(id, updates, 'human_ui')
  )
  ipcMain.handle('applications:archive', (_event, id: string) => archiveApplication(id, 'human_ui'))
  ipcMain.handle('applications:search', (_event, query: string, options?: Record<string, unknown>) =>
    searchApplications({
      query,
      statuses: Array.isArray(options?.statuses) ? (options?.statuses as string[]) : undefined,
      recencyDays: typeof options?.recencyDays === 'number' ? options.recencyDays : undefined,
      includeArchived:
        typeof options?.includeArchived === 'boolean' ? options.includeArchived : undefined,
    })
  )
  ipcMain.handle('applications:checkDuplicate', (_event, payload: Record<string, unknown>) =>
    checkDuplicate({
      jobTitle: typeof payload?.jobTitle === 'string' ? payload.jobTitle : '',
      company: typeof payload?.company === 'string' ? payload.company : undefined,
      listingUrl: typeof payload?.listingUrl === 'string' ? payload.listingUrl : undefined,
      windowDays: typeof payload?.windowDays === 'number' ? payload.windowDays : undefined,
    })
  )
  ipcMain.handle('applications:path', () => getDataPath())
  ipcMain.handle('app:getVersion', () => app.getVersion())
  ipcMain.handle('shell:openExternal', async (_event, url) => {
    if (typeof url !== 'string') {
      return
    }
    try {
      const parsed = new URL(url)
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return
      }
      await shell.openExternal(parsed.toString())
    } catch {
      return
    }
  })

  // Open portfolio folder — reuses shared candidate resolution
  ipcMain.handle('shell:openPortfolioFolder', async () => {
    const candidates = getPortfolioCandidates()

    const portfolioPath = candidates.find((candidate) => {
      try {
        return fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()
      } catch {
        return false
      }
    })

    if (!portfolioPath) {
      return 'CV folder could not be found.'
    }

    const result = await shell.openPath(portfolioPath)
    return result || null
  })

  // Portfolio file editor IPC
  ipcMain.handle('portfolio:resolve', () => resolvePortfolioPath())
  ipcMain.handle('portfolio:loadFile', (_event, filename: string) => loadPortfolioFile(filename))
  ipcMain.handle('portfolio:saveFile', (_event, filename: string, content: string) =>
    savePortfolioFile(filename, content)
  )

  createWindow()
})
