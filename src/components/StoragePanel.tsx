import { formatBytes, type StorageUsage, usagePercent } from '#/lib/environment'

interface Props {
  usage: StorageUsage | null
  /** null は判定中。false は navigator.storage が無い */
  supported: boolean | null
}

export function StoragePanel({ usage, supported }: Props) {
  if (supported === null) return null

  if (!supported || usage === null) {
    return (
      <section>
        <h2>ストレージ</h2>
        <p>このブラウザでは使用量を読み取れない。</p>
      </section>
    )
  }

  const percent = usagePercent(usage)

  return (
    <section>
      <h2>ストレージ</h2>
      <dl>
        <dt>使用量</dt>
        <dd>
          {formatBytes(usage.usageBytes)} / {formatBytes(usage.quotaBytes)}
          {percent !== null && <> （{percent}%）</>}
        </dd>
        <dt>永続化</dt>
        <dd>
          {usage.persisted === null
            ? '判定できない'
            : usage.persisted
              ? 'されている'
              : 'されていない'}
        </dd>
      </dl>
      {usage.persisted === false && (
        // docs/webgpu-constraints.md の 4-3。キャッシュが消えていた理由の候補になる
        <p>
          永続化されていないので、容量が逼迫すると OS やブラウザに消される。iOS は 7
          日間このサイトを開かないだけでもオリジンのデータを丸ごと消す。
        </p>
      )}
    </section>
  )
}
