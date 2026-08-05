import { afterEach, expect, test, vi } from 'vitest'
import {
  deleteAllCaches,
  deleteCachedModel,
  listCachedModels,
  modelIdFromUrl,
} from './cache-inventory'

afterEach(() => {
  vi.unstubAllGlobals()
})

const HF = 'https://huggingface.co/mlc-ai'
const shard = (id: string, n: number) => `${HF}/${id}/resolve/main/params_shard_${n}.bin`
const index = (id: string) => `${HF}/${id}/resolve/main/tensor-cache.json`

/** ボディに触ったら分かるように、match と blob を仕込んで数える */
const touched = { match: 0, blob: 0 }

function stubCaches(scopes: Record<string, string[]> | 'throw') {
  touched.match = 0
  touched.blob = 0

  if (scopes === 'throw') {
    vi.stubGlobal('caches', {
      keys: async () => ['webllm/model'],
      open: async () => {
        throw new Error('denied')
      },
      delete: async () => {
        throw new Error('denied')
      },
    })
    return { names: () => [], urls: () => [] }
  }

  const store = new Map(Object.entries(scopes).map(([k, v]) => [k, [...v]]))

  vi.stubGlobal('caches', {
    // 無関係なキャッシュが混ざっていても拾わない
    keys: async () => [...store.keys(), 'some-other-app'],
    open: async (name: string) => {
      const urls = store.get(name) ?? []
      return {
        keys: async () => urls.map((url) => ({ url })),
        match: async () => {
          touched.match += 1
          return {
            blob: async () => {
              touched.blob += 1
              return { size: 0 }
            },
          }
        },
        delete: async (req: { url: string }) => {
          const i = urls.indexOf(req.url)
          if (i < 0) return false
          urls.splice(i, 1)
          return true
        },
      }
    },
    delete: async (name: string) => store.delete(name),
  })
  return { names: () => [...store.keys()], urls: () => [...store.values()].flat() }
}

test('URL から model_id を切り出す', () => {
  expect(modelIdFromUrl(shard('gemma3-1b-it-q4f16_1-MLC', 0))).toBe('gemma3-1b-it-q4f16_1-MLC')
  expect(
    modelIdFromUrl('https://huggingface.co/someone/LFM2.5-1.2B-q4f16_1-MLC/resolve/main/x.bin'),
  ).toBe('LFM2.5-1.2B-q4f16_1-MLC')
  expect(modelIdFromUrl('https://example.com/not-a-model')).toBeNull()
})

test('列挙でストレージのボディに触らない（#38 の再発防止）', async () => {
  stubCaches({
    'webllm/model': [shard('gemma3-1b-it-q4f16_1-MLC', 0), shard('gemma3-1b-it-q4f16_1-MLC', 1)],
  })
  await listCachedModels()
  // match も blob も呼ばない。ここが端末を固めた原因だった
  expect(touched.match).toBe(0)
  expect(touched.blob).toBe(0)
})

test('サイズは prebuilt の既知の値から引く。実測しない', async () => {
  stubCaches({ 'webllm/model': [shard('gemma3-1b-it-q4f16_1-MLC', 0)] })
  const models = await listCachedModels()
  expect(models?.[0]).toEqual({
    modelId: 'gemma3-1b-it-q4f16_1-MLC',
    approxMB: 711,
    entries: 1,
    indexOnly: false,
  })
})

test('prebuilt に無い model_id は null。0 と混同しない', async () => {
  stubCaches({ 'webllm/model': [shard('LFM2.5-1.2B-Instruct-q4f16_1-MLC', 0)] })
  expect((await listCachedModels())?.[0].approxMB).toBeNull()
})

test('webllm 以外のキャッシュは見ない', async () => {
  stubCaches({
    'webllm/model': [shard('gemma3-1b-it-q4f16_1-MLC', 0)],
    'some-other-app': [shard('Llama-3.2-1B-Instruct-q4f16_1-MLC', 0)],
  })
  expect((await listCachedModels())?.map((m) => m.modelId)).toEqual(['gemma3-1b-it-q4f16_1-MLC'])
})

