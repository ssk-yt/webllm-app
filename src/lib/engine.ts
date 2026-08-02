import type { ChatOptions, InitProgressReport, WebWorkerMLCEngine } from '@mlc-ai/web-llm'

/**
 * ワーカーの生成。
 *
 * `new URL(..., import.meta.url)` の形で書くと Vite が静的ビルドでも
 * ワーカーを独立したチャンクとして出す。文字列のパスにするとバンドルから漏れる。
 */
export function createMlcWorker(): Worker {
  return new Worker(new URL('../workers/mlc.worker.ts', import.meta.url), {
    type: 'module',
  })
}

/**
 * `@mlc-ai/web-llm` はメインスレッド側からも動的に読む。
 *
 * このパッケージには TVM のランタイムが同梱されていてビルドすると約 6MB になる。
 * サブパスの export が無いので、静的に import すると推論に使わないメインスレッド側の
 * チャンクにも丸ごと入り、初期ロードが 275KB から 6MB に膨らむ。低スペック端末での
 * ロード時間を測るのが目的なのに、その計測の手前で無駄な 6MB を配るのは筋が悪い。
 */
const loadWebLlm = () => import('@mlc-ai/web-llm')

export type EngineProgress = InitProgressReport

export async function createEngine(
  modelId: string,
  onProgress: (report: EngineProgress) => void,
  chatOpts?: ChatOptions,
): Promise<WebWorkerMLCEngine> {
  const { CreateWebWorkerMLCEngine } = await loadWebLlm()
  return CreateWebWorkerMLCEngine(
    createMlcWorker(),
    modelId,
    { initProgressCallback: onProgress },
    chatOpts,
  )
}

/** ロード前に呼んで初回かどうかを見分ける。2 回目が速いことの確認に要る */
export async function isCached(modelId: string): Promise<boolean> {
  try {
    const { hasModelInCache } = await loadWebLlm()
    return await hasModelInCache(modelId)
  } catch {
    // Cache API が使えない環境（プライベートウィンドウなど）では判定できないだけ
    return false
  }
}
