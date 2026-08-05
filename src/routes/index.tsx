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
import { deleteAllCaches } from '#/lib/cache-inventory'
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
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [statusOpen, setStatusOpen] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)

  const choice = findModel(selectedKey)
  // WebGPU の判定が終わるまでは、どちらの版を見るべきか決まらない
  const selectedId =
    gpu?.available === true ? selectVariant(choice, gpu.capabilities.hasF16).id : null
  const { cached, refresh: refreshCache } = useCachedModel(selectedId)
  const { usage, supported: storageSupported, refresh: refreshStorage } = useStorageUsage()
  // メニューを開いたときだけ調べる。マウント時に走らせると読み込みを妨げる（#38）
  const {
    models: cachedModels,
    checked: inventoryChecked,
    refresh: refreshInventory,
  } = useCachedInventory(statusOpen)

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
      setPickerOpen(false)
    }
  }, [engineState.phase, refreshCache, refreshStorage])

  const afterDelete = useCallback(async () => {
    await refreshCache()
    await refreshStorage()
    await refreshInventory()
  }, [refreshCache, refreshStorage, refreshInventory])

  // モデル選択側の削除。一覧が実機で無事だと確認できるまでの保険として残す
  const onDelete = useCallback(async () => {
    if (selectedId === null) return
    setDeleting(true)
    try {
      await deleteModel(selectedId)
    } finally {
      setDeleting(false)
      await afterDelete()
    }
  }, [selectedId, afterDelete])

  const onDeleteFromList = useCallback(
    async (modelId: string) => {
      setDeletingId(modelId)
      setProblem(null)
      try {
        const r = await deleteModel(modelId)
        // 黙って何も起きないのがいちばん困る
        if (r.problem !== null) setProblem(r.problem)
        else if (r.removed === 0) setProblem('消せるものが見つからなかった')
      } catch (e) {
        setProblem(e instanceof Error ? e.message : String(e))
      } finally {
        setDeletingId(null)
        await afterDelete()
      }
    },
    [afterDelete],
  )

  const onDeleteAll = useCallback(async () => {
    setDeletingId('*')
    setProblem(null)
    try {
      const r = await deleteAllCaches()
      if (r.problem !== null) setProblem(r.problem)
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e))
    } finally {
      setDeletingId(null)
      await afterDelete()
    }
  }, [afterDelete])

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
        problem={problem}
        expanded={statusOpen}
        onToggle={() => setStatusOpen((v) => !v)}
        onDelete={onDeleteFromList}
        onDeleteAll={onDeleteAll}
      />

      {showPicker && (
        <ModelPicker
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
