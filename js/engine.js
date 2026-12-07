(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../data/rules.js'));
  else root.Engine = factory(root.RULES);
})(typeof window !== 'undefined' ? window : globalThis, function (rules) {
  'use strict';
  const known = v => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  const num = (v, label) => { if (!known(v)) throw new RangeError(label + 'は0以上の数値で入力してください。'); return v; };
  const floor = (v, unit = 1) => Math.floor((v + 1e-7) / unit) * unit;
  const sum = xs => xs.reduce((s, x) => s + x, 0);
  const yen = v => v.toLocaleString('ja-JP') + '円';
  const civil = employer => ['national','local','sdf'].includes(employer);
  const ageAt = (age, elapsed) => age + Math.floor(elapsed / 12);
  const source = (...indices) => indices.map(i => rules.sources[i]);
  // 姉妹アプリと同じ等級表・同じ推定ロジック。
  function estimateStdMonthly(rules, monthlyPay) {
    const g = rules.hyoujunHoshu.grades.find(([, upper]) => upper == null || monthlyPay < upper);
    return g[0];
  }
  function kyuyoShotoku(income, yearOfIncome) {
    num(income, '給与収入');
    const v = rules.kyuyoShotokuKojo[yearOfIncome <= 2025 ? '2025' : '2026'];
    const [, rate, fixed] = v.brackets.find(([upper]) => upper == null || income <= upper);
    return Math.max(0, floor(income - Math.min(income, income * rate + fixed)));
  }
  function taxInstallments(total) {
    const regular = floor(num(total, '住民税年額') / 4);
    return [total - regular * 3, regular, regular, regular];
  }
  function juminzeiAnnual(p) {
    const r = rules.juminzei, d = p.dependents || {};
    const income = kyuyoShotoku(p.income, p.yearOfIncome);
    const socialPaid = num(p.socialPaid == null ? 0 : p.socialPaid, '社会保険料');
    const spouse = p.spouseDeduction === true || p.spouseDeduction === 'yes' ? 1 : 0;
    const counts = Object.fromEntries(Object.keys(r.dependents).map(k => [k, num(d[k] || 0, '扶養人数')]));
    const count = (known(p.taxDependentCount) ? p.taxDependentCount : sum(Object.values(counts))) + spouse;
    const basic = income <= r.basicIncomeMax ? r.basic : 0;
    const deductions = basic + socialPaid + spouse * r.spouse + sum(Object.keys(counts).map(k => counts[k] * r.dependents[k]));
    const taxable = floor(Math.max(0, income - deductions),1000);
    const ar = r.adjustment;
    const personalDifference = (basic ? ar.basic : 0) + spouse * ar.spouse + sum(Object.keys(counts).map(k => counts[k] * ar[k]));
    const adjustment = income > ar.incomeMax ? 0 : ar.rate * (taxable <= ar.threshold ? Math.min(personalDifference,taxable) : Math.max(personalDifference-(taxable-ar.threshold),ar.minimum));
    const e = r.exemption;
    const incomeExempt = income <= (count ? e.perPerson * (count+1)+e.incomeExtra : e.single);
    const capitaExempt = income <= (count ? e.perPerson * (count+1)+e.capitaExtra : e.single);
    const incomeTax = incomeExempt ? 0 : floor(Math.max(0,taxable*r.rate-adjustment),100);
    const perCapita = capitaExempt ? 0 : r.perCapita+r.forest;
    const total = incomeTax + perCapita;
    return {total,income,socialPaid,basic,deductions,taxable,personalDifference,adjustment,incomeTax,perCapita,installments:taxInstallments(total),needsCheck:true};
  }
  // members の income は給与「所得」。salaryRevenue は給与「収入」。isSelf は非自発軽減の対象者。
  function kokuhoAnnual(p) {
    const r = rules.kokuho['2026'], year = p.year || 2026;
    const rates = p.rates || r.tokyo23[p.ward] || r.tokyo23.standard;
    if (!rates || !Array.isArray(p.members) || !p.members.length) throw new RangeError('国保の料率・加入者を確認してください。');
    const members = p.members.map(m => ({...m, assessed: num(m.income,'給与所得') * (p.involuntary && m.isSelf && (p.retirementAge ?? m.age) <= r.involuntaryMaxAge ? r.hijihatsuRate : 1)}));
    const assessmentIncome = sum(members.map(m=>m.assessed)) + (p.householderIncome || 0);
    const salaried = Math.max(1,members.filter(m=>(m.salaryRevenue ?? m.income)>0).length);
    const k = r.keigen, threshold = k.base + k.salaryExtra*(salaried-1);
    const reduction = assessmentIncome <= threshold ? 0.7 : assessmentIncome <= threshold+k.fivePerPerson*members.length ? 0.5 : assessmentIncome <= threshold+k.twoPerPerson*members.length ? 0.2 : 0;
    const parts = {};
    for (const id of ['medical','support','care','child']) {
      const rate = rates[id];
      if (!rate) throw new RangeError('国保の4区分の料率を入力してください。');
      ['rate','perCapita','perHousehold','cap'].forEach(k=>num(rate[k],'国保料率・金額'));
      const targets = id === 'care' ? members.filter(m=>m.age>=r.careMinAge && m.age<=r.careMaxAge) : members;
      const basis = sum(targets.map(m=>Math.max(0,m.assessed-r.kisoKojo)));
      const capTargets = id === 'child' ? targets.filter(m=>m.age>=r.childPerCapitaMinAge) : targets;
      const count = capTargets.length;
      const weightedCount = sum(capTargets.map(m=>(id==='medical'||id==='support') && (year>=2027 ? m.age<18 : !!m.preschool) ? 0.5 : 1));
      const incomePart = basis*rate.rate/100;
      const fixedPart = (weightedCount*rate.perCapita + (targets.length ? rate.perHousehold : 0))*(1-reduction);
      parts[id] = {amount:floor(Math.min(incomePart+fixedPart,rate.cap),r.roundingUnit),basis,rate:rate.rate,perCapita:rate.perCapita,perHousehold:targets.length ? rate.perHousehold : 0,count,weightedCount,incomePart,fixedPart,cap:rate.cap};
    }
    return {total:sum(Object.values(parts).map(x=>x.amount)),parts,reduction,assessmentIncome,year,rateYear:2026,needsCheck:year!==2026};
  }
  function niniKeizokuMonthly(p) {
    if (civil(p.employer)) return known(p.kyosaiMonthly) ? {status:'likely',amount:p.kyosaiMonthly,care:null,notes:['共済入力額は介護分等を含む総額とします。']} : {status:'check',amount:null,care:null,notes:['共済に確認：任意継続掛金の月額が未入力です。']};
    const r = rules.kyokaiKenpo['2026'];
    const fallback = p.employer==='kumiai' && (!known(p.unionRate)||!known(p.unionCap));
    const healthRate = p.employer==='kumiai' && !fallback ? p.unionRate : r.prefRates[p.pref || '東京'];
    if (!known(healthRate)) throw new RangeError('都道府県を確認してください。');
    const cap = p.employer==='kumiai' && !fallback ? p.unionCap : r.niniKeizokuCap;
    const stdMonthly = known(p.stdMonthly) ? p.stdMonthly : estimateStdMonthly(rules,num(p.monthlyPay,'月給'));
    const basis = Math.min(stdMonthly,cap), careRate = p.age>=40 && p.age<=64 ? r.kaigoRate : 0;
    const rate = healthRate+r.kodomoShienRate+careRate;
    // 50銭ちょうどは切捨て。浮動小数点誤差を除いてから判定。
    const rounded = x => Math.ceil(Number(x.toFixed(8))-0.5);
    return {status:fallback?'check':'likely',amount:rounded(basis*rate/100),basis,stdMonthly,cap,rate,healthRate,care:rounded(basis*careRate/100),notes:[...(fallback?['組合の率・上限が不明のため協会けんぽで概算。']:[]),...(!known(p.stdMonthly)?['標準報酬月額は額面月給を等級表に当てはめた推定。']:[])]};
  }
  function nenkinMonths(p) {
    const targetYear = p.targetYear ?? p.retireYear+1;
    const schedule = Array.from({length:12},(_,i)=>{
      const elapsed = (targetYear-p.retireYear)*12+i+1-p.retireMonth;
      const age = ageAt(p.age,elapsed);
      return elapsed>0 && age>=rules.nenkinPolicy.minAge && age<=rules.nenkinPolicy.maxAge ? rules.kokuminNenkin['2026'] : 0;
    });
    return {months:schedule.filter(x=>x>0).length,total:sum(schedule),schedule,monthly:rules.kokuminNenkin['2026']};
  }
  function card(id,title,amount,breakdown,period,notes,where,question,sources) {
    return {id,title,status:'check',amount,breakdown,period,notes,checkPoints:[question],askLine:'〔聞く先：'+where+'〕'+question,sources};
  }
  function evaluate(answers) {
    const a = {...answers};
    if (a.retireDate && a.retireYear==null) { const [y,m]=a.retireDate.split('-').map(Number); a.retireYear=y; a.retireMonth=m; }
    for (const key of ['retireYear','retireMonth','age','priorIncome','income']) num(a[key],key);
    if (!Number.isInteger(a.retireYear)||a.retireYear<2026||a.retireYear>2100||!Number.isInteger(a.retireMonth)||a.retireMonth<1||a.retireMonth>12||a.age>100) throw new RangeError('退職年（2026〜2100年）・月・年齢を確認してください。');
    const Y = a.retireYear, M = a.retireMonth, targetYear = Y+1;
    const yes = v => v===true || v==='yes';
    a.spouse = yes(a.spouse); a.spouseDependent = yes(a.spouseDependent); a.spouseOwnHealth = yes(a.spouseOwnHealth);
    if(a.spouse) { num(a.spouseAge,'配偶者年齢'); num(a.spouseIncome,'配偶者給与収入'); }
    const involuntary = a.reason==='involuntary';
    const deps = {general:a.depGeneral||0,special:a.depSpecial||0,elderly:a.depElderly||0};
    // 非課税判定の扶養人数：入力がなければ扶養控除の人数＋16歳未満とみなす子ども（未就学・小中高）
    if(!known(a.taxDependentCount)) a.taxDependentCount=deps.general+deps.special+deps.elderly+(a.childrenPreschool||0)+(a.childrenSchool||0);
    const children = {preschool:a.childrenPreschool||0,school:a.childrenSchool||0,adult:a.childrenAdult||0};
    const socialEstimate = !known(a.socialPaid);
    const paid = socialEstimate ? floor(a.income*rules.estimates.socialRate) : a.socialPaid;
    const notes = [
      '再就職せず、退職翌月1日から同じ健康保険を続ける前提です。扶養の認定・軽減の適用は窓口で確定します。',
      '年齢は退職時年齢＋経過月数÷12の整数部分で概算（退職月を誕生月相当とする上限寄りの計算）。実際の誕生月で介護・年金額は変わります。',
      '国保は実際の納期ではなく加入月に配分した月割額です。納期・納付回数は自治体で異なります。',
      '来年度の国保料率は毎年4〜6月に決まります。未収録年度は2026年度の料率・低所得軽減基準で計算。任意継続も2026年度の料率で計算しています。',
      '2027年度以降の国民年金は未発表として月17,920円を使用（毎年1月ごろ発表）。',
      '2026年分の給与所得控除の最低額74万円・220万円区切りを使用（住民税の区切りは要確認）。2027年分以降は最新の版で計算します。',
      '失業手当・傷病手当金は非課税。退職金は分離課税で退職時に天引き済みとして含めません。850万円超の一部に適用される所得金額調整控除は扱いません。',
      '住民税の非課税判定は東京23区など1級地の目安。他地域や扶養条件は市区町村に確認してください。',
      '国保は本人を世帯主と仮定。配偶者の給与収入は両年同額、扶養の子どもは所得0として試算します。',
      '退職した年に、退職後に払う健康保険料（合計に使った選び方）と国民年金保険料も、住民税の社会保険料控除に入れています。実際に払った額で控除は変わります。'
    ];
    if (socialEstimate) notes.push('給与から引かれた社会保険料は給与収入×15%＝'+yen(paid)+'と推定しました。');
    if (!known(a.priorTax)) notes.push('退職した年度の住民税は、退職前年の給与収入から推定しました（社会保険料は収入の15%、扶養控除は入力どおり）。住民税決定通知書の年税額を入れると正確になります。');
    if (a.spouseDeduction==='unknown') notes.push('配偶者控除が分からないため「いいえ」として計算。');
    if (a.age===59 || (a.spouse&&a.spouseDependent&&a.spouseAge===59)) notes.push('59歳の人の年金は60歳になるまで。誕生日が不明のため退職から最大12か月未満の対象月を上限として試算します。');
    if (M<4) notes.push('1〜3月に退職した場合、退職した年の1〜3月分の国保は本来2年前の所得で計算しますが、退職前年の所得で概算しています。');
    if (Object.values(children).some(x=>x>0)) notes.push('子どもの年齢区分は入力時のまま固定。2027年度以降の5割軽減は18歳未満として試算し、18歳到達年度末までの対象者は窓口で確認してください。');
    if (a.familyHealth==='unknown') notes.push('家族の扶養に入れるか不明のため、0円の候補は合計に含めていません。');
    const healthNotes = [
      '任意継続は退職日の翌日から20日以内の申出・退職前に継続2か月以上の加入が必要。最長2年。被扶養者の追加保険料はありません。',
      '家族の扶養は年収見込み130万円未満（60歳以上180万円未満）。失業手当日額3,612円以上（60歳以上5,000円以上）は受給中に扶養になれないことが多く、最終判断は家族の健保です。',
      a.employer==='kumiai'?'健康保険組合の率は、健康保険の本体の率として入力してください。子ども・子育て支援金0.23%と、40〜64歳の介護保険1.62%を加えて計算します。':civil(a.employer)?'共済の掛金は、介護分なども含めた月額の総額として扱います。':''
    ];
    const membersFor = (year,month,incomeYear) => {
      const elapsed=(year-Y)*12+month-M;
      const members=[{age:ageAt(a.age,elapsed),income:kyuyoShotoku(incomeYear<Y?a.priorIncome:a.income,incomeYear),salaryRevenue:incomeYear<Y?a.priorIncome:a.income,isSelf:true}];
      if(a.spouse&&!a.spouseOwnHealth) members.push({age:ageAt(a.spouseAge,elapsed),income:kyuyoShotoku(a.spouseIncome,incomeYear),salaryRevenue:a.spouseIncome});
      for(const [key,count] of Object.entries(children)) for(let i=0;i<count;i++) members.push({age:key==='preschool'?3:key==='school'?12:19,income:0,salaryRevenue:0,preschool:key==='preschool'});
      return members;
    };
    const pensionFor = year => {
      const self=nenkinMonths({age:a.age,retireYear:Y,retireMonth:M,targetYear:year});
      const spouse=a.spouse&&a.spouseDependent?nenkinMonths({age:a.spouseAge,retireYear:Y,retireMonth:M,targetYear:year}):{total:0,months:0,schedule:Array(12).fill(0)};
      const schedule=self.schedule.map((v,i)=>v+spouse.schedule[i]);
      return {self,spouse,schedule,total:sum(schedule)};
    };
    const healthFor = (year,reduced) => {
      const details=[],schedule=Array(12).fill(0),niniSchedule=Array(12).fill(0),niniDetails=[];
      let niniKnown=true;
      // 各年度内の年額/12を累積して円未満を切捨て。年度ごとの月割合計と一致させる。
      let lastFiscal=null,cumulative=0,distributed=0;
      for(let month=1;month<=12;month++) {
        const elapsed=(year-Y)*12+month-M;
        if(elapsed<=0) continue;
        const fiscal=month<4?year-1:year, incomeYear=Math.max(Y-1,fiscal-1);
        const annual=kokuhoAnnual({year:fiscal,ward:a.ward||'standard',rates:a.area==='other'?a.customRates:null,members:membersFor(year,month,incomeYear),involuntary:reduced&&fiscal<=startFiscal+1,retirementAge:a.age});
        if(lastFiscal!==fiscal) { cumulative=0;distributed=0;lastFiscal=fiscal; }
        cumulative+=annual.total/12;
        const next=floor(cumulative);schedule[month-1]=next-distributed;distributed=next;
        details.push({month,fiscal,incomeYear,annual});
        if(elapsed<=rules.kyokaiKenpo['2026'].maxMonths) {
          const n=niniKeizokuMonthly({...a,age:ageAt(a.age,elapsed)});niniDetails.push({month,...n});
          if(n.amount==null) niniKnown=false; else niniSchedule[month-1]=n.amount;
        }
      }
      return {kokuho:{total:sum(schedule),schedule,details},nini:{total:niniKnown?sum(niniSchedule):null,schedule:niniKnown?niniSchedule:null,details:niniDetails,status:niniKnown?(niniDetails.some(x=>x.status==='check')?'check':'likely'):'check'}};
    };
    // 非自発的失業者の軽減は、離職日の翌日の属する月の年度から翌年度末まで
    const startFiscal=M+1>12?Y+1:(M+1<4?Y-1:Y);
    const health=healthFor(targetYear,involuntary), pension=pensionFor(targetYear);
    const options=[{id:'kokuho',title:'国民健康保険'+(involuntary?'（会社都合などの軽減あり）':''),status:'check',eligible:true,...health.kokuho},{id:'nini',title:civil(a.employer)?'共済の任意継続':'任意継続',eligible:true,...health.nini}];
    if(a.reason==='unknown') { const reduced=healthFor(targetYear,true);options.push({id:'kokuho-reduced',title:'国民健康保険（会社都合などの軽減あり・参考）',status:'check',eligible:false,...reduced.kokuho}); notes.push('退職理由が不明のため国保軽減あり／なしを比較。主合計は軽減なしで選びます。'); }
    if(a.familyHealth==='yes') options.push({id:'dependent',title:'家族の扶養（認定される場合）',total:0,schedule:Array(12).fill(0),status:'check',eligible:true});
    options.sort((a,b)=>(a.total??Infinity)-(b.total??Infinity));
    const selectedHealth=options.filter(x=>x.eligible&&x.total!=null)[0];
    if(options.some(x=>x.total==null)) notes.push('共済の月額が未確認のため、金額を計算できる候補だけで最安を選んでいます。');
    const postHealth=healthFor(Y,involuntary), postPension=pensionFor(Y);
    const postRetirementSocial=(selectedHealth.id==='dependent'?0:selectedHealth.id==='nini'?postHealth.nini.total:postHealth.kokuho.total)+postPension.total;
    const current=juminzeiAnnual({income:a.income,yearOfIncome:Y,socialPaid:paid+postRetirementSocial,spouseDeduction:a.spouseDeduction,dependents:deps,taxDependentCount:a.taxDependentCount});
    if(current.income>rules.juminzei.basicIncomeMax) notes.push('合計所得2,400万円超の基礎控除縮小表は仕様未収録。基礎控除0で概算しており要確認です。');
    const T0=known(a.priorTax)?a.priorTax:juminzeiAnnual({income:a.priorIncome,yearOfIncome:Y-1,socialPaid:floor(a.priorIncome*rules.estimates.socialRate),spouseDeduction:a.spouseDeduction,dependents:deps,taxDependentCount:a.taxDependentCount}).total;
    const residual=M<=5?0:floor(T0*5/12);
    const retiredYearRemainder=M<=5?floor(T0*(5-M)/12):floor(T0*(17-M)/12);
    const currentPaid=sum(current.installments.slice(0,3));
    const tax={current,T0,residual,retiredYearRemainder,currentPaid,total:residual+currentPaid,postRetirementSocial};
    const schedule=Array.from({length:12},(_,i)=>{
      const month=i+1, ix=[6,8,10].indexOf(month);
      const residentTax=(month===1?residual:0)+(ix>=0?current.installments[ix]:0), healthInsurance=selectedHealth.schedule[i], nationalPension=pension.schedule[i];
      return {year:targetYear,month,residentTax,healthInsurance,nationalPension,total:residentTax+healthInsurance+nationalPension};
    });
    const khBreakdown = health.kokuho.details.filter((d,i,all)=>i===0||d.fiscal!==all[i-1].fiscal||d.annual.total!==all[i-1].annual.total).flatMap(d=>[
      d.fiscal+'年度（'+d.month+'月時点）：前年給与所得による年額 '+yen(d.annual.total)+'、低所得軽減 '+Math.round(d.annual.reduction*100)+'%。',
      ...Object.entries(d.annual.parts).map(([id,p])=>({medical:'医療',support:'支援',care:'介護',child:'子ども'}[id])+'：min('+yen(p.basis)+' × '+p.rate+'% ＋ ('+yen(p.perCapita)+' × '+p.weightedCount+'人 ＋ '+yen(p.perHousehold)+') × '+Math.round((1-d.annual.reduction)*100)+'%, 限度'+yen(p.cap)+') → '+yen(p.amount)+'（100円未満切捨て）')
    ]);
    const niniBreakdown=health.nini.details.filter((d,i,all)=>i===0||d.amount!==all[i-1].amount).map(d=>d.amount==null?'共済に確認（未入力）':d.basis!=null?d.month+'月時点：min(標準報酬 '+yen(d.stdMonthly)+', 上限 '+yen(d.cap)+') × '+d.rate.toFixed(2)+'% ＝ 月'+yen(d.amount)+'（介護分 '+yen(d.care)+'）': '共済入力額 月'+yen(d.amount));
    const cards=[
      card('tax','住民税',tax.total,[
        Y+'年度の住民税（'+(Y-1)+'年の所得による）年額：'+yen(T0)+(known(a.priorTax)?'（入力額）':'（推定）')+'。退職後に残る額 '+yen(retiredYearRemainder)+'、うち'+targetYear+'年に払う分 '+yen(residual)+'。',
        Y+'年の給与所得 '+yen(current.income)+' − 所得控除 '+yen(current.deductions)+' → 課税所得 '+yen(current.taxable)+'（1,000円未満切捨て）。',
        '社会保険料控除：給与天引き '+yen(paid)+' ＋ 退職後見込 '+yen(postRetirementSocial)+'。',
        '課税所得 ×10% − 調整控除 '+yen(current.adjustment)+' → 所得割 '+yen(current.incomeTax)+' ＋ 均等割・森林環境税 '+yen(current.perCapita)+' ＝ 年額 '+yen(current.total)+'。',
        targetYear+'年度分の4回の納付：'+current.installments.map(yen).join(' / ')+'。'+targetYear+'年中に払うのは最初の3回 '+yen(currentPaid)+' ＋ '+Y+'年度分の残り '+yen(residual)+'。'
      ],Y+'年度分の残りを'+targetYear+'年1月、'+targetYear+'年度分を6月・8月・10月（4回目は'+(targetYear+1)+'年1月）。',[
        M<=5?'1〜5月に退職すると、'+Y+'年度分の残りは最後の給与・退職金から一括で引かれ、'+Y+'年中に払い終わります。':'6〜12月に退職すると、'+Y+'年度分の残りは自分で納めます（翌年に払う分は年額の5/12で計算）。申し出れば最後の給与から一括で引いてもらえる場合もあります。',
        '実際の納め方・納期は、市区町村から届く通知書で確認してください。'
      ],'市区町村の住民税（課税）担当',Y+'年'+M+'月に退職し、しばらく再就職しない予定です。'+(M>=6?Y+'年度分の住民税の残りは、いつ、どう納めればよいですか。':'')+targetYear+'年度の住民税は、いくらぐらいで、いつ何回に分けて払うことになりますか。収入が減ったときの減免制度はありますか。',source(5,6)),
      card('health','健康保険（比較）',selectedHealth.total,['合計に採用：'+selectedHealth.title+' '+yen(selectedHealth.total),'国保：各年度の年額 × 対象月数 ÷12（円未満切捨て）。年齢が変わる月はその月の年額で再計算。',...khBreakdown,...niniBreakdown], '国保は加入月に月割表示（実際の納期は自治体へ）。任意継続は毎月払い、最長2年です。',healthNotes.filter(Boolean).concat(health.nini.details.flatMap(d=>d.notes||[]).filter((s,i,arr)=>arr.indexOf(s)===i)),'市区町村の国民健康保険の窓口と、'+(civil(a.employer)?'共済組合':a.employer==='kumiai'?'健康保険組合':'協会けんぽ'),Y+'年'+M+'月に退職します。国民健康保険に入った場合の'+targetYear+'年度の保険料の目安と、使える軽減（会社都合などで辞めた人の軽減を含む）を教えてください。あわせて'+(civil(a.employer)?'共済組合':a.employer==='kumiai'?'健康保険組合':'協会けんぽ')+'に、任意継続にした場合の月額と申込みの期限を聞いて比べたいです。',source(1,2,3,4,8,9,10)),
      card('pension','国民年金',pension.total,['月'+yen(rules.kokuminNenkin['2026'])+' × 本人'+pension.self.months+'か月 ＋ 配偶者'+pension.spouse.months+'か月 ＝ '+yen(pension.total)],'20〜59歳の対象月ごと。通常の納付期限は翌月末（この表は対象月への配分）。',['本人の第3号だった配偶者も第1号への変更が必要。家族の健保扶養に入るだけでは年金の第3号になるとは限りません。','失業を理由とする免除・納付猶予の特例を申請できます。退職を証明する書類が必要。全額免除なら0円。前納割引あり。'],'市区町村の国民年金の窓口、または年金事務所',Y+'年'+M+'月に退職します。国民年金への切り替えに必要な書類と、失業を理由とした保険料の免除・納付猶予を使えるかを教えてください。'+(a.spouse&&a.spouseDependent?'扶養していた配偶者の手続きも教えてください。':''),source(0)),
      card('other','その他の税・保険料',null,['40〜64歳の介護保険料は健康保険に含めて計算済み。65歳以上は市区町村の第1号保険料が別途必要（合計に未算入）。','年途中退職で年末調整を受けていない場合、翌年の確定申告で所得税が還付されることがあります。退職した年の源泉徴収票を取っておいてください。','退職所得の受給に関する申告書を提出していれば退職金の税は退職時に精算済みとします。','収入が大きく減った人向けの住民税・国保減免は自治体ごとに確認。'],'所得税は翌年の確定申告、減免申請は各自治体の期限まで。',['その他の還付・減免・65歳以上の介護保険料の金額は計算しません。'],'税務署',Y+'年の途中で退職し、年末調整を受けていません。確定申告で所得税が戻るか確かめたいので、必要な書類を教えてください。',source(7,5,2))
    ];
    const total=sum(schedule.map(m=>m.total));
    return {year:targetYear,headline:{total,monthlyAverage:floor(total/12),healthOption:selectedHealth.id,healthLabel:selectedHealth.title},cards,schedule,healthOptions:options.map(o=>({...o,monthlyAverage:o.total==null?null:floor(o.total/12)})),selectedHealth,tax,pension,notes,checkPoints:cards.flatMap(c=>c.checkPoints),dataCheckedAt:rules.dataCheckedAt};
  }
  return {estimateStdMonthly,kyuyoShotoku,juminzeiAnnual,kokuhoAnnual,niniKeizokuMonthly,nenkinMonths,taxInstallments,evaluate};
});
