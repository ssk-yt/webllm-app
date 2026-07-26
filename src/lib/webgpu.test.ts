import { afterEach, describe, expect, test, vi } from 'vitest'
import { classifyMissingGpuApi, detectWebGpu, readCapabilities, toMB } from './webgpu'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('classifyMissingGpuApi', () => {
  test('secure context なら本当に非対応', () => {
    expect(classifyMissingGpuApi(true)).toBe('unsupported')
  })

  test('secure context でないなら http:// が原因', () => {
    expect(classifyMissingGpuApi(false)).toBe('insecure-context')
  })
})

describe('toMB', () => {
  test('既定の maxBufferSize は 256MiB', () => {
    expect(toMB(268_435_456)).toBe(256)
  })

  test('既定の maxStorageBufferBindingSize は 128MiB', () => {
    expect(toMB(134_217_728)).toBe(128)
  })
})

describe('readCapabilities', () => {
  const adapter = (over: {
    features?: string[]
    info?: Partial<GPUAdapterInfo>
    limits?: Partial<GPUSupportedLimits>
  }) =>
    ({
      features: new Set(over.features ?? []),
      limits: {
        maxBufferSize: 268_435_456,
        maxStorageBufferBindingSize: 134_217_728,
        ...over.limits,
      },
      info: over.info,
    }) as unknown as GPUAdapter

  test('shader-f16 の有無を拾う', () => {
    expect(readCapabilities(adapter({ features: ['shader-f16'] })).hasF16).toBe(true)
    expect(readCapabilities(adapter({})).hasF16).toBe(false)
  })

  test('limits を MB に直す', () => {
    const caps = readCapabilities(adapter({ limits: { maxBufferSize: 4_294_967_296 } }))
    expect(caps.maxBufferMB).toBe(4096)
    expect(caps.maxStorageBindingMB).toBe(128)
  })

  test('adapter.info が段階化で空文字を返しても unknown に落とす', () => {
    const caps = readCapabilities(adapter({ info: { vendor: '', architecture: '' } }))
    expect(caps.vendor).toBe('unknown')
    expect(caps.architecture).toBe('unknown')
  })

  test('adapter.info 自体が無い実装でも落ちない', () => {
    expect(readCapabilities(adapter({})).vendor).toBe('unknown')
  })
})

// 実機で確認できない分岐（#7 の完了条件そのもの）をここで固定する。
// 判定の入口が navigator.gpu だけなので、GPU の無いランナーでも回る
describe('detectWebGpu', () => {
  test('navigator.gpu が無く secure context でもない → insecure-context', async () => {
    vi.stubGlobal('navigator', {})
    vi.stubGlobal('isSecureContext', false)
    expect(await detectWebGpu()).toEqual({ available: false, reason: 'insecure-context' })
  })

  test('secure context なのに navigator.gpu が無い → unsupported', async () => {
    vi.stubGlobal('navigator', {})
    vi.stubGlobal('isSecureContext', true)
    expect(await detectWebGpu()).toEqual({ available: false, reason: 'unsupported' })
  })

  test('requestAdapter が null → no-adapter（GPU なし Linux、仮想マシン）', async () => {
    vi.stubGlobal('navigator', { gpu: { requestAdapter: async () => null } })
    expect(await detectWebGpu()).toEqual({ available: false, reason: 'no-adapter' })
  })

  test('requestAdapter が投げる実装でも no-adapter に落とす', async () => {
    vi.stubGlobal('navigator', {
      gpu: {
        requestAdapter: async () => {
          throw new Error('boom')
        },
      },
    })
    expect(await detectWebGpu()).toEqual({
      available: false,
      reason: 'no-adapter',
      detail: 'boom',
    })
  })

  test('adapter が取れれば能力値を返す', async () => {
    vi.stubGlobal('navigator', {
      gpu: {
        requestAdapter: async () => ({
          features: new Set(['shader-f16']),
          limits: { maxBufferSize: 4_294_967_296, maxStorageBufferBindingSize: 134_217_728 },
          info: { vendor: 'apple', architecture: 'metal-3' },
        }),
      },
    })
    const status = await detectWebGpu()
    expect(status.available).toBe(true)
    if (!status.available) return
    expect(status.capabilities.hasF16).toBe(true)
    expect(status.capabilities.maxBufferMB).toBe(4096)
    expect(status.capabilities.vendor).toBe('apple')
  })
})
