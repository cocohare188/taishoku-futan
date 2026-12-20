'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../js/engine.js');
const R = require('../data/rules.js');
const base = { employer:'kyoukai', retireYear:2026, retireMonth:9, age:45, pref:'東京', area:'tokyo23', ward:'standard', priorIncome:5000000, income:3000000, monthlyPay:300000, socialPaid:450000, reason:'jiko', spouse:false, spouseDeduction:'no', familyHealth:'no', priorTax:240000 };
const kh = (members, extra={}) => E.kokuhoAnnual({year:2026, members, ...extra});
test('給与所得の検算と最低控除・ゼロ下限', () => {
  assert.equal(E.kyuyoShotoku(3600000,2025),2440000);
  assert.equal(E.kyuyoShotoku(2000000,2026),1260000);
  assert.equal(E.kyuyoShotoku(100000,2026),0);
  assert.equal(E.kyuyoShotoku(2000000,2027),1260000);
});
test('2026年退職の住民税は74万円控除', () => {
  const r = E.juminzeiAnnual({income:2000000,yearOfIncome:2026,socialPaid:0});
  assert.equal(r.income,1260000); assert.equal(r.taxable,830000);
  assert.equal(r.total,85500);
});
test('任継 東京45歳30万円・50万円は上限32万円', () => {
  assert.equal(E.niniKeizokuMonthly({employer:'kyoukai',pref:'東京',age:45,stdMonthly:300000}).amount,35100);
  assert.equal(E.niniKeizokuMonthly({employer:'kyoukai',pref:'東京',age:45,stdMonthly:500000}).amount,37440);
});
test('標準報酬表の境界は姉妹アプリと同じ', () => {
  assert.equal(R.hyoujunHoshu.grades.length,50);
  assert.equal(E.estimateStdMonthly(R,305000),300000);
  assert.equal(E.estimateStdMonthly(R,310000),320000);
  assert.equal(E.estimateStdMonthly(R,5000000),1390000);
});
test('国保 手計算 年419100円', () => {
  const r=kh([{age:45,income:3000000,salaryRevenue:4000000,isSelf:true}]);
  assert.deepEqual(Object.values(r.parts).map(p=>p.amount),[240600,89500,80200,8800]);
  assert.equal(r.total,419100);
});
test('非自発的失業者軽減は本人給与所得×0.3、65歳未満だけ', () => {
  const members=[{age:45,income:3000000,salaryRevenue:4000000,isSelf:true}];
  const r=kh(members,{involuntary:true,retirementAge:45});
  assert.equal(r.assessmentIncome,900000);
  assert.ok(r.total<kh(members).total);
  assert.equal(kh(members,{involuntary:true,retirementAge:65}).total,kh(members).total);
});
test('総所得43万円以下は7割軽減', () => {
  const r=kh([{age:35,income:430000,salaryRevenue:1000000,isSelf:true}]);
  assert.equal(r.reduction,0.7); assert.equal(r.parts.medical.amount,14200);
});
test('介護は40〜64歳の人数・所得だけ', () => {
  for(const age of [39,65]) assert.equal(kh([{age,income:3000000}]).parts.care.amount,0);
  for(const age of [40,64]) assert.equal(kh([{age,income:3000000}]).parts.care.amount,80200);
});
test('子ども分均等割は18歳以上だけ', () => {
  const r=kh([{age:17,income:3000000},{age:18,income:0}]);
  assert.equal(r.parts.child.count,1); assert.equal(r.parts.child.amount,8800);
});
test('未就学児5割・2027年から18歳未満も5割、低所得軽減と併用', () => {
  const members=[{age:45,income:0},{age:10,income:0},{age:3,income:0,preschool:true}];
  assert.equal(kh(members).parts.medical.amount,35700);
  assert.equal(kh(members,{year:2027}).parts.medical.amount,28500);
});
test('共済空欄はcheckかつ金額なし、ゼロ入力は有効', () => {
  for(const employer of ['national','local','sdf']) {
    assert.equal(E.niniKeizokuMonthly({employer,kyosaiMonthly:''}).status,'check');
    assert.equal(E.niniKeizokuMonthly({employer,kyosaiMonthly:''}).amount,null);
  }
  assert.equal(E.niniKeizokuMonthly({employer:'national',kyosaiMonthly:0}).amount,0);
});
test('年金は対象月の年度額を使用、60歳以降は対象外', () => {
  assert.equal(E.nenkinMonths({age:45,retireYear:2026,retireMonth:12,targetYear:2027}).total,218370);
  assert.equal(E.nenkinMonths({age:60,retireYear:2026,retireMonth:12,targetYear:2027}).months,0);
  const r=E.nenkinMonths({age:59,retireYear:2026,retireMonth:9,targetYear:2027});
  assert.equal(r.months,8); assert.equal(r.schedule[8],0);
});
test('普通徴収は6・8・10月、端数は初回、翌1月を翌年合計に含めない', () => {
  assert.deepEqual(E.taxInstallments(10003),[2503,2500,2500,2500]);
  const r=E.evaluate(base), annual=r.tax.current.total;
  assert.equal(r.tax.currentPaid,annual-Math.floor(annual/4));
  assert.equal(r.schedule[5].residentTax,E.taxInstallments(annual)[0]);
  assert.equal(r.schedule[7].residentTax,E.taxInstallments(annual)[1]);
  assert.equal(r.schedule[9].residentTax,E.taxInstallments(annual)[2]);
});
test('3月退職の残住民税は翌年0、9月退職は5/12', () => {
  assert.equal(E.evaluate({...base,retireMonth:3}).tax.residual,0);
  assert.equal(E.evaluate(base).tax.residual,100000);
  assert.equal(E.evaluate(base).schedule[0].residentTax,100000);
});
test('家族扶養ありは健康保険0円、国民年金は別に計算', () => {
  const r=E.evaluate({...base,familyHealth:'yes'});
  assert.equal(r.headline.healthOption,'dependent'); assert.equal(r.healthOptions[0].total,0);
  assert.ok(r.pension.total>0);
});
test('不明な非自発軽減は参考比較を表示、確定前の軽減額を合計に採用しない', () => {
  const r=E.evaluate({...base,reason:'unknown'});
  assert.ok(r.healthOptions.find(x=>x.id==='kokuho-reduced'));
  assert.notEqual(r.headline.healthOption,'kokuho-reduced');
});
test('12か月合計とカード・見出しの金額が一致、全カードに窓口・出典', () => {
  for(const retireMonth of [1,3,6,9,12]) {
    const r=E.evaluate({...base,retireMonth});
    assert.equal(r.schedule.length,12);
    assert.equal(r.schedule.reduce((s,m)=>s+m.total,0),r.headline.total);
    assert.equal(r.headline.total,r.tax.total+r.pension.total+r.selectedHealth.total);
    for(const c of r.cards) { assert.match(c.askLine,/^〔聞く先：.+〕/); assert.ok(c.sources.length); if(c.status==='check') assert.ok(c.checkPoints.length); }
  }
});
test('自分の健保に入る配偶者を国保から除外、3号配偶者は年金を加算', () => {
  const a=E.evaluate({...base,spouse:true,spouseAge:43,spouseIncome:0,spouseDependent:true,spouseOwnHealth:false});
  const b=E.evaluate({...base,spouse:true,spouseAge:43,spouseIncome:0,spouseDependent:false,spouseOwnHealth:true});
  assert.equal(a.pension.total,b.pension.total*2);
  assert.ok(a.healthOptions.find(x=>x.id==='kokuho').total>b.healthOptions.find(x=>x.id==='kokuho').total);
});
test('Y年退職後保険料を住民税の社会保険料控除へ加える', () => {
  const r=E.evaluate(base);
  assert.ok(r.tax.postRetirementSocial>0);
  assert.equal(r.tax.current.socialPaid,base.socialPaid+r.tax.postRetirementSocial);
});
test('無効な入力をNaNやゼロ見積もりにしない', () => {
  assert.throws(()=>E.kyuyoShotoku(-1,2026),RangeError);
  assert.throws(()=>E.evaluate({...base,retireMonth:13}),RangeError);
});

