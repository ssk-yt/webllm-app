import { createFileRoute } from '@tanstack/react-router'
import { WebGpuStatusPanel } from '#/components/WebGpuStatus'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  return (
    <main>
      <h1>webllm-app</h1>
      <WebGpuStatusPanel />
    </main>
  )
}
