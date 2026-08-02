import { useCallback, useEffect, useState } from 'react'
import { isCached } from '#/lib/engine'

/**
 * 選択中のモデルがキャッシュ済みかどうか。
 *
 * 一覧の全件に `hasModelInCache` を投げると 150 回以上の Cache API 参照になるので、
 * 選択中のものだけ見る。ロードが終わったら `refresh` で取り直す。
 */
export function useCachedModel(modelId: string | null) {
  const [cached, setCached] = useState<boolean | null>(null)

  const refresh = useCallback(async () => {
    if (modelId === null) return
    setCached(await isCached(modelId))
  }, [modelId])

  useEffect(() => {
    let alive = true
    if (modelId === null) {
      setCached(null)
      return
    }
    // モデルを切り替えた直後に前のモデルの判定を出さない
    setCached(null)
    isCached(modelId).then((c) => {
      if (alive) setCached(c)
    })
    return () => {
      alive = false
    }
  }, [modelId])

  return { cached, refresh }
}