test('47都道府県・23区例外料率・限度額を保持', () => {
  assert.equal(Object.keys(R.kyokaiKenpo['2026'].prefRates).length,47);
  assert.equal(E.niniKeizokuMonthly({employer:'kyoukai',pref:'北海道',age:35,stdMonthly:300000}).amount,31530);
  const members=[{age:45,income:3000000}];
  // 2,570,000 × 2.35% + 17,800 = 78,195 → 78,100
  assert.equal(kh(members,{ward:'meguro'}).parts.care.amount,78100);
  assert.equal(kh(members,{ward:'nakano'}).parts.medical.amount,253400);
  assert.equal(kh(members,{ward:'edogawa'}).parts.child.amount,8800);
  assert.equal(kh([{age:45,income:100000000}]).total,1130000);
});
test('住民税 非課税境界・調整控除200万円超・高所得時調整なし', () => {
  assert.equal(E.juminzeiAnnual({income:1190000,yearOfIncome:2026}).total,0);
  // 所得451,000 − 430,000 = 21,000。2,100 − 調整1,050 → 1,000 + 5,000。
  assert.equal(E.juminzeiAnnual({income:1191000,yearOfIncome:2026}).total,6000);
  const r=E.juminzeiAnnual({income:5000000,yearOfIncome:2026});
  assert.equal(r.taxable,3130000); assert.equal(r.adjustment,2500); assert.equal(r.total,315500);
  assert.equal(E.juminzeiAnnual({income:30000000,yearOfIncome:2026}).adjustment,0);
});
test('任継50銭ちょうど切捨て・超なら切上げ、組合未入力の概算', () => {
  const p={employer:'kumiai',pref:'東京',age:35,unionRate:1.02,unionCap:200000};
  assert.equal(E.niniKeizokuMonthly({...p,stdMonthly:100040}).amount,1250);
  assert.equal(E.niniKeizokuMonthly({...p,stdMonthly:100041}).amount,1251);
  const r=E.niniKeizokuMonthly({employer:'kumiai',pref:'東京',age:45,stdMonthly:500000});
  assert.equal(r.amount,37440);assert.equal(r.status,'check');assert.match(r.notes[0],/概算/);
});
test('自治体入力の平等割も低所得軽減、介護対象者ゼロなら平等割もゼロ', () => {
  const rates=Object.fromEntries(['medical','support','care','child'].map(k=>[k,{rate:0,perCapita:0,perHousehold:10000,cap:100000}]));
  const r=kh([{age:35,income:0}],{rates});
  assert.equal(r.total,9000);assert.equal(r.parts.care.amount,0);
});
test('国保の給与所得者数加算と5割・2割軽減境界', () => {
  const single=income=>kh([{age:35,income,salaryRevenue:income+740000}]).reduction;
  assert.equal(single(740000),0.5);assert.equal(single(740001),0.2);
  assert.equal(single(1000000),0.2);assert.equal(single(1000001),0);
  assert.equal(kh([{age:35,income:300000,salaryRevenue:1000000},{age:35,income:230000,salaryRevenue:970000}]).reduction,0.7);
});
test('共済空欄の比較はゼロ扱いしない・家庭扶養が無い時は国保採用', () => {
  const r=E.evaluate({...base,employer:'national',kyosaiMonthly:null});
  assert.equal(r.healthOptions.find(o=>o.id==='nini').total,null);
  assert.equal(r.headline.healthOption,'kokuho');
});
test('国保12月退職は前年所得3か月・退職年所得9か月で合計', () => {
  const r=E.evaluate({...base,retireMonth:12});
  const khOption=r.healthOptions.find(o=>o.id==='kokuho');
  const previous=khOption.details[0].annual.total,current=khOption.details[3].annual.total;
  assert.equal(khOption.total,Math.floor(previous*3/12)+Math.floor(current*9/12));
});
test('月別年齢の介護65歳境界、各月退職でも総和が一致し入力を変更しない', () => {
  for(const age of [19,20,39,40,59,60,64,65]) for(const retireMonth of [1,6,12]) {
    const input={...base,age,retireMonth},before=JSON.stringify(input),r=E.evaluate(input);
    assert.equal(JSON.stringify(input),before);
    for(const option of r.healthOptions)if(option.total!=null)assert.equal(option.total,option.schedule.reduce((s,x)=>s+x,0));
    assert.equal(r.headline.total,r.schedule.reduce((s,m)=>s+m.total,0));
  }
  const r=E.evaluate({...base,age:64});
  // 月給30万円のまま介護分が消える：300,000 × 10.08% = 30,240。
  assert.equal(r.healthOptions.find(o=>o.id==='nini').schedule[8],30240);
});
test('DOMなしCommonJSとwindow UMDは同じ計算、資産URLは版付き・外部通信コードなし', () => {
  const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
  const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
  const context={window:{}};vm.createContext(context);
  vm.runInContext(read('data/rules.js'),context);vm.runInContext(read('js/engine.js'),context);
  assert.equal(context.window.Engine.evaluate(base).headline.total,E.evaluate(base).headline.total);
  assert.doesNotMatch(read('js/engine.js'),/\bdocument\b|\blocalStorage\b|\bfetch\s*\(/);
  assert.doesNotMatch(read('js/app.js'),/\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b|\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket/);
  for(const [,asset] of read('index.html').matchAll(/(?:src|href)="([^"#]+\.(?:js|css)[^"]*)"/g)) {assert.match(asset,/\?v=/);assert.ok(fs.existsSync(path.join(__dirname,'..',asset.split('?')[0])));}
});

// 非課税の扶養人数は所得控除の人数と異なるため、16歳未満も明示入力できる。
test('16歳未満の扶養を非課税人数に含めても扶養控除は加えない', () => {
  const p={income:1340000,yearOfIncome:2026,socialPaid:0,dependents:{general:0},taxDependentCount:1};
  const r=E.juminzeiAnnual(p);
  assert.equal(r.deductions,430000);assert.equal(r.total,0);
  const out=E.evaluate({...base,income:1340000,socialPaid:0,retireMonth:12,taxDependentCount:1,childrenPreschool:1});
  assert.equal(out.tax.current.total,0);
});

// ── Claude による独立検算（手計算の期待値）──
const hb = {employer:'kyokai',pref:'東京',area:'tokyo23',spouse:'no',familyHealth:'no'};
test('検算A：協会けんぽ・55歳・2026年9月退職・単身 → 翌年合計934,250円', () => {
  const r = E.evaluate({...hb,retireYear:2026,retireMonth:9,age:55,priorIncome:6000000,income:4500000,stdMonthly:500000,socialPaid:700000,reason:'jiko',priorTax:300000,ward:'standard'});
  assert.equal(r.tax.residual,125000); assert.equal(r.tax.current.total,188800); assert.equal(r.tax.total,266600);
  assert.deepEqual(r.healthOptions.map(o=>[o.id,o.total]),[['nini',449280],['kokuho',478900]]);
  assert.equal(r.pension.total,218370); assert.equal(r.headline.total,934250);
});
test('検算B：地方公務員・62歳・12月退職・非自発・中野区・5割軽減 → 203,375円', () => {
  const r = E.evaluate({...hb,employer:'local',retireYear:2026,retireMonth:12,age:62,priorIncome:3000000,income:2800000,reason:'involuntary',priorTax:150000,ward:'nakano'});
  const k = r.healthOptions.find(o=>o.id==='kokuho');
  assert.equal(k.total,61750); assert.equal(r.tax.total,141625); assert.equal(r.pension.total,0); assert.equal(r.headline.total,203375);
  assert.equal(r.healthOptions.find(o=>o.id==='nini').total,null);
});
test('非自発軽減は離職翌日の年度から翌年度末まで（1月退職なら翌年4月以降は軽減なし）', () => {
  const a = {...hb,retireYear:2026,retireMonth:1,age:50,priorIncome:5000000,income:400000,stdMonthly:300000,priorTax:200000,ward:'standard'};
  const yes = E.evaluate({...a,reason:'involuntary'}).healthOptions.find(o=>o.id==='kokuho').details;
  const no = E.evaluate({...a,reason:'jiko'}).healthOptions.find(o=>o.id==='kokuho').details;
  assert.ok(yes[0].annual.total < no[0].annual.total); // 2026年度（翌年1〜3月）は軽減あり
  assert.equal(yes[5].annual.total, no[5].annual.total); // 2027年度は軽減なし
});
test('一覧にない区のキーでも23区標準の料率で計算する', () => {
  assert.doesNotThrow(() => E.evaluate({...hb,retireYear:2026,retireMonth:9,age:55,priorIncome:6000000,income:4500000,stdMonthly:500000,reason:'jiko',ward:'shinjuku'}));
});

// 退職金：docs/retirement-pay.md の手計算値。既存の検算は変更しない。
const retirementBase={gross:20000000,serviceYears:30,serviceMonths:0,officerShort:false,disability:false,declaration:'yes'};
const retirementCases=[
  ['R1',{},[15000000,2500000,155702,250000,405702,19594298],'standard',30],
  ['R2',{gross:5000000,serviceYears:3,serviceMonths:4},[1600000,1900000,96995,190000,286995,4713005],'shortTerm',4],
  ['R3',{gross:5000000,serviceYears:4,officerShort:true},[1600000,3400000,257802,340000,597802,4402198],'officerShort',4],
  ['R4',{gross:3000000,serviceYears:10},[4000000,0,0,0,0,3000000],'standard',10],
  ['R5',{gross:1000000,serviceYears:0,serviceMonths:6},[800000,100000,5105,10000,15105,984895],'shortTerm',1],
  ['R6',{disability:true},[16000000,2000000,104652,200000,304652,19695348],'standard',30],
  ['R7',{declaration:'no'},[15000000,2500000,155702,250000,405702,19594298],'standard',30]
];
for(const [id,extra,expected,method,years] of retirementCases) test(id+'：退職金の手計算',()=>{
  const r=E.retirementPayTax({...retirementBase,...extra});
  assert.deepEqual([r.deduction,r.taxableIncome,r.incomeTax,r.residentTax.total,r.totalTax,r.net],expected);
  assert.equal(r.method,method);assert.equal(r.serviceYearsRounded,years);
  if(id==='R1')assert.deepEqual(r.residentTax,{city:150000,pref:100000,total:250000});
  if(id==='R7'){assert.equal(r.withheldIfNoDeclaration,4084000);assert.equal(r.refundEstimate,3928298);}
});
test('退職金は検算Aの合計・既存カード・月別に加算しない',()=>{
  const a={...hb,retireYear:2026,retireMonth:9,age:55,priorIncome:6000000,income:4500000,stdMonthly:500000,socialPaid:700000,reason:'jiko',priorTax:300000,ward:'standard'};
  const before=E.evaluate(a),after=E.evaluate({...a,retirementPay:'yes',retirementGross:20000000,serviceYears:30,serviceMonths:0,declaration:'yes'});
  assert.equal(after.headline.total,934250);assert.equal(after.retirementPay.totalTax,405702);
  for(const key of ['headline','cards','schedule'])assert.deepEqual(after[key],before[key]);
  for(const retirementPay of ['no','unknown',undefined])assert.equal(E.evaluate({...a,retirementPay}).retirementPay,null);
});
test('退職金のゼロ・千円未満切捨て・申告書不明・入力の検証',()=>{
  assert.equal(E.retirementPayTax({...retirementBase,gross:0}).net,0);
  assert.equal(E.retirementPayTax({...retirementBase,gross:20001999}).taxableIncome,2500000);
  const r=E.retirementPayTax({...retirementBase,declaration:'unknown'});
  assert.equal(r.totalTax,405702);assert.ok(r.notes.some(n=>n.includes('「出す」')));
  for(const extra of [{gross:-1},{gross:1.5},{serviceMonths:12},{serviceYears:-1}])assert.throws(()=>E.retirementPayTax({...retirementBase,...extra}),RangeError);
});

test('年金の年度境界、概算年、配偶者を確認',()=>{
 const p={age:47,retireYear:2026,retireMonth:12};
 const y=E.nenkinMonths({...p,targetYear:2027});
 assert.deepEqual(y.schedule,[17920,17920,17920,...Array(9).fill(18290)]);
 assert.deepEqual(y.bands,[{fiscalYear:2026,monthly:17920,months:3,estimated:false},{fiscalYear:2027,monthly:18290,months:9,estimated:false}]);
 const z=E.nenkinMonths({...p,targetYear:2028});
 assert.deepEqual(z.bands.map(x=>x.estimated),[false,true]);
 const a={...base,...p,spouse:'yes',spouseDependent:'yes',spouseAge:47,spouseIncome:0};
 const r=E.evaluate(a);
 assert.equal(r.pension.total,436740);
 assert.deepEqual(r.schedule.map(x=>x.nationalPension),y.schedule.map(x=>x*2));
 assert.ok(r.cards.find(c=>c.id==='pension').breakdown.some(x=>x.includes('配偶者：2027年度')));
});
