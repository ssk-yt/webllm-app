import { createFileRoute } from '@tanstack/react-router'
import { useCallback, useEffect, useState } from 'react'
import { ChatPanel } from '#/components/Chat'
import { ModelLoaderPanel } from '#/components/ModelLoader'
import { StoragePanel } from '#/components/StoragePanel'
import { WebGpuStatusPanel } from '#/components/WebGpuStatus'
import { useCachedModel } from '#/hooks/useCachedModels'
import { useChat } from '#/hooks/useChat'
import { useMlcEngine } from '#/hooks/useMlcEngine'
import { useStorageUsage } from '#/hooks/useStorageUsage'
import { useWebGpuStatus } from '#/hooks/useWebGpuStatus'
import { deleteModel } from '#/lib/engine'
import { deviceMemoryGB } from '#/lib/environment'
import { DEFAULT_MODEL_KEY, findModel, selectVariant } from '#/lib/models'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  const gpu = useWebGpuStatus()
  const { state: engineState, engine, load } = useMlcEngine()
  const { state: chatState, busy, send } = useChat(engine)
  const [selectedKey, setSelectedKey] = useState(DEFAULT_MODEL_KEY)
  const [memoryGB, setMemoryGB] = useState<number | undefined>(undefined)
  const [deleting, setDeleting] = useState(false)

  const choice = findModel(selectedKey)
  // WebGPU の判定が終わるまでは、どちらの版を見るべきか決まらない
  const selectedId =
    gpu?.available === true ? selectVariant(choice, gpu.capabilities.hasF16).id : null
  const { cached, refresh: refreshCache } = useCachedModel(selectedId)
  const { usage, supported: storageSupported, refresh: refreshStorage } = useStorageUsage()

  // navigator を触るのでマウント後に読む
  useEffect(() => {
    setMemoryGB(deviceMemoryGB())
  }, [])

  // ロードが終わるとキャッシュ済みになり使用量も増えるので取り直す
  useEffect(() => {
    if (engineState.phase === 'ready') {
      refreshCache()
      refreshStorage()
    }
  }, [engineState.phase, refreshCache, refreshStorage])

  const onDelete = useCallback(async () => {
    if (selectedId === null) return
    setDeleting(true)
    try {
      await deleteModel(selectedId)
    } finally {
      setDeleting(false)
      await refreshCache()
      await refreshStorage()
    }
  }, [selectedId, refreshCache, refreshStorage])

  return (
    <main>
      <h1>webllm-app</h1>
      <WebGpuStatusPanel status={gpu} />
      <StoragePanel usage={usage} supported={storageSupported} />
      <ModelLoaderPanel
        gpu={gpu}
        state={engineState}
        selectedKey={selectedKey}
        cached={cached}
        deviceMemoryGB={memoryGB}
        deleting={deleting}
        onSelect={setSelectedKey}
        onLoad={() => {
          if (gpu?.available) load(choice, gpu.capabilities.hasF16)
        }}
        onDelete={onDelete}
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
