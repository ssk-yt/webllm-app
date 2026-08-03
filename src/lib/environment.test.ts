import { expect, test } from 'vitest'
import { formatBytes, usagePercent } from './environment'

test('formatBytes が単位を繰り上げる', () => {
  expect(formatBytes(0)).toBe('0 B')
  expect(formatBytes(512)).toBe('512 B')
  expect(formatBytes(1024)).toBe('1 KB')
  expect(formatBytes(879 * 1024 ** 2)).toBe('879 MB')
  // GB 以上は小数第 1 位。数十 GB の差が見えないと意味がない
  expect(formatBytes(3.25 * 1024 ** 3)).toBe('3.3 GB')
  expect(formatBytes(600 * 1024 ** 3)).toBe('600.0 GB')
})

test('formatBytes は負の値でも壊れない', () => {
  expect(formatBytes(-1)).toBe('0 B')
})

test('usagePercent', () => {
  expect(usagePercent({ usageBytes: 3, quotaBytes: 60, persisted: null })).toBe(5)
  // 上限が読めない環境で 0 除算しない
  expect(usagePercent({ usageBytes: 3, quotaBytes: 0, persisted: null })).toBeNull()
})
