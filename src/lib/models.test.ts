import { expect, test } from 'vitest'
import {
  buildModelChoices,
  DEFAULT_MODEL_KEY,
  findModel,
  looksTooLarge,
  MODEL_CHOICES,
  type ModelChoice,
  parseModelId,
  quantizationOf,
  selectVariant,
} from './models'
import { PREBUILT, WEB_LLM_VERSION } from './prebuilt.generated'

const llama1b = findModel('Llama-3.2-1B-Instruct')
const gemma3 = findModel('gemma3-1b-it')

test('生成物が package.json の web-llm と同じバージョンで作られている', () => {
  // ずれたら model lib の URL も変わっている可能性がある（docs/models.md）
  expect(WEB_LLM_VERSION).toBe('0.2.84')
  expect(PREBUILT.length).toBeGreaterThan(100)
})

test('parseModelId が量子化と 1k を切り分ける', () => {
  expect(parseModelId('Llama-3.2-1B-Instruct-q4f16_1-MLC')).toEqual({
    base: 'Llama-3.2-1B-Instruct',
    quant: 'q4f16_1',
    short: false,
  })
  expect(parseModelId('Llama-3.1-8B-Instruct-q4f16_1-MLC-1k')).toEqual({
    base: 'Llama-3.1-8B-Instruct',
    quant: 'q4f16_1',
    short: true,
  })
  expect(parseModelId('Llama-3.1-70B-Instruct-q3f16_1-MLC')?.quant).toBe('q3f16_1')
  expect(parseModelId('なにか変な文字列')).toBeNull()
})

test('f16 版と f32 版がひとつの選択肢にまとまる', () => {
  expect(llama1b.f16.id).toBe('Llama-3.2-1B-Instruct-q4f16_1-MLC')
  expect(llama1b.f32?.id).toBe('Llama-3.2-1B-Instruct-q4f32_1-MLC')
})

test('同じ精度に複数の量子化があれば必要 VRAM の小さいほうを採る', () => {
  // Llama-3.2-1B には q4f16_1 (879MB) と q0f16 (2573MB) がある
  expect(llama1b.f16.vramMB).toBe(879)
})

test('q3 しか無いモデルも f16 として拾える', () => {
  const l70 = findModel('Llama-3.1-70B-Instruct')
  expect(l70.f16.id).toBe('Llama-3.1-70B-Instruct-q3f16_1-MLC')
  expect(l70.f32).toBeUndefined()
})

test('-1k 版は別の選択肢として残る。必要 VRAM が変わるため', () => {
  const full = findModel('Llama-3.1-8B-Instruct')
  const short = findModel('Llama-3.1-8B-Instruct-1k')
  expect(short.key).toBe('Llama-3.1-8B-Instruct-1k')
  expect(short.contextWindow).toBe(1024)
  expect(full.contextWindow).toBe(4096)
  expect(short.f16.vramMB).toBeLessThan(full.f16.vramMB)
})

test('shader-f16 があれば f16 版', () => {
  expect(selectVariant(llama1b, true).id).toBe('Llama-3.2-1B-Instruct-q4f16_1-MLC')
})

test('shader-f16 が無ければ f32 版に落とす', () => {
  const v = selectVariant(llama1b, false)
  expect(v.id).toBe('Llama-3.2-1B-Instruct-q4f32_1-MLC')
  expect(v.vramMB).toBeGreaterThan(llama1b.f16.vramMB)
})

test('f32 版が無いモデルは f16 のまま返す。選ばせないようにはしない', () => {
  expect(gemma3.f32).toBeUndefined()
  expect(selectVariant(gemma3, false).id).toBe('gemma3-1b-it-q4f16_1-MLC')
})

test('Gemma 3 は web-llm の window 検証 3 つを全て満たす組を渡す（#23）', () => {
  expect(gemma3.chatOpts?.context_window_size).toBe(-1)
  expect(gemma3.chatOpts?.sliding_window_size).toBe(512)
  expect(gemma3.chatOpts?.attention_sink_size).toBe(0)
})

