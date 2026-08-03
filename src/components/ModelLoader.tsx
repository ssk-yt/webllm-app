import type { EngineState } from '#/hooks/useMlcEngine'
import { looksTooLarge, MODEL_CHOICES, selectVariant } from '#/lib/models'
import type { WebGpuStatus } from '#/lib/webgpu'

interface Props {
  gpu: WebGpuStatus | null
  state: EngineState
  selectedKey: string
  /** 選択中のモデルがキャッシュ済みか。判定中は null */
  cached: boolean | null
  deviceMemoryGB: number | undefined
  onSelect: (key: string) => void
  onLoad: () => void
  onDelete: () => void
  deleting: boolean
}

export function ModelLoaderPanel({
  gpu,
  state,
  selectedKey,
  cached,
  deviceMemoryGB,
  onSelect,
  onLoad,
  onDelete,
  deleting,
}: Props) {
  if (gpu === null) return null

  if (!gpu.available) {
    return (
      <section>
        <h2>モデル</h2>
        <p>WebGPU が使えないのでロードできない。</p>
      </section>
    )
  }

  const hasF16 = gpu.capabilities.hasF16
  const loading = state.phase === 'loading'
  const loadedId = state.phase === 'ready' ? state.variant.id : null

  const choice = MODEL_CHOICES.find((m) => m.key === selectedKey) ?? MODEL_CHOICES[0]
  const variant = selectVariant(choice, hasF16)
  const fellBackToF32 = !hasF16 && choice.f32 !== undefined
  // f32 版が無いモデルを f16 非対応の環境で選ぶと落ちる。止めはしないが黙ってもいない
  const willLikelyFailOnF16 = !hasF16 && choice.f32 === undefined

  return (
    <section>
      <h2>モデル</h2>

      {/* 159 件あるのでラジオでは並べきれない。必要 VRAM の小さい順 */}
      <select
        aria-label="モデル"
        value={choice.key}
        disabled={loading}
        onChange={(e) => onSelect(e.target.value)}
      >
        {MODEL_CHOICES.map((m) => (
          <option key={m.key} value={m.key}>
            {m.label} — {selectVariant(m, hasF16).vramMB} MB ・ctx {m.contextWindow}
          </option>
        ))}
      </select>

      <dl>
        <dt>model_id</dt>
        <dd>
          <code>{variant.id}</code>
        </dd>
        <dt>必要 VRAM</dt>
        <dd>
          {variant.vramMB} MB
          {looksTooLarge(variant, deviceMemoryGB) && <> — この端末には大きすぎる可能性</>}
        </dd>
        <dt>コンテキスト長</dt>
        <dd>{choice.contextWindow}</dd>
        <dt>キャッシュ</dt>
        <dd>
          {cached === null ? '確認中…' : cached ? 'キャッシュ済み' : '未ダウンロード'}
          {variant.id === loadedId && <> ・ロード中</>}
        </dd>
      </dl>

      {choice.note && <p>{choice.note}</p>}
      {choice.custom && (
        // 実行されるコードの出所が mlc-ai 公式ではないことを隠さない
        <p>
          prebuilt 外のモデル。第三者がコンパイルした wasm を読む。必要 VRAM は重みの合計からの
          概算で、prebuilt の値とは出所が違う。
        </p>
      )}
      {fellBackToF32 && <p>shader-f16 が無いので q4f32 版を使う。</p>}
      {willLikelyFailOnF16 && (
        <p>f32 版が無い。shader-f16 が無いこの端末では落ちる見込み。それでも選択は止めない。</p>
      )}
      {choice.vlm && <p>画像も扱えるモデルだが、このアプリはテキストのみで使う。</p>}

      {deviceMemoryGB === undefined && (
        // iOS Safari では端末の RAM もタブの上限も読めない。
        // 「まだ判定していない」ではなく「判定できない」と出す
        <p>この端末では搭載メモリを読み取れないので、載るかどうかの事前判定はできない。</p>
      )}

      <button
        type="button"
        onClick={onLoad}
        disabled={loading || deleting || variant.id === loadedId}
      >
        {variant.id === loadedId ? 'ロード済み' : loadedId ? '切り替える' : 'ロードする'}
      </button>

      {/* 初回ロードの経路を測り直すために要る。一度キャッシュに入ると
          いちばん落ちやすい経路を二度と踏めなくなる（#19） */}
      <button type="button" onClick={onDelete} disabled={loading || deleting || cached !== true}>
        {deleting ? '削除中…' : 'キャッシュを削除'}
      </button>

      {loading && (
        // 初回は数分かかる。無反応に見えると「固まった」と判断されるので必ず出す
        <p>
          <progress value={state.progress} max={1} /> {Math.round(state.progress * 100)}% —{' '}
          {state.text}
          <br />
          {state.fromCache ? 'キャッシュから読み込み中' : '初回ダウンロード中'}
        </p>
      )}

      {state.phase === 'ready' && (
        <p>
          ロード完了: {(state.durationMs / 1000).toFixed(1)} 秒（
          {state.fromCache ? 'キャッシュ' : '初回ダウンロード'}）
        </p>
      )}

      {state.phase === 'error' && (
        <p>
          ロードに失敗した: <code>{state.message}</code>
        </p>
      )}
    </section>
  )
}
