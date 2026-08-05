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
    cachedModels={[]}
    inventoryChecked
    deletingId={null}
    problem={null}
    expanded={false}
    onToggle={vi.fn()}
    onDelete={vi.fn()}
    onDeleteAll={vi.fn()}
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

const model = (over: Partial<import('#/lib/cache-inventory').CachedModel> = {}) => ({
  modelId: 'gemma3-1b-it-q4f16_1-MLC',
  approxMB: 711,
  entries: 18,
  indexOnly: false,
  ...over,
})

test('キャッシュ済みモデルを概算つきで並べる', () => {
  render(bar({ expanded: true, cachedModels: [model()] }))
  expect(screen.getByText('gemma3-1b-it-q4f16_1-MLC')).toBeDefined()
  expect(screen.getByText('711 MB')).toBeDefined()
  // 実測ではないことを隠さない
  expect(screen.getAllByText('概算').length).toBeGreaterThan(0)
})

test('知らない model_id はファイル数だけ出す。0 MB とは言わない', () => {
  render(bar({ expanded: true, cachedModels: [model({ approxMB: null, entries: 12 })] }))
  expect(screen.getByText('12 ファイル')).toBeDefined()
  expect(screen.queryByText(/0 MB/)).toBeNull()
})

test('索引だけのものはダウンロード済みと同列に見せない', () => {
  render(bar({ expanded: true, cachedModels: [model({ indexOnly: true })] }))
  expect(screen.getByText(/索引だけが残っている/)).toBeDefined()
})

test('削除を押すと model_id を渡す', () => {
  const onDelete = vi.fn()
  render(bar({ expanded: true, onDelete, cachedModels: [model()] }))
  fireEvent.click(screen.getByRole('button', { name: '削除' }))
  expect(onDelete).toHaveBeenCalledWith('gemma3-1b-it-q4f16_1-MLC')
})

test('全消去は確認を挟む', () => {
  const onDeleteAll = vi.fn()
  render(bar({ expanded: true, onDeleteAll, cachedModels: [model()] }))

  fireEvent.click(screen.getByRole('button', { name: '全部消す' }))
  // 押しただけでは消さない
  expect(onDeleteAll).not.toHaveBeenCalled()

  fireEvent.click(screen.getByRole('button', { name: '消す' }))
  expect(onDeleteAll).toHaveBeenCalled()
})

test('確認をやめられる', () => {
  const onDeleteAll = vi.fn()
  render(bar({ expanded: true, onDeleteAll, cachedModels: [model()] }))
  fireEvent.click(screen.getByRole('button', { name: '全部消す' }))
  fireEvent.click(screen.getByRole('button', { name: 'やめる' }))
  expect(onDeleteAll).not.toHaveBeenCalled()
  expect(screen.getByRole('button', { name: '全部消す' })).toBeDefined()
})

test('何も入っていなければ全消去は出さない', () => {
  render(bar({ expanded: true, cachedModels: [] }))
  expect(screen.getByText('まだ何も保存されていない。')).toBeDefined()
  expect(screen.queryByRole('button', { name: '全部消す' })).toBeNull()
})

test('削除中は他の操作を止める', () => {
  render(bar({ expanded: true, deletingId: 'gemma3-1b-it-q4f16_1-MLC', cachedModels: [model()] }))
  expect(screen.getByRole('button', { name: '削除中…' }).hasAttribute('disabled')).toBe(true)
  expect(screen.getByRole('button', { name: '全部消す' }).hasAttribute('disabled')).toBe(true)
})

test('全消去中はそう出す', () => {
  render(bar({ expanded: true, deletingId: '*', cachedModels: [model()] }))
  expect(screen.getByText('全部消している…')).toBeDefined()
})

test('調べられない環境では「無い」と言わない', () => {
  render(bar({ expanded: true, cachedModels: null }))
  expect(screen.getByText('このブラウザでは調べられない。')).toBeDefined()
})

test('まだ調べていなければ確認中と出す', () => {
  render(bar({ expanded: true, inventoryChecked: false }))
  expect(screen.getByText(/ダウンロード済みを確認中/)).toBeDefined()
})

test('削除に失敗したら黙らない', () => {
  render(bar({ expanded: true, problem: '消せるものが見つからなかった', cachedModels: [model()] }))
  expect(screen.getByText(/削除できなかった: 消せるものが見つからなかった/)).toBeDefined()
})

test('quota は固定の上限ではないと分かる文言にする', () => {
  render(bar({ expanded: true }))
  expect(screen.getByText(/見積もり/)).toBeDefined()
})
