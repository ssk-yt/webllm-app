# webllm-app

ブラウザだけでローカル LLM と会話できるチャットアプリ。あわせて、**どの端末とブラウザで、どのサイズのモデルまで実際に動くのか**を測って記録する実験台でもある。

推論は [WebLLM](https://github.com/mlc-ai/web-llm) と WebGPU で完結する。会話の内容は外部に送信されない。

## なぜ作るか

「ブラウザでローカル LLM が動く」という話は 2023 年からあるが、手元の端末で実際にどこまで動くのかを示した資料は少ない。iPhone で 1B は動くのか、3B はどう落ちるのか、Safari と Chrome で何が違うのか。この 2 つを同じアプリで観測できるようにする。

- 実行のたびに、端末情報、GPU の能力値、ロード時間、トークン毎秒、失敗の内容を記録する
- 端末に載らないモデルもあえて選べる。落ち方そのものが観測対象

## 観測の対象

| 種別 | 対象 |
|---|---|
| 端末 | Mac (64GB, Apple Silicon), iPhone 15 |
| ブラウザ | Chrome (Dawn), Safari (WebKit), Firefox (wgpu) |
| モデル | 376MB (SmolLM2 360M) 〜 31GB (Llama 3.1 70B q3f16) |

## 技術構成

- Vite + React + TanStack Router（SPA。SSR はしない）
- [@mlc-ai/web-llm](https://github.com/mlc-ai/web-llm) を Web Worker 上で実行
- 測定値は IndexedDB に保存し、収集サーバー（`server/`）へ POST して JSONL に追記
- Biome / Vitest / GitHub Actions

WebGPU は secure context (HTTPS) でしか動かないため、実機検証は `tailscale serve` で HTTPS の URL を通して行う。

## 開発

```bash
npm install
npm run dev
```

CI で検証できるのは型チェック、lint、ビルド、GPU に依存しないロジックのテストまで。GitHub Actions のランナーに GPU がないため、推論の動作確認は必ず実機で行う。実機確認が必要な issue には `needs-device` ラベルを付ける。

## 進め方

Phase を milestone として切り、Phase ごとに親 issue を 1 本、作業単位の子 issue を 1 PR で閉じる。観測結果そのものは `finding` ラベルの issue に残す。

## ライセンス

コードは MIT（[LICENSE](./LICENSE)）。

各モデルの重みは Hugging Face から直接ダウンロードされ、このリポジトリでは再配布していない。利用条件は配布元の規約に従う（Llama 系は Meta の Llama ライセンス、Gemma 系は Google の Gemma Terms of Use など）。
