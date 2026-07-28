import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('api', {
  loadApplications: () => ipcRenderer.invoke('applications:load'),
  addApplication: (draft: Record<string, unknown>) => ipcRenderer.invoke('applications:add', draft),
  updateApplication: (id: string, updates: Record<string, unknown>) =>
    ipcRenderer.invoke('applications:update', id, updates),
  archiveApplication: (id: string) => ipcRenderer.invoke('applications:archive', id),
  searchApplications: (query: string, options?: Record<string, unknown>) =>
    ipcRenderer.invoke('applications:search', query, options),
  checkDuplicate: (payload: Record<string, unknown>) =>
    ipcRenderer.invoke('applications:checkDuplicate', payload),
  getDataPath: () => ipcRenderer.invoke('applications:path'),
  getAppVersion: () => ipcRenderer.invoke('app:getVersion'),
  openExternal: (url: string) => ipcRenderer.invoke('shell:openExternal', url),
  openPortfolioFolder: () => ipcRenderer.invoke('shell:openPortfolioFolder'),
  resolvePortfolioPath: () => ipcRenderer.invoke('portfolio:resolve'),
  loadPortfolioFile: (filename: string) => ipcRenderer.invoke('portfolio:loadFile', filename),
  savePortfolioFile: (filename: string, content: string) =>
    ipcRenderer.invoke('portfolio:saveFile', filename, content),
})
