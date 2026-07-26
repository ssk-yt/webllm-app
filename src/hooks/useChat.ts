import { useCallback, useState } from 'react'
import type { ChatCapableEngine, GenerationStats } from '#/lib/chat'
import { buildMessages, streamReply } from '#/lib/chat'

export interface ChatTurn {
  role: 'user' | 'assistant'
  content: string
}

export interface ChatState {
  turns: ChatTurn[]
  /** 生成中の応答。確定すると turns に移る */
  streaming: string | null
  stats: GenerationStats | null
  error: string | null
}

const INITIAL: ChatState = { turns: [], streaming: null, stats: null, error: null }

export function useChat(engine: ChatCapableEngine | null) {
  const [state, setState] = useState<ChatState>(INITIAL)
  const busy = state.streaming !== null

  const send = useCallback(
    async (text: string) => {
      if (!engine || busy || text.trim() === '') return

      const history = state.turns
      setState((s) => ({
        ...s,
        turns: [...s.turns, { role: 'user', content: text }],
        streaming: '',
        stats: null,
        error: null,
      }))

      try {
        const { content, stats } = await streamReply(
          engine,
          buildMessages(history, text),
          (soFar) => setState((s) => ({ ...s, streaming: soFar })),
        )
        setState((s) => ({
          ...s,
          turns: [...s.turns, { role: 'assistant', content }],
          streaming: null,
          stats,
        }))
      } catch (e) {
        // 失敗そのものが観測対象なので握りつぶさない
        setState((s) => ({
          ...s,
          streaming: null,
          error: e instanceof Error ? e.message : String(e),
        }))
      }
    },
    [engine, busy, state.turns],
  )

  return { state, busy, send }
}
