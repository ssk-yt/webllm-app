import { useState } from 'react'
import type { CachedModel } from '#/lib/cache-inventory'
import { formatBytes, type StorageUsage, usagePercent } from '#/lib/environment'
import type { ModelVariant } from '#/lib/models'
import { UNAVAILABLE_MESSAGE, type WebGpuStatus } from '#/lib/webgpu'
import { Bar, Button, Num, Qual, Row } from './ui'

/**
 * 画面上端に常駐する 1 行。
 *
 * **入れてよいのは 2 つだけ**（docs/DESIGN.md）。載っているモデルと、ストレージの使用量。
 * それ以上は展開したときにだけ出す。測定を隠しもしないし、居座らせもしない。
 */
interface Props {
  gpu: WebGpuStatus | null
  loaded: ModelVariant | null
  usage: StorageUsage | null
  storageSupported: boolean | null
  /** キャッシュ済みのモデル。null は調べられなかったことを表す */
  cachedModels: CachedModel[] | null
  inventoryChecked: boolean
  /** 削除中の model_id。全消去中は '*' */
  deletingId: string | null
  problem: string | null
  expanded: boolean
  onToggle: () => void
  onDelete: (modelId: string) => void
  onDeleteAll: () => void
}

export function StatusBar({
  gpu,
  loaded,
  usage,
  storageSupported,
  cachedModels,
  inventoryChecked,
  deletingId,
  problem,
  expanded,
  onToggle,
  onDelete,
  onDeleteAll,
}: Props) {
  const percent = usage ? usagePercent(usage) : null

  return (
    <div className="sticky top-0 z-10 bg-surface">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className="flex min-h-11 w-full items-center justify-between gap-4 px-4 text-left text-[11px] text-ink-2 transition-colors duration-[140ms] hover:text-ink"
      >
        <span className="truncate">
          {loaded ? (
            <>
              {loaded.id.replace(/-q\d.*$/, '')} <Num>{loaded.vramMB} MB</Num>
            </>
          ) : (
            'モデル未読み込み'
          )}
        </span>
        <span className="shrink-0 tabular-nums">
          {storageSupported === false
            ? '容量は読めない'
            : usage
              ? `${formatBytes(usage.usageBytes)} / ${formatBytes(usage.quotaBytes)}`
              : '…'}
        </span>
      </button>

      {expanded && (
        <div className="border-line border-t px-4 pt-4 pb-5">
          <GpuDetail gpu={gpu} />
          <div className="h-5" />
          <StorageDetail usage={usage} supported={storageSupported} percent={percent} />
          <div className="h-5" />
          <CachedModels
            models={cachedModels}
            checked={inventoryChecked}
            deletingId={deletingId}
            problem={problem}
            onDelete={onDelete}
            onDeleteAll={onDeleteAll}
          />
        </div>
      )}
    </div>
  )
}

function GpuDetail({ gpu }: { gpu: WebGpuStatus | null }) {
  if (gpu === null) return <p className="text-ink-3 text-xs">WebGPU を判定中…</p>

  if (!gpu.available) {
    return (
      <div>
        <Label>WebGPU</Label>
        <p className="text-ink-2 text-xs leading-relaxed">{UNAVAILABLE_MESSAGE[gpu.reason]}</p>
        <p className="mt-2 font-mono text-[11px] text-ink-3">reason: {gpu.reason}</p>
        {gpu.detail && <pre className="mt-2 text-[11px] text-ink-3">{gpu.detail}</pre>}
      </div>
    )
  }

  const c = gpu.capabilities
  return (
    <div>
      <Label>この端末</Label>
      <Row label="shader-f16">{c.hasF16 ? 'あり' : 'なし'}</Row>
      <Row label="maxBufferSize">
        <Num>{c.maxBufferMB} MB</Num>
      </Row>
      <Row label="maxStorageBufferBindingSize">
        <Num>{c.maxStorageBindingMB} MB</Num>
      </Row>
      <Row label="vendor">{c.vendor}</Row>
      <Row label="architecture">{c.architecture}</Row>
      {/* 「まだ取っていない」ではなく「取れない」と書く。空欄にすると無いように見える */}
      <Row label="搭載メモリ">
        <Qual>読み取れない</Qual>
      </Row>
      <Row label="タブのメモリ上限">
        <Qual>どの API にも無い</Qual>
      </Row>
      <p className="mt-2 text-[11px] text-ink-3 leading-relaxed">
        これらの値はフィンガープリント対策で段階化されている。GPU の生の性能値ではない。
      </p>
    </div>
  )
}

