# 退職の翌年、いくら払う？

公開ページ: https://cocohare188.github.io/taishoku-futan/

退職翌年（Y+1年1〜12月）の住民税・健康保険・国民年金を試算する静的な日本語アプリです。SPEC.md を実装基準としています。

## 起動方法

このディレクトリで次を実行します。ビルド・パッケージのインストールは不要です。

```sh
python3 -m http.server 8000
```

ブラウザーで `http://localhost:8000/` を開きます。終了は `Ctrl+C`。HTMLを直接開いても計算できますが、コピー機能の動作はブラウザーの制約を受けます。コピーできない場合は質問文を選択します。

外部API・CDN・フォント配信・解析タグは使用しません。保存領域は合言葉の確認済みの印だけに使います。回答はメモリー内だけで保持し、再読み込み・「最初からやり直す」で消えます。外部サイトへの移動は利用者が出典・姉妹アプリのリンクを開いた場合だけです。氏名・病名・保険証番号・マイナンバーの入力欄はありません。

## ファイル

- `index.html`：ページ、ローカル資産の読込。資産URLに `?v=20261207a`。
- `styles.css`：姉妹アプリのライト／ダーク共通スタイルに表・選択欄を追加。
- `data/rules.js`：年度別データ、確認日、出典、`needsCheck`。
- `js/engine.js`：DOM非依存の計算。CommonJS / `window.Engine`。
- `js/app.js`：条件によって表示が変わるステップ式質問、カード、コピー、入力まとめ、12か月表。
- `tests/engine.test.js`：Node標準テスト。
- `docs/superpowers/plans/2026-12-07-implementation.md`：実装計画・解釈。

`taishoku-kyufu` は参照だけに使用し、等級表50行と `estimateStdMonthly(rules, monthlyPay)` のロジック、CSSを流用しています。

## 検算

Node.js（`node:test`対応版）で実行します。今回の検証環境は Node.js 24.20.0 です。

```sh
node --test tests/engine.test.js
node --check data/rules.js
node --check js/engine.js
node --check js/app.js
```

主な手計算値：

- 2025年給与360万円 → 所得244万円。
- 2026年給与200万円 → 所得126万円。
- 東京45歳・標準報酬30万円の任継 → 月35,100円。50万円は32万円上限 → 月37,440円。
- 国民年金：2027年1〜3月は17,920円、4〜12月は18,290円、合計218,370円。
- 23区標準・45歳単身・給与所得300万円の国保 → 医療240,600円＋支援89,500円＋介護80,200円＋子ども8,800円＝419,100円。

非自発軽減、低所得7/5/2割軽減、未就学児と2027年度の軽減、介護40/65歳境界、子ども均等割18歳境界、住民税の分納・残額、共済不明、配偶者、年金60歳境界、各月の合計一致、UMDも検証します。実ブラウザーでの表示・操作検証は依頼に従い実施していません。

## 計算API

```js
const E = require('./js/engine.js');
const result = E.evaluate({
  employer: 'kyoukai', retireYear: 2026, retireMonth: 9, age: 45,
  pref: '東京', area: 'tokyo23', ward: 'standard',
  priorIncome: 5000000, income: 3000000, monthlyPay: 300000,
  socialPaid: 450000, reason: 'jiko', spouse: false,
  spouseDeduction: 'no', taxDependentCount: 0,
  familyHealth: 'no', priorTax: 240000
});
console.log(result.headline, result.schedule);
```

公開関数：

| 関数 | 引数と返り値 |
| --- | --- |
| `kyuyoShotoku(income, yearOfIncome)` | 給与収入（円）・所得年 → 給与所得（円） |
| `juminzeiAnnual(params)` | `income, yearOfIncome, socialPaid, spouseDeduction, dependents:{general,special,elderly}, taxDependentCount` → `total, taxable, deductions, adjustment, installments` 等 |
| `kokuhoAnnual(params)` | `year`は保険年度、`ward`または`rates`、`members:[{age,income,salaryRevenue,isSelf,preschool}]`, `involuntary, retirementAge` → `total, parts, reduction` 等。**members.incomeは給与所得** |
| `niniKeizokuMonthly(params)` | `employer,pref,age,stdMonthly`（または`monthlyPay`）, `unionRate,unionCap,kyosaiMonthly` → `status,amount,basis,rate,care,notes`。共済不明は `amount:null` |
| `nenkinMonths(params)` | `age,retireYear,retireMonth,targetYear` → `months,total,schedule,monthly` |
| `estimateStdMonthly(rules, monthlyPay)` | 姉妹アプリと同じ引数 → 標準報酬月額 |
| `taxInstallments(total)` | 年額 → 6月・8月・10月・翌1月の4期分。端数を初回へ |
| `evaluate(answers)` | `headline,cards,schedule[12],healthOptions,selectedHealth,tax,pension,notes,checkPoints,dataCheckedAt` |

`employer` は `kyoukai / kumiai / national / local / sdf`。`reason` は `jiko / involuntary / unknown`。`familyHealth` は `yes / no / unknown`。

配偶者入力は `spouse, spouseAge, spouseIncome, spouseDependent, spouseOwnHealth`。子ども人数は `childrenPreschool, childrenSchool, childrenAdult`。控除人数は `depGeneral, depSpecial, depElderly`。`taxDependentCount` は配偶者を除く非課税判定の扶養人数（16歳未満も含む）。APIで省略した場合は扶養控除人数を使用しますが、UIでは明示入力します。

