import { useCallback, useEffect, useState } from 'react'
import { isCached } from '#/lib/engine'
import type { ModelChoice } from '#/lib/models'
import { selectVariant } from '#/lib/models'

/**
 * 一覧にキャッシュ済みバッジを出すための状態。
 *
 * key -> キャッシュ済みか。判定中は key が入っていない。
 */
export type CacheStatus = Record<string, boolean>

export function useCachedModels(choices: ModelChoice[], hasF16: boolean | null) {
  const [status, setStatus] = useState<CacheStatus>({})

  const refresh = useCallback(async () => {
    if (hasF16 === null) return
    const entries = await Promise.all(
      choices.map(async (c) => [c.key, await isCached(selectVariant(c, hasF16).id)] as const),
    )
    setStatus(Object.fromEntries(entries))
  }, [choices, hasF16])

  useEffect(() => {
    let alive = true
    if (hasF16 === null) return
    Promise.all(
      choices.map(async (c) => [c.key, await isCached(selectVariant(c, hasF16).id)] as const),
    ).then((entries) => {
      if (alive) setStatus(Object.fromEntries(entries))
    })
    return () => {
      alive = false
    }
  }, [choices, hasF16])

  return { status, refresh }
}
