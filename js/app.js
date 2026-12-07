(function () {
  'use strict';
  const root=document.getElementById('app'), R=window.RULES, E=window.Engine;
  const yes=a=>a.spouse==='yes', civil=a=>['national','local','sdf'].includes(a.employer);
  const yn=[['yes','はい'],['no','いいえ']], ynu=[...yn,['unknown','分からない']];
  const n=(key,label,unit='円',optional=false,max=1000000000,when=null)=>({key,label,type:'number',unit,optional,max,when});
  const c=(key,label,options,when=null)=>({key,label,type:'choice',options,when});
  const sel=(key,label,options,when=null)=>({...c(key,label,options,when),type:'select'});
  const wards=['千代田区','中央区','港区','新宿区','文京区','台東区','墨田区','江東区','品川区','目黒区','大田区','世田谷区','渋谷区','中野区','杉並区','豊島区','北区','荒川区','板橋区','練馬区','足立区','葛飾区','江戸川区'];
  const partNames={medical:'医療分',support:'支援金分',care:'介護分',child:'子ども・子育て支援金分'};
  const customFields=Object.keys(partNames).flatMap(id=>[
    {...n(id+'_rate',partNames[id]+' 所得割率','%',false,100,a=>a.area==='other'),decimal:true},
    n(id+'_perCapita',partNames[id]+' 均等割（子ども分は18歳以上1人あたり）','円',false,10000000,a=>a.area==='other'),
    n(id+'_perHousehold',partNames[id]+' 平等割（世帯あたり）','円',false,10000000,a=>a.area==='other'),
    n(id+'_cap',partNames[id]+' 賦課限度額','円',false,100000000,a=>a.area==='other')
  ]);
  const steps=[
    {id:'employer',title:'どのような勤務先ですか？',help:'健康保険の種類で任意継続の計算方法が変わります。資格情報のお知らせの保険者名、共済の案内、人事担当で確認できます。番号は不要です。',fields:[c('employer','勤務先・健康保険',[['kyoukai','会社員（協会けんぽ）'],['kumiai','会社員（健康保険組合）'],['national','国家公務員'],['local','地方公務員'],['sdf','自衛官']])]},
    {id:'retire',title:'いつ退職しますか？',help:'退職予定の年・月を入力します。人事の退職予定通知などで確認してください。月末退職、翌月1日資格喪失として計算します。2026年以降が対象です。',fields:[{...n('retireYear','退職する年','年',false,2100),min:2026}, {...n('retireMonth','退職する月','月',false,12),min:1}]},
    {id:'age',title:'退職日時点で何歳ですか？',help:'退職日時点の満年齢です。40〜64歳の介護保険料、20〜59歳の国民年金に使います。生年月日は聞かず、退職から12か月ごとに1歳加算する概算です。',fields:[n('age','退職時の年齢','歳',false,100)]},
    {id:'address',title:'お住まいの地域を教えてください',help:'都道府県は協会けんぽの率に使います。国保は市区町村の「国民健康保険料の計算方法」のページや納入通知書を確認してください。23区以外の初期値は東京23区標準です。お住まいの市区町村の国保料のページに載っている率・金額へ置き換えてください。',fields:[sel('pref','都道府県',Object.keys(R.kyokaiKenpo['2026'].prefRates).map(x=>[x,x])),c('area','国保の計算方法',[['tokyo23','東京23区の料率を使う'],['other','それ以外：自治体の料率を入力']]),sel('wardName','区',wards.map(x=>[x,x]),a=>a.area==='tokyo23'),...customFields]},
    {id:'priorIncome',title:'退職前年の給与収入はいくらですか？',help:'退職する年の前の年の源泉徴収票の「支払金額」です。賞与を含む額面年収で、手取りではありません。退職直後の国民健康保険料と、退職した年度の住民税の推定に使います。',fields:[n('priorIncome','退職する年の前の年の給与収入')]},
    {id:'income',title:'退職した年の給与収入はいくらですか？',help:'退職する年の1月〜退職日まで、賞与込みの額面です。源泉徴収票の「支払金額」または給与明細の累計を確認します。退職金・失業手当・傷病手当金は含めません。',fields:[n('income','退職する年の給与収入（1月〜退職日）')]},
    {id:'salary',title:'退職時の月給を教えてください',help:'給与明細の額面月給（手当込み、賞与除く）から標準報酬月額を推定します。標準報酬月額は決定通知や人事で確認できます。分かる場合は直接入力が優先され、月給は空欄でも構いません。',fields:[n('monthlyPay','退職時の額面月給','円',true),n('stdMonthly','標準報酬月額（分かる場合のみ）','円',true)]},
    {id:'social',title:'給与から引かれた社会保険料はいくらですか？',help:'退職する年の源泉徴収票の「社会保険料等の金額」や給与明細の健保・厚生年金・雇用保険の累計を確認。退職後に自分で払う分はこの後の計算で加えます。二重に含めないでください。',fields:[c('socialMode','給与天引き分の入力方法',[['estimate','分からない：給与収入×15%で推定する'],['input','金額を入力する']]),n('socialPaid','退職する年に給与から引かれた社会保険料','円',false,1000000000,a=>a.socialMode==='input')]},
    {id:'reason',title:'退職の理由を教えてください',help:'雇用保険受給資格者証・離職票の離職理由を確認します。会社都合等で65歳未満の場合は国保軽減の対象になり得ます。対象となる離職理由コード・適用期間を市区町村で確認してください。',fields:[c('reason','退職理由',[['jiko','自己都合'],['involuntary','会社都合・雇止め・正当な理由のある自己都合'],['unknown','まだ分からない']])]},
    {id:'family',title:'配偶者と扶養の子どもについて教えてください',help:'配偶者の源泉徴収票の支払金額、健保の被扶養者認定通知・年金第3号の通知で確認できます。配偶者の収入は給与のみ、両年同額を仮定。子どもは本人の健保扶養の人だけ数えます（所得0を仮定）。配偶者に収入があり扶養でない場合は勤務先健保加入を想定しますが、下の質問で実際の加入状況を指定してください。',fields:[c('spouse','配偶者はいますか？',yn),n('spouseAge','配偶者の退職日時点の年齢','歳',false,100,yes),n('spouseIncome','配偶者の給与年収','円',false,1000000000,yes),c('spouseDependent','配偶者は現在、本人の扶養（年金第3号・健保被扶養者）ですか？',yn,yes),c('spouseOwnHealth','配偶者は自分の勤務先の健康保険に入っていますか？',yn,yes),n('childrenPreschool','未就学児','人',false,20),n('childrenSchool','小学生〜18歳未満','人',false,20),n('childrenAdult','18歳以上の扶養の子ども','人',false,20)]},
    {id:'deductions',title:'住民税の扶養控除を確認します',help:'住民税決定通知書の「所得控除」欄・扶養人数や、源泉徴収票の配偶者・控除対象扶養親族欄を確認します。配偶者控除は本人と配偶者の所得条件もあります。16歳未満の子どもには扶養控除はありませんが、非課税判定の扶養人数には含めます。最後の欄は空欄なら、上の人数と前の質問の子どもの人数から自動で数えます。健保扶養と税の扶養は別の判定です。',fields:[c('spouseDeduction','配偶者控除の対象ですか？',ynu,a=>a.spouse==='yes'),n('depGeneral','一般扶養控除の人数（いなければ空欄）','人',true,20),n('depSpecial','特定扶養控除（19〜22歳）の人数（いなければ空欄）','人',true,20),n('depElderly','老人扶養控除（70歳以上）の人数（いなければ空欄）','人',true,20),n('taxDependentCount','16歳未満の子どもも含めた扶養家族の数（配偶者を除く。空欄なら自動で数えます）','人',true,60)]},
    {id:'dependent',title:'家族の健康保険の扶養に入れそうですか？',help:'家族の勤務先の健康保険担当に収入見込み・失業手当日額を伝えて確認してください。「ある」は認定される場合の0円を候補に加えます。年金の第3号とは別の判定です。',fields:[c('familyHealth','家族の扶養に入れる見込み',[['yes','ある'],['no','ない'],['unknown','分からない']])]},
    {id:'kyosai',title:'共済の任意継続掛金はいくらですか？',when:civil,help:'共済の退職手続き案内に載っている月額です。介護分・子ども支援分などを含む総額を入力してください。分からなければ空欄にすると「共済に確認」と表示します。',fields:[n('kyosaiMonthly','共済の任意継続掛金（月額）','円',true)]},
    {id:'union',title:'組合の任意継続の率と上限を教えてください',when:a=>a.employer==='kumiai',help:'健康保険組合の任意継続案内で確認してください。健康保険本体の率に子ども支援0.23%・介護1.62%（40〜64歳）を加える想定です。合計率しか分からない場合は組合へ確認を。どちらか空欄なら協会けんぽの同じ都道府県の率・32万円上限で概算します。',fields:[{...n('unionRate','任意継続の健康保険本体の保険料率','%',true,100),decimal:true},n('unionCap','標準報酬月額の上限','円',true)]},
    {id:'priorTax',title:'退職する年度の住民税の年額は？',help:'退職する年の6月ごろに届く「住民税決定通知書」（給与から引かれている人は勤務先から配られる通知書）の年税額です。空欄なら退職前年の給与から推定します。',fields:[n('priorTax','退職する年度の住民税の年額','円',true)]}
  ];
  const normalizeNumber=raw=>String(raw).replace(/[,，\s]/g,'').replace(/[０-９]/g,ch=>String.fromCharCode(ch.charCodeAt(0)-0xfee0));
  const defaults=()=>{
    const a={retireYear:2026,pref:'東京',area:'tokyo23',wardName:'新宿区',socialMode:'estimate',childrenPreschool:0,childrenSchool:0,childrenAdult:0,depGeneral:0,depSpecial:0,depElderly:0};
    for(const [id,part] of Object.entries(R.kokuho['2026'].tokyo23.standard)) for(const [k,v] of Object.entries(part)) a[id+'_'+k]=v;
    return a;
  };
  let answers=defaults(), stepId='employer';
  const shown=()=>steps.filter(s=>!s.when||s.when(answers));
  const fields=s=>s.fields.filter(f=>!f.when||f.when(answers));
  const el=(tag,text,cls)=>{ const e=document.createElement(tag); if(text!=null)e.textContent=text;if(cls)e.className=cls;return e; };
  const button=(text,fn,cls='secondary')=>{const b=el('button',text,cls);b.type='button';b.addEventListener('click',fn);return b;};
  const money=x=>x.toLocaleString('ja-JP')+'円';
  const focusTitle=()=>{const title=root.querySelector('h2');if(title){title.tabIndex=-1;title.focus();}};
  function readDraft(form,step) {
    const data=new FormData(form);
    for(const f of fields(step)) {const raw=normalizeNumber(data.get(f.key)||'');answers[f.key]=f.type==='number'?(raw===''?null:Number(raw)):raw||null;}
  }
  function collect(form,step) {
    const data=new FormData(form), error=form.querySelector('[role=alert]');
    const fail=(f,message)=>{error.textContent=message;form.elements.namedItem(f.key)?.focus();return false;};
    for(const f of fields(step)) {
      const raw=normalizeNumber(data.get(f.key)||'');
      if(!raw&&!f.optional) return fail(f,f.label+'を入力・選択してください。');
      if(f.type==='number'&&raw) {
        const value=Number(raw);
        if(!/^\d+(\.\d+)?$/.test(raw)||!Number.isFinite(value)||value<(f.min||0)||value>f.max||(!f.decimal&&!Number.isInteger(value))) return fail(f,f.label+'は'+(f.min||0)+'〜'+f.max.toLocaleString('ja-JP')+'の'+(f.decimal?'数値':'整数')+'で入力してください。');
        const monthly=['monthlyPay','stdMonthly','kyosaiMonthly','unionCap'].includes(f.key);
        const limit=monthly?R.estimates.largeMonthly:R.estimates.largeAnnual;
        if(f.unit==='円'&&value>limit) {
          const marker=f.key+':'+value;
          if(!form.largeValues)form.largeValues=new Set();
          if(!form.largeValues.has(marker)) {form.largeValues.add(marker);return fail(f,f.label+'に '+money(value)+' が入っています。'+(monthly?'年収ではありませんか？ 1か月分の額を確認してください。':'桁や単位を確認してください。')+'正しい場合は、もう一度「次へ」を押してください。');}
        }
      }
    }
    readDraft(form,step);
    if(step.id==='salary'&&answers.monthlyPay==null&&answers.stdMonthly==null) {error.textContent='月給または標準報酬月額のどちらかを入力してください。';return false;}
    if(step.id==='family'&&yes(answers)&&answers.spouseDependent==='yes'&&answers.spouseOwnHealth==='yes') {error.textContent='配偶者の「本人の扶養」と「勤務先の健康保険への加入」を確認してください。両方はいでは進めません。';return false;}
    return true;
  }
  function field(f,form,step) {
    const box=el('fieldset',null,'field');box.append(el('legend',f.label));
    const value=answers[f.key];
    const changed=()=>{readDraft(form,step);renderStep(false);const input=root.querySelector('[name="'+f.key+'"]');input?.focus();};
    if(f.type==='choice') for(const [v,label] of f.options) {const l=el('label',null,'choice'),input=el('input');input.type='radio';input.name=f.key;input.value=v;input.checked=value===v;input.addEventListener('change',changed);l.append(input,el('span',label));box.append(l);}
    else if(f.type==='select') {const input=el('select');input.name=f.key;input.setAttribute('aria-label',f.label);const blank=el('option','選んでください');blank.value='';input.append(blank);for(const [v,label] of f.options) {const o=el('option',label);o.value=v;o.selected=value===v;input.append(o);} input.addEventListener('change',changed);box.append(input);}
    else {const input=el('input');input.type='text';input.name=f.key;input.inputMode=f.decimal?'decimal':'numeric';input.autocomplete='off';input.maxLength=20;input.value=value==null?'':value;input.setAttribute('aria-label',f.label);const row=el('div',null,'input-row');row.append(input,el('span',f.unit));box.append(row);if(f.optional)box.append(el('p','分からなければ空欄で進めます。','hint'));}
    return box;
  }
  function renderStep(moveFocus) {
    const list=shown(),index=Math.max(0,list.findIndex(s=>s.id===stepId)),step=list[index];stepId=step.id;
    root.replaceChildren();const progress=el('div',null,'progress-area');progress.append(el('p','質問 '+(index+1)+' / '+list.length+'（回答に応じて質問数が変わります）','hint'));const bar=el('progress');bar.max=list.length;bar.value=index+1;bar.setAttribute('aria-label','質問の進み具合');progress.append(bar);root.append(progress);
    const form=el('form',null,'panel');form.autocomplete='off';
    const back=button('← 戻る',()=>{readDraft(form,step);stepId=list[index-1].id;renderStep(true);},'back');back.disabled=index===0;form.append(back,el('h2',step.title));
    fields(step).forEach(f=>form.append(field(f,form,step)));
    const help=el('details');help.append(el('summary','これは何？・書類の確認方法'),el('p',step.help));form.append(help);
    const error=el('p','','error');error.setAttribute('role','alert');form.append(error);
    const next=el('button',index===list.length-1?'結果を見る →':'次へ →','primary');next.type='submit';form.append(next);
    form.addEventListener('submit',e=>{e.preventDefault();if(!collect(form,step))return;const current=shown(),i=current.findIndex(s=>s.id===stepId);if(i<current.length-1){stepId=current[i+1].id;renderStep(true);}else {try{renderResults();}catch(err){error.textContent=err.message;}}});
    root.append(form);if(moveFocus)focusTitle();
  }
  function completeAnswers() {
    // 非表示になった分岐の古い入力を評価に持ち込まない。
    const out={};shown().forEach(s=>fields(s).forEach(f=>{out[f.key]=answers[f.key];}));
    out.ward={目黒区:'meguro',中野区:'nakano',江戸川区:'edogawa'}[out.wardName]||'standard';
    if(out.area==='other')out.customRates=Object.fromEntries(Object.keys(partNames).map(id=>[id,Object.fromEntries(['rate','perCapita','perHousehold','cap'].map(k=>[k,out[id+'_'+k]]))]));
    return out;
  }
  function listBlock(parent,title,items) {if(!items.length)return;parent.append(el('h3',title));const ul=el('ul');items.forEach(x=>ul.append(el('li',x)));parent.append(ul);}
  async function copyText(text,feedback,quote) {
    try {if(!navigator.clipboard||!window.isSecureContext)throw new Error('fallback');await navigator.clipboard.writeText(text);feedback.textContent='コピーしました。';}
    catch (_) {const area=el('textarea');area.value=text;area.className='copy-fallback';area.setAttribute('aria-label','コピーする質問文');root.append(area);area.select();let copied=false;try{copied=document.execCommand('copy');}catch(_){}area.remove();if(copied)feedback.textContent='コピーしました。';else{const range=document.createRange();range.selectNodeContents(quote);const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);feedback.textContent='質問文を選択しました。長押し、またはコピーの操作でコピーしてください。';}}
  }
  function table(headers,rows,caption,cls) {const t=el('table',null,cls);t.append(el('caption',caption));const head=el('thead'),tr=el('tr');headers.forEach(h=>{const th=el('th',h);th.scope='col';tr.append(th);});head.append(tr);t.append(head);const body=el('tbody');rows.forEach(row=>{const tr=el('tr');row.forEach((v,i)=>{const cell=el(i===0?'th':'td',v);if(i===0)cell.scope='row';tr.append(cell);});body.append(tr);});t.append(body);return t;}
  function renderResults() {
    const result=E.evaluate(completeAnswers());root.replaceChildren();
    const hero=el('section',null,'panel');hero.append(el('p','退職の翌年 '+result.year+'年1〜12月','eyebrow'),el('h2','翌年に払う目安'),el('p','合計 '+money(result.headline.total),'headline-total'),el('p','月平均 '+money(result.headline.monthlyAverage)),el('p','健康保険は「'+result.headline.healthLabel+'」を採用。金額を算出できる候補の中で最安を選んでいます。','notice'),el('p','認定・軽減・料率は未確定です。65歳以上の介護保険料など、金額を出していない項目は合計に含みません。','hint'));root.append(hero);
    for(const card of result.cards) {
      const section=el('section',null,'panel result-card');section.id='result-'+card.id;
      section.append(el('span',card.status==='check'?'？ 追加確認が必要':'✓ 試算できました','badge '+card.status),el('h2',card.title));
      const amount=el('div',null,'amount');amount.append(el('p',card.amount==null?'金額は計算せず、窓口で確認します。':result.year+'年1〜12月の目安'),el('strong',card.amount==null?'説明のみ':money(card.amount)));section.append(amount);
      if(card.id==='health')section.append(table(['選択肢','翌年合計','月平均'],result.healthOptions.map(o=>[o.title+(o.id===result.headline.healthOption?'【合計に採用】':''),o.total==null?'共済に確認':money(o.total),o.monthlyAverage==null?'—':money(o.monthlyAverage)]),'健康保険の比較（金額の安い順・参考の軽減額も表示）','comparison'));
      listBlock(section,'計算の内訳',card.breakdown);section.append(el('h3','いつ払うか'),el('p',card.period));listBlock(section,'注意点',card.notes);
      section.append(el('h3','窓口で聞く一文'));const quote=el('blockquote',card.askLine),feedback=el('p','','hint');feedback.setAttribute('role','status');section.append(quote,button('質問文をコピー',()=>copyText(card.askLine,feedback,quote),'secondary copy-button'),feedback);
      const sources=el('details',null,'sources');sources.append(el('summary','出典・適用日'));const ul=el('ul');for(const s of card.sources) {const li=el('li'),link=el('a',s.title);link.href=s.url;link.target='_blank';link.rel='noopener noreferrer';li.append(link,el('p','確認日：'+s.checkedAt+' ／ '+s.applies,'hint'));ul.append(li);}sources.append(ul,el('p','リンクを開くと外部の公式サイトへ移動します。回答内容は送信しません。','hint'));section.append(sources);
      if(card.id==='other'){const a=el('a','退職金 手取りシミュレーター');a.href=R.sisterSimulator;a.target='_blank';a.rel='noopener noreferrer';section.append(a);}
      root.append(section);
    }
    const schedule=el('section',null,'panel');schedule.append(el('h2','月ごとの支払い予定'),el('p','単位：円。住民税は納期に、健康保険・年金は対象月に配分しています。国保の実際の納期と年金の翌月末納付は反映していません。端数は月ごとに調整し、表の合計と見出しを一致させています。','hint'));
    const rows=result.schedule.map(m=>[m.month+'月',m.residentTax.toLocaleString('ja-JP'),m.healthInsurance.toLocaleString('ja-JP'),m.nationalPension.toLocaleString('ja-JP'),m.total.toLocaleString('ja-JP')]);rows.push(['合計',result.tax.total.toLocaleString('ja-JP'),result.selectedHealth.total.toLocaleString('ja-JP'),result.pension.total.toLocaleString('ja-JP'),result.headline.total.toLocaleString('ja-JP')]);schedule.append(table(['月','住民税','健康保険','国民年金','合計'],rows,result.year+'年の月別目安（円）','schedule'));root.append(schedule);
    const assumptions=el('section',null,'panel');assumptions.append(el('h2','試算の前提と確認事項'));listBlock(assumptions,'計算上の注意',result.notes);listBlock(assumptions,'窓口で確認すること',result.checkPoints);root.append(assumptions);
    const summary=el('details',null,'panel input-summary');summary.append(el('summary','入力内容のまとめ（タップで開く）'));const dl=el('dl',null,'summary-list');shown().forEach(s=>fields(s).forEach(f=>{const value=answers[f.key];const label=value==null?'未入力（推定または要確認）':f.options?(f.options.find(o=>o[0]===value)||[])[1]:value.toLocaleString('ja-JP')+(f.unit||'');dl.append(el('dt',f.label),el('dd',label));}));summary.append(dl,el('p','制度データ確認日：'+R.dataCheckedAt+'（SPEC.md の指定値。実装時の外部再照合なし）','hint'));root.append(summary);
    root.append(el('p','これは目安であり、納付額を確定するものではありません。制度改正や自治体・加入先によって変わります。通知書と各窓口で最終額をご確認ください。','notice'));
    const actions=el('div',null,'actions');actions.append(button('回答を修正',()=>{stepId='employer';renderStep(true);},'primary'),button('印刷する',()=>window.print()),button('最初からやり直す',()=>{answers=defaults();stepId='employer';renderStep(true);}));root.append(actions);focusTitle();
  }
  let printDetails=[];
  window.addEventListener('beforeprint',()=>{printDetails=Array.from(root.querySelectorAll('details')).filter(d=>!d.open);printDetails.forEach(d=>{d.open=true;});});
  window.addEventListener('afterprint',()=>{printDetails.forEach(d=>{d.open=false;});printDetails=[];});
  renderStep(false);
})();
