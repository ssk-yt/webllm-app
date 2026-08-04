/**
 * キャッシュ済みモデルの棚卸しと削除。
 *
 * web-llm は Cache API を `webllm/model`（重み）/ `webllm/config` / `webllm/wasm` に
 * 分けて使い、`caches.open(scope)` でそのまま開く。列挙も削除もこちらから直接できる。
 *
 * **web-llm の削除 API には頼りきらない。** `deleteTensorCache` は索引
 * （`tensor-cache.json`）に載っているシャードだけを消し、**索引自体を消さない**。
 * さらに索引がキャッシュに無いとネットワークに取りに行くので、オフラインや
 * 取得失敗で例外になる。どちらも「押しても消えない」に化ける（#36）。
 */

/** web-llm が使うキャッシュ名の接頭辞 */
const SCOPE_PREFIX = 'webllm/'

/** 重みの索引。これだけが残っているのは、読み込みを試して途中で終わった跡 */
const INDEX_FILE = 'tensor-cache.json'

export interface CachedModel {
  modelId: string
  /** 合計バイト数。**読めなければ null**。0 と混同しない */
  bytes: number | null
  entries: number
  /** 重みが無く索引だけ残っている状態。ダウンロード済みではない */
  indexOnly: boolean
}

/**
 * URL から model_id を割り出す。
 *
 * 重みの URL は `<repo>/resolve/main/params_shard_N.bin` の形なので、
 * `/resolve/` の手前の最後のセグメントがリポジトリ名＝model_id になる。
 * 既知の id と突き合わせないので、prebuilt 外のモデルも同じ規則で拾える。
 */
export function modelIdFromUrl(url: string): string | null {
  const m = url.match(/\/([^/]+)\/resolve\//)
  return m ? m[1] : null
}

async function webllmCacheNames(): Promise<string[]> {
  return (await caches.keys()).filter((n) => n.startsWith(SCOPE_PREFIX))
}

/**
 * キャッシュ済みモデルの一覧。容量の大きい順。
 *
 * **列挙できない環境では null を返す。** 空配列（何も入っていない）と区別する。
 */
export async function listCachedModels(): Promise<CachedModel[] | null> {
  if (typeof caches === 'undefined') return null

  try {
    const acc = new Map<string, { bytes: number | null; entries: number; weights: number }>()

    for (const name of await webllmCacheNames()) {
      const cache = await caches.open(name)
      for (const request of await cache.keys()) {
        const modelId = modelIdFromUrl(request.url)
        if (modelId === null) continue

        const current = acc.get(modelId) ?? { bytes: 0, entries: 0, weights: 0 }
        current.entries += 1
        if (!request.url.endsWith(INDEX_FILE)) current.weights += 1

        const size = await entrySize(cache, request)
        // 1 つでも読めなければ合計は名乗らない。過少な数字を出すほうが害がある
        current.bytes = size === null || current.bytes === null ? null : current.bytes + size

        acc.set(modelId, current)
      }
    }

    return [...acc]
      .map(([modelId, v]) => ({
        modelId,
        bytes: v.bytes,
        entries: v.entries,
        indexOnly: v.weights === 0,
      }))
      .sort((a, b) => (b.bytes ?? 0) - (a.bytes ?? 0) || a.modelId.localeCompare(b.modelId))
  } catch {
    return null
  }
}

/**
 * 1 エントリのバイト数。
 *
 * まず `content-length` を見る。Safari など、キャッシュした応答からこのヘッダが
 * 読めない環境があるので、そのときは `Blob.size` に落とす。**Blob.size はメタデータ
 * なので本体は読み込まれない**（`arrayBuffer()` にすると GB 単位の読み出しが走る）。
 */
async function entrySize(cache: Cache, request: Request): Promise<number | null> {
  const response = await cache.match(request)
  if (!response) return null

  const length = response.headers.get('content-length')
  if (length !== null) {
    const n = Number(length)
    if (Number.isFinite(n)) return n
  }

  try {
    return (await response.blob()).size
  } catch {
    return null
  }
}

export interface DeleteResult {
  /** 実際に消したエントリ数 */
  removed: number
  /** 残ってしまったものがあれば理由。空なら消し切れた */
  problem: string | null
}

/**
 * モデルのキャッシュを消す。
 *
 * **Cache API から URL 単位で直接消す。** web-llm の帳簿（索引）の状態に依存しないので、
 * 索引だけが残っている壊れかけの状態も掃除できる。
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
