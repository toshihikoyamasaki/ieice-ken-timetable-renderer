# IEICE KEN Timetable Renderer

電子情報通信学会（IEICE）の研究会プログラムを、日付・会場・時刻ごとに見やすいタイムテーブルに表示する非公式ツールです。

## Chrome拡張版（v0.3.0・公開候補版）

IEICE KENの開催プログラムURLを指定すると、Chromeで開いたページから開催情報を読み取り、タイムテーブルを表示します。

**[Chrome拡張版 ZIP をダウンロード](https://github.com/toshihikoyamasaki/ieice-ken-timetable-renderer/raw/refs/heads/main/downloads/ieice-timetable-viewer-v0.3.0-store.zip)**

### インストール方法

1. 上記のZIPをダウンロードし、解凍します。
2. Chromeで `chrome://extensions/` を開きます。
3. 「デベロッパー モード」をONにします。
4. 「パッケージ化されていない拡張機能を読み込む」を選択し、解凍したフォルダーのうち `manifest.json` があるフォルダーを指定します。
5. Chromeの拡張機能アイコンから **Timetable Viewer for IEICE KEN** を開きます。
6. IEICE KENの開催プログラムURLを入力し、「タイムテーブルを表示」を押します。

最初は架空のサンプルデータで動作を確認できます。公式ページで認証や確認画面が出る場合は、「公式ページを表示」で通常の手順を行ってから再読込してください。アクセス制限を回避する機能はありません。

### 主な機能

- 日付・会場・時刻別のタイムテーブル
- 同時開催セッション数の表示
- マウスオーバーで発表内容を確認
- セッションをクリックして論文一覧へ移動
- IEICEの公式論文詳細ページ（`/ken/paper/...`）へのリンク（検出できた場合）
- 複数日プログラムのPDF印刷用レイアウト（A4横・1日1ページを想定）
- HTML/TEXTを貼り付ける代替機能

**公開候補版について:** パーサーの単体テスト7件、および2つの実プログラムから抽出したテキスト（28セッション・103発表）の検出確認は完了しています。実機ChromeでのURL取得、画面操作、印刷/PDF出力は追加確認が必要です。Chrome Web Storeにはまだ掲載されていません。公式プログラムと照合してください。

## 従来のWeb版（貼り付け専用）

**従来の `index.html` は引き続き利用できます。**

1. IEICE KENの研究会プログラムページを開きます。
2. HTML(simple) または TEXT を開いて内容をコピーします。
3. Web版の貼り付け欄に入力し、レンダリングしてください。

HTMLに論文詳細URLが含まれていれば、リンクが検出される場合があります。PDF出力はA4横向きを想定しており、長い発表タイトルは省略される場合があります。

Web版はサーバーを必要とせず、ブラウザ内で処理します。Chrome拡張版とは異なり、URLからの直接読み取りには対応していません。

## プライバシーポリシー・サポート

- [プライバシーポリシー（ソース）](website/privacy.html)
- [利用方法・サポートページ（ソース）](website/index.html)
- [不具合報告・ご要望](https://github.com/toshihikoyamasaki/ieice-ken-timetable-renderer/issues)

拡張機能の権限は `scripting` および IEICE KEN（`https://ken.ieice.org/*`）に限定し、利用者が指定したプログラム用の情報を取得するために利用します。原則として処理はブラウザ内で完結し、開発者サーバーへの送信やアクセス解析は行いません。

GitHub Pagesを有効にした際、サポートページは `/website/`、プライバシーポリシーは `/website/privacy.html` から公開できます。従来のWeb版のルートファイルは変更していません。

## リポジトリ構成

- `index.html` — 従来のWeb版（HTML/TEXT貼り付け）
- `extension/` — Chrome拡張版のソース
- `downloads/` — Chrome拡張版の配布用ZIP
- `website/` — サポートページおよびプライバシーポリシー

## ライセンス

MIT（既存の LICENSE を参照してください）。本ツールは非公式であり、電子情報通信学会が提供・承認するものではありません。
