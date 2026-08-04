import type {
  AppConfig,
  ChatOptions,
  InitProgressReport,
  WebWorkerMLCEngine,
} from '@mlc-ai/web-llm'
import { type DeleteResult, deleteCachedModel } from './cache-inventory'
import { CUSTOM_RECORDS } from './custom-models'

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

/**
 * prebuilt に自前の追加分を足した設定。
 *
 * 追加分を読むだけでなく `hasModelInCache` にも同じものを渡す必要がある。渡さないと
 * prebuilt に無い model_id のキャッシュ判定ができない。
 */
async function appConfigWithCustom(): Promise<AppConfig> {
  const { prebuiltAppConfig } = await loadWebLlm()
  return {
    ...prebuiltAppConfig,
    model_list: [...prebuiltAppConfig.model_list, ...CUSTOM_RECORDS],
  }
}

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
    { appConfig: await appConfigWithCustom(), initProgressCallback: onProgress },
    chatOpts,
  )
}

/**
 * 既存のエンジンで別のモデルに差し替える。
 *
 * `appConfig` はエンジンの生成時に渡した分しか効かないので、切り替えのたびに入れ直す。
 */
export async function reloadEngine(
  engine: WebWorkerMLCEngine,
  modelId: string,
  chatOpts?: ChatOptions,
): Promise<void> {
  engine.setAppConfig(await appConfigWithCustom())
  await engine.reload(modelId, chatOpts)
}

/**
 * キャッシュから消す。
 *
 * 初回ロードの挙動を測り直すために要る。一度キャッシュに入ると、いちばん落ちやすい
 * 経路（初回ダウンロード）を二度と踏めなくなる（#19）。
 *
 * **web-llm の API を呼んだあと、Cache API から直接掃除する。** 前者は索引
 * （`tensor-cache.json`）に載っているシャードしか消さず索引自体を残すうえ、索引が
 * キャッシュに無いとネットワークに取りに行って失敗しうる。後者が実際の消し手であり、
 * 前者は config / wasm スコープの取りこぼしを拾うための best effort である（#36）。
 */
export async function deleteModel(modelId: string): Promise<DeleteResult> {
  try {
    const { deleteModelAllInfoInCache } = await loadWebLlm()
    await deleteModelAllInfoInCache(modelId, await appConfigWithCustom())
  } catch {
    // 失敗しても続ける。実際に消すのは次の行
  }
  return deleteCachedModel(modelId)
}

/** ロード前に呼んで初回かどうかを見分ける。2 回目が速いことの確認に要る */
export async function isCached(modelId: string): Promise<boolean> {
  try {
    const { hasModelInCache } = await loadWebLlm()
    return await hasModelInCache(modelId, await appConfigWithCustom())
  } catch {
    // Cache API が使えない環境（プライベートウィンドウなど）では判定できないだけ
    return false
  }
}
