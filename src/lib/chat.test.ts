import type { ChatCompletionChunk, CompletionUsage } from '@mlc-ai/web-llm'
import { expect, test, vi } from 'vitest'
import { buildMessages, type ChatCapableEngine, SYSTEM_PROMPT, streamReply, toStats } from './chat'

const textChunk = (content: string) =>
  ({ choices: [{ delta: { content } }] }) as unknown as ChatCompletionChunk

/** usage が乗るチャンクは choices が空で来る。ここを取り違えると tok/s が取れない */
const usageChunk = (usage: Partial<CompletionUsage['extra']>) =>
  ({
    choices: [],
    usage: {
      prompt_tokens: 12,
      completion_tokens: 34,
      total_tokens: 46,
      extra: {
        e2e_latency_s: 2.5,
        prefill_tokens_per_s: 120.5,
        decode_tokens_per_s: 41.25,
        time_to_first_token_s: 0.35,
        ...usage,
      },
    },
  }) as unknown as ChatCompletionChunk

const engineOf = (chunks: ChatCompletionChunk[]) => {
  const create = vi.fn(async (_req: unknown) => ({
    async *[Symbol.asyncIterator]() {
      for (const c of chunks) yield c
    },
  }))
  const engine = { chat: { completions: { create } } } as unknown as ChatCapableEngine
  return { engine, create }
}

test('デルタを繋いで逐次コールバックする', async () => {
  const { engine } = engineOf([textChunk('こん'), textChunk('にち'), textChunk('は')])
  const seen: string[] = []
  const result = await streamReply(engine, [], (soFar) => seen.push(soFar))

  expect(seen).toEqual(['こん', 'こんにち', 'こんにちは'])
  expect(result.content).toBe('こんにちは')
})

test('include_usage を必ず付ける。付けないと最終チャンクに usage が乗らない', async () => {
  const { engine, create } = engineOf([textChunk('hi')])
  await streamReply(engine, [], () => {})
  expect(create.mock.calls[0][0]).toMatchObject({
    stream: true,
    stream_options: { include_usage: true },
  })
})

test('choices が空の usage チャンクから測定値を取る', async () => {
  const { engine } = engineOf([textChunk('hi'), usageChunk({})])
  const { content, stats } = await streamReply(engine, [], () => {})

  expect(content).toBe('hi')
  expect(stats).toEqual({
    promptTokens: 12,
    completionTokens: 34,
    ttftMs: 350,
    prefillTps: 120.5,
    decodeTps: 41.25,
    e2eMs: 2500,
  })
})

test('usage チャンクが来ない終わり方でも本文は返す', async () => {
  const { engine } = engineOf([textChunk('hi')])
  const { content, stats } = await streamReply(engine, [], () => {})
  expect(content).toBe('hi')
  expect(stats).toBeNull()
})

test('toStats は秒をミリ秒に直す', () => {
  const usage = {
    prompt_tokens: 1,
    completion_tokens: 2,
    extra: {
      e2e_latency_s: 1.2345,
      prefill_tokens_per_s: 1,
      decode_tokens_per_s: 2,
      time_to_first_token_s: 0.0004,
    },
  } as unknown as CompletionUsage
  expect(toStats(usage).e2eMs).toBe(1235)
  expect(toStats(usage).ttftMs).toBe(0)
})

test('システムプロンプトは保存せず送信時に前置きする', () => {
  const messages = buildMessages([{ role: 'user', content: 'a' }], 'b')
  expect(messages[0]).toEqual({ role: 'system', content: SYSTEM_PROMPT })
  expect(messages.at(-1)).toEqual({ role: 'user', content: 'b' })
  expect(messages).toHaveLength(3)
})
