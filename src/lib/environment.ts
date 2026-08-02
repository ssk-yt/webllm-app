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
