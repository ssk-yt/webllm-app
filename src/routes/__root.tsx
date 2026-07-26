import { createRootRoute, Outlet } from '@tanstack/react-router'

// SSR をしないので html / head / body はここではなく index.html が持つ。
// スタイルの読み込みもクライアントのエントリ（main.tsx）側に寄せている
export const Route = createRootRoute({
  component: RootLayout,
})

function RootLayout() {
  return <Outlet />
}
