import { useCallback, useEffect, useState } from 'react'
import { type StorageUsage, storageUsage } from '#/lib/environment'

/**
 * オリジンのストレージ使用量。
 *
 * `navigator` を触るのでマウント後に読む。読めない環境では null のままにして、
 * 「0 バイト」と誤読させない。
 */
export function useStorageUsage() {
  const [usage, setUsage] = useState<StorageUsage | null>(null)
  const [supported, setSupported] = useState<boolean | null>(null)

  const refresh = useCallback(async () => {
    const u = await storageUsage()
    setUsage(u)
    setSupported(u !== null)
  }, [])

  useEffect(() => {
    let alive = true
    storageUsage().then((u) => {
      if (!alive) return
      setUsage(u)
      setSupported(u !== null)
    })
    return () => {
      alive = false
    }
  }, [])

  return { usage, supported, refresh }
}
