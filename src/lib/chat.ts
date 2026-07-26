import type {
  ChatCompletionChunk,
  ChatCompletionMessageParam,
  CompletionUsage,
} from '@mlc-ai/web-llm'

/**
 * システムプロンプトは固定値。編集 UI は作らない（docs/concept.md）。
 * 保存もしない。送信時に組み立てる（docs/data-model.md）。
 */
export const SYSTEM_PROMPT = 'You are a helpful assistant. Answer concisely.'

export interface GenerationStats {
  promptTokens: number
  completionTokens: number
  /** 最初のトークンまで */
  ttftMs: number
  prefillTps: number
  decodeTps: number
  e2eMs: number
}

/**
 * ストリームの最後のチャンクに乗ってくる usage から測定値を抜く。
 * Phase 2 の測定レコードも同じ値を使うので、取り出しはここ 1 箇所にまとめる。
 */
export function toStats(usage: CompletionUsage): GenerationStats {
  const extra = usage.extra
  return {
    promptTokens: usage.prompt_tokens,
    completionTokens: usage.completion_tokens,
    ttftMs: Math.round(extra.time_to_first_token_s * 1000),
    prefillTps: extra.prefill_tokens_per_s,
    decodeTps: extra.decode_tokens_per_s,
    e2eMs: Math.round(extra.e2e_latency_s * 1000),
  }
}

/** 生成に必要な部分だけ。テストで engine 全体を作らなくて済むようにしている */
export interface ChatCapableEngine {
  chat: {
    completions: {
      create: (req: {
        stream: true
        stream_options: { include_usage: true }
        messages: ChatCompletionMessageParam[]
      }) => Promise<AsyncIterable<ChatCompletionChunk>>
    }
  }
}

export interface StreamResult {
  content: string
  /** include_usage を付けても最終チャンクが来ない終わり方があるので null を許す */
  stats: GenerationStats | null
}

export async function streamReply(
  engine: ChatCapableEngine,
  messages: ChatCompletionMessageParam[],
  onDelta: (contentSoFar: string) => void,
): Promise<StreamResult> {
  const stream = await engine.chat.completions.create({
    stream: true,
    // これを付けないと最終チャンクに usage が乗らず、トークン毎秒が取れない
    stream_options: { include_usage: true },
    messages,
  })

  let content = ''
  let stats: GenerationStats | null = null

  for await (const chunk of stream) {
    const delta = chunk.choices[0]?.delta?.content
    if (delta) {
      content += delta
      onDelta(content)
    }
    // usage が乗るチャンクは choices が空なので、delta とは別に見る
    if (chunk.usage) {
      stats = toStats(chunk.usage)
    }
  }

  return { content, stats }
}

export function buildMessages(
  history: { role: 'user' | 'assistant'; content: string }[],
  next: string,
): ChatCompletionMessageParam[] {
  return [
    { role: 'system', content: SYSTEM_PROMPT },
    ...history,
    { role: 'user' as const, content: next },
  ]
}
