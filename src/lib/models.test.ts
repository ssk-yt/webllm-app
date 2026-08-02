import { expect, test } from 'vitest'
import {
  DEFAULT_MODEL_KEY,
  findModel,
  looksTooLarge,
  MODEL_CHOICES,
  type ModelChoice,
  quantizationOf,
  selectVariant,
} from './models'

const llama1b = findModel('llama-3.2-1b')
const gemma3 = findModel('gemma3-1b')

test('shader-f16 があれば f16 版', () => {
  expect(selectVariant(llama1b, true).id).toBe('Llama-3.2-1B-Instruct-q4f16_1-MLC')
})

test('shader-f16 が無ければ f32 版に落とす', () => {
  const v = selectVariant(llama1b, false)
  expect(v.id).toBe('Llama-3.2-1B-Instruct-q4f32_1-MLC')
  // f32 は容量が 20〜25% 増える。1B なら 879MB → 1129MB
  expect(v.vramMB).toBeGreaterThan(llama1b.f16.vramMB)
})

test('f32 版が無いモデルは f16 のまま返す。選ばせないようにはしない', () => {
  // Gemma 3 1B は prebuilt に f16 版しか無い
  expect(gemma3.f32).toBeUndefined()
  expect(selectVariant(gemma3, false).id).toBe('gemma3-1b-it-q4f16_1-MLC')
})

test('既定は iPhone の予算内で日本語を試せるものにする', () => {
  expect(DEFAULT_MODEL_KEY).toBe('gemma3-1b')
  expect(findModel(DEFAULT_MODEL_KEY).f16.vramMB).toBeLessThan(llama1b.f16.vramMB)
})

test('知らない key は先頭に落とす', () => {
  expect(findModel('nope')).toBe(MODEL_CHOICES[0])
})

test('必要 VRAM の小さい順に並んでいる', () => {
  const sizes = MODEL_CHOICES.map((m) => m.f16.vramMB)
  expect(sizes).toEqual([...sizes].sort((a, b) => a - b))
})

test('パラメータ数と必要 VRAM は対応しない', () => {
  // 0.6B が 1B より大きい。語彙サイズと KV キャッシュが効くため
  expect(findModel('qwen3-0.6b').f16.vramMB).toBeGreaterThan(llama1b.f16.vramMB)
  expect(gemma3.f16.vramMB).toBeLessThan(llama1b.f16.vramMB)
})

test('Gemma 3 は web-llm の window 検証 3 つを全て満たす組を渡す（#23）', () => {
  // 1. 両方が正だと WindowSizeConfigurationError
  expect(gemma3.chatOpts?.context_window_size).toBe(-1)
  // 3. どちらも -1 だと WindowSizeSpecificationError
  expect(gemma3.chatOpts?.sliding_window_size).toBe(512)
  // 2. sliding window を使うなら 0 以上でないと AttentionSinkSizeError
  expect(gemma3.chatOpts?.attention_sink_size).toBe(0)
})

test('実際に効くコンテキスト長を持つ。prebuilt の 4096 ではない', () => {
  // 512 と 4096 を並べて tok/s を比較すると意味が壊れる
  expect(gemma3.contextWindow).toBe(512)
  expect(llama1b.contextWindow).toBe(4096)
})

test('sliding window を使わないモデルは chatOpts を持たない', () => {
  for (const m of MODEL_CHOICES.filter((m) => m.key !== 'gemma3-1b')) {
    expect(m.chatOpts).toBeUndefined()
  }
})

test('quantizationOf が model_id からサフィックスを切り出す', () => {
  expect(quantizationOf('Llama-3.2-1B-Instruct-q4f16_1-MLC')).toBe('q4f16_1')
  expect(quantizationOf('SmolLM2-360M-Instruct-q4f32_1-MLC')).toBe('q4f32_1')
  expect(quantizationOf('Llama-3.1-70B-Instruct-q3f16_1-MLC')).toBe('q3f16_1')
  expect(quantizationOf('なにか変な文字列')).toBe('unknown')
})

test('deviceMemory が取れない端末では大きすぎる判定をしない', () => {
  const huge: ModelChoice = {
    key: 'x',
    label: 'x',
    f16: { id: 'x-q4f16_1-MLC', vramMB: 31153 },
    contextWindow: 4096,
    note: '',
  }
  // iOS Safari がこれ。判定できないことを「載る」と誤読させないのは UI 側の仕事
  expect(looksTooLarge(huge.f16, undefined)).toBe(false)
})

test('deviceMemory の半分を超えたら大きすぎると見なす', () => {
  expect(looksTooLarge({ id: 'x', vramMB: 1895 }, 8)).toBe(false)
  expect(looksTooLarge({ id: 'x', vramMB: 1895 }, 2)).toBe(true)
})
