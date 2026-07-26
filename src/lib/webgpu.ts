/**
 * WebGPU の能力判定。
 *
 * `navigator.gpu` の有無だけでは足りない。GPU なしの Linux や仮想マシンでは
 * `navigator.gpu` はあるのに `requestAdapter()` が null を返す。開発機がまさに
 * これなので、両者を別の状態として扱う。
 */

/** 使えない理由。案内の文面を変えるためだけでなく、測定レコードにも残る想定 */
export type WebGpuUnavailableReason =
  /** secure context でない。`http://` の LAN アクセスがこれに当たる */
  | 'insecure-context'
  /** ブラウザが WebGPU 自体を実装していない */
  | 'unsupported'
  /** API はあるが GPU が露出していない（GPU なし Linux、仮想マシン、未対応ドライバ） */
  | 'no-adapter'

export interface WebGpuCapabilities {
  /** q4f16 版を選べるかどうかがこれで決まる */
  hasF16: boolean
  maxBufferMB: number
  maxStorageBindingMB: number
  vendor: string
  architecture: string
  device: string
  description: string
}

export type WebGpuStatus =
  | { available: true; capabilities: WebGpuCapabilities }
  | { available: false; reason: WebGpuUnavailableReason; detail?: string }

/**
 * `navigator.gpu` が無いときの理由を切り分ける。
 *
 * secure context の判定は `isSecureContext` に任せる。`http://localhost` を
 * 例外扱いする規則までブラウザ側が持っているので、プロトコルを自前で見ると
 * localhost で誤判定する。
 */
export function classifyMissingGpuApi(isSecureContext: boolean): WebGpuUnavailableReason {
  return isSecureContext ? 'unsupported' : 'insecure-context'
}

const BYTES_PER_MB = 1024 * 1024

export function toMB(bytes: number): number {
  return Math.round(bytes / BYTES_PER_MB)
}

/** `adapter` から画面と測定レコードの両方で使う値だけを抜く */
export function readCapabilities(adapter: GPUAdapter): WebGpuCapabilities {
  // adapter.info は返る値がフィンガープリント対策で段階化されているので、
  // 空文字が普通に返る。生の性能値ではない
  const info: Partial<GPUAdapterInfo> = adapter.info ?? {}
  return {
    hasF16: adapter.features.has('shader-f16'),
    maxBufferMB: toMB(adapter.limits.maxBufferSize),
    maxStorageBindingMB: toMB(adapter.limits.maxStorageBufferBindingSize),
    vendor: info.vendor || 'unknown',
    architecture: info.architecture || 'unknown',
    device: info.device || 'unknown',
    description: info.description || '',
  }
}

/**
 * 実行環境の WebGPU を判定する。
 *
 * `navigator` を参照するのでモジュールのトップレベルからは呼ばない。
 */
export async function detectWebGpu(): Promise<WebGpuStatus> {
  if (!('gpu' in navigator) || !navigator.gpu) {
    // window ではなく globalThis から読む。ワーカー側から同じ判定を使えるようにするため
    return { available: false, reason: classifyMissingGpuApi(globalThis.isSecureContext) }
  }

  let adapter: GPUAdapter | null = null
  try {
    adapter = await navigator.gpu.requestAdapter()
  } catch (e) {
    // 仕様上 reject しないことになっているが、実装差で投げてくる環境がある
    return {
      available: false,
      reason: 'no-adapter',
      detail: e instanceof Error ? e.message : String(e),
    }
  }

  if (!adapter) {
    return { available: false, reason: 'no-adapter' }
  }

  return { available: true, capabilities: readCapabilities(adapter) }
}

export const UNAVAILABLE_MESSAGE: Record<WebGpuUnavailableReason, string> = {
  'insecure-context':
    'WebGPU は HTTPS でしか使えない。http:// の LAN アクセス（http://192.168.x.x など）では navigator.gpu が現れない。tailscale serve の HTTPS URL 経由で開く。',
  unsupported: 'このブラウザは WebGPU を実装していない。Chrome / Safari 26+ / Firefox で開く。',
  'no-adapter':
    'WebGPU の API はあるが、GPU が露出していない。GPU なしの Linux、仮想マシン、未対応ドライバがこれに当たる。この環境では推論は動かない。',
}
