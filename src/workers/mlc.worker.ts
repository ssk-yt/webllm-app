import { WebWorkerMLCEngineHandler } from '@mlc-ai/web-llm'

// 推論をメインスレッドで回すと生成中に UI が固まるので、最初からワーカーに載せる。
// このファイルはワーカー側のエントリで、メインスレッドからは engine.ts 経由でしか触らない
const handler = new WebWorkerMLCEngineHandler()

self.onmessage = (event: MessageEvent) => {
  handler.onmessage(event)
}
