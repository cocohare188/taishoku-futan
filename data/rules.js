/* 制度データ。2026-12-07 に公式資料（SPEC.md の出典）と照合。率は百分率（7.51 = 7.51%）。改正時はこのファイルを更新し、tests を実行する。 */
(function (root) {
  'use strict';
  const part = (rate, perCapita, cap) => ({ rate, perCapita, perHousehold: 0, cap });
  const standard = { medical: part(7.51,47600,670000), support: part(2.80,17600,260000), care: part(2.43,17800,170000), child: part(0.27,1873,30000) };
  const RULES = {
    version: '2026-12-07', dataCheckedAt: '2026-12-07',
    kyuyoShotokuKojo: {
      '2025': { brackets: [[1900000,0,650000],[3600000,0.3,80000],[6600000,0.2,440000],[8500000,0.1,1100000],[null,0,1950000]] },
      '2026': { brackets: [[2200000,0,740000],[3600000,0.3,80000],[6600000,0.2,440000],[8500000,0.1,1100000],[null,0,1950000]], needsCheck:true, note:'住民税の220万円の区切りは所得税と同じと想定。2027年分以降はこの最新版を使用。' }
    },
    // docs/retirement-pay.md 提供値。既存の給与・保険料の計算とは分離します。
    retirementPay: {
      deduction:{threshold:20,perYear:400000,base:8000000,extraPerYear:700000,minimum:800000,disability:1000000},
      shortYears:5, shortLimit:3000000,
      brackets:[[1949000,0.05,0],[3299000,0.10,97500],[6949000,0.20,427500],[8999000,0.23,636000],[17999000,0.33,1536000],[39999000,0.40,2796000],[null,0.45,4796000]],
      reconstructionMultiplier:1.021,cityRate:0.06,prefRate:0.04,noDeclarationRate:0.2042,
      needsCheck:true,note:'退職所得控除の見直しは税制改正の議論が続いています。毎年確認してください。'
    },
    juminzei: {
      basic:430000, basicIncomeMax:24000000, rate:0.10, perCapita:4000, forest:1000, spouse:330000,
      dependents:{general:330000,special:450000,elderly:380000},
      adjustment:{ basic:50000, spouse:50000, general:50000, special:180000, elderly:100000, threshold:2000000, minimum:50000, rate:0.05, incomeMax:25000000 },
      exemption:{single:450000,perPerson:350000,incomeExtra:420000,capitaExtra:310000,needsCheck:true,note:'東京23区など1級地の目安。地域・扶養条件を要確認。'},
      highIncomeBasic:{needsCheck:true,note:'合計所得2400万円超の縮小表は仕様未収録のため基礎控除0で概算。'},
      installmentMonths:[6,8,10,1]
    },
    kokuho: {
      '2026': {
        tokyo23: { standard, meguro:{...standard,care:part(2.35,17800,170000)}, nakano:{medical:part(8.03,47100,670000),support:part(2.94,17400,260000),care:part(2.53,17700,170000),child:part(0.27,1873,30000)}, edogawa:{medical:part(7.83,48900,670000),support:part(2.84,17400,260000),care:part(2.45,17400,170000),child:part(0.27,1870,30000)} },
        keigen:{base:430000,salaryExtra:100000,fivePerPerson:310000,twoPerPerson:570000}, hijihatsuRate:0.3,kisoKojo:430000,kodomoKinto5wari:'未就学児',
        childPerCapitaMinAge:18, careMinAge:40, careMaxAge:64, involuntaryMaxAge:64, roundingUnit:100
      },
      '2027': {kodomoKinto5wari:'高校生年代まで',rates:null,needsCheck:true,note:'令和8年法律第31号、令和9年4月1日施行。料率と低所得軽減基準は2026年度を使用。18歳到達年度末は誕生日未入力のため個別確認。'}
    },
    kyokaiKenpo: { '2026': {prefRates: {"北海道": 10.28, "青森": 9.85, "岩手": 9.51, "宮城": 10.1, "秋田": 10.01, "山形": 9.75, "福島": 9.5, "茨城": 9.52, "栃木": 9.82, "群馬": 9.68, "埼玉": 9.67, "千葉": 9.73, "東京": 9.85, "神奈川": 9.92, "新潟": 9.21, "富山": 9.59, "石川": 9.7, "福井": 9.71, "山梨": 9.55, "長野": 9.63, "岐阜": 9.8, "静岡": 9.61, "愛知": 9.93, "三重": 9.77, "滋賀": 9.88, "京都": 9.89, "大阪": 10.13, "兵庫": 10.12, "奈良": 9.91, "和歌山": 10.06, "鳥取": 9.86, "島根": 9.94, "岡山": 10.05, "広島": 9.78, "山口": 10.15, "徳島": 10.24, "香川": 10.02, "愛媛": 9.98, "高知": 10.05, "福岡": 10.11, "佐賀": 10.55, "長崎": 10.06, "熊本": 10.08, "大分": 10.08, "宮崎": 9.77, "鹿児島": 10.13, "沖縄": 9.44}, kodomoShienRate:0.23,kaigoRate:1.62,niniKeizokuCap:320000,maxMonths:24,applicationDays:20,minInsuredMonths:2}, future:{needsCheck:true,note:'未収録年度は2026年度の料率を使用。'} },
    kokuminNenkin:{'2026':17920,'2027':18290},
    nenkinPolicy:{minAge:20,maxAge:59,futureNeedsCheck:true},
    estimates:{socialRate:0.15,largeAnnual:20000000,largeMonthly:2000000},
    dependentHealth:{annualLimit:1300000,olderAnnualLimit:1800000,olderAge:60,dailyLimit:3612,olderDailyLimit:5000},
    hyoujunHoshu: { grades: [
        [58000, 63000], [68000, 73000], [78000, 83000], [88000, 93000], [98000, 101000], [104000, 107000], [110000, 114000], [118000, 122000],
        [126000, 130000], [134000, 138000], [142000, 146000], [150000, 155000], [160000, 165000], [170000, 175000], [180000, 185000], [190000, 195000],
        [200000, 210000], [220000, 230000], [240000, 250000], [260000, 270000], [280000, 290000], [300000, 310000], [320000, 330000], [340000, 350000],
        [360000, 370000], [380000, 395000], [410000, 425000], [440000, 455000], [470000, 485000], [500000, 515000], [530000, 545000], [560000, 575000],
        [590000, 605000], [620000, 635000], [650000, 665000], [680000, 695000], [710000, 730000], [750000, 770000], [790000, 810000], [830000, 855000],
        [880000, 905000], [930000, 955000], [980000, 1005000], [1030000, 1055000], [1090000, 1115000], [1150000, 1175000], [1210000, 1235000],
        [1270000, 1295000], [1330000, 1355000], [1390000, null]
      ] },
    sources: [
  {
    "title": "日本年金機構 国民年金保険料",
    "url": "https://www.nenkin.go.jp/service/kokunen/hokenryo/ninenzenno.html",
    "checkedAt": "2026-12-20",
    "applies": "2026・2027年度の国民年金保険料"
  },
  {
    "title": "東京都 令和8年度 特別区国民健康保険料一覧表",
    "url": "https://www.hokeniryo.metro.tokyo.lg.jp/documents/d/hokeniryo/tokubetuku202605-pdf",
    "checkedAt": "2026-12-07",
    "applies": "SPEC.md 提供値（本実装時の外部再照合なし）"
  },
  {
    "title": "新宿区 保険料の計算方法",
    "url": "https://www.city.shinjuku.lg.jp/hoken/hoken01_001028.html",
    "checkedAt": "2026-12-07",
    "applies": "SPEC.md 提供値（本実装時の外部再照合なし）"
  },
  {
    "title": "協会けんぽ 令和8年度保険料率",
    "url": "https://www.kyoukaikenpo.or.jp/about/business/insurance_rate/rate_prefectures/r08",
    "checkedAt": "2026-12-07",
    "applies": "SPEC.md 提供値（本実装時の外部再照合なし）"
  },
  {
    "title": "協会けんぽ 任意継続",
    "url": "https://www.kyoukaikenpo.or.jp/benefit/voluntary_continuation/",
    "checkedAt": "2026-12-07",
    "applies": "SPEC.md 提供値（本実装時の外部再照合なし）"
  },
  {
    "title": "東京都主税局 個人住民税",
    "url": "https://www.tax.metro.tokyo.lg.jp/kazei/life/kojin_ju",
    "checkedAt": "2026-12-07",
    "applies": "SPEC.md 提供値（本実装時の外部再照合なし）"
  },
  {
    "title": "国税庁 No.1410 給与所得控除",
    "url": "https://www.nta.go.jp/taxes/shiraberu/taxanswer/shotoku/1410.htm",
    "checkedAt": "2026-12-07",
    "applies": "SPEC.md 提供値（本実装時の外部再照合なし）"
  },
  {
    "title": "国税庁 No.1910 年の途中で退職した場合",
    "url": "https://www.nta.go.jp/taxes/shiraberu/taxanswer/shotoku/1910.htm",
    "checkedAt": "2026-12-07",
    "applies": "SPEC.md 提供値（本実装時の外部再照合なし）"
  },
  {
    "title": "厚生労働省 非自発的失業者の国保軽減",
    "url": "https://www.mhlw.go.jp/stf/newpage_21517.html",
    "checkedAt": "2026-12-07",
    "applies": "SPEC.md 提供値（本実装時の外部再照合なし）"
  },
  {
    "title": "新宿区 非自発的失業者の軽減",
    "url": "https://www.city.shinjuku.lg.jp/hoken/hoken02_000102.html",
    "checkedAt": "2026-12-07",
    "applies": "SPEC.md 提供値（本実装時の外部再照合なし）"
  },
  {
    "title": "広島市 低所得世帯の軽減（令和8年度基準）",
    "url": "https://www.city.hiroshima.lg.jp/living/hoken-nenkin/1021143/1025566/1022691.html",
    "checkedAt": "2026-12-07",
    "applies": "SPEC.md 提供値（本実装時の外部再照合なし）"
  }
],
    sisterSimulator:'https://cocohare188.github.io/taishokukin-simulator/'
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = RULES;
  else root.RULES = RULES;
})(typeof window !== 'undefined' ? window : globalThis);
