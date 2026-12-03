# スマホで使うためのCloudflare公開手順（v0.9）

Cloudflare用のコードは準備済みです。公開先アカウントの操作とログインが必要なため、まだ公開URLは発行していません。以下はPCで初回だけ行います。公開後はPCを起動せず、スマホで利用できます。

## 1. 準備

- CloudflareアカウントとNode.jsの現行LTS版を用意してください。
- Cloudflareの管理画面でR2を有効にします。利用条件や課金設定は画面で確認してください。
- この更新版のファイルをGitHubのリポジトリに反映してください。ZIPを使う場合は、展開した `paper-daily` フォルダーでPowerShellを開きます。
- APIキーは公開設定に入力せず、これまでどおりアプリ内で入力します。

## 2. Cloudflareへログインして初回配置

```powershell
npm run cf:login
npm run cf:deploy
```

最初のコマンドでブラウザーが開き、Cloudflareへのログインを求められます。2番目のコマンドではD1とR2の作成・接続を確認してください。`wrangler.jsonc` はリソースID未指定の自動作成に対応しています。既存のDBやバケットを使う場合は、自動作成前にそのID・バケット名を設定してください。

CLIで初回配置すると、作成したリソースのID等が設定ファイルへ書き戻されます。`wrangler.jsonc` の `DB` に `database_id`、`BUCKET` に `bucket_name` が入っていることを確認します。自動で反映されない場合は管理画面の実際の値を転記してください。IDは架空の値を入れないでください。

続けてデータ保存用のテーブルを作ります。

```powershell
npm run cf:migrate
```

初回配置後、以下のような形式のURLが表示されます。これは例で、実際はご自身のターミナルに表示されたURLを使います。

`https://paper-daily.<ご自身のサブドメイン>.workers.dev`

この時点では認証未設定の案内が表示されます。

## 3. メールでログインできるようにする

1. Cloudflareの **Workers & Pages → paper-daily → Settings → Domains & Routes** を開きます。
2. 本番の `workers.dev` URLに対して **Cloudflare Access** の保護を有効にします。プレビューだけでなく、本番URLが対象になっていることを確認してください。
3. Cloudflare Zero TrustのAccessアプリケーションで、**自分のメールアドレスだけを許可するAllowポリシー**を設定します。全員を許可するポリシーやBypassは設定しません。
4. ログイン方法にメールのワンタイムコード（One-time PIN）を設定します。既存のGoogle等のログインを使用しても構いません。
5. チームドメインと、このアプリケーションの **Application Audience（AUD）Tag** を控えます。

Workerの **Settings → Variables and Secrets** で、次の2項目を文字列として設定します。

| 変数名 | 値の形式 |
|---|---|
| `ACCESS_TEAM_DOMAIN` | `自分のチーム名.cloudflareaccess.com`（https:// や末尾の / は付けません） |
| `ACCESS_AUD` | このAccessアプリのApplication Audience（AUD）Tag |

設定を反映して再配置します。

```powershell
npm run cf:deploy
```

コードはAccessのJWT署名・発行元・AUD・有効期限を検証します。偽のユーザーIDヘッダーは受け付けません。Accessが未設定でも認証を省略して起動することはありません。設定した変数を再配置で保持するため、`keep_vars: true` を指定しています。

## 4. スマホで開く

1. SafariまたはChromeで、実際に発行されたHTTPSのURLを開きます。
2. 許可したメールアドレスでログインします。
3. 設定のクラウド同期欄が接続済みになっていることを確認します。
4. アプリの設定画面でAPIキーと使用モデルを選択します。キーは再読み込みすると消えるため、必要なときに再入力します。
5. 「今日の3本を取得」から論文を取得します。

iPhoneは共有メニューの「ホーム画面に追加」、Androidはブラウザーのメニューからホーム画面への追加を選べます。これはWebアプリへのショートカットです。オフラインでの論文取得や独自のプッシュ通知は実装していません。朝9時の既存通知とは別です。

PCとスマホで同じログインを使うと、保存論文・単語帳・研究内容・登録原本を共有できます。ローカル版のデータは自動移行しないため、必要なら設定からJSONを書き出してクラウド版で読み込みます。原本PDFは再登録が必要です。

## 5. GitHubからの自動更新（初回公開後、任意）

1. CLIで実際のリソースIDが入った `wrangler.jsonc` をGitHubに反映します。APIキーや `.dev.vars` はアップロードしません。
2. Cloudflareの既存Workerで **Settings → Builds → Connect** からGitHubリポジトリを接続します。
3. ルートディレクトリを `package.json` と `wrangler.jsonc` のあるフォルダーにします。リポジトリ直下にこれらがある場合はルート、`paper-daily/` 内にある場合はそのフォルダーを指定します。
4. ビルドコマンドを `npm run build`、配置コマンドを `npm run cf:deploy` にします。Worker名と設定の `name` を一致させます。
5. スキーマ変更を含む更新では別途 `npm run cf:migrate` を実行してください。

## 困ったとき

| 表示・状態 | 確認する場所 |
|---|---|
| Access設定が必要 | Workerの2つの変数を確認 |
| ログインを確認できない | 本番URLへのAccess保護、チームドメイン、AUD、許可メールを確認 |
| 保存先が未設定 | D1のバインド名 `DB` とR2の `BUCKET` を確認 |
| 保存・読込に失敗する | `npm run cf:migrate` の成功、Workerのログを確認 |
| 公開後に以前のログイン画面へ移動する | `main` が `worker/cloudflare.js` になっているか確認 |

この版はローカルの認証・保存テストで検証しています。Cloudflare実環境への配置、Wranglerの実行、スマホ実機での動作は、この作業環境では未検証です。

参考（Cloudflare公式）：

- https://developers.cloudflare.com/workers/wrangler/configuration/
- https://developers.cloudflare.com/workers/configuration/routing/workers-dev/
- https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/
- https://developers.cloudflare.com/d1/wrangler-commands/
- https://developers.cloudflare.com/workers/ci-cd/builds/
