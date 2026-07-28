import { useEffect, useMemo, useState } from 'react'
import type { Application } from '../types'
import { createFuse } from '../lib/fuse'

const useDebouncedValue = (value: string, delay = 300) => {
  const [debouncedValue, setDebouncedValue] = useState(value)

  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedValue(value), delay)
    return () => window.clearTimeout(timeout)
  }, [value, delay])

  return debouncedValue
}

export function useSearch(applications: Application[], query: string) {
  const debouncedQuery = useDebouncedValue(query.trim())
  const fuse = useMemo(() => createFuse(applications), [applications])

  return useMemo(() => {
    if (!debouncedQuery) {
      return applications
    }

    return fuse.search(debouncedQuery).map((result) => result.item)
  }, [applications, debouncedQuery, fuse])
}
