import { useState } from 'react'
import type { ChatState } from '#/hooks/useChat'
import { Button, Num } from './ui'

interface Props {
  /** エンジンがまだ読み込まれていないうちは送信させない */
  ready: boolean
  state: ChatState
  busy: boolean
  onSend: (text: string) => void
}

export function ChatPanel({ ready, state, busy, onSend }: Props) {
  const [draft, setDraft] = useState('')

  if (!ready) return null

  const submit = () => {
    const text = draft.trim()
    if (text === '' || busy) return
    onSend(text)
    setDraft('')
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ol className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-4 py-6">
        {state.turns.map((turn, i) => (
          // 会話は追記しかされないので index で足りる。永続化は Phase 4
          // biome-ignore lint/suspicious/noArrayIndexKey: 追記のみで並び替えが無い
          <li key={i} className={turn.role === 'user' ? 'self-end max-w-[85%]' : ''}>
            {turn.role === 'user' ? (
              <div className="rounded-[--radius-bubble] bg-surface px-4 py-2.5 text-sm">
                {turn.content}
              </div>
            ) : (
              <div className="text-[15px] leading-[1.95] whitespace-pre-wrap">{turn.content}</div>
            )}
          </li>
        ))}
        {state.streaming !== null && (
          <li className="text-[15px] leading-[1.95] whitespace-pre-wrap">
            {state.streaming}
            {/* 生成中のカーソル。装飾なので読み上げからは外す */}
            <span aria-hidden="true" className="text-ink-3">
              ▌
            </span>
          </li>
        )}
      </ol>

      {state.stats && (
        <p className="px-4 text-[11px] text-ink-3">
          <Num>{state.stats.prefillTps.toFixed(1)}</Num> /{' '}
          <Num>{state.stats.decodeTps.toFixed(1)}</Num> tok/s · 最初のトークンまで{' '}
          <Num>{state.stats.ttftMs}</Num> ms · <Num>{state.stats.promptTokens}</Num> /{' '}
          <Num>{state.stats.completionTokens}</Num> tokens
        </p>
      )}

      {state.error && (
        <p className="mx-4 mt-3 rounded-[--radius-card] bg-surface p-4 font-mono text-[11px] leading-relaxed break-all">
          {state.error}
        </p>
      )}

      <div className="flex gap-2 px-4 pt-3 pb-5">
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          disabled={busy}
          rows={1}
          aria-label="メッセージ"
          placeholder="メッセージ"
          className="min-h-11 flex-1 resize-none rounded-[--radius-part] bg-surface px-3 py-2.5 text-sm placeholder:text-ink-3"
        />
        <Button variant="primary" onClick={submit} disabled={busy || draft.trim() === ''}>
          {busy ? '生成中…' : '送信'}
        </Button>
      </div>
    </div>
  )
}
