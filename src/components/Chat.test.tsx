// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import type { ChatState } from '#/hooks/useChat'
import { ChatPanel } from './Chat'

const EMPTY: ChatState = { turns: [], streaming: null, stats: null, error: null }

test('エンジンが未ロードなら何も出さない', () => {
  const { container } = render(
    <ChatPanel ready={false} state={EMPTY} busy={false} onSend={vi.fn()} />,
  )
  expect(container.textContent).toBe('')
})

test('入力して送信できる', () => {
  const onSend = vi.fn()
  render(<ChatPanel ready state={EMPTY} busy={false} onSend={onSend} />)

  fireEvent.change(screen.getByLabelText('メッセージ'), { target: { value: '  こんにちは  ' } })
  fireEvent.click(screen.getByRole('button'))

  expect(onSend).toHaveBeenCalledWith('こんにちは')
})

test('空の入力では送信できない', () => {
  const onSend = vi.fn()
  render(<ChatPanel ready state={EMPTY} busy={false} onSend={onSend} />)
  expect(screen.getByRole('button').hasAttribute('disabled')).toBe(true)
})

test('生成中は送信を無効にする', () => {
  const state: ChatState = { ...EMPTY, streaming: '途中まで' }
  render(<ChatPanel ready state={state} busy onSend={vi.fn()} />)

  expect(screen.getByRole('button').hasAttribute('disabled')).toBe(true)
  expect(screen.getByLabelText('メッセージ').hasAttribute('disabled')).toBe(true)
  expect(screen.getByText(/途中まで/)).toBeDefined()
})

test('確定した往復と生成中の応答を並べる', () => {
  const state: ChatState = {
    ...EMPTY,
    turns: [
      { role: 'user', content: '1+1 は' },
      { role: 'assistant', content: '2' },
    ],
  }
  render(<ChatPanel ready state={state} busy={false} onSend={vi.fn()} />)
  expect(screen.getByText(/1\+1 は/)).toBeDefined()
  expect(screen.getAllByRole('listitem')).toHaveLength(2)
})

test('トークン毎秒を出す', () => {
  const state: ChatState = {
    ...EMPTY,
    stats: {
      promptTokens: 12,
      completionTokens: 34,
      ttftMs: 350,
      prefillTps: 120.5,
      decodeTps: 41.25,
      e2eMs: 2500,
    },
  }
  render(<ChatPanel ready state={state} busy={false} onSend={vi.fn()} />)
  // 1 行にまとめたので、値ごとに分けて確認する
  expect(screen.getByText('120.5')).toBeDefined()
  expect(screen.getByText('41.3')).toBeDefined()
  expect(screen.getByText('350')).toBeDefined()
})

test('生成の失敗は握りつぶさない', () => {
  const state: ChatState = { ...EMPTY, error: 'device lost' }
  render(<ChatPanel ready state={state} busy={false} onSend={vi.fn()} />)
  expect(screen.getByText('device lost')).toBeDefined()
})
