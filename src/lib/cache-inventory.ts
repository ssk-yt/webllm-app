/**
 * キャッシュ済みモデルの棚卸し。
 *
 * web-llm は Cache API を 3 つのスコープに分けて使う。
 *
 *   webllm/model    重み（GB 単位。容量のほぼ全部がここ）
 *   webllm/config   設定（KB）
 *   webllm/wasm     コンパイル済みカーネル（5MB 前後）
 *
 * `webllm/model` を列挙すれば**キャッシュ済みのものだけ**が 1 回で分かる。
 * 159 件に `hasModelInCache` を総当たりする必要が無い。
 */

/** 重みが入っているスコープ。容量を知りたいならここだけ見れば足りる */
const MODEL_SCOPE = 'webllm/model'

export interface CachedModel {
  modelId: string
  /** 合計バイト数。**読めなければ null**。0 と混同しない */
  bytes: number | null
  /** シャードの数。容量が読めないときの手掛かりになる */
  entries: number
}

/**
 * URL から model_id を割り出す。
 *
 * 重みの URL は `<repo>/resolve/main/params_shard_N.bin` の形なので、
 * `/resolve/` の手前の最後のセグメントがリポジトリ名＝model_id になる。
 * 既知の id と突き合わせず URL だけから決めるので、prebuilt 外のモデルも拾える。
 */
export function modelIdFromUrl(url: string): string | null {
  const m = url.match(/\/([^/]+)\/resolve\//)
  return m ? m[1] : null
}

/**
 * キャッシュ済みモデルの一覧。容量の大きい順。
 *
 * **列挙できない環境では null を返す。** 空配列と区別する。「キャッシュが無い」のと
 * 「調べられない」のは違う（docs/DESIGN.md）。
 */
export async function listCachedModels(): Promise<CachedModel[] | null> {
  if (typeof caches === 'undefined') return null

  try {
    if (!(await caches.has(MODEL_SCOPE))) return []
    const cache = await caches.open(MODEL_SCOPE)
    const requests = await cache.keys()

    const acc = new Map<string, { bytes: number | null; entries: number }>()

    for (const request of requests) {
      const modelId = modelIdFromUrl(request.url)
      if (modelId === null) continue

      const current = acc.get(modelId) ?? { bytes: 0, entries: 0 }
      current.entries += 1

      const size = await entrySize(cache, request)
      // 1 つでも読めなければ合計は名乗らない。過少な数字を出すほうが害がある
      current.bytes = size === null || current.bytes === null ? null : current.bytes + size

      acc.set(modelId, current)
    }

    return [...acc]
      .map(([modelId, v]) => ({ modelId, bytes: v.bytes, entries: v.entries }))
      .sort((a, b) => (b.bytes ?? 0) - (a.bytes ?? 0) || a.modelId.localeCompare(b.modelId))
  } catch {
    return null
  }
}

/**
 * 1 エントリのバイト数。
 *
 * `content-length` を見る。本体を読むと GB 単位の読み出しが走るので触らない。
 * ヘッダが読めない（opaque な応答など）ときは null にする。
 */
async function entrySize(cache: Cache, request: Request): Promise<number | null> {
  const response = await cache.match(request)
  if (!response) return null
  const length = response.headers.get('content-length')
  if (length === null) return null
  const n = Number(length)
  return Number.isFinite(n) ? n : null
}
