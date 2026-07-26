import { createFileRoute } from '@tanstack/react-router'
import { ChatPanel } from '#/components/Chat'
import { ModelLoaderPanel } from '#/components/ModelLoader'
import { WebGpuStatusPanel } from '#/components/WebGpuStatus'
import { useChat } from '#/hooks/useChat'
import { useMlcEngine } from '#/hooks/useMlcEngine'
import { useWebGpuStatus } from '#/hooks/useWebGpuStatus'
import { PHASE1_MODEL } from '#/lib/models'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  const gpu = useWebGpuStatus()
  const { state: engineState, engine, load } = useMlcEngine()
  const { state: chatState, busy, send } = useChat(engine)

  return (
    <main>
      <h1>webllm-app</h1>
      <WebGpuStatusPanel status={gpu} />
      <ModelLoaderPanel
        gpu={gpu}
        state={engineState}
        onLoad={() => {
          if (gpu?.available) load(PHASE1_MODEL, gpu.capabilities.hasF16)
        }}
      />
      <ChatPanel
        ready={engineState.phase === 'ready'}
        state={chatState}
        busy={busy}
        onSend={send}
      />
    </main>
  )
}
