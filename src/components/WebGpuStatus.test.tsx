// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { WebGpuStatusPanel } from './WebGpuStatus'

// 実機で確認できない4分岐（#7 の完了条件そのもの）をここで固定する。
// GPU なしのランナーでも回るのは、判定の入口が navigator.gpu だけだからである
afterEach(() => {
  vi.unstubAllGlobals()
})

test('no-adapter: requestAdapter が null（GPU なし Linux、仮想マシン）', async () => {
  vi.stubGlobal('navigator', { gpu: { requestAdapter: async () => null } })
  render(<WebGpuStatusPanel />)
  expect(await screen.findByText('WebGPU は利用できない')).toBeDefined()
  expect(screen.getByText('no-adapter')).toBeDefined()
  expect(screen.getByText(/GPU が露出していない/)).toBeDefined()
})

test('insecure-context: navigator.gpu が無く secure context でもない（http:// の LAN）', async () => {
  vi.stubGlobal('navigator', {})
  vi.stubGlobal('isSecureContext', false)
  render(<WebGpuStatusPanel />)
  expect(await screen.findByText('insecure-context')).toBeDefined()
  expect(screen.getByText(/tailscale serve/)).toBeDefined()
})

test('unsupported: secure context なのに navigator.gpu が無い', async () => {
  vi.stubGlobal('navigator', {})
  vi.stubGlobal('isSecureContext', true)
  render(<WebGpuStatusPanel />)
  expect(await screen.findByText('unsupported')).toBeDefined()
})

test('available: 能力値が並ぶ', async () => {
  vi.stubGlobal('navigator', {
    gpu: {
      requestAdapter: async () => ({
        features: new Set(['shader-f16']),
        limits: { maxBufferSize: 4_294_967_296, maxStorageBufferBindingSize: 134_217_728 },
        info: { vendor: 'apple', architecture: 'metal-3', device: '', description: '' },
      }),
    },
  })
  render(<WebGpuStatusPanel />)
  expect(await screen.findByText('WebGPU は利用できる')).toBeDefined()
  expect(screen.getByText('4096 MB')).toBeDefined()
  expect(screen.getByText('128 MB')).toBeDefined()
  expect(screen.getByText('apple')).toBeDefined()
  expect(screen.getByText(/q4f16 版を選べる/)).toBeDefined()
})
