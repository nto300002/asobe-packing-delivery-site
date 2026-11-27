# ソースの由来

- 対象: 封入・納品管理
- 元のローカルディレクトリ: `packing-site`
- 元のコミット: `e79cf0e408ce3d262a50baef655dd8d8fdf6de57`
- 登録方式: 上記コミットの追跡ファイルをスナップショットとして登録
- 公開範囲: Public（2026年11月26日の依頼で、計画書中の Private 案を変更）
- 本番データ、画像原本、クラウド設定は含めない。現行配備との差分は下記参照
- 現行 Sites の認証ヘッダーと D1/R2 設定に依存する部分は Cloudflare 移行時に再確認

## 現行Sitesソースとの照合（2026年11月27日）

- Sites URL: https://funnou-nouhin-kanri.hherocl278.chatgpt.site/
- 現行公開版: v17、Sitesソースコミット `8b078cdc4cab0e1af2a3408fdffaa891c9bd945a`
- 比較対象のGitHub `main`: `54d9c3f5b0f162c5669fad02d37a97bcbd8cfae1`
- 結果: 現行Siteの追跡ファイルはGitHub内で全て同一。GitHub側に移行計画の写しと由来文書がある。
- 照合方法: Sitesソースリポジトリの公開版と同一コミットを取得し、両リポジトリの追跡ファイル一覧と各ファイルのSHA-256を比較。
- 出力機能のソースは現行公開版と一致する。Siteのビルド成果物や本番DB・R2の内容をGitHubへ複製したことは意味しない。
