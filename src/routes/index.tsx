import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  return (
    <main>
      <h1>webllm-app</h1>
      <p>WebGPU の能力判定は #7、モデルのロードは #8 で入る。</p>
    </main>
  )
}
