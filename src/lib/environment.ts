/**
 * 端末側の情報。Phase 2 の測定レコード（`Environment`）の種になる。
 *
 * `navigator` を触るのでモジュールのトップレベルからは呼ばない。
 */

/**
 * 端末の RAM（GB）。**Chrome 系でしか取れない。**
 *
 * iOS Safari では常に undefined になる。しかも iOS のタブが使えるメモリの上限は
 * WebGPU の `limits` からも読めないので、観測対象の iPhone ではこの値は得られない。
 * 「取れない」ことを隠さず undefined のまま扱う。
 */
export function deviceMemoryGB(): number | undefined {
  const n = navigator as Navigator & { deviceMemory?: number }
  return typeof n.deviceMemory === 'number' ? n.deviceMemory : undefined
}

export interface StorageUsage {
  usageBytes: number
  /** ブラウザが見積もったオリジンあたりの上限 */
  quotaBytes: number
  /**
   * 永続化されているか。判定できなければ null。
   *
   * iOS Safari は 7 日間操作が無いとオリジンのデータを丸ごと evict する
   * （docs/webgpu-constraints.md）。キャッシュが消えていた理由の切り分けに使う。
   * ここでは読むだけで `persist()` の要求はしない（Phase 5）。
   */
  persisted: boolean | null
}

/** `navigator.storage` が無い環境では null。壊さず「読めない」として扱う */
export async function storageUsage(): Promise<StorageUsage | null> {
  if (!navigator.storage?.estimate) return null
  try {
    const { usage, quota } = await navigator.storage.estimate()
    let persisted: boolean | null = null
    if (navigator.storage.persisted) {
      persisted = await navigator.storage.persisted().catch(() => null)
    }
    return { usageBytes: usage ?? 0, quotaBytes: quota ?? 0, persisted }
  } catch {
    return null
  }
}

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB']

/** 数 GB から数十 GB を扱うので、桁が飛んでも読める形にする */
export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B'
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), UNITS.length - 1)
  const value = bytes / 1024 ** i
  // GB 以上は小数第 1 位まで。MB 以下は整数で足りる
  return `${i >= 3 ? value.toFixed(1) : Math.round(value)} ${UNITS[i]}`
}

export function usagePercent(usage: StorageUsage): number | null {
  if (usage.quotaBytes <= 0) return null
  return Math.round((usage.usageBytes / usage.quotaBytes) * 100)
}
