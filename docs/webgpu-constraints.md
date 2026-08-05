# WebGPU と実行環境の制約

実装前にここを読む。設計を縛っている制約が4つある。

1. `navigator.gpu` は secure context（HTTPS）限定
2. CI で推論を検証できない（ランナーに GPU が無い）
3. iOS Safari のタブのメモリ上限が厳しい
4. 単一バッファの上限と合計メモリは別の制約

## 1. secure context

`navigator.gpu` は secure context でのみ露出する。`http://localhost` は例外的に secure context として扱われるが、`http://192.168.x.x:3000` は該当しない。

つまり GPU なし Linux で dev server を動かし、LAN 経由で Mac や iPhone から開くと、`navigator.gpu` が `undefined` になる。これは「WebGPU 非対応」と区別できない状態なので、**判定処理では両者を区別して表示する**（[roadmap.md](./roadmap.md) の #7）。

実機検証は `tailscale serve` で HTTPS を通す。手順は [development.md](./development.md)。

## 2. GPU が使えない環境の扱い

`navigator.gpu` の存在確認だけでは足りない。仮想マシン、ヘッドレス環境、未対応ドライバ、GPU なし Linux では `requestAdapter()` が `null` を返す。

ソフトウェアでの代替実行は事実上できない。SwiftShader は WebGL 向けの経路で、GPU プロセス内で JIT したコードを走らせるためセキュリティリスクが高いとして非推奨になっており（Edge 144 で deprecated）、有効化には `--enable-unsafe-swiftshader` が必要である。一般ユーザーの環境で前提にはできない。

判定は最低ここまで:

```ts
if (!navigator.gpu) { /* 非対応 or secure context でない */ }
const adapter = await navigator.gpu.requestAdapter()
if (!adapter) { /* GPU が露出していない */ }
const device = await adapter.requestDevice({ requiredLimits, requiredFeatures })
device.lost.then(info => { /* VRAM 枯渇や TDR で来る */ })
```

## 3. ブラウザと OS の対応状況（2026年7月時点）

API は同一で、裏側の backend が OS ごとに違う。差は `limits` と features、そして「まだ有効化されていない組み合わせ」に出る。

| OS | backend | 状況 |
|---|---|---|
| Windows (x64) | D3D12 | Chrome 113 から。Firefox 141 から |
| Windows (ARM64) | D3D12 | Chrome はフラグ（`--enable-unsafe-webgpu`） |
| macOS | Metal | Chrome 113、Safari 26、Firefox 147（Apple Silicon は 145 で macOS 26+、Intel Mac は Nightly のみ） |
| Linux | Vulkan | Chrome 144 で Intel Gen12+、147 で NVIDIA（ドライバ 535.183.01+ かつ Wayland）。他はコマンドライン引数が必要 |
| Android | Vulkan | Chrome 121（Android 12+）。GPU ベンダによって未対応あり |
| iOS/iPadOS | Metal | Safari 26 |
| ChromeOS | Vulkan | Chrome 113 |

実装では OS 判定をせず、実行時に `adapter.limits` と `adapter.features` を読んで分岐する。返る値はフィンガープリント対策で段階化（tiered）されており、GPU の生の性能値ではない。

## 4. メモリの3層構造

容量の制約は独立した3つがある。混同しない。

### 4-1. 単一バッファの上限

| limit | 既定値 |
|---|---|
| `maxBufferSize` | 268,435,456（256MiB） |
| `maxStorageBufferBindingSize` | 134,217,728（128MiB） |

`requestDevice` の `requiredLimits` でアダプタが許す範囲まで引き上げられる。デスクトップ Chrome は `maxBufferSize` に 4GiB（4294967296）を報告することが多く、モバイルと Safari は数百 MB 台にとどまる。

**これはモデル全体の上限ではない。** WebLLM は重みをテンソル単位のチャンクに割るので、5GB のモデルでも 128MiB の束が並ぶだけである。逆に自分で「重み全部を1バッファ」と書くと `Binding size is larger than the maximum binding size` で落ちる。

### 4-2. 合計メモリ（実質の天井）

ディスクリート GPU なら VRAM、統合 GPU と Apple Silicon ならシステム RAM の共有分。超えると `createBuffer` が out-of-memory を返すか device lost が飛ぶ。

観測対象の端末での目安:

| 端末 | 実質の上限 |
|---|---|
| Mac 64GB (Apple Silicon) | 70B q3f16（31.2GB）まで射程 |
| iPhone 15 (RAM 6GB) | 1B 前後。q4 で 400MB〜900MB のクラス |

iOS の WebKit は jetsam の管理下にあり、1ページが使えるメモリは端末によって 300〜450MB 程度から上位機で 2GB 前後という実測報告がある。ネイティブアプリは entitlement で大きく確保できるが、Safari のタブにその手段はない。GPU バッファも統合メモリ上ではプロセスのフットプリントに乗るため「GPU 側だから別枠」とはならない。

device lost は VRAM 枯渇のほか、OS の TDR（GPU が一定時間応答しない場合の回復処理）でも起きる。

### 4-3. ダウンロードとキャッシュ

保存容量はほぼ制約にならない。

| ブラウザ | オリジンあたりの上限 |
|---|---|
| Chromium 系 | ディスク全体の 60%（1TB なら 600GB） |
| Safari (macOS 14+ / iOS 17+) | 約 60%（ブラウザアプリの場合） |
| Firefox | best-effort は 10% か 10GiB の小さい方、persistent は 50% |

制約になるのは初回ダウンロードの時間である。5GB のモデルなら数分から数十分。

キャッシュ先は Cache API が推奨（Chrome のストレージチームの推奨）。OPFS と IndexedDB はシリアライズが挟まり、特に IndexedDB は取り出し時のデシリアライズもあるため大きいモデルには不向き。WebLLM は `AppConfig.cacheBackend` で `cache` / `indexeddb` / `opfs` を選べる。既定の `cache` を使う。

実際の使用量と上限は `navigator.storage.estimate()` で読める。**`quota` は固定の上限ではなく、端末の空きに応じて変わる見積もりである**（実測で 38.4GB と出た端末がある）。UI でも「上限」ではなく見積もりと分かる書き方にする。永続化されているかどうかは `navigator.storage.persisted()` で読める（要求する `persist()` は Phase 5）。**キャッシュが消えていた理由を切り分けるのに要るので、画面に出す。**

**iOS Safari は 7 日間ユーザーの操作がないとオリジンのデータを丸ごと evict する。** `navigator.storage.persist()` を要求するが尊重される保証はない。iPhone の測定結果はサーバーへの POST が正であり、ローカルは消えうる前提で扱う（[api.md](./api.md)）。

## 5. NPU には届かない

WebGPU から Apple の Neural Engine や NPU にはアクセスできない。NPU に触れる web API は WebNN だけで、W3C の Candidate Recommendation（2026年1月）かつ Chromium 系のみの実装、Safari は未対応である。このプロジェクトでは対象外。

## 6. 実装時に必ず確認すること

- `shader-f16` の有無。無い場合は q4f16 の版を選べないので q4f32 に落とす（[models.md](./models.md)）
- Service Worker のキャッシュ対象から `/api/` を除外する。しないと測定の POST が SW に拾われる
- WebGPU は SharedArrayBuffer を要求しないので、COOP / COEP のヘッダ設定は不要
