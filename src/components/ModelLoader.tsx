import type { CacheStatus } from '#/hooks/useCachedModels'
import type { EngineState } from '#/hooks/useMlcEngine'
import type { ModelChoice } from '#/lib/models'
import { looksTooLarge, MODEL_CHOICES, selectVariant } from '#/lib/models'
import type { WebGpuStatus } from '#/lib/webgpu'

interface Props {
  gpu: WebGpuStatus | null
  state: EngineState
  selectedKey: string
  cache: CacheStatus
  deviceMemoryGB: number | undefined
  onSelect: (key: string) => void
  onLoad: () => void
}

export function ModelLoaderPanel({
  gpu,
  state,
  selectedKey,
  cache,
  deviceMemoryGB,
  onSelect,
  onLoad,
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
  const selected = MODEL_CHOICES.find((m) => m.key === selectedKey) ?? MODEL_CHOICES[0]
  const selectedVariant = selectVariant(selected, hasF16)

  return (
    <section>
      <h2>モデル</h2>

      <ul>
        {MODEL_CHOICES.map((choice) => (
          <ModelRow
            key={choice.key}
            choice={choice}
            hasF16={hasF16}
            selected={choice.key === selectedKey}
            cached={cache[choice.key]}
            loadedId={loadedId}
            deviceMemoryGB={deviceMemoryGB}
            disabled={loading}
            onSelect={onSelect}
          />
        ))}
      </ul>

      {deviceMemoryGB === undefined && (
        // iOS Safari では端末の RAM もタブの上限も読めない。
        // 「まだ判定していない」ではなく「判定できない」と出す
        <p>この端末では搭載メモリを読み取れないので、載るかどうかの事前判定はできない。</p>
      )}

      <button type="button" onClick={onLoad} disabled={loading || selectedVariant.id === loadedId}>
        {selectedVariant.id === loadedId ? 'ロード済み' : loadedId ? '切り替える' : 'ロードする'}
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

function ModelRow({
  choice,
  hasF16,
  selected,
  cached,
  loadedId,
  deviceMemoryGB,
  disabled,
  onSelect,
}: {
  choice: ModelChoice
  hasF16: boolean
  selected: boolean
  cached: boolean | undefined
  loadedId: string | null
  deviceMemoryGB: number | undefined
  disabled: boolean
  onSelect: (key: string) => void
}) {
  const variant = selectVariant(choice, hasF16)
  const fellBackToF32 = !hasF16 && choice.f32 !== undefined
  // f32 版が無いモデルを f16 非対応の環境で選ぶと落ちる。止めはしないが黙ってもいない
  const willLikelyFailOnF16 = !hasF16 && choice.f32 === undefined

  return (
    <li>
      <label>
        <input
          type="radio"
          name="model"
          value={choice.key}
          checked={selected}
          disabled={disabled}
          onChange={() => onSelect(choice.key)}
        />{' '}
        {choice.label} — {variant.vramMB} MB ・ctx {choice.contextWindow}
        {cached === true && <> ・キャッシュ済み</>}
        {variant.id === loadedId && <> ・ロード中</>}
        {looksTooLarge(variant, deviceMemoryGB) && <> ・この端末には大きすぎる可能性</>}
      </label>
      <div>
        <code>{variant.id}</code>
        {fellBackToF32 && <> （shader-f16 が無いので q4f32 版）</>}
        {willLikelyFailOnF16 && <> （f32 版が無い。shader-f16 が無いこの端末では落ちる見込み）</>}
      </div>
      <div>{choice.note}</div>
    </li>
  )
}
