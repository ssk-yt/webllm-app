# docs

このディレクトリが仕様の正である。実装より docs を先に更新する。

| ファイル | 内容 |
|---|---|
| [concept.md](./concept.md) | 何を作るか、何を作らないか、なぜそう決めたか |
| [tech-stack.md](./tech-stack.md) | 技術選定と、却下した選択肢の理由 |
| [webgpu-constraints.md](./webgpu-constraints.md) | WebGPU と実行環境の制約。実装前に読む |
| [models.md](./models.md) | 扱うモデルと必要 VRAM の実値、量子化の読み方 |
| [data-model.md](./data-model.md) | IndexedDB のストア設計（会話・測定） |
| [api.md](./api.md) | 収集サーバーの API 設計と保存形式 |
| [development.md](./development.md) | 開発環境の構成と実機検証の手順 |
| [deploy.md](./deploy.md) | Vercel への公開と、公開ビルドで変わること |
| [DESIGN.md](./DESIGN.md) | デザイントークンと UI 規約。UI を書く前に読む |
| [workflow.md](./workflow.md) | Phase / issue / PR / ラベルの運用、CI の範囲 |
| [roadmap.md](./roadmap.md) | Phase ごとの内容と受け入れ条件 |

## 最初に読むべき3つ

1. [concept.md](./concept.md) — これはチャットアプリの形をした観測ツールである。この前提を外すと判断がぶれる
2. [webgpu-constraints.md](./webgpu-constraints.md) — CI で推論を検証できない、secure context が必要、iOS のメモリ上限が厳しい、という3つが設計を縛っている
3. [workflow.md](./workflow.md) — issue と PR の粒度、実機確認が必要な作業の扱い

## 進捗を書かない

進捗と TODO は GitHub の issue と milestone が正で、docs には書かない。docs に書くのは決定と設計だけ。