test('sliding window のモデルは prebuilt の 4096 ではなく実効値を持つ', () => {
  expect(gemma3.contextWindow).toBe(512)
  expect(llama1b.contextWindow).toBe(4096)
})

test('注記の無いモデルも選択肢に入る', () => {
  const q = findModel('Qwen3-4B')
  expect(q.key).toBe('Qwen3-4B')
  expect(q.note).toBeUndefined()
})

test('埋め込みモデルは候補に入らない。チャットができない', () => {
  expect(MODEL_CHOICES.some((m) => m.key.includes('arctic-embed'))).toBe(false)
})

test('VLM は候補に残すが印を付ける', () => {
  const v = MODEL_CHOICES.find((m) => m.vlm)
  expect(v?.key).toBe('Phi-3.5-vision-instruct')
})

test('必要 VRAM の小さい順に並ぶ', () => {
  const sizes = MODEL_CHOICES.map((m) => m.f16.vramMB)
  expect(sizes).toEqual([...sizes].sort((a, b) => a - b))
})

test('既定は実機で日本語の生成まで確認できているもの', () => {
  expect(DEFAULT_MODEL_KEY).toBe('gemma3-1b-it')
  expect(findModel(DEFAULT_MODEL_KEY).key).toBe('gemma3-1b-it')
})

test('知らない key は既定に落とす。先頭の最小モデルではない', () => {
  expect(findModel('nope').key).toBe(DEFAULT_MODEL_KEY)
})

test('パラメータ数と必要 VRAM は対応しない', () => {
  // 0.6B が 1B より大きい。語彙サイズと KV キャッシュが効くため
  expect(findModel('Qwen3-0.6B').f16.vramMB).toBeGreaterThan(llama1b.f16.vramMB)
  expect(gemma3.f16.vramMB).toBeLessThan(llama1b.f16.vramMB)
})

test('model_id として解釈できないエントリは黙って落とす', () => {
  const choices = buildModelChoices([
    { id: 'Good-Model-q4f16_1-MLC', vramMB: 100, ctx: 4096 },
    { id: 'これは model_id ではない', vramMB: 100, ctx: 4096 },
  ])
  expect(choices).toHaveLength(1)
  expect(choices[0].key).toBe('Good-Model')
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
  }
  // iOS Safari がこれ。判定できないことを「載る」と誤読させないのは UI 側の仕事
  expect(looksTooLarge(huge.f16, undefined)).toBe(false)
})

test('deviceMemory の半分を超えたら大きすぎると見なす', () => {
  expect(looksTooLarge({ id: 'x', vramMB: 1895 }, 8)).toBe(false)
  expect(looksTooLarge({ id: 'x', vramMB: 1895 }, 2)).toBe(true)
})

test('prebuilt 外のモデルも同じ選択肢の並びに入る', () => {
  const lfm = findModel('LFM2.5-1.2B-Instruct')
  expect(lfm.key).toBe('LFM2.5-1.2B-Instruct')
  expect(lfm.custom).toBe(true)
  expect(lfm.record?.model_lib).toMatch(/\.wasm$/)
  expect(lfm.record?.model_id).toBe(lfm.f16.id)
})

test('prebuilt 外のモデルも必要 VRAM の順に混ざる', () => {
  const sizes = MODEL_CHOICES.map((m) => m.f16.vramMB)
  expect(sizes).toEqual([...sizes].sort((a, b) => a - b))
  // 628MB なので Gemma 3 1B (711MB) より前に来る
  const lfmAt = MODEL_CHOICES.findIndex((m) => m.key === 'LFM2.5-1.2B-Instruct')
  const gemmaAt = MODEL_CHOICES.findIndex((m) => m.key === 'gemma3-1b-it')
  expect(lfmAt).toBeLessThan(gemmaAt)
})

test('prebuilt のモデルには record が付かない', () => {
  expect(llama1b.record).toBeUndefined()
  expect(llama1b.custom).toBeUndefined()
})
