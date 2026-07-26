import { describe, expect, test } from 'vitest'
import { classifyMissingGpuApi, readCapabilities, toMB } from './webgpu'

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
