import { afterEach, expect, test, vi } from 'vitest'
import { listCachedModels, modelIdFromUrl } from './cache-inventory'

afterEach(() => {
  vi.unstubAllGlobals()
})

const HF = 'https://huggingface.co/mlc-ai'

/** Cache API の必要な部分だけを差し替える */
function stubCaches(entries: { url: string; length: string | null }[] | 'throw' | 'absent') {
  if (entries === 'absent') {
    vi.stubGlobal('caches', { has: async () => false })
    return
  }
  if (entries === 'throw') {
    vi.stubGlobal('caches', {
      has: async () => true,
      open: async () => {
        throw new Error('denied')
      },
    })
    return
  }
  vi.stubGlobal('caches', {
    has: async () => true,
    open: async () => ({
      keys: async () => entries.map((e) => ({ url: e.url })),
      match: async (req: { url: string }) => {
        const hit = entries.find((e) => e.url === req.url)
        if (!hit) return undefined
        return { headers: { get: () => hit.length } }
      },
    }),
  })
}

test('URL から model_id を切り出す', () => {
  expect(modelIdFromUrl(`${HF}/gemma3-1b-it-q4f16_1-MLC/resolve/main/params_shard_0.bin`)).toBe(
    'gemma3-1b-it-q4f16_1-MLC',
  )
  // prebuilt 外（第三者アカウント）でも同じ規則で取れる
  expect(
    modelIdFromUrl('https://huggingface.co/someone/LFM2.5-1.2B-q4f16_1-MLC/resolve/main/x.bin'),
  ).toBe('LFM2.5-1.2B-q4f16_1-MLC')
  expect(modelIdFromUrl('https://example.com/not-a-model')).toBeNull()
})

test('シャードを model_id ごとに束ねて合計する', async () => {
  stubCaches([
    { url: `${HF}/A-q4f16_1-MLC/resolve/main/params_shard_0.bin`, length: '100' },
    { url: `${HF}/A-q4f16_1-MLC/resolve/main/params_shard_1.bin`, length: '200' },
    { url: `${HF}/B-q4f16_1-MLC/resolve/main/params_shard_0.bin`, length: '50' },
  ])
  const models = await listCachedModels()
  expect(models).toEqual([
    { modelId: 'A-q4f16_1-MLC', bytes: 300, entries: 2 },
    { modelId: 'B-q4f16_1-MLC', bytes: 50, entries: 1 },
  ])
})

test('容量の大きい順に並ぶ', async () => {
  stubCaches([
    { url: `${HF}/small-q4f16_1-MLC/resolve/main/a.bin`, length: '10' },
    { url: `${HF}/big-q4f16_1-MLC/resolve/main/a.bin`, length: '9999' },
  ])
  expect((await listCachedModels())?.map((m) => m.modelId)).toEqual([
    'big-q4f16_1-MLC',
    'small-q4f16_1-MLC',
  ])
})

test('1 つでも容量が読めなければ合計を名乗らない', async () => {
  // 過少な数字を出すほうが害がある
  stubCaches([
    { url: `${HF}/A-q4f16_1-MLC/resolve/main/params_shard_0.bin`, length: '100' },
    { url: `${HF}/A-q4f16_1-MLC/resolve/main/params_shard_1.bin`, length: null },
  ])
  const models = await listCachedModels()
  expect(models).toEqual([{ modelId: 'A-q4f16_1-MLC', bytes: null, entries: 2 }])
})

test('キャッシュが無ければ空。null にはしない', async () => {
  stubCaches('absent')
  expect(await listCachedModels()).toEqual([])
})

test('列挙できなければ null。空と区別する', async () => {
  stubCaches('throw')
  expect(await listCachedModels()).toBeNull()
})

test('Cache API が無い環境でも壊れない', async () => {
  vi.stubGlobal('caches', undefined)
  expect(await listCachedModels()).toBeNull()
})

test('model_id を割り出せない URL は無視する', async () => {
  stubCaches([
    { url: 'https://example.com/junk', length: '100' },
    { url: `${HF}/A-q4f16_1-MLC/resolve/main/a.bin`, length: '5' },
  ])
  expect(await listCachedModels()).toEqual([{ modelId: 'A-q4f16_1-MLC', bytes: 5, entries: 1 }])
})
