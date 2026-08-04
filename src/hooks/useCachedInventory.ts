import { useCallback, useEffect, useState } from 'react'
import { type CachedModel, listCachedModels } from '#/lib/cache-inventory'

/**
 * キャッシュ済みモデルの一覧。
 *
 * `null` は「まだ調べていない」か「調べられない」。空配列（キャッシュが無い）と
 * 区別できるよう `checked` を別に持つ。
 */
export function useCachedInventory() {
  const [models, setModels] = useState<CachedModel[] | null>(null)
  const [checked, setChecked] = useState(false)

  const refresh = useCallback(async () => {
    setModels(await listCachedModels())
    setChecked(true)
  }, [])

  useEffect(() => {
    let alive = true
    listCachedModels().then((m) => {
      if (!alive) return
      setModels(m)
      setChecked(true)
    })
    return () => {
      alive = false
    }
  }, [])

  return { models, checked, refresh }
}
