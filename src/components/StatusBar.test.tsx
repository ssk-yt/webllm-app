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
    deleteProblem={null}
    expanded={false}
    onToggle={vi.fn()}
    onDelete={vi.fn()}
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

test('キャッシュ済みモデルを容量つきで並べる', () => {
  render(
    bar({
      expanded: true,
      cachedModels: [
        {
          modelId: 'Llama-3.2-1B-Instruct-q4f16_1-MLC',
          bytes: 921_600_000,
          entries: 23,
          indexOnly: false,
        },
        { modelId: 'gemma3-1b-it-q4f16_1-MLC', bytes: 745_500_000, entries: 18, indexOnly: false },
      ],
    }),
  )
  expect(screen.getByText('Llama-3.2-1B-Instruct-q4f16_1-MLC')).toBeDefined()
  expect(screen.getByText('879 MB')).toBeDefined()
  expect(screen.getAllByRole('button', { name: '削除' })).toHaveLength(2)
})

test('容量が読めないモデルは 0 と表示しない', () => {
  render(
    bar({
      expanded: true,
      cachedModels: [{ modelId: 'x-q4f16_1-MLC', bytes: null, entries: 12, indexOnly: false }],
    }),
  )
  expect(screen.getByText(/容量は読めない・12 ファイル/)).toBeDefined()
  expect(screen.queryByText('0 B')).toBeNull()
})

test('削除を押すと model_id を渡す', () => {
  const onDelete = vi.fn()
  render(
    bar({
      expanded: true,
      onDelete,
      cachedModels: [
        { modelId: 'gemma3-1b-it-q4f16_1-MLC', bytes: 100, entries: 1, indexOnly: false },
      ],
    }),
  )
  fireEvent.click(screen.getByRole('button', { name: '削除' }))
  expect(onDelete).toHaveBeenCalledWith('gemma3-1b-it-q4f16_1-MLC')
})

test('削除中は他の削除も止める', () => {
  render(
    bar({
      expanded: true,
      deletingId: 'a-q4f16_1-MLC',
      cachedModels: [
        { modelId: 'a-q4f16_1-MLC', bytes: 100, entries: 1, indexOnly: false },
        { modelId: 'b-q4f16_1-MLC', bytes: 100, entries: 1, indexOnly: false },
      ],
    }),
  )
  expect(screen.getByRole('button', { name: '削除中…' }).hasAttribute('disabled')).toBe(true)
  expect(screen.getByRole('button', { name: '削除' }).hasAttribute('disabled')).toBe(true)
})

test('列挙できない環境では「無い」と言わない', () => {
  render(bar({ expanded: true, cachedModels: null }))
  expect(screen.getByText('このブラウザでは調べられない。')).toBeDefined()
})

test('本当に空のときは空と言う', () => {
  render(bar({ expanded: true, cachedModels: [] }))
  expect(screen.getByText('まだ何も保存されていない。')).toBeDefined()
})

test('索引だけ残っているものはダウンロード済みと同列に見せない', () => {
  render(
    bar({
      expanded: true,
      cachedModels: [
        { modelId: 'Llama-3.1-70B-Instruct-q3f16_1-MLC', bytes: 1200, entries: 1, indexOnly: true },
      ],
    }),
  )
  expect(screen.getByText(/索引だけが残っている。重みは入っていない/)).toBeDefined()
  // 消せることは変わらない。掃除できないと溜まる一方になる
  expect(screen.getByRole('button', { name: '削除' }).hasAttribute('disabled')).toBe(false)
})

test('削除に失敗したら黙らない', () => {
  render(
    bar({
      expanded: true,
      deleteProblem: '消せるものが見つからなかった',
      cachedModels: [{ modelId: 'a-q4f16_1-MLC', bytes: 100, entries: 1, indexOnly: false }],
    }),
  )
  expect(screen.getByText(/削除できなかった: 消せるものが見つからなかった/)).toBeDefined()
})
