import { expect, test } from 'vitest'
import { type ModelChoice, PHASE1_MODEL, selectVariant } from './models'

test('shader-f16 があれば f16 版', () => {
  expect(selectVariant(PHASE1_MODEL, true).id).toBe('Llama-3.2-1B-Instruct-q4f16_1-MLC')
})

test('shader-f16 が無ければ f32 版に落とす', () => {
  const v = selectVariant(PHASE1_MODEL, false)
  expect(v.id).toBe('Llama-3.2-1B-Instruct-q4f32_1-MLC')
  // f32 は容量が 20〜25% 増える。1B なら 879MB → 1129MB
  expect(v.vramMB).toBeGreaterThan(PHASE1_MODEL.f16.vramMB)
})

test('f32 版が無いモデルは f16 のまま返す。選ばせないようにはしない', () => {
  const f16Only: ModelChoice = {
    key: 'qwen3.5-2b',
    label: 'Qwen3.5 2B',
    f16: { id: 'Qwen3.5-2B-q4f16_1-MLC', vramMB: 2245 },
    contextWindow: 4096,
    note: 'f16 のみ',
  }
  expect(selectVariant(f16Only, false).id).toBe('Qwen3.5-2B-q4f16_1-MLC')
})
