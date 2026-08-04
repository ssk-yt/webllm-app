import { useMemo, useState } from 'react'
import type { EngineState } from '#/hooks/useMlcEngine'
import { looksTooLarge, MODEL_CHOICES, type ModelChoice, selectVariant } from '#/lib/models'
import type { WebGpuStatus } from '#/lib/webgpu'
import { Bar, Button, Num, Qual, Row } from './ui'

/**
 * モデルの選択と読み込み。
 *
 * 159 件を `select` 1 個で選ぶのは窮屈なので、検索つきのリストにしている。
 * **載らないモデルも選ばせる**（docs/concept.md）。無効化はしない。
 */
interface Props {
  gpu: WebGpuStatus | null
  state: EngineState
  selectedKey: string
  /** 選択中のモデルがキャッシュ済みか。判定中は null */
  cached: boolean | null
  deviceMemoryGB: number | undefined
  deleting: boolean
  onSelect: (key: string) => void
  onLoad: () => void
  onDelete: () => void
}

export function ModelPicker({
  gpu,
  state,
  selectedKey,
  cached,
  deviceMemoryGB,
  deleting,
  onSelect,
  onLoad,
  onDelete,
}: Props) {
  const [query, setQuery] = useState('')

  if (gpu === null) return null
  if (!gpu.available) {
    return (
      <p className="px-4 py-6 text-ink-2 text-sm">WebGPU が使えないのでモデルを読み込めない。</p>
    )
  }

  const hasF16 = gpu.capabilities.hasF16
  const loading = state.phase === 'loading'
  const loadedId = state.phase === 'ready' ? state.variant.id : null
  const choice = MODEL_CHOICES.find((m) => m.key === selectedKey) ?? MODEL_CHOICES[0]
  const variant = selectVariant(choice, hasF16)

  return (
    <div className="flex flex-col gap-5 px-4 py-5">
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={`検索 · ${MODEL_CHOICES.length} 件`}
        aria-label="モデルを検索"
        className="min-h-11 rounded-[--radius-part] bg-surface px-3 text-sm placeholder:text-ink-3"
      />

      <ModelList
        query={query}
        hasF16={hasF16}
        selectedKey={choice.key}
        loadedId={loadedId}
        deviceMemoryGB={deviceMemoryGB}
        disabled={loading || deleting}
        onSelect={onSelect}
      />

      <Detail
        choice={choice}
        hasF16={hasF16}
        cached={cached}
        loadedId={loadedId}
        deviceMemoryGB={deviceMemoryGB}
      />

      <div className="flex gap-2">
        <Button
          variant="primary"
          className="flex-1"
          onClick={onLoad}
          disabled={loading || deleting || variant.id === loadedId}
        >
          {loading
            ? '読み込み中…'
            : variant.id === loadedId
              ? '読み込み済み'
              : loadedId
                ? '切り替える'
                : '読み込む'}
        </Button>
        {/* 低頻度の操作。主操作と competing させない（docs/DESIGN.md） */}
        <Button
          variant="quiet"
          onClick={onDelete}
          disabled={loading || deleting || cached !== true}
        >
          {deleting ? '削除中…' : 'キャッシュを削除'}
        </Button>
      </div>

      {state.phase === 'loading' && <Progress state={state} />}
      {state.phase === 'ready' && (
        <p className="text-ink-2 text-xs">
          読み込み完了 <Num>{(state.durationMs / 1000).toFixed(1)}</Num> 秒（
          {state.fromCache ? 'キャッシュ' : '初回ダウンロード'}）
        </p>
      )}
      {state.phase === 'error' && <Failure message={state.message} />}
    </div>
  )
}