function StorageDetail({
  usage,
  supported,
  percent,
}: {
  usage: StorageUsage | null
  supported: boolean | null
  percent: number | null
}) {
  if (supported === null) return null

  if (!supported || usage === null) {
    return (
      <div>
        <Label>ストレージ</Label>
        {/* 0 バイトとは表示しない。読めないことと空であることは違う */}
        <p className="text-ink-2 text-xs">このブラウザでは使用量を読み取れない。</p>
      </div>
    )
  }

  return (
    <div>
      <Label>ストレージ</Label>
      <Row label="使用量（右は見積もり）">
        <Num>
          {formatBytes(usage.usageBytes)} / {formatBytes(usage.quotaBytes)}
        </Num>
        {percent !== null && <span className="text-ink-3"> （{percent}%）</span>}
      </Row>
      <div className="mt-2">
        <Bar value={percent === null ? 0 : percent / 100} />
      </div>
      <Row label="永続化">
        {usage.persisted === null ? (
          <Qual>判定できない</Qual>
        ) : usage.persisted ? (
          'されている'
        ) : (
          'されていない'
        )}
      </Row>
      {usage.persisted === false && (
        <p className="mt-2 text-[11px] text-ink-3 leading-relaxed">
          容量が逼迫すると OS やブラウザに消される。iOS は 7
          日間このサイトを開かないだけでもオリジンのデータを丸ごと消す。
        </p>
      )}
    </div>
  )
}

/**
 * キャッシュ済みモデル。容量を空けたいときはここから消す。
 *
 * サイズは prebuilt の既知の値からの**概算**である。実測しようとして端末を
 * 固めたことがあるので、ここではストレージを読まない（#38）。
 */
function CachedModels({
  models,
  checked,
  deletingId,
  problem,
  onDelete,
  onDeleteAll,
}: {
  models: CachedModel[] | null
  checked: boolean
  deletingId: string | null
  problem: string | null
  onDelete: (modelId: string) => void
  onDeleteAll: () => void
}) {
  const busy = deletingId !== null

  if (!checked) return <p className="text-ink-3 text-xs">ダウンロード済みを確認中…</p>

  if (models === null) {
    return (
      <div>
        <Label>ダウンロード済み</Label>
        {/* 「無い」のと「調べられない」のは違う */}
        <p className="text-ink-2 text-xs">このブラウザでは調べられない。</p>
      </div>
    )
  }

  return (
    <div>
      <Label>ダウンロード済み</Label>

      {models.length === 0 ? (
        <p className="text-ink-2 text-xs">まだ何も保存されていない。</p>
      ) : (
        <ul>
          {models.map((m) => (
            <li key={m.modelId} className="flex items-center justify-between gap-3 py-1">
              <span className="min-w-0">
                <span className="block truncate text-xs">{m.modelId}</span>
                <span className="block text-[11px] text-ink-3">
                  {m.indexOnly ? (
                    <Qual>索引だけが残っている。重みは入っていない</Qual>
                  ) : m.approxMB === null ? (
                    <Qual>{m.entries} ファイル</Qual>
                  ) : (
                    <>
                      <Num>{m.approxMB} MB</Num> <Qual>概算</Qual>
                    </>
                  )}
                </span>
              </span>
              <Button
                variant="quiet"
                className="shrink-0"
                disabled={busy}
                onClick={() => onDelete(m.modelId)}
              >
                {deletingId === m.modelId ? '削除中…' : '削除'}
              </Button>
            </li>
          ))}
        </ul>
      )}

      {models.length > 0 && (
        <DeleteAll busy={busy} deletingAll={deletingId === '*'} onConfirm={onDeleteAll} />
      )}

      {problem !== null && (
        <p className="mt-2 break-all font-mono text-[11px] text-ink leading-relaxed">
          削除できなかった: {problem}
        </p>
      )}
      <p className="mt-2 text-[11px] text-ink-3 leading-relaxed">
        削除すると次に読み込むときは初回ダウンロードからやり直しになる。サイズは prebuilt
        の値からの概算で、実測は上の使用量のほう。
      </p>
    </div>
  )
}

/** 数 GB が一度に消えるので、一度確認を挟む */
function DeleteAll({
  busy,
  deletingAll,
  onConfirm,
}: {
  busy: boolean
  deletingAll: boolean
  onConfirm: () => void
}) {
  const [asking, setAsking] = useState(false)

  if (deletingAll) return <p className="mt-3 text-ink-2 text-xs">全部消している…</p>

  if (!asking) {
    return (
      <div className="mt-3">
        <Button variant="quiet" className="-ml-3" disabled={busy} onClick={() => setAsking(true)}>
          全部消す
        </Button>
      </div>
    )
  }

  return (
    <div className="mt-3 flex items-center gap-2">
      <span className="text-ink-2 text-xs">全部消す？</span>
      <Button
        variant="secondary"
        disabled={busy}
        onClick={() => {
          setAsking(false)
          onConfirm()
        }}
      >
        消す
      </Button>
      <Button variant="quiet" onClick={() => setAsking(false)}>
        やめる
      </Button>
    </div>
  )
}

function Label({ children }: { children: string }) {
  return <p className="mb-2 text-[11px] text-ink-3 tracking-[0.11em]">{children}</p>
}
