/**
 * 公開ビルドに入ってはいけないものが混ざっていないか確かめる。
 *
 * カスタムモデルは第三者がコンパイルした wasm を読む（docs/deploy.md）。フラグの
 * 既定は「含めない」にしてあるが、**フラグを信じるのではなく成果物を見る**。
 * ここが唯一の実効的な歯止めになる。
 *
 *   node scripts/check-public-build.mjs
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const DIST = fileURLToPath(new URL('../dist', import.meta.url))

/** 公開ビルドに現れてはいけない文字列 */
const FORBIDDEN = [
  // prebuilt 外のモデルの配布元。含まれていたらカスタムモデルが漏れている
  'naklitechie',
  // 検討用のモック。public/ に置くと公開物に混ざる
  'ビジュアル方向性',
]

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) yield* files(path)
    else yield path
  }
}

const hits = []
for (const path of files(DIST)) {
  const text = readFileSync(path, 'utf8')
  for (const needle of FORBIDDEN) {
    if (text.includes(needle)) hits.push(`${path.replace(DIST, 'dist')}: ${needle}`)
  }
}

if (hits.length > 0) {
  console.error('公開ビルドに含まれてはいけないものがある:')
  for (const h of hits) console.error(`  ${h}`)
  process.exit(1)
}
console.log(`OK — ${FORBIDDEN.length} 個の禁止文字列はいずれも dist に無い`)
