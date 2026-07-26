import type { EngineState } from '#/hooks/useMlcEngine'
import { PHASE1_MODEL, selectVariant } from '#/lib/models'
import type { WebGpuStatus } from '#/lib/webgpu'

interface Props {
  gpu: WebGpuStatus | null
  state: EngineState
  onLoad: () => void
}

export function ModelLoaderPanel({ gpu, state, onLoad }: Props) {
  if (gpu === null) return null

  if (!gpu.available) {
    return (
      <section>
        <h2>モデル</h2>
        <p>WebGPU が使えないのでロードできない。</p>
      </section>
    )
  }

  const variant = selectVariant(PHASE1_MODEL, gpu.capabilities.hasF16)
  const loading = state.phase === 'loading'

  return (
    <section>
      <h2>モデル</h2>
      <p>
        {PHASE1_MODEL.label} / <code>{variant.id}</code> / {variant.vramMB} MB
        {!gpu.capabilities.hasF16 && '（shader-f16 が無いので q4f32 版）'}
      </p>

      <button type="button" onClick={onLoad} disabled={loading || state.phase === 'ready'}>
        {state.phase === 'ready' ? 'ロード済み' : 'ロードする'}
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
