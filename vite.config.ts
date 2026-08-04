import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// SSR をしないので tanstackStart プラグインは使わない。
// ルートツリーの生成だけを router-plugin から受け取り、出力は静的ファイルのみにする

// tailnet 越しに Mac / iPhone から開くため。Vite は DNS リバインディング対策で
// localhost 以外の Host を既定で弾く。.ts.net は tailnet 内からしか到達できないので
// サフィックス指定で許可する（tailscale funnel は使わない前提。docs/development.md）
const TAILNET_HOSTS = ['.ts.net']
const PORT = 3000

export default defineConfig({
  resolve: { tsconfigPaths: true },
  server: { port: PORT, allowedHosts: TAILNET_HOSTS },
  // PWA とオフライン起動の検証はビルド済み成果物で行うので、preview も同じ口を開ける
  preview: { port: PORT, allowedHosts: TAILNET_HOSTS },
  plugins: [
    tanstackRouter({ target: 'react', autoCodeSplitting: true }),
    viteReact(),
    tailwindcss(),
  ],
  test: {
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    setupFiles: ['./src/test-setup.ts'],
    // カスタムモデルの経路もテストで通す。公開ビルドで外れることは
    // scripts/check-public-build.mjs が成果物側で確かめる
    env: { VITE_INCLUDE_CUSTOM_MODELS: '1' },
  },
})
