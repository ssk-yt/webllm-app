import { PREBUILT } from './prebuilt.generated'

/**
 * キャッシュ済みモデルの棚卸しと削除。
 *
 * web-llm は Cache API を `webllm/model`（重み）/ `webllm/config` / `webllm/wasm` に
 * 分けて使い、`caches.open(scope)` でそのまま開く。
 *
 * ## ストレージを読まない
 *
 * 一度、サイズを実測しようとして `cache.match()` を件数分呼び、さらに
 * `response.blob()` でボディに触る実装にした。7.1GB のキャッシュを持つ iPhone で
 * それが終わらなくなり、**モデルが読み込めなくなった**（#38）。`Blob.size` 自体は
 * メタデータだが、`blob()` はボディを消費する。
 *
 * ここでは **`cache.keys()` しか使わない。** 返るのは Request だけなので実体に触らない。
 * サイズは prebuilt の既知の値から引く。実測ではないので「概算」として扱う。
 * 実測の合計は `navigator.storage.estimate()` が別に出している。
 */

const SCOPE_PREFIX = 'webllm/'

/** 重みの索引。これだけが残っているのは、読み込みを試して途中で終わった跡 */
const INDEX_FILE = 'tensor-cache.json'

/** model_id → prebuilt の必要 VRAM（MB）。サイズの概算に使う */
const KNOWN_MB = new Map(PREBUILT.map((e) => [e.id, e.vramMB]))

export interface CachedModel {
  modelId: string
  /**
   * 概算の MB。**実測ではない。** prebuilt の必要 VRAM を引いただけで、
   * 知らない model_id なら null。
   */
  approxMB: number | null
  entries: number
  /** 重みが無く索引だけ残っている状態。ダウンロード済みではない */
  indexOnly: boolean
}

/**
 * URL から model_id を割り出す。
 *
 * 重みの URL は `<repo>/resolve/main/params_shard_N.bin` の形なので、
 * `/resolve/` の手前の最後のセグメントがリポジトリ名＝model_id になる。
 */
export function modelIdFromUrl(url: string): string | null {
  const m = url.match(/\/([^/]+)\/resolve\//)
  return m ? m[1] : null
}

async function webllmCacheNames(): Promise<string[]> {
  return (await caches.keys()).filter((n) => n.startsWith(SCOPE_PREFIX))
}

/**
 * キャッシュ済みモデルの一覧。概算の大きい順。
 *
 * **列挙できない環境では null を返す。** 空配列（何も入っていない）と区別する。
 */
export async function listCachedModels(): Promise<CachedModel[] | null> {
  if (typeof caches === 'undefined') return null

  try {
    const acc = new Map<string, { entries: number; weights: number }>()

    for (const name of await webllmCacheNames()) {
      const cache = await caches.open(name)
      // keys() だけ。match() も blob() も呼ばない（#38）
      for (const request of await cache.keys()) {
        const modelId = modelIdFromUrl(request.url)
        if (modelId === null) continue

        const current = acc.get(modelId) ?? { entries: 0, weights: 0 }
        current.entries += 1
        if (!request.url.endsWith(INDEX_FILE)) current.weights += 1
        acc.set(modelId, current)
      }
    }

    return [...acc]
      .map(([modelId, v]) => ({
        modelId,
        approxMB: KNOWN_MB.get(modelId) ?? null,
        entries: v.entries,
        indexOnly: v.weights === 0,
      }))
      .sort((a, b) => (b.approxMB ?? 0) - (a.approxMB ?? 0) || a.modelId.localeCompare(b.modelId))
  } catch {
    return null
  }
}

export interface DeleteResult {
  /** 実際に消したエントリ数 */
  removed: number
  /** 消せなかった理由。null なら成功 */
  problem: string | null
}

/**
 * モデルのキャッシュを消す。
 *
 * **Cache API から URL 単位で直接消す。** web-llm の `deleteTensorCache` は索引
 * （`tensor-cache.json`）に載っているシャードしか消さず**索引自体を残す**うえ、索引が
 * キャッシュに無いとネットワークに取りに行って失敗しうる。どちらも「押しても消えない」
 * に化ける（#36 で実際に踏んだ）。
 */
export async function deleteCachedModel(modelId: string): Promise<DeleteResult> {
  if (typeof caches === 'undefined') {
    return { removed: 0, problem: 'このブラウザでは Cache API を操作できない' }
  }

  try {
    let removed = 0
    for (const name of await webllmCacheNames()) {
      const cache = await caches.open(name)
      for (const request of await cache.keys()) {
        if (modelIdFromUrl(request.url) !== modelId) continue
        if (await cache.delete(request)) removed += 1
      }
    }
    return { removed, problem: null }
  } catch (e) {
    return { removed: 0, problem: e instanceof Error ? e.message : String(e) }
  }
}

/**
 * キャッシュを丸ごと捨てる。
 *
 * **スコープ単位で消すので列挙も反復もしない。** 呼び出しは 3 回程度で終わり、
 * 何 GB 入っていても原理的に重くならない。個別削除より確実で速い。
 */
export async function deleteAllCaches(): Promise<DeleteResult> {
  if (typeof caches === 'undefined') {
    return { removed: 0, problem: 'このブラウザでは Cache API を操作できない' }
  }

  try {
    let removed = 0
    for (const name of await webllmCacheNames()) {
      if (await caches.delete(name)) removed += 1
    }
    return { removed, problem: null }
  } catch (e) {
    return { removed: 0, problem: e instanceof Error ? e.message : String(e) }
  }
}
