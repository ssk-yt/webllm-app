import { useEffect, useState } from 'react'
import { detectWebGpu, type WebGpuStatus } from '#/lib/webgpu'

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