自治体の料率は `area:'other', customRates:{medical,support,care,child}`、各区分は `{rate,perCapita,perHousehold,cap}`。率は百分率で `7.51` が7.51%。`ward` は `standard / meguro / nakano / edogawa`。金額は円。`priorTax`・`socialPaid`の空欄は `null`、ゼロ入力は有効です。

## 制度データの更新手順

1. `data/rules.js` の出典で適用年度、料率、控除、限度額、軽減基準と施行日を照合します。今回の値はSPEC指定値で、実装時には外部再照合していません。`dataCheckedAt:'2026-12-07'` は仕様の確認日です。
2. 旧版を残し、給与所得控除・国保・協会けんぽ・年金に新年度の版を追加します。要確認値は `needsCheck:true` を残し、確認できた値だけ解除します。出典URLと確認日も更新します。
3. **現実装は指定された保存版だけを選択する構造です。新年度データを追加するだけでは切り替わりません。** `kyuyoShotoku` の年分選択、`kokuhoAnnual`、`niniKeizokuMonthly`、`nenkinMonths` と `evaluate` の年度選択・注記も更新してください。税や保険の制度改正では計算式も確認します。
4. 出典に基づく手計算の期待値をテストへ追加し、年度境界・年齢境界・端数と過年度版を検算します。
5. 上のテスト・構文チェックを実行し、`index.html` のCSS/JS 4か所の `?v=` を同じ新しい値へ更新します。確認日表示、README、テスト期待値も合わせます。

## SPECの解釈・計算の範囲

- 月末退職・翌月加入、再就職なし、退職直後から翌年末まで同じ健康保険を選ぶ仮定です。健康保険の金額が最安の候補を選び、その選択に対応するY年の保険料を住民税控除へ加算します。総税額まで最小化する比較ではありません。
- 離職理由が不明の場合、軽減ありの国保は参考候補。主合計は軽減なしで比較します。共済不明は0円扱いせず、金額の分かる候補だけで最安を選びます。
- 年齢は退職時満年齢＋経過月数÷12の整数部分。59歳の人は概算60歳到達前の月だけ計上します。実際の誕生月が早ければ減るため上限寄りの目安です。
- 子どもの年齢区分は固定し、未就学児・小学生〜18歳未満・18歳以上を代表年齢3/12/19歳で扱います。2027年度以降の高校生年代軽減は18歳未満へ適用。**18歳到達年度末までの厳密な判定は生年月日を聞かないため未実装**で、確認事項として表示します。
- 非課税判定の「扶養人数」は扶養控除人数とは別と解釈し、ステップ11に16歳未満を含む人数入力を追加しています。子どもの健保扶養人数とは区別します。
- 国保の世帯主は本人、配偶者給与は前年・退職年とも同額、扶養の子どもの所得は0と仮定。配偶者自身の勤務先健保加入は明示回答を優先します。65歳以上の介護保険料は説明だけで合計には含めません。後期高齢者医療への移行は対象外です。
- 住民税T0は入力15の「退職前年に払った年額」をY年度年額の代理値としてそのまま使用。不明ならY−1年給与・社会保険料15%・入力された扶養控除で推定します。年度のずれは窓口で確認するよう表示します。
- 1〜3月退職のY年中の国保には、本来必要なY−2年所得・前年度料率がありません。その部分だけY−1年所得・2026年度料率を用いた概算と明記します。
- 月別表は住民税のみ納期、国保・任継・年金は対象月への配分です。国保の実際の納付回数・年金翌月末納付を再現する現金出納表ではありません。国保は年度区分ごとに月割総額を切捨て、月の端数を調整して合計を一致させます。年齢が変わった月はその月の国保年額を再計算します。
- 任継の組合入力率は健康保険本体の率と解釈して子ども分・介護分を加算。率と上限の片方が不明なら両方を協会けんぽで代用。共済入力額は全区分込みの総額とします。
- 合計所得2,400万円超の住民税基礎控除の縮小表はSPEC未収録のため、基礎控除0で概算し要確認表示。所得金額調整控除はSPECどおり未計算です。
- 入力対象年はデータに合わせ2026〜2100年。未収録の将来年度は指定最新版で計算し、率・保険料が未確定であることを表示します。

金額は目安です。通知書と市区町村・健保・共済・年金事務所の判断を優先してください。

## ゲームからの引き継ぎと、合言葉

- `js/handoff.js`：退職ゲームで登録した内容を、URLの `#` 以降から受け取って最初の値に使います。`#` 以降はサーバーに送られず、読んだらすぐURLから消します。
- `js/gate.js`：記事の購入者向けの合言葉です。`ENABLED` が `false` の間は鍵がかかりません。noteの有料部分に合言葉を書いた後で `true` にし、`index.html` の `gate.js?v=` も新しくします。`#aikotoba-test` を付けて開くと、鍵をかける前に入力画面を試せます。
- 合言葉が合うと、確認済みの印だけを localStorage に残します（回答は残しません）。画面を隠すだけの簡易的な鍵です。合言葉そのものはリポジトリに書きません。
- `gate.js` と `handoff.js` は taishoku-futan と taishoku-kyufu で同じ内容にそろえます。
- `game/`：退職ゲームの購入者向け全編版です。同じ `js/gate.js` を使います。元ファイルから作った出力なので、直接は編集しません。
