import { tanstackRouter } from '@tanstack/router-plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// SSR をしないので tanstackStart プラグインは使わない。
// ルートツリーの生成だけを router-plugin から受け取り、出力は静的ファイルのみにする
export default defineConfig({
  resolve: { tsconfigPaths: true },
  plugins: [tanstackRouter({ target: 'react', autoCodeSplitting: true }), viteReact()],
  test: {
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    setupFiles: ['./src/test-setup.ts'],
    // GPU に依存しないロジックのテストは Phase 2 以降で足すので、今は 0 件で緑にする
    passWithNoTests: true,
  },
})
