// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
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

test('shader-f16 があれば q4f16 版を出す', () => {
  render(<ModelLoaderPanel gpu={gpu(true)} state={{ phase: 'idle' }} onLoad={vi.fn()} />)
  expect(screen.getByText('Llama-3.2-1B-Instruct-q4f16_1-MLC')).toBeDefined()
  expect(screen.getByText(/879 MB/)).toBeDefined()
})

test('shader-f16 が無ければ q4f32 版に落ちたことを明示する', () => {
  render(<ModelLoaderPanel gpu={gpu(false)} state={{ phase: 'idle' }} onLoad={vi.fn()} />)
  expect(screen.getByText('Llama-3.2-1B-Instruct-q4f32_1-MLC')).toBeDefined()
  expect(screen.getByText(/shader-f16 が無いので q4f32 版/)).toBeDefined()
})

test('WebGPU が使えないならロードさせない', () => {
  const status: WebGpuStatus = { available: false, reason: 'no-adapter' }
  render(<ModelLoaderPanel gpu={status} state={{ phase: 'idle' }} onLoad={vi.fn()} />)
  expect(screen.queryByRole('button')).toBeNull()
})

test('ロード中は進捗を出し、ボタンを無効にする', () => {
  const state: EngineState = {
    phase: 'loading',
    variant: { id: 'Llama-3.2-1B-Instruct-q4f16_1-MLC', vramMB: 879 },
    fromCache: false,
    progress: 0.42,
    text: 'Fetching param cache[3/23]',
  }
  render(<ModelLoaderPanel gpu={gpu(true)} state={state} onLoad={vi.fn()} />)
  expect(screen.getByText(/42%/)).toBeDefined()
  expect(screen.getByText(/Fetching param cache/)).toBeDefined()
  expect(screen.getByText(/初回ダウンロード中/)).toBeDefined()
  expect(screen.getByRole('button').hasAttribute('disabled')).toBe(true)
})

test('キャッシュから読んだ場合はそう出す', () => {
  const state: EngineState = {
    phase: 'ready',
    variant: { id: 'Llama-3.2-1B-Instruct-q4f16_1-MLC', vramMB: 879 },
    fromCache: true,
    durationMs: 3200,
  }
  render(<ModelLoaderPanel gpu={gpu(true)} state={state} onLoad={vi.fn()} />)
  expect(screen.getByText(/3\.2 秒/)).toBeDefined()
  expect(screen.getByText(/キャッシュ/)).toBeDefined()
})

test('失敗はメッセージごと出す。握りつぶさない', () => {
  const state: EngineState = { phase: 'error', variant: null, message: 'device lost' }
  render(<ModelLoaderPanel gpu={gpu(true)} state={state} onLoad={vi.fn()} />)
  expect(screen.getByText('device lost')).toBeDefined()
})
