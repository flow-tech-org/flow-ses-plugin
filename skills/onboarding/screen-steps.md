# 画面の手順の続き (flow-ses:onboarding)

Read a section only when its step is not `done` in `get_onboarding_status`.

## Webhook URL の作り方 (`notification`)

Give these before the 会社設定 steps, and only the one for the tool the customer uses; when you do not know which, give both, short.

- Teams: 投稿したいチャネルの「…」（その他のオプション）から「ワークフロー」を開き、テンプレート「Webhook アラートをチャネルに送信する」を選ぶ。チームとチャネルを確かめて「保存」を押し、表示された Webhook の URL を「コピー」する。ワークフローは作った人のアカウントに属するので、共有のアカウントで作るか共同所有者を足しておく。
- Slack: [Slack API のアプリ一覧](https://api.slack.com/apps) で「Create New App」→「From scratch」を選び、アプリ名と投稿先のワークスペースを決めて作る。左のメニューの「Incoming Webhooks」で「Activate Incoming Webhooks」をオンにし、「Add New Webhook」で投稿したいチャンネルを選んで「許可する」を押す。発行された `https://hooks.slack.com/services/` で始まる URL をコピーする。（Slack API の画面は英語表示です。）

## Gmail連携 (会社設定, `gmail_app`)

Give these steps in the 会社設定 message as one numbered list, in plain Japanese, with the Google Cloud labels as written here. Show the Google Cloud コンソール as the link `[Google Cloud コンソール](https://console.cloud.google.com/)`.

1. Google Workspace の特権管理者のアカウントで Google Cloud コンソールを開き、自社のドメインの組織の下に新しいプロジェクトを作る。
2. 「APIとサービス」→「ライブラリ」で「Gmail API」と「People API」を有効にする。新着をすぐ取り込むときは「Cloud Pub/Sub API」も有効にする。
3. 「Google Auth Platform」を開いて「開始」を押し、アプリ名とサポートメールを入れ、「対象」で「内部」を選んで作成する。
4. 会社設定の「Gmail連携」にある「承認済みのリダイレクト URI」の「コピー」を押す。
5. 「Google Auth Platform」→「クライアント」→「クライアントを作成」で、種類に「ウェブ アプリケーション」を選び、「承認済みのリダイレクト URI」に貼り付けて「作成」を押す。出てきたクライアント ID とシークレットを控える。
6. 新着をすぐ取り込むときだけ: 同じプロジェクトの「Pub/Sub」→「トピック」→「トピックを作成」でトピックを作り、トピックの権限で `gmail-api-push@system.gserviceaccount.com` に「Pub/Sub パブリッシャー」のロールを付ける。
7. 会社設定の「Gmail連携」の「設定」を押し、クライアント ID・クライアント シークレット（トピックを作ったときはトピック名 `projects/<プロジェクトID>/topics/<トピック名>` も）を入れて「保存」を押す。
8. トピックを入れたときだけ: 保存後に出る「push の受け口 URL」をコピーし、そのトピックの「サブスクリプションを作成」で配信タイプを「push」にして「エンドポイント URL」に貼り付け、「作成」を押す。

Add two plain lines under the list: トピックを入れなければ、新着はメール台帳の手動同期で取り込む。 登録が終わると、メンバーがユーザー設定の「Gmailを接続」で自分の Gmail を許可できる。

When the customer says 「対象」で「内部」を選べない, or connecting Gmail later fails with `org_internal`, the project is not in the customer's Google Workspace organization (an organization made in Google Cloud on its own, not linked to Workspace). Say so in plain words: the project must be created under the organization of the customer's Workspace domain; if the organization in Google Cloud is not the Workspace one, a Workspace 特権管理者 links it first. Do not suggest an 「外部」 app or a personal @gmail.com account: Flow SES connects only Google Workspace Gmail through an 「内部」 app.
