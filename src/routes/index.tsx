import { createFileRoute } from '@tanstack/react-router'
import { ModelLoaderPanel } from '#/components/ModelLoader'
import { WebGpuStatusPanel } from '#/components/WebGpuStatus'
import { useMlcEngine } from '#/hooks/useMlcEngine'
import { useWebGpuStatus } from '#/hooks/useWebGpuStatus'
import { PHASE1_MODEL } from '#/lib/models'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  const gpu = useWebGpuStatus()
  const { state, load } = useMlcEngine()

  return (
    <main>
      <h1>webllm-app</h1>
      <WebGpuStatusPanel status={gpu} />
      <ModelLoaderPanel
        gpu={gpu}
        state={state}
        onLoad={() => {
          if (gpu?.available) load(PHASE1_MODEL, gpu.capabilities.hasF16)
        }}
      />
    </main>
  )
}
