import type { WebWorkerMLCEngine } from '@mlc-ai/web-llm'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createEngine, isCached, reloadEngine } from '#/lib/engine'
import type { ModelChoice, ModelVariant } from '#/lib/models'
import { selectVariant } from '#/lib/models'

export type EngineState =
  | { phase: 'idle' }
  | {
      phase: 'loading'
      variant: ModelVariant
      fromCache: boolean
      /** 0..1。WebLLM の initProgressCallback が返す値 */
      progress: number
      text: string
    }
  | {
      phase: 'ready'
      variant: ModelVariant
      fromCache: boolean
      durationMs: number
    }
  | { phase: 'error'; variant: ModelVariant | null; message: string }

export interface UseMlcEngine {
  state: EngineState
  engine: WebWorkerMLCEngine | null
  load: (choice: ModelChoice, hasF16: boolean) => Promise<void>
}

/**
 * ロードは自動で始めない。初回は数百 MB から 2GB 弱のダウンロードが走るので、
 * 明示の操作を要る形にする。
 */
export function useMlcEngine(): UseMlcEngine {
  const [state, setState] = useState<EngineState>({ phase: 'idle' })
  const engineRef = useRef<WebWorkerMLCEngine | null>(null)
  const aliveRef = useRef(true)

  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
      // ワーカーを放置すると GPU のバッファを掴んだままになる
      engineRef.current?.unload().catch(() => {})
      engineRef.current = null
    }
  }, [])

  const load = useCallback(async (choice: ModelChoice, hasF16: boolean) => {
    const variant = selectVariant(choice, hasF16)
    const fromCache = await isCached(variant.id)
    // 経過時間はここから測る。Phase 2 の測定レコードもこの地点を起点にする
    const startedAt = performance.now()

    const onProgress = (progress: number, text: string) => {
      if (!aliveRef.current) return
      setState({ phase: 'loading', variant, fromCache, progress, text })
    }

    onProgress(0, '起動中…')

    try {
      const existing = engineRef.current
      if (existing) {
        // ワーカーを作り直さず reload で差し替える。前のモデルの GPU バッファは
        // WebLLM 側で解放されるので、二重に確保した状態を経由しない
        existing.setInitProgressCallback((r) => onProgress(r.progress, r.text))
        await reloadEngine(existing, variant.id, choice.chatOpts)
      } else {
        const engine = await createEngine(
          variant.id,
          (r) => onProgress(r.progress, r.text),
          choice.chatOpts,
        )
        if (!aliveRef.current) {
          await engine.unload().catch(() => {})
          return
        }
        engineRef.current = engine
      }

      if (!aliveRef.current) return
      setState({
        phase: 'ready',
        variant,
        fromCache,
        durationMs: Math.round(performance.now() - startedAt),
      })
    } catch (e) {
      if (!aliveRef.current) return
      setState({
        phase: 'error',
        variant,
        message: e instanceof Error ? e.message : String(e),
      })
    }
  }, [])

  return { state, engine: engineRef.current, load }
}
