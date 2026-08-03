// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import type { EngineState } from '#/hooks/useMlcEngine'
import { MODEL_CHOICES } from '#/lib/models'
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
    selectedKey="gemma3-1b-it"
    cached={false}
    deviceMemoryGB={undefined}
    onSelect={vi.fn()}
    onLoad={vi.fn()}
    onDelete={vi.fn()}
    deleting={false}
    {...over}
  />
)

test('prebuilt の全モデルが選択肢に出る', () => {
  render(panel())
  const options = screen.getAllByRole('option')
  expect(options).toHaveLength(MODEL_CHOICES.length)
  expect(options.length).toBeGreaterThan(50)
})

test('選択肢に必要 VRAM とコンテキスト長が並ぶ', () => {
  render(panel())
  const select = screen.getByLabelText('モデル') as HTMLSelectElement
  const texts = Array.from(select.options).map((o) => o.textContent)
  expect(texts).toContain('Llama-3.2-1B-Instruct — 879 MB ・ctx 4096')
  // Gemma 3 だけ sliding window の 512
  expect(texts).toContain('gemma3-1b-it — 711 MB ・ctx 512')
  expect(texts).toContain('Llama-3.1-70B-Instruct — 31153 MB ・ctx 4096')
})

test('選択を切り替えられる', () => {
  const onSelect = vi.fn()
  render(panel({ onSelect }))
  fireEvent.change(screen.getByLabelText('モデル'), { target: { value: 'Qwen3-4B' } })
  expect(onSelect).toHaveBeenCalledWith('Qwen3-4B')
})

test('選択中のモデルの詳細を出す', () => {
  render(panel({ selectedKey: 'Llama-3.2-1B-Instruct' }))
  expect(screen.getByText('Llama-3.2-1B-Instruct-q4f16_1-MLC')).toBeDefined()
  // 選択肢の文言と紛れないよう定義リストの側を見る
  const dd = screen.getByText('必要 VRAM').nextElementSibling
  expect(dd?.textContent).toContain('879 MB')
})

test('shader-f16 が無ければ q4f32 版に落ちたことを明示する', () => {
  render(panel({ gpu: gpu(false), selectedKey: 'Llama-3.2-1B-Instruct' }))
  expect(screen.getByText('Llama-3.2-1B-Instruct-q4f32_1-MLC')).toBeDefined()
  expect(screen.getByText(/shader-f16 が無いので q4f32 版/)).toBeDefined()
})

test('f32 版が無いモデルは f16 非対応の端末で落ちる見込みだと伝える。選択は止めない', () => {
  render(panel({ gpu: gpu(false), selectedKey: 'gemma3-1b-it' }))
  expect(screen.getByText(/落ちる見込み/)).toBeDefined()
  expect(screen.getByLabelText('モデル').hasAttribute('disabled')).toBe(false)
})

test('VLM には印を付ける', () => {
  render(panel({ selectedKey: 'Phi-3.5-vision-instruct' }))
  expect(screen.getByText(/テキストのみで使う/)).toBeDefined()
})

test('搭載メモリが読めない端末では事前判定できないと出す', () => {
  render(panel({ deviceMemoryGB: undefined }))
  expect(screen.getByText(/載るかどうかの事前判定はできない/)).toBeDefined()
})

test('搭載メモリが読める端末では大きすぎる候補に印を付ける', () => {
  render(panel({ deviceMemoryGB: 2, selectedKey: 'gemma-2-2b-jpn-it' }))
  expect(screen.getByText(/この端末には大きすぎる可能性/)).toBeDefined()
  expect(screen.queryByText(/載るかどうかの事前判定はできない/)).toBeNull()
})

test('キャッシュの状態を出す。判定中と未ダウンロードを区別する', () => {
  const { unmount } = render(panel({ cached: null }))
  expect(screen.getByText(/確認中/)).toBeDefined()
  unmount()

  render(panel({ cached: false }))
  expect(screen.getByText(/未ダウンロード/)).toBeDefined()
})

test('WebGPU が使えないならロードさせない', () => {
  const status: WebGpuStatus = { available: false, reason: 'no-adapter' }
  render(panel({ gpu: status }))
  expect(screen.queryAllByRole('button')).toHaveLength(0)
  expect(screen.queryByLabelText('モデル')).toBeNull()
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
  expect(screen.getByRole('button', { name: 'ロードする' }).hasAttribute('disabled')).toBe(true)
  expect(screen.getByLabelText('モデル').hasAttribute('disabled')).toBe(true)
})

test('ロード済みのモデルを選んでいるとボタンが押せない', () => {
  const state: EngineState = {
    phase: 'ready',
    variant: { id: 'gemma3-1b-it-q4f16_1-MLC', vramMB: 711 },
    fromCache: true,
    durationMs: 3200,
  }
  render(panel({ state }))
  const load = screen.getByRole('button', { name: 'ロード済み' })
  expect(load.hasAttribute('disabled')).toBe(true)
  expect(screen.getByText(/3\.2 秒/)).toBeDefined()
})

test('別のモデルを選ぶと切り替えボタンになる', () => {
  const state: EngineState = {
    phase: 'ready',
    variant: { id: 'gemma3-1b-it-q4f16_1-MLC', vramMB: 711 },
    fromCache: true,
    durationMs: 3200,
  }
  render(panel({ state, selectedKey: 'Qwen3-0.6B' }))
  expect(screen.getByRole('button', { name: '切り替える' }).hasAttribute('disabled')).toBe(false)
})

test('失敗はメッセージごと出す。握りつぶさない', () => {
  const state: EngineState = { phase: 'error', variant: null, message: 'device lost' }
  render(panel({ state }))
  expect(screen.getByText('device lost')).toBeDefined()
})

test('prebuilt 外のモデルは出所を隠さない', () => {
  render(panel({ selectedKey: 'LFM2.5-1.2B-Instruct' }))
  expect(screen.getByText(/第三者がコンパイルした wasm/)).toBeDefined()
  expect(screen.getByText(/概算/)).toBeDefined()
})

test('キャッシュ済みなら削除できる', () => {
  const onDelete = vi.fn()
  render(panel({ cached: true, onDelete }))
  const del = screen.getByRole('button', { name: 'キャッシュを削除' })
  expect(del.hasAttribute('disabled')).toBe(false)
  fireEvent.click(del)
  expect(onDelete).toHaveBeenCalled()
})

test('未ダウンロードのモデルは削除できない', () => {
  render(panel({ cached: false }))
  expect(screen.getByRole('button', { name: 'キャッシュを削除' }).hasAttribute('disabled')).toBe(
    true,
  )
})

test('判定中も削除させない。消せるとも消せないとも言えない', () => {
  render(panel({ cached: null }))
  expect(screen.getByRole('button', { name: 'キャッシュを削除' }).hasAttribute('disabled')).toBe(
    true,
  )
})

test('削除中はロードもさせない', () => {
  render(panel({ cached: true, deleting: true }))
  expect(screen.getByRole('button', { name: '削除中…' }).hasAttribute('disabled')).toBe(true)
  expect(screen.getByRole('button', { name: 'ロードする' }).hasAttribute('disabled')).toBe(true)
})
