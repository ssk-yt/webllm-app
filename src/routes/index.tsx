import { createFileRoute } from '@tanstack/react-router'
import { useCallback, useEffect, useState } from 'react'
import { ChatPanel } from '#/components/Chat'
import { ModelPicker } from '#/components/ModelPicker'
import { StatusBar } from '#/components/StatusBar'
import { Button } from '#/components/ui'
import { useCachedInventory } from '#/hooks/useCachedInventory'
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
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [deleteProblem, setDeleteProblem] = useState<string | null>(null)
  const [statusOpen, setStatusOpen] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)

  const choice = findModel(selectedKey)
  // WebGPU の判定が終わるまでは、どちらの版を見るべきか決まらない
  const selectedId =
    gpu?.available === true ? selectVariant(choice, gpu.capabilities.hasF16).id : null
  const { cached, refresh: refreshCache } = useCachedModel(selectedId)
  const { usage, supported: storageSupported, refresh: refreshStorage } = useStorageUsage()
  const {
    models: cachedModels,
    checked: inventoryChecked,
    refresh: refreshInventory,
  } = useCachedInventory()

  const ready = engineState.phase === 'ready'
  const loaded = ready ? engineState.variant : null

  // navigator を触るのでマウント後に読む
  useEffect(() => {
    setMemoryGB(deviceMemoryGB())
  }, [])

  // 読み込みが終わるとキャッシュ済みになり使用量も増えるので取り直す
  useEffect(() => {
    if (engineState.phase === 'ready') {
      refreshCache()
      refreshStorage()
      refreshInventory()
      setPickerOpen(false)
    }
  }, [engineState.phase, refreshCache, refreshStorage, refreshInventory])

  const onDelete = useCallback(
    async (modelId: string) => {
      setDeletingId(modelId)
      setDeleteProblem(null)
      try {
        const result = await deleteModel(modelId)
        // 黙って何も起きないのがいちばん困る。消せなかったら言う
        if (result.problem !== null) setDeleteProblem(result.problem)
        else if (result.removed === 0) setDeleteProblem('消せるものが見つからなかった')
      } catch (e) {
        setDeleteProblem(e instanceof Error ? e.message : String(e))
      } finally {
        setDeletingId(null)
        await refreshCache()
        await refreshStorage()
        await refreshInventory()
      }
    },
    [refreshCache, refreshStorage, refreshInventory],
  )

  const showPicker = !ready || pickerOpen

  return (
    <div className="mx-auto flex h-full max-w-[42rem] flex-col">
      <StatusBar
        gpu={gpu}
        loaded={loaded}
        usage={usage}
        storageSupported={storageSupported}
        cachedModels={cachedModels}
        inventoryChecked={inventoryChecked}
        deletingId={deletingId}
        deleteProblem={deleteProblem}
        expanded={statusOpen}
        onToggle={() => setStatusOpen((v) => !v)}
        onDelete={onDelete}
      />

      {showPicker && (
        <ModelPicker
          gpu={gpu}
          state={engineState}
          selectedKey={selectedKey}
          cached={cached}
          deviceMemoryGB={memoryGB}
          onSelect={setSelectedKey}
          onLoad={() => {
            if (gpu?.available) load(choice, gpu.capabilities.hasF16)
          }}
        />
      )}

      {ready && !pickerOpen && (
        <>
          <ChatPanel ready={ready} state={chatState} busy={busy} onSend={send} />
          <div className="px-4 pb-5">
            <Button variant="quiet" onClick={() => setPickerOpen(true)}>
              モデルを変える
            </Button>
          </div>
        </>
      )}

      {ready && pickerOpen && (
        <div className="px-4 pb-5">
          <Button variant="quiet" onClick={() => setPickerOpen(false)}>
            会話に戻る
          </Button>
        </div>
      )}
    </div>
  )
}
