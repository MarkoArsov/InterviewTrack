import Fuse, { type IFuseOptions } from 'fuse.js'
import type { Application } from '../types'

const fuseOptions: IFuseOptions<Application> = {
  includeScore: true,
  ignoreLocation: true,
  threshold: 0.35,
  keys: [
    { name: 'job_title', weight: 0.3 },
    { name: 'company', weight: 0.2 },
    { name: 'listing_text', weight: 0.4 },
    { name: 'compensation', weight: 0.1 },
    { name: 'notes', weight: 0.1 },
  ],
}

export function createFuse(applications: Application[]) {
  return new Fuse(applications, fuseOptions)
}
