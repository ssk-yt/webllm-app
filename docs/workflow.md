# 開発の進め方

## 構造

| 単位 | 表現 | 役割 |
|---|---|---|
| Phase | milestone + 親 issue | milestone が進捗を集計、親 issue が判断と受け入れ条件を持つ |
| 作業 | 子 issue（親 issue の sub-issue） | 1 issue = 1 PR |
| 順序 | GitHub の issue dependencies | `blocked` ラベルは使わない |

**milestone と親 issue に同じ情報を書かない。** 進捗（閉じた issue 数と残り）は milestone が自動で数えるので、親 issue にチェックリストを手で維持すると必ずズレる。親 issue に書くのは、その Phase で何を決めたかと、受け入れ条件である。

Phase の子 issue は、その Phase に着手するときに作る。先に全部作ると、前の Phase の観測結果で前提が変わったときに陳腐化する。

## PR

- 1 issue = 1 PR。ブランチ名は `feat/<issue番号>-<短い説明>`
- レビュアーは作者本人。目的はレビューではなく、変更のまとまりを記録として残すこと、CI をマージのゲートにすること、revert の単位を作ることの3つ
- PR の本文に `Closes #<番号>` を書く
- main への直接コミットはしない

Phase 単位の巨大な PR は作らない。差分が数千行になると自分でも読み返せず、revert の単位も粗くなる。

## ラベル

9個。優先度ラベルは持たない（順序は milestone と dependencies が表す）。

| ラベル | 用途 |
|---|---|
| `feat` | 機能の追加 |
| `fix` | 不具合の修正 |
| `chore` | 設定、依存、ドキュメント |
| `area:webllm` | WebLLM / WebGPU / 推論まわり |
| `area:ui` | 画面、チャット UI |
| `area:measure` | 測定、記録、収集サーバー |
| `area:infra` | ビルド、CI、PWA、配信 |
| `needs-device` | Mac か iPhone の実機確認が必要 |
| `finding` | 観測結果の記録。コード変更を伴わない |

後ろ2つがこのプロジェクト固有で、いちばん効く。

**`needs-device`** は「実装は終わったが確認していない」状態を可視化するためにある。CI で推論を検証できないので、この状態が必ず発生する。

**`finding`** は観測結果そのものを残す枠である。「iPhone 15 の Safari で 3B は落ちる。エラーは device lost」のような内容を issue として書き、閉じない（記録として残す）か、README の表に反映してから閉じる。public リポジトリではこれが成果物になる。

## CI

GitHub Actions で push と PR に対して走らせる。

| 検査 | 内容 |
|---|---|
| 型チェック | `tsc --noEmit` |
| lint / format | `biome ci` |
| ビルド | `vite build` |
| テスト | `vitest run` |

### CI が検証できないこと

ランナーに GPU が無いため、以下は CI では確認できない。

- モデルのロード
- トークン毎秒
- device lost や out-of-memory の再現
- iPhone の挙動
- Safari と Firefox の挙動

したがって **Phase の完了判定には必ず手動確認が含まれる。** これを認めずに Phase を切ると、全 Phase が「たぶん動く」で閉じる。実機確認は独立した子 issue として立て、`needs-device` を付け、結果を親 issue のコメントに書く。

### テストの対象

GPU に依存しないロジックだけを書く。優先度順:

1. 測定レコードの整形 — 壊れると測定データが失われる
2. 会話の永続化（`fake-indexeddb`）
3. `shader-f16` の有無から量子化の版を選ぶ関数
4. Markdown レンダリング

Playwright は採らない。GPU が無いランナーで到達できるのは「WebGPU 非対応の案内が出る」までで、コストに見合わない。

## 依存の更新

`@mlc-ai/web-llm` の更新は特別扱いする。バージョンが上がると model lib の URL が変わり、キャッシュが失効して数 GB の再ダウンロードが走る（[models.md](./models.md)）。

- Phase の途中では上げない
- 上げるときは issue を立て、更新前後で同じモデルを測り直して `finding` に残す

## docs の扱い

`docs/` が仕様の正である。実装が docs と食い違ったら、どちらが正しいかを決めて片方を直す。両方放置しない。

設計を変える PR では docs も同じ PR で更新する。
