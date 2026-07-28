/// <reference types="vite/client" />

import type { Application } from './types'

declare global {
  interface Window {
    api: {
      loadApplications: () => Promise<Application[]>
      addApplication: (draft: Partial<Application>) => Promise<Application>
      updateApplication: (id: string, updates: Record<string, unknown>) => Promise<Application>
      archiveApplication: (id: string) => Promise<Application>
      searchApplications: (
        query: string,
        options?: { statuses?: string[]; recencyDays?: number; includeArchived?: boolean }
      ) => Promise<Application[]>
      checkDuplicate: (payload: {
        jobTitle: string
        company?: string
        listingUrl?: string
        windowDays?: number
      }) => Promise<{ duplicateFound: boolean; matches: Array<Record<string, unknown>>; meta?: unknown }>
      getDataPath: () => Promise<string>
      getAppVersion: () => Promise<string>
      openExternal: (url: string) => Promise<void>
      openPortfolioFolder: () => Promise<string | null>
      resolvePortfolioPath: () => Promise<string>
      loadPortfolioFile: (filename: string) => Promise<string>
      savePortfolioFile: (filename: string, content: string) => Promise<void>
    }
  }
}

export {}