function ModelList({
  query,
  hasF16,
  selectedKey,
  loadedId,
  deviceMemoryGB,
  disabled,
  onSelect,
}: {
  query: string
  hasF16: boolean
  selectedKey: string
  loadedId: string | null
  deviceMemoryGB: number | undefined
  disabled: boolean
  onSelect: (key: string) => void
}) {
  const items = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (q === '') return MODEL_CHOICES
    return MODEL_CHOICES.filter((m) => m.key.toLowerCase().includes(q))
  }, [query])

  if (items.length === 0) {
    return <p className="py-4 text-ink-3 text-xs">該当するモデルが無い。</p>
  }

  return (
    <ul aria-label="モデル" className="max-h-72 overflow-y-auto">
      {items.map((m) => {
        const v = selectVariant(m, hasF16)
        const selected = m.key === selectedKey
        return (
          <li key={m.key}>
            <button
              type="button"
              disabled={disabled}
              aria-current={selected}
              onClick={() => onSelect(m.key)}
              className={`flex min-h-11 w-full flex-col justify-center rounded-[--radius-part] px-3 py-2 text-left transition-colors duration-[140ms] hover:bg-hover ${
                selected ? 'bg-hover' : ''
              }`}
            >
              <span className="text-sm">{m.label}</span>
              <span className="text-[11px] text-ink-3">
                <Num>{v.vramMB} MB</Num>
                {v.id === loadedId && ' · 読み込み済み'}
                {m.custom && <Qual> · 概算</Qual>}
                {looksTooLarge(v, deviceMemoryGB) && <Qual> · 大きすぎる可能性</Qual>}
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

function Detail({
  choice,
  hasF16,
  cached,
  loadedId,
  deviceMemoryGB,
}: {
  choice: ModelChoice
  hasF16: boolean
  cached: boolean | null
  loadedId: string | null
  deviceMemoryGB: number | undefined
}) {
  const variant = selectVariant(choice, hasF16)
  const fellBackToF32 = !hasF16 && choice.f32 !== undefined
  // f32 版が無いモデルを f16 非対応の環境で選ぶと落ちる。止めはしないが黙ってもいない
  const willLikelyFail = !hasF16 && choice.f32 === undefined

  return (
    <div className="rounded-[--radius-card] bg-surface p-4">
      <p className="mb-2 break-all font-mono text-[11px] text-ink-2">{variant.id}</p>
      <Row label="必要 VRAM">
        <Num>{variant.vramMB} MB</Num>
        {looksTooLarge(variant, deviceMemoryGB) && <Qual> この端末には大きすぎる可能性</Qual>}
      </Row>
      <Row label="コンテキスト長">
        <Num>{choice.contextWindow}</Num>
      </Row>
      <Row label="キャッシュ">
        {cached === null ? <Qual>確認中…</Qual> : cached ? '保存済み' : <Qual>未ダウンロード</Qual>}
        {variant.id === loadedId && ' · 読み込み済み'}
      </Row>

      {choice.note && <Note>{choice.note}</Note>}
      {choice.custom && (
        // 実行されるコードの出所が mlc-ai 公式ではないことを隠さない
        <Note>
          prebuilt 外のモデル。第三者がコンパイルした wasm を読む。必要 VRAM
          は重みの合計からの概算で、prebuilt の値とは出所が違う。
        </Note>
      )}
      {fellBackToF32 && <Note>shader-f16 が無いので q4f32 版を使う。</Note>}
      {willLikelyFail && (
        <Note>
          f32 版が無い。shader-f16 が無いこの端末では落ちる見込み。それでも選択は止めない。
        </Note>
      )}
      {choice.vlm && <Note>画像も扱えるモデルだが、このアプリはテキストのみで使う。</Note>}
      {deviceMemoryGB === undefined && (
        // 「まだ判定していない」ではなく「判定できない」と出す
        <Note>この端末では搭載メモリを読み取れないので、載るかどうかの事前判定はできない。</Note>
      )}
    </div>
  )
}

function Progress({ state }: { state: Extract<EngineState, { phase: 'loading' }> }) {
  return (
    // 初回は数分かかる。無反応に見えると「固まった」と判断されるので必ず出す
    <div>
      <div className="mb-1 flex items-baseline justify-between">
        <Num className="font-light text-2xl">
          {Math.round(state.progress * 100)}
          <span className="text-ink-3 text-base">%</span>
        </Num>
        <span className="text-[11px] text-ink-3">
          {state.fromCache ? 'キャッシュから読み込み中' : '初回ダウンロード中'}
        </span>
      </div>
      <Bar value={state.progress} />
      {/* 生のテキストをそのまま出す。動いている証拠になる */}
      <p className="mt-3 break-all font-mono text-[11px] text-ink-3">{state.text}</p>
    </div>
  )
}

function Failure({ message }: { message: string }) {
  return (
    <div className="rounded-[--radius-card] bg-surface p-4">
      {/* 謝らない。何が起きたかを曖昧にしない */}
      <p className="mb-2 text-sm">読み込めなかった</p>
      <p className="break-all font-mono text-[11px] leading-relaxed">{message}</p>
    </div>
  )
}

function Note({ children }: { children: React.ReactNode }) {
  return <p className="mt-3 text-[11px] text-ink-3 leading-relaxed">{children}</p>
}
