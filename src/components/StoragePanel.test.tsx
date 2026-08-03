// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import type { StorageUsage } from '#/lib/environment'
import { StoragePanel } from './StoragePanel'

const usage = (over: Partial<StorageUsage> = {}): StorageUsage => ({
  usageBytes: 3 * 1024 ** 3,
  quotaBytes: 60 * 1024 ** 3,
  persisted: true,
  ...over,
})

test('判定前は何も出さない', () => {
  const { container } = render(<StoragePanel usage={null} supported={null} />)
  expect(container.textContent).toBe('')
})

test('navigator.storage が無い環境では読めないと出す。0 バイトとは言わない', () => {
  render(<StoragePanel usage={null} supported={false} />)
  expect(screen.getByText(/読み取れない/)).toBeDefined()
})

test('使用量と上限と割合を出す', () => {
  render(<StoragePanel usage={usage()} supported />)
  expect(screen.getByText(/3\.0 GB \/ 60\.0 GB/)).toBeDefined()
  expect(screen.getByText(/5%/)).toBeDefined()
})

test('永続化されていなければ消えうることを伝える', () => {
  render(<StoragePanel usage={usage({ persisted: false })} supported />)
  expect(screen.getByText(/7\s*日間/)).toBeDefined()
})

test('永続化の判定ができない環境でも壊れない', () => {
  render(<StoragePanel usage={usage({ persisted: null })} supported />)
  expect(screen.getByText('判定できない')).toBeDefined()
})

test('上限が 0 の環境では割合を出さない', () => {
  render(<StoragePanel usage={usage({ quotaBytes: 0 })} supported />)
  expect(screen.queryByText(/%/)).toBeNull()
})
