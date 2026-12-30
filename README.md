# Flow SES

Flow SES の案件・要員・マッチングの台帳に Claude をつなぎ、メール取り込み・マッチング作成・導入を進めます。

Claude のプラグインです。入れるのは、導入と定期実行を受け持つ Flow SES の管理者だけです。ほかのメンバーはプラグインを入れず、Claude で flow-ses のコネクタを連携するだけで使えます（Team / Enterprise では組織のオーナーが組織に追加したもの、個人プランでは自分で追加したカスタムコネクタ）。flow-ses コネクタの接続先と、作業ごとのスキルが入っています。Flow SES のアカウントでサインインしないと使えません。

## 入れ方

- **claude.ai（Pro / Max / Team / Enterprise の管理者）:** [カスタマイズ → プラグイン](https://claude.ai/customize/plugins) で「追加」→「マーケットプレイスを追加」を押し（個人プランでは続けて「リポジトリから追加」を押します）、URL にこのリポジトリ（`flow-tech-org/flow-ses-plugin`）を入れて、「自動的に同期」はオンのまま「同期」を押します。次にプラグインの探索で「Flow SES」を検索して選び「追加」を押し、プラグインの「コネクタ」タブで flow-ses を連携します（プラグインを入れただけではコネクタは追加されません）。連携するとコネクタ一覧にも入り、定期実行からも使えます。
- **Claude Code:** `/plugin marketplace add flow-tech-org/flow-ses-plugin` のあと `/plugin install flow-ses@flow-ses`。
- **定期実行と Claude Code on the web:** プラグインのスキルが読み込まれない場合があります。そのときは `https://raw.githubusercontent.com/flow-tech-org/flow-ses-plugin/main/skills/<名前>/SKILL.md` を読めば同じ手順で動きます。定期実行も Claude Code on the web も Claude Code のセッションなので、claude.ai のコネクタの「常に許可」は効きません。定期実行は専用の環境「Flow SES 定期実行」で動かし、セットアップスクリプトに [scheduled-run-setup.sh](skills/onboarding/scheduled-run-setup.sh) の内容を貼ってください。人の見ていない回が「許可しますか」で止まらなくなり、定期実行が使わないツール（メールの送信、仕分けルールの作成、会社の設定の変更など）は AI から見えなくなります（導入スキルの手順6が案内します）。

組織のマーケットプレイス（組織設定 → Plugins & skills）は非公開か internal のリポジトリしか登録できません。組織でまとめて配るときは、このリポジトリを自社の非公開リポジトリに複製して登録します。複製には、こちらの更新は自動では届きません。

最初に使うとき、flow-ses コネクタのサインイン画面が開きます。導入は `/flow-ses:onboarding` から始めます。

## スキル

| スキル |
|---|
| `/flow-ses:close-stale-source-listings` |
| `/flow-ses:evaluate-candidate-matchings` |
| `/flow-ses:evaluate-project-matchings` |
| `/flow-ses:evaluate-recent-matchings` |
| `/flow-ses:matching-rules`（2つのマッチングスキルが読む共通の決まり。単独では使わない） |
| `/flow-ses:onboarding` |
| `/flow-ses:process-inbox` |
| `/flow-ses:process-line` |
| `/flow-ses:read-office-attachments` |
| `/flow-ses:register-ses-partner-business-card` |
| `/flow-ses:register-url-listings` |
| `/flow-ses:review-skill-dictionary` |
| `/flow-ses:structured-conditions` |

## 更新するとき

スキルを直したら `.claude-plugin/plugin.json` と `.claude-plugin/marketplace.json` の `version` を上げます。スキルの中には会社名・取引先名・掲載サイト名を書きません。スキルの決まりごとは tests/ にあり、`node --test tests/*.test.ts`（Node 24）で確かめます。テストは文の言い回しではなく、ツール名・引数名・禁止事項を確かめます（`tests/skill-rules.ts`）。コネクタのツールを足したり消したりしたら `tests/flow-ses-tools.ts` も合わせます。
