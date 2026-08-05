import { useCallback, useEffect, useState } from 'react'
import { type CachedModel, listCachedModels } from '#/lib/cache-inventory'

/**
 * キャッシュ済みモデルの一覧。
 *
 * **`enabled` が true になるまで一切走らせない。** メニューを開いたときだけ調べる。
 * マウント時に無条件で走らせた結果、モデルの読み込みを妨げた（#38）。
 *
 * `models` が null なのは「調べられない」。空配列（何も入っていない）と区別するため
 * `checked` を別に持つ。
 */
export function useCachedInventory(enabled: boolean) {
  const [models, setModels] = useState<CachedModel[] | null>(null)
  const [checked, setChecked] = useState(false)

  const refresh = useCallback(async () => {
    if (!enabled) return
    setModels(await listCachedModels())
    setChecked(true)
  }, [enabled])

  useEffect(() => {
    if (!enabled) return
    let alive = true
    listCachedModels().then((m) => {
      if (!alive) return
      setModels(m)
      setChecked(true)
    })
    return () => {
      alive = false
    }
  }, [enabled])

  return { models, checked, refresh }
}
