import { useEffect, useState } from 'react'
import { detectWebGpu, UNAVAILABLE_MESSAGE, type WebGpuStatus } from '#/lib/webgpu'

/**
 * 判定は `navigator` を触るので、モジュールの評価時ではなくマウント後に走らせる。
 */
export function useWebGpuStatus(): WebGpuStatus | null {
  const [status, setStatus] = useState<WebGpuStatus | null>(null)

  useEffect(() => {
    let alive = true
    detectWebGpu().then((s) => {
      if (alive) setStatus(s)
    })
    return () => {
      alive = false
    }
  }, [])

  return status
}

export function WebGpuStatusPanel() {
  const status = useWebGpuStatus()

  if (status === null) {
    return <p>WebGPU を判定中…</p>
  }

  if (!status.available) {
    return (
      <section>
        <h2>WebGPU は利用できない</h2>
        <p>{UNAVAILABLE_MESSAGE[status.reason]}</p>
        <p>
          理由: <code>{status.reason}</code>
        </p>
        {status.detail && <pre>{status.detail}</pre>}
      </section>
    )
  }

  const c = status.capabilities
  return (
    <section>
      <h2>WebGPU は利用できる</h2>
      <dl>
        <dt>shader-f16</dt>
        <dd>{c.hasF16 ? 'あり（q4f16 版を選べる）' : 'なし（q4f32 版に落とす）'}</dd>
        <dt>maxBufferSize</dt>
        <dd>{c.maxBufferMB} MB</dd>
        <dt>maxStorageBufferBindingSize</dt>
        <dd>{c.maxStorageBindingMB} MB</dd>
        <dt>vendor</dt>
        <dd>{c.vendor}</dd>
        <dt>architecture</dt>
        <dd>{c.architecture}</dd>
        <dt>device</dt>
        <dd>{c.device}</dd>
        {c.description && (
          <>
            <dt>description</dt>
            <dd>{c.description}</dd>
          </>
        )}
      </dl>
      <p>これらの値はフィンガープリント対策で段階化されている。GPU の生の性能値ではない。</p>
    </section>
  )
}
