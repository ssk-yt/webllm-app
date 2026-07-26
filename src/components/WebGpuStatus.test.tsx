// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import type { WebGpuStatus } from '#/lib/webgpu'
import { WebGpuStatusPanel } from './WebGpuStatus'

test('判定前は何も断定しない', () => {
  render(<WebGpuStatusPanel status={null} />)
  expect(screen.getByText(/判定中/)).toBeDefined()
})

test('no-adapter は GPU が露出していないことを伝える', () => {
  const status: WebGpuStatus = { available: false, reason: 'no-adapter' }
  render(<WebGpuStatusPanel status={status} />)
  expect(screen.getByText('no-adapter')).toBeDefined()
  expect(screen.getByText(/GPU が露出していない/)).toBeDefined()
})

test('insecure-context は http:// が原因だと分かる文面になる', () => {
  const status: WebGpuStatus = { available: false, reason: 'insecure-context' }
  render(<WebGpuStatusPanel status={status} />)
  expect(screen.getByText(/HTTPS でしか使えない/)).toBeDefined()
  expect(screen.getByText(/tailscale serve/)).toBeDefined()
})

test('unsupported はブラウザ側の非対応として出る', () => {
  const status: WebGpuStatus = { available: false, reason: 'unsupported' }
  render(<WebGpuStatusPanel status={status} />)
  expect(screen.getByText(/WebGPU を実装していない/)).toBeDefined()
})

test('利用できる場合は能力値が並ぶ', () => {
  const status: WebGpuStatus = {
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
  render(<WebGpuStatusPanel status={status} />)
  expect(screen.getByText('WebGPU は利用できる')).toBeDefined()
  expect(screen.getByText('4096 MB')).toBeDefined()
  expect(screen.getByText('128 MB')).toBeDefined()
  expect(screen.getByText('apple')).toBeDefined()
  expect(screen.getByText(/q4f16 版を選べる/)).toBeDefined()
})
