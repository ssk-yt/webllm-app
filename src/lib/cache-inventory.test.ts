import { afterEach, expect, test, vi } from 'vitest'
import { deleteCachedModel, listCachedModels, modelIdFromUrl } from './cache-inventory'

afterEach(() => {
  vi.unstubAllGlobals()
})

const HF = 'https://huggingface.co/mlc-ai'
const shard = (id: string, n: number) => `${HF}/${id}/resolve/main/params_shard_${n}.bin`
const index = (id: string) => `${HF}/${id}/resolve/main/tensor-cache.json`

interface Entry {
  url: string
  /** null なら content-length が読めない。blobSize が代わりに使われる */
  length?: string | null
  blobSize?: number
}

/** Cache API のうち使っている部分だけを差し替える */
function stubCaches(scopes: Record<string, Entry[]> | 'throw') {
  if (scopes === 'throw') {
    vi.stubGlobal('caches', {
      keys: async () => ['webllm/model'],
      open: async () => {
        throw new Error('denied')
      },
    })
    return () => []
  }

  const store = new Map(Object.entries(scopes).map(([k, v]) => [k, [...v]]))

  vi.stubGlobal('caches', {
    // 無関係なキャッシュが混ざっていても拾わない
    keys: async () => [...store.keys(), 'some-other-app'],
    open: async (name: string) => {
      const entries = store.get(name) ?? []
      return {
        keys: async () => entries.map((e) => ({ url: e.url })),
        match: async (req: { url: string }) => {
          const hit = entries.find((e) => e.url === req.url)
          if (!hit) return undefined
          return {
            headers: { get: () => (hit.length === undefined ? '100' : hit.length) },
            blob: async () => {
              if (hit.blobSize === undefined) throw new Error('no blob')
              return { size: hit.blobSize }
            },
          }
        },
        delete: async (req: { url: string }) => {
          const i = entries.findIndex((e) => e.url === req.url)
          if (i < 0) return false
          entries.splice(i, 1)
          return true
        },
      }
    },
  })
  return () => [...store.values()].flat().map((e) => e.url)
}

test('URL から model_id を切り出す', () => {
  expect(modelIdFromUrl(shard('gemma3-1b-it-q4f16_1-MLC', 0))).toBe('gemma3-1b-it-q4f16_1-MLC')
  // prebuilt 外（第三者アカウント）でも同じ規則で取れる
  expect(
    modelIdFromUrl('https://huggingface.co/someone/LFM2.5-1.2B-q4f16_1-MLC/resolve/main/x.bin'),
  ).toBe('LFM2.5-1.2B-q4f16_1-MLC')
  expect(modelIdFromUrl('https://example.com/not-a-model')).toBeNull()
})

test('webllm 以外のキャッシュは見ない', async () => {
  stubCaches({
    'webllm/model': [{ url: shard('A-q4f16_1-MLC', 0), length: '100' }],
    'some-other-app': [{ url: shard('B-q4f16_1-MLC', 0), length: '999' }],
  })
  const models = await listCachedModels()
  expect(models?.map((m) => m.modelId)).toEqual(['A-q4f16_1-MLC'])
})

test('スコープを跨いで model_id ごとに束ねる', async () => {
  stubCaches({
    'webllm/model': [
      { url: shard('A-q4f16_1-MLC', 0), length: '100' },
      { url: shard('A-q4f16_1-MLC', 1), length: '200' },
    ],
    'webllm/config': [
      { url: `${HF}/A-q4f16_1-MLC/resolve/main/mlc-chat-config.json`, length: '5' },
    ],
  })
  expect(await listCachedModels()).toEqual([
    { modelId: 'A-q4f16_1-MLC', bytes: 305, entries: 3, indexOnly: false },
  ])
})

