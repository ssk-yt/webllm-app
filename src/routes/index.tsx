import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { ChatPanel } from '#/components/Chat'
import { ModelLoaderPanel } from '#/components/ModelLoader'
import { WebGpuStatusPanel } from '#/components/WebGpuStatus'
import { useCachedModels } from '#/hooks/useCachedModels'
import { useChat } from '#/hooks/useChat'
import { useMlcEngine } from '#/hooks/useMlcEngine'
import { useWebGpuStatus } from '#/hooks/useWebGpuStatus'
import { deviceMemoryGB } from '#/lib/environment'
import { DEFAULT_MODEL_KEY, findModel, MODEL_CHOICES } from '#/lib/models'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  const gpu = useWebGpuStatus()
  const { state: engineState, engine, load } = useMlcEngine()
  const { state: chatState, busy, send } = useChat(engine)
  const [selectedKey, setSelectedKey] = useState(DEFAULT_MODEL_KEY)
  const [memoryGB, setMemoryGB] = useState<number | undefined>(undefined)

  const hasF16 = gpu === null ? null : gpu.available ? gpu.capabilities.hasF16 : null
  const { status: cache, refresh: refreshCache } = useCachedModels(MODEL_CHOICES, hasF16)

  // navigator を触るのでマウント後に読む
  useEffect(() => {
    setMemoryGB(deviceMemoryGB())
  }, [])

  // ロードが終わるとキャッシュ済みのモデルが増えるので、バッジを取り直す
  useEffect(() => {
    if (engineState.phase === 'ready') refreshCache()
  }, [engineState.phase, refreshCache])

  return (
    <main>
      <h1>webllm-app</h1>
      <WebGpuStatusPanel status={gpu} />
      <ModelLoaderPanel
        gpu={gpu}
        state={engineState}
        selectedKey={selectedKey}
        cache={cache}
        deviceMemoryGB={memoryGB}
        onSelect={setSelectedKey}
        onLoad={() => {
          if (gpu?.available) load(findModel(selectedKey), gpu.capabilities.hasF16)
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
