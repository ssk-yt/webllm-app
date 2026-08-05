// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import type { EngineState } from '#/hooks/useMlcEngine'
import { MODEL_CHOICES } from '#/lib/models'
import type { WebGpuStatus } from '#/lib/webgpu'
import { ModelPicker } from './ModelPicker'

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

const picker = (over: Partial<Parameters<typeof ModelPicker>[0]> = {}) => (
  <ModelPicker
    gpu={gpu(true)}
    state={{ phase: 'idle' }}
    selectedKey="gemma3-1b-it"
    cached={false}
    deviceMemoryGB={undefined}
    deleting={false}
    onSelect={vi.fn()}
    onLoad={vi.fn()}
    onDelete={vi.fn()}
    {...over}
  />
)

const rows = () => screen.getAllByRole('listitem')

test('prebuilt と追加分の全モデルが並ぶ', () => {
  render(picker())
  expect(rows()).toHaveLength(MODEL_CHOICES.length)
})

test('検索で絞れる', () => {
  render(picker())
  fireEvent.change(screen.getByLabelText('モデルを検索'), { target: { value: 'gemma3' } })
  expect(rows()).toHaveLength(1)
  expect(screen.getByText('gemma3-1b-it')).toBeDefined()
})

test('該当が無いときは黙らない', () => {
  render(picker())
  fireEvent.change(screen.getByLabelText('モデルを検索'), { target: { value: 'zzzz' } })
  expect(screen.getByText(/該当するモデルが無い/)).toBeDefined()
})

test('選択を切り替えられる', () => {
  const onSelect = vi.fn()
  render(picker({ onSelect }))
  fireEvent.change(screen.getByLabelText('モデルを検索'), { target: { value: 'Qwen3-4B' } })
  fireEvent.click(screen.getByRole('button', { name: /Qwen3-4B/ }))
  expect(onSelect).toHaveBeenCalledWith('Qwen3-4B')
})

test('選択中のモデルの詳細を出す', () => {
  render(picker({ selectedKey: 'Llama-3.2-1B-Instruct' }))
  expect(screen.getByText('Llama-3.2-1B-Instruct-q4f16_1-MLC')).toBeDefined()
  const dd = screen.getByText('必要 VRAM').nextElementSibling
  expect(dd?.textContent).toContain('879 MB')
})

test('shader-f16 が無ければ q4f32 版に落ちたことを明示する', () => {
  render(picker({ gpu: gpu(false), selectedKey: 'Llama-3.2-1B-Instruct' }))
  expect(screen.getByText('Llama-3.2-1B-Instruct-q4f32_1-MLC')).toBeDefined()
  expect(screen.getByText(/shader-f16 が無いので q4f32 版/)).toBeDefined()
})

test('f32 版が無いモデルでも選択を止めない', () => {
  render(picker({ gpu: gpu(false), selectedKey: 'gemma3-1b-it' }))
  expect(screen.getByText(/落ちる見込み/)).toBeDefined()
  expect(screen.getByRole('button', { name: /Gemma|gemma3-1b-it/ }).hasAttribute('disabled')).toBe(
    false,
  )
})

test('prebuilt 外のモデルは出所を隠さない', () => {
  render(picker({ selectedKey: 'LFM2.5-1.2B-Instruct' }))
  expect(screen.getByText(/第三者がコンパイルした wasm/)).toBeDefined()
})

test('搭載メモリが読めない端末では事前判定できないと出す', () => {
  render(picker())
  expect(screen.getByText(/載るかどうかの事前判定はできない/)).toBeDefined()
})

test('キャッシュの状態は判定中と未ダウンロードを区別する', () => {
  const { unmount } = render(picker({ cached: null }))
  expect(screen.getByText('確認中…')).toBeDefined()
  unmount()
  render(picker({ cached: false }))
  expect(screen.getByText('未ダウンロード')).toBeDefined()
})

test('WebGPU が使えないなら読み込ませない', () => {
  const status: WebGpuStatus = { available: false, reason: 'no-adapter' }
  render(picker({ gpu: status }))
  expect(screen.queryAllByRole('button')).toHaveLength(0)
  expect(screen.queryByLabelText('モデルを検索')).toBeNull()
})

test('読み込み中は進捗と生のテキストを出す', () => {
  const state: EngineState = {
    phase: 'loading',
    variant: { id: 'gemma3-1b-it-q4f16_1-MLC', vramMB: 711 },
    fromCache: false,
    progress: 0.42,
    text: 'Fetching param cache[3/23]',
  }
  render(picker({ state }))
  expect(screen.getByText('42')).toBeDefined()
  expect(screen.getByText('Fetching param cache[3/23]')).toBeDefined()
  expect(screen.getByText('初回ダウンロード中')).toBeDefined()
  expect(screen.getByRole('button', { name: '読み込み中…' }).hasAttribute('disabled')).toBe(true)
})

test('読み込み済みのモデルを選んでいるとボタンが押せない', () => {
  const state: EngineState = {
    phase: 'ready',
    variant: { id: 'gemma3-1b-it-q4f16_1-MLC', vramMB: 711 },
    fromCache: true,
    durationMs: 3200,
  }
  render(picker({ state }))
  expect(screen.getByRole('button', { name: '読み込み済み' }).hasAttribute('disabled')).toBe(true)
  expect(screen.getByText('3.2')).toBeDefined()
})

test('別のモデルを選ぶと切り替えボタンになる', () => {
  const state: EngineState = {
    phase: 'ready',
    variant: { id: 'gemma3-1b-it-q4f16_1-MLC', vramMB: 711 },
    fromCache: true,
    durationMs: 3200,
  }
  render(picker({ state, selectedKey: 'Qwen3-0.6B' }))
  expect(screen.getByRole('button', { name: '切り替える' }).hasAttribute('disabled')).toBe(false)
})

test('失敗は謝らずメッセージごと出す', () => {
  const state: EngineState = { phase: 'error', variant: null, message: 'device lost' }
  render(picker({ state }))
  expect(screen.getByText('device lost')).toBeDefined()
  expect(screen.getByText('読み込めなかった')).toBeDefined()
})

test('キャッシュ済みのときだけ削除できる', () => {
  const onDelete = vi.fn()
  const { unmount } = render(picker({ cached: true, onDelete }))
  const del = screen.getByRole('button', { name: 'キャッシュを削除' })
  expect(del.hasAttribute('disabled')).toBe(false)
  fireEvent.click(del)
  expect(onDelete).toHaveBeenCalled()
  unmount()

  // 判定中は消せるとも消せないとも言えない
  render(picker({ cached: null }))
  expect(screen.getByRole('button', { name: 'キャッシュを削除' }).hasAttribute('disabled')).toBe(
    true,
  )
})
