import { useState } from 'react'
import type { ChatState } from '#/hooks/useChat'

interface Props {
  /** エンジンがまだロードされていないうちは送信させない */
  ready: boolean
  state: ChatState
  busy: boolean
  onSend: (text: string) => void
}

// 見た目は Phase 4 で作る。ここは貫通の確認に要る最小限だけ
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
    <section>
      <h2>チャット</h2>

      <ol>
        {state.turns.map((turn, i) => (
          // 会話は追記しかされないので index で足りる。永続化は Phase 4
          // biome-ignore lint/suspicious/noArrayIndexKey: 追記のみで並び替えが無い
          <li key={i}>
            <strong>{turn.role}</strong>: {turn.content}
          </li>
        ))}
        {state.streaming !== null && (
          <li>
            <strong>assistant</strong>: {state.streaming}
            {/* 生成中のカーソル。装飾なので読み上げからは外す */}
            <span aria-hidden="true">▌</span>
          </li>
        )}
      </ol>

      <textarea
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        disabled={busy}
        rows={3}
        aria-label="メッセージ"
      />
      <button type="button" onClick={submit} disabled={busy || draft.trim() === ''}>
        {busy ? '生成中…' : '送信'}
      </button>

      {state.stats && (
        <dl>
          <dt>prefill</dt>
          <dd>{state.stats.prefillTps.toFixed(1)} tok/s</dd>
          <dt>decode</dt>
          <dd>{state.stats.decodeTps.toFixed(1)} tok/s</dd>
          <dt>最初のトークンまで</dt>
          <dd>{state.stats.ttftMs} ms</dd>
          <dt>合計</dt>
          <dd>
            {state.stats.e2eMs} ms（prompt {state.stats.promptTokens} / completion{' '}
            {state.stats.completionTokens} tokens）
          </dd>
        </dl>
      )}

      {state.error && (
        <p>
          生成に失敗した: <code>{state.error}</code>
        </p>
      )}
    </section>
  )
}