test('索引だけのものは indexOnly になる', async () => {
  // 読み込みを試して途中で終わった跡。ダウンロード済みではない
  stubCaches({
    'webllm/model': [{ url: index('Llama-3.1-70B-Instruct-q3f16_1-MLC'), length: '80' }],
  })
  const models = await listCachedModels()
  expect(models?.[0]).toEqual({
    modelId: 'Llama-3.1-70B-Instruct-q3f16_1-MLC',
    bytes: 80,
    entries: 1,
    indexOnly: true,
  })
})

test('シャードが 1 つでもあれば indexOnly ではない', async () => {
  stubCaches({
    'webllm/model': [
      { url: index('A-q4f16_1-MLC'), length: '80' },
      { url: shard('A-q4f16_1-MLC', 0), length: '100' },
    ],
  })
  expect((await listCachedModels())?.[0].indexOnly).toBe(false)
})

test('content-length が読めなければ Blob.size に落とす', async () => {
  // Safari でヘッダが読めない場合。Blob.size はメタデータなので本体は読まれない
  stubCaches({ 'webllm/model': [{ url: shard('A-q4f16_1-MLC', 0), length: null, blobSize: 4242 }] })
  expect((await listCachedModels())?.[0].bytes).toBe(4242)
})

test('どちらの手段でも読めなければ合計を名乗らない', async () => {
  stubCaches({
    'webllm/model': [
      { url: shard('A-q4f16_1-MLC', 0), length: '100' },
      { url: shard('A-q4f16_1-MLC', 1), length: null },
    ],
  })
  expect((await listCachedModels())?.[0].bytes).toBeNull()
})

test('容量の大きい順に並ぶ', async () => {
  stubCaches({
    'webllm/model': [
      { url: shard('small-q4f16_1-MLC', 0), length: '10' },
      { url: shard('big-q4f16_1-MLC', 0), length: '9999' },
    ],
  })
  expect((await listCachedModels())?.map((m) => m.modelId)).toEqual([
    'big-q4f16_1-MLC',
    'small-q4f16_1-MLC',
  ])
})

test('何も入っていなければ空。null にはしない', async () => {
  stubCaches({})
  expect(await listCachedModels()).toEqual([])
})

test('列挙できなければ null。空と区別する', async () => {
  stubCaches('throw')
  expect(await listCachedModels()).toBeNull()
})

test('Cache API が無い環境でも壊れない', async () => {
  vi.stubGlobal('caches', undefined)
  expect(await listCachedModels()).toBeNull()
  expect((await deleteCachedModel('a')).removed).toBe(0)
})

test('削除は索引ごと消す。web-llm の API は索引を残す（#36）', async () => {
  const remaining = stubCaches({
    'webllm/model': [
      { url: index('A-q4f16_1-MLC'), length: '80' },
      { url: shard('A-q4f16_1-MLC', 0), length: '100' },
      { url: shard('B-q4f16_1-MLC', 0), length: '100' },
    ],
    'webllm/wasm': [{ url: `${HF}/A-q4f16_1-MLC/resolve/main/lib.wasm`, length: '50' }],
  })

  const result = await deleteCachedModel('A-q4f16_1-MLC')
  expect(result).toEqual({ removed: 3, problem: null })
  // 他のモデルは巻き添えにしない
  expect(remaining()).toEqual([shard('B-q4f16_1-MLC', 0)])
  expect((await listCachedModels())?.map((m) => m.modelId)).toEqual(['B-q4f16_1-MLC'])
})

test('消すものが無ければ 0 を返す。例外にしない', async () => {
  stubCaches({ 'webllm/model': [{ url: shard('B-q4f16_1-MLC', 0), length: '1' }] })
  expect(await deleteCachedModel('A-q4f16_1-MLC')).toEqual({ removed: 0, problem: null })
})

test('削除が失敗したら理由を返す', async () => {
  stubCaches('throw')
  const r = await deleteCachedModel('A-q4f16_1-MLC')
  expect(r.removed).toBe(0)
  expect(r.problem).toContain('denied')
})
