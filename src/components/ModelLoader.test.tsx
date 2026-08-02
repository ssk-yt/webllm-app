// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import type { EngineState } from '#/hooks/useMlcEngine'
import type { WebGpuStatus } from '#/lib/webgpu'
import { ModelLoaderPanel } from './ModelLoader'

const gpu = (hasF16: boolean): WebGpuStatus => ({
  available: true,
  capabilities: {
    hasF16,
    maxBufferMB: 4096,
    maxStorageBindingMB: 128,
    vendor: 'apple',
    architecture: 'metal-3',
    device: 'unknown',
    description: '',
  },
})

const panel = (over: Partial<Parameters<typeof ModelLoaderPanel>[0]> = {}) => (
  <ModelLoaderPanel
    gpu={gpu(true)}
    state={{ phase: 'idle' }}
    selectedKey="gemma3-1b"
    cache={{}}
    deviceMemoryGB={undefined}
    onSelect={vi.fn()}
    onLoad={vi.fn()}
    {...over}
  />
)

test('候補が必要 VRAM つきで並ぶ', () => {
  render(panel())
  expect(screen.getByText(/SmolLM2 360M — 376 MB ・ctx 4096/)).toBeDefined()
  // Gemma 3 だけ sliding window の 512。4096 と並べて比較させない
  expect(screen.getByText(/Gemma 3 1B — 711 MB ・ctx 512/)).toBeDefined()
  expect(screen.getByText(/gemma-2 2B 日本語 — 1895 MB ・ctx 4096/)).toBeDefined()
  expect(screen.getAllByRole('radio')).toHaveLength(5)
})

test('選択を切り替えられる', () => {
  const onSelect = vi.fn()
  render(panel({ onSelect }))
  fireEvent.click(screen.getByRole('radio', { name: /gemma-2 2B 日本語/ }))
  expect(onSelect).toHaveBeenCalledWith('gemma-2-2b-jpn')
})

test('shader-f16 が無ければ q4f32 版に落ちたことを明示する', () => {
  render(panel({ gpu: gpu(false) }))
  expect(screen.getByText('Llama-3.2-1B-Instruct-q4f32_1-MLC')).toBeDefined()
  expect(screen.getAllByText(/shader-f16 が無いので q4f32 版/).length).toBeGreaterThan(0)
})

test('f32 版が無いモデルは f16 非対応の端末で落ちる見込みだと伝える。選択は止めない', () => {
  render(panel({ gpu: gpu(false) }))
  expect(screen.getByText(/f32 版が無い。shader-f16 が無いこの端末では落ちる見込み/)).toBeDefined()
  // 選択肢からは外さない。落ち方の観測が目的に含まれる
  expect(screen.getByRole('radio', { name: /Gemma 3 1B/ }).hasAttribute('disabled')).toBe(false)
})

test('搭載メモリが読めない端末では事前判定できないと出す', () => {
  render(panel({ deviceMemoryGB: undefined }))
  expect(screen.getByText(/載るかどうかの事前判定はできない/)).toBeDefined()
})

test('搭載メモリが読める端末では大きすぎる候補に印を付ける', () => {
  render(panel({ deviceMemoryGB: 2 }))
  expect(screen.getAllByText(/この端末には大きすぎる可能性/).length).toBeGreaterThan(0)
  expect(screen.queryByText(/載るかどうかの事前判定はできない/)).toBeNull()
})

test('キャッシュ済みが分かる', () => {
  render(panel({ cache: { 'gemma3-1b': true, 'llama-3.2-1b': false } }))
  expect(screen.getByText(/Gemma 3 1B — 711 MB ・ctx 512 ・キャッシュ済み/)).toBeDefined()
})

test('WebGPU が使えないならロードさせない', () => {
  const status: WebGpuStatus = { available: false, reason: 'no-adapter' }
  render(panel({ gpu: status }))
  expect(screen.queryByRole('button')).toBeNull()
  expect(screen.queryAllByRole('radio')).toHaveLength(0)
})

test('ロード中は進捗を出し、選択とボタンを無効にする', () => {
  const state: EngineState = {
    phase: 'loading',
    variant: { id: 'gemma3-1b-it-q4f16_1-MLC', vramMB: 711 },
    fromCache: false,
    progress: 0.42,
    text: 'Fetching param cache[3/23]',
  }
  render(panel({ state }))
  expect(screen.getByText(/42%/)).toBeDefined()
  expect(screen.getByText(/初回ダウンロード中/)).toBeDefined()
  expect(screen.getByRole('button').hasAttribute('disabled')).toBe(true)
  expect(screen.getAllByRole('radio')[0].hasAttribute('disabled')).toBe(true)
})

test('ロード済みのモデルを選んでいるとボタンが押せない', () => {
  const state: EngineState = {
    phase: 'ready',
    variant: { id: 'gemma3-1b-it-q4f16_1-MLC', vramMB: 711 },
    fromCache: true,
    durationMs: 3200,
  }
  render(panel({ state }))
  expect(screen.getByRole('button').textContent).toBe('ロード済み')
  expect(screen.getByRole('button').hasAttribute('disabled')).toBe(true)
  expect(screen.getByText(/3\.2 秒/)).toBeDefined()
  expect(screen.getByText(/キャッシュ/)).toBeDefined()
})

test('別のモデルを選ぶと切り替えボタンになる', () => {
  const state: EngineState = {
    phase: 'ready',
    variant: { id: 'gemma3-1b-it-q4f16_1-MLC', vramMB: 711 },
    fromCache: true,
    durationMs: 3200,
  }
  render(panel({ state, selectedKey: 'gemma-2-2b-jpn' }))
  expect(screen.getByRole('button').textContent).toBe('切り替える')
  expect(screen.getByRole('button').hasAttribute('disabled')).toBe(false)
})

test('失敗はメッセージごと出す。握りつぶさない', () => {
  const state: EngineState = { phase: 'error', variant: null, message: 'device lost' }
  render(panel({ state }))
  expect(screen.getByText('device lost')).toBeDefined()
})
