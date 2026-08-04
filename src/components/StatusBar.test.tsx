// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import type { StorageUsage } from '#/lib/environment'
import type { WebGpuStatus } from '#/lib/webgpu'
import { StatusBar } from './StatusBar'

const gpuOk: WebGpuStatus = {
  available: true,
  capabilities: {
    hasF16: true,
    maxBufferMB: 4096,
    maxStorageBindingMB: 128,
    vendor: 'apple',
    architecture: 'metal-3',
    device: 'unknown',
    description: '',
  },
}

const usage: StorageUsage = {
  usageBytes: 3 * 1024 ** 3,
  quotaBytes: 60 * 1024 ** 3,
  persisted: true,
}

const bar = (over: Partial<Parameters<typeof StatusBar>[0]> = {}) => (
  <StatusBar
    gpu={gpuOk}
    loaded={null}
    usage={usage}
    storageSupported
    expanded={false}
    onToggle={vi.fn()}
    {...over}
  />
)

test('畳んだ状態では 2 つしか出さない', () => {
  render(bar({ loaded: { id: 'gemma3-1b-it-q4f16_1-MLC', vramMB: 711 } }))
  expect(screen.getByText(/gemma3-1b-it/)).toBeDefined()
  expect(screen.getByText(/711 MB/)).toBeDefined()
  expect(screen.getByText(/3\.0 GB \/ 60\.0 GB/)).toBeDefined()
  // 展開しないと能力値は出ない
  expect(screen.queryByText('maxBufferSize')).toBeNull()
})

test('モデル未読み込みでもバーは出る', () => {
  render(bar())
  expect(screen.getByText('モデル未読み込み')).toBeDefined()
})

test('押すと展開を要求する', () => {
  const onToggle = vi.fn()
  render(bar({ onToggle }))
  fireEvent.click(screen.getByRole('button'))
  expect(onToggle).toHaveBeenCalled()
})

test('展開すると能力値とストレージの詳細が出る', () => {
  render(bar({ expanded: true }))
  expect(screen.getByText('maxBufferSize')).toBeDefined()
  expect(screen.getByText('4096 MB')).toBeDefined()
  expect(screen.getByText('apple')).toBeDefined()
  expect(screen.getByText('永続化')).toBeDefined()
})

test('測れないものは測れないと出す。空欄にしない', () => {
  render(bar({ expanded: true }))
  expect(screen.getByText('読み取れない')).toBeDefined()
  expect(screen.getByText('どの API にも無い')).toBeDefined()
})

test('WebGPU が使えないときは理由を出す', () => {
  const gpu: WebGpuStatus = { available: false, reason: 'no-adapter' }
  render(bar({ gpu, expanded: true }))
  expect(screen.getByText(/GPU が露出していない/)).toBeDefined()
  expect(screen.getByText(/reason: no-adapter/)).toBeDefined()
})

test('ストレージが読めない環境では 0 バイトと表示しない', () => {
  render(bar({ usage: null, storageSupported: false, expanded: true }))
  expect(screen.getByText('容量は読めない')).toBeDefined()
  expect(screen.getByText(/使用量を読み取れない/)).toBeDefined()
})

test('永続化されていなければ消えうることを伝える', () => {
  render(bar({ usage: { ...usage, persisted: false }, expanded: true }))
  expect(screen.getByText(/7\s*日間/)).toBeDefined()
})