test('スコープを跨いで束ね、概算の大きい順に並ぶ', async () => {
  stubCaches({
    'webllm/model': [
      shard('gemma3-1b-it-q4f16_1-MLC', 0),
      shard('Llama-3.2-1B-Instruct-q4f16_1-MLC', 0),
    ],
    'webllm/wasm': [`${HF}/gemma3-1b-it-q4f16_1-MLC/resolve/main/lib.wasm`],
  })
  const models = await listCachedModels()
  // Llama 879MB > gemma3 711MB
  expect(models?.map((m) => m.modelId)).toEqual([
    'Llama-3.2-1B-Instruct-q4f16_1-MLC',
    'gemma3-1b-it-q4f16_1-MLC',
  ])
  expect(models?.[1].entries).toBe(2)
})

test('索引だけなら indexOnly', async () => {
  stubCaches({ 'webllm/model': [index('Llama-3.1-70B-Instruct-q3f16_1-MLC')] })
  expect((await listCachedModels())?.[0].indexOnly).toBe(true)
})

test('シャードが 1 つでもあれば indexOnly ではない', async () => {
  stubCaches({
    'webllm/model': [index('gemma3-1b-it-q4f16_1-MLC'), shard('gemma3-1b-it-q4f16_1-MLC', 0)],
  })
  expect((await listCachedModels())?.[0].indexOnly).toBe(false)
})

test('何も入っていなければ空。null にはしない', async () => {
  stubCaches({})
  expect(await listCachedModels()).toEqual([])
})

test('調べられなければ null。空と区別する', async () => {
  stubCaches('throw')
  expect(await listCachedModels()).toBeNull()
})

test('Cache API が無い環境でも壊れない', async () => {
  vi.stubGlobal('caches', undefined)
  expect(await listCachedModels()).toBeNull()
  expect((await deleteCachedModel('a')).removed).toBe(0)
  expect((await deleteAllCaches()).removed).toBe(0)
})

test('削除は索引ごと消し、他のモデルを巻き添えにしない', async () => {
  const store = stubCaches({
    'webllm/model': [
      index('gemma3-1b-it-q4f16_1-MLC'),
      shard('gemma3-1b-it-q4f16_1-MLC', 0),
      shard('Llama-3.2-1B-Instruct-q4f16_1-MLC', 0),
    ],
    'webllm/wasm': [`${HF}/gemma3-1b-it-q4f16_1-MLC/resolve/main/lib.wasm`],
  })
  expect(await deleteCachedModel('gemma3-1b-it-q4f16_1-MLC')).toEqual({
    removed: 3,
    problem: null,
  })
  expect(store.urls()).toEqual([shard('Llama-3.2-1B-Instruct-q4f16_1-MLC', 0)])
})

test('消すものが無ければ 0。例外にしない', async () => {
  stubCaches({ 'webllm/model': [shard('Llama-3.2-1B-Instruct-q4f16_1-MLC', 0)] })
  expect(await deleteCachedModel('gemma3-1b-it-q4f16_1-MLC')).toEqual({
    removed: 0,
    problem: null,
  })
})

test('全消去はスコープ単位。エントリを反復しない', async () => {
  const store = stubCaches({
    'webllm/model': [shard('a-q4f16_1-MLC', 0), shard('b-q4f16_1-MLC', 0)],
    'webllm/config': [`${HF}/a-q4f16_1-MLC/resolve/main/mlc-chat-config.json`],
    'some-other-app': [shard('c-q4f16_1-MLC', 0)],
  })
  const r = await deleteAllCaches()
  // webllm の 2 スコープだけ消える
  expect(r).toEqual({ removed: 2, problem: null })
  expect(store.names()).toEqual(['some-other-app'])
})

test('削除が失敗したら理由を返す', async () => {
  stubCaches('throw')
  expect((await deleteCachedModel('a')).problem).toContain('denied')
  expect((await deleteAllCaches()).problem).toContain('denied')
})
