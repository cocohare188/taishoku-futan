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
    {...n(id+'_rate',partNames[id]+'の「所得割」の率を入れてください','%',false,100,a=>a.area==='other'),decimal:true},
    n(id+'_perCapita',partNames[id]+'の「均等割」を入れてください','円',false,10000000,a=>a.area==='other'),
    n(id+'_perHousehold',partNames[id]+'の「平等割」を入れてください','円',false,10000000,a=>a.area==='other'),
    n(id+'_cap',partNames[id]+'の上限額を入れてください','円',false,100000000,a=>a.area==='other')
  ]);
  const steps=[
    {id:'employer',title:'お勤め先はどちらですか？',help:'保険証・資格確認書の「保険者名」を見ると分かります。例：「全国健康保険協会」なら協会けんぽです。任意継続（辞めたあとも、今の健康保険を最長2年続けられるしくみ）の計算に使います。番号は入れなくて大丈夫です。',fields:[c('employer','お勤め先と健康保険を選んでください',[['kyoukai','会社員（保険証などに「全国健康保険協会」「協会けんぽ」とある）'],['kumiai','会社員（「○○健康保険組合」とある）'],['national','国家公務員'],['local','地方公務員'],['sdf','自衛官']])]},
    {id:'retire',title:'退職するのは、いつごろですか？',help:'予定の年と月を入れてください。例：2026年9月です。2026年以降が対象です。月末に辞めて、翌月1日から保険を切り替えるものとして計算します。',fields:[{...n('retireYear','退職する年を入れてください','年',false,2100),min:2026}, {...n('retireMonth','退職する月を入れてください','月',false,12),min:1}]},
    {id:'retirementPay',title:'退職金（退職手当）は受け取りますか？',help:'会社から一度に受け取るお金です。iDeCo や企業年金を一時金で受け取る場合は、ここに入れずに窓口で確認してください。',fields:[c('retirementPay','退職金を受け取る予定を選んでください',[['yes','受け取る'],['no','受け取らない'],['unknown','まだ分からない']])]},
    {id:'retirementGross',when:a=>a.retirementPay==='yes',title:'退職金の額は、いくらの予定ですか？',help:'税金が引かれる前の金額です。会社の退職金の規程や、人事から届く見込額の書類で分かります。例：15000000',fields:[n('retirementGross','退職金の額を入れてください')]},
    {id:'service',when:a=>a.retirementPay==='yes',title:'その会社に勤めた期間はどれくらいですか？',help:'入社日から退職日までの期間です。1年に満たない月は、1年に切り上げて計算します。例：29年3か月 → 30年',fields:[n('serviceYears','勤めた年数を入れてください','年',false,100),n('serviceMonths','年数に満たない月数を入れてください','か月',false,11)]},
    {id:'retirementConditions',when:a=>a.retirementPay==='yes',title:'あてはまるものがあれば選んでください',help:'ほとんどの人は、どちらも選ばなくて大丈夫です。',fields:[{key:'officerShort',label:'役員として勤めた期間が5年以下',type:'checkbox',optional:true},{key:'disability',label:'障害者になったことが、退職の直接の理由',type:'checkbox',optional:true}]},
    {id:'declaration',when:a=>a.retirementPay==='yes',title:'「退職所得の受給に関する申告書」を会社に出しますか？',help:'退職するときに会社から渡される書類です。出すと、会社が正しい税金を差し引いてくれるので、確定申告はいりません。出さないと、まず20.42%が引かれ、あとで確定申告をして取り戻すことになります。',fields:[c('declaration','申告書を出す予定を選んでください',[['yes','出す（ほとんどの人はこちら）'],['no','出さない'],['unknown','分からない']])]},
    {id:'age',title:'退職するとき、何歳ですか？',help:'例：退職するとき55歳なら「55」と入れます。40〜64歳は介護保険料が、20歳から60歳になるまでは国民年金がかかるので、年齢で金額が変わります。生年月日は聞かず、退職から12か月ごとに1歳加えて計算します。',fields:[n('age','退職するときの年齢を入れてください','歳',false,100)]},
    {id:'address',title:'どこにお住まいですか？',help:'都道府県は、協会けんぽの保険料の計算に使います。23区以外の方は、市区町村のホームページで「国民健康保険料 計算方法」と検索すると数字が載っています。例：所得割率が7.51%なら「7.51」と入れます。最初は東京23区の数字が入っています。お住まいの市区町村の数字に置き換えてください。',fields:[sel('pref','お住まいの都道府県を選んでください',Object.keys(R.kyokaiKenpo['2026'].prefRates).map(x=>[x,x])),c('area','お住まいはどちらですか？',[['tokyo23','東京23区に住んでいる'],['other','23区以外に住んでいる（市区町村のホームページの数字を入れます）']]),sel('wardName','お住まいの区を選んでください',wards.map(x=>[x,x]),a=>a.area==='tokyo23'),...customFields]},
    {id:'priorIncome',title:'退職する前の年、1年間のお給料はいくらでしたか？',help:'源泉徴収票の「支払金額」の数字です。ボーナスも入った、税金などが引かれる前の金額です。退職直後の健康保険料や住民税の目安に使います。',fields:[n('priorIncome','前の年の、1年間のお給料を入れてください')]},
    {id:'income',title:'辞める年の、1月から退職日までのお給料は合計いくらですか？',help:'源泉徴収票の「支払金額」や給与明細の合計を見てください。ボーナスも入れた、税金などが引かれる前の金額です。退職金・失業手当・傷病手当金は入れません。',fields:[n('income','1月から退職日までのお給料を入れてください')]},
    {id:'salary',title:'辞めるころの、1か月のお給料（額面）はいくらですか？',help:'額面は、税金や保険料が引かれる前の金額です。例：手当込みで月30万円なら「300000」と入れます。ボーナスは入れません。標準報酬月額（保険料を決めるための月給の区分）が分かる方は、補足欄に入れるとそちらを使います。その場合、月給は空欄のままでOKです。',fields:[n('monthlyPay','1か月のお給料を入れてください','円',true),n('stdMonthly','保険料の計算に使う月給の区分（標準報酬月額）を入れてください','円',true)]},
    {id:'social',title:'お給料から引かれていた保険料（健康保険・年金・雇用保険）は分かりますか？',help:'辞める年の源泉徴収票の「社会保険料等の金額」や、給与明細の保険料の合計です。例：合計45万円なら「450000」と入れます。退職後に自分で払う分は入れません。分からないときは、お給料の15%で計算します。',fields:[c('socialMode','保険料の金額は分かりますか？',[['estimate','分からないので、おまかせで計算する'],['input','分かるので入力する']]),n('socialPaid','辞める年に、お給料から引かれた保険料を入れてください','円',false,1000000000,a=>a.socialMode==='input')]},
    {id:'reason',title:'辞める理由に近いものを選んでください',help:'会社の都合などで辞めると、国民健康保険料が安くなることがあります。例：会社の倒産や契約が更新されなかった場合です。65歳未満の方が対象です。離職票や雇用保険受給資格者証にある理由の番号と、安くなる期間を市区町村で確認してください。',fields:[c('reason','辞める理由を選んでください',[['jiko','自分の都合で辞める'],['involuntary','会社の都合（解雇・倒産・契約が更新されない など）や、病気・介護などやむを得ない理由'],['unknown','まだ分からない']])]},
    {id:'family',title:'いっしょに暮らす家族について教えてください',help:'配偶者は、結婚しているお相手のことです。例：お相手のお給料が年間100万円なら「1000000」と入れます。配偶者の収入はお給料だけで、前の年も同額として計算します。お子さんは、あなたの健康保険の扶養に入っている方だけ数えてください。お子さんの所得は0円として計算します。配偶者が自分の勤務先の健康保険に入っている場合は、その欄で「はい」を選んでください。',fields:[c('spouse','配偶者はいますか？',yn),n('spouseAge','あなたが退職するとき、お相手は何歳ですか？','歳',false,100,yes),n('spouseIncome','お相手の1年間のお給料はいくらですか？','円',false,1000000000,yes),c('spouseDependent','配偶者は、あなたの扶養に入っていますか？（あなたの健康保険で病院にかかり、年金は第3号になっていますか？）',yn,yes),c('spouseOwnHealth','配偶者は自分の勤務先の健康保険に入っていますか？',yn,yes),n('childrenPreschool','小学校に入る前のお子さんは何人ですか？','人',false,20),n('childrenSchool','小学生から18歳未満のお子さんは何人ですか？','人',false,20),n('childrenAdult','18歳以上で扶養に入っているお子さんは何人ですか？','人',false,20)]},
    {id:'deductions',title:'税金の「扶養」に入っている家族はいますか？',help:'分からなければ人数は空欄のままで大丈夫です。扶養控除は、家族を養っている方の税金を軽くするしくみです。例：20歳の学生のお子さん1人なら「19〜22歳」の欄に「1」と入れます。源泉徴収票や住民税の通知書で確認できます。健康保険の扶養とは別の判定です。16歳未満は扶養控除がありませんが、税金がかからないかを調べる人数には入れます。最後の欄が空欄なら、これまでの人数から自動で数えます。配偶者の控除には、ご本人とお相手の所得の条件もあります。',fields:[c('spouseDeduction','配偶者控除（お相手を養う方の税金を軽くするしくみ）の対象ですか？',ynu,a=>a.spouse==='yes'),n('depGeneral','16〜18歳・23〜69歳の扶養家族は何人ですか？','人',true,20),n('depSpecial','19〜22歳の扶養家族は何人ですか？','人',true,20),n('depElderly','70歳以上の扶養家族は何人ですか？','人',true,20),n('taxDependentCount','16歳未満も含めた扶養家族は何人ですか？（配偶者を除きます。空欄なら自動で数えます）','人',true,60)]},
    {id:'dependent',title:'家族の健康保険に入れてもらえそうですか？',help:'収入が少ない間は、家族の会社の健康保険に入れてもらえることがあります（保険料0円）。例：家族の会社に、今後のお給料や失業手当の見込みを伝えて確認します。「入れそうです」を選ぶと、認められた場合の0円も比べます。年金の扶養（第3号）とは別の判定です。',fields:[c('familyHealth','家族の会社の健康保険に入れそうですか？',[['yes','入れそうです'],['no','入れません'],['unknown','分からない']])]},
    {id:'kyosai',title:'辞めたあとも共済を続けると、月にいくらかかりますか？',when:civil,help:'共済の退職手続きの案内にある「任意継続掛金」を見てください。例：介護分・子ども支援分も合わせて月3万円なら「30000」と入れます。分からなければ空欄のままでOKです。結果には「共済に確認」と表示します。',fields:[n('kyosaiMonthly','共済を続ける場合の1か月分を入れてください','円',true)]},
    {id:'union',title:'今の健康保険組合を続ける場合の数字は分かりますか？',when:a=>a.employer==='kumiai',help:'組合の「任意継続」の案内を見てください。例：健康保険本体の率が10%なら「10」と入れます。子ども支援分0.23%と、40〜64歳の介護分1.62%を加えて計算します。合計の率しか分からない場合は組合に確認してください。分からなければ空欄のままでOKです。どちらかが空欄なら、同じ都道府県の協会けんぽの率と月給区分の上限32万円で目安を出します。',fields:[{...n('unionRate','健康保険本体の率を入れてください','%',true,100),decimal:true},n('unionCap','計算に使う月給の区分の上限を入れてください','円',true)]},
    {id:'priorTax',title:'辞める年の住民税は、1年分でいくらですか？',help:'退職する年の6月ごろに届く「住民税決定通知書」を見てください。給与から引かれている方は、勤務先から配られます。例：年税額が24万円なら「240000」と入れます。分からなければ空欄のままでOKです。前の年のお給料から目安を出します。',fields:[n('priorTax','住民税の1年分の金額を入れてください','円',true)]}
  ];
  const questionIcons={retirementPay:'💰',retirementGross:'💰',service:'📅',retirementConditions:'🧾',declaration:'📄','employer': '🏢', 'retire': '📅', 'age': '🎂', 'address': '🏠', 'priorIncome': '💴', 'income': '💴', 'salary': '📄', 'social': '🧾', 'reason': '🤝', 'family': '👨\u200d👩\u200d👧', 'deductions': '🧾', 'dependent': '🤝', 'kyosai': '🩺', 'union': '🏥', 'priorTax': '📄'};
  const normalizeNumber=raw=>String(raw).replace(/[,，\s]/g,'').replace(/[０-９]/g,ch=>String.fromCharCode(ch.charCodeAt(0)-0xfee0));
  const defaults=()=>{
    const a={retireYear:2026,pref:'東京',area:'tokyo23',wardName:'新宿区',socialMode:'estimate',childrenPreschool:0,childrenSchool:0,childrenAdult:0,depGeneral:0,depSpecial:0,depElderly:0};
    for(const [id,part] of Object.entries(R.kokuho['2026'].tokyo23.standard)) for(const [k,v] of Object.entries(part)) a[id+'_'+k]=v;
    return a;
  };
  // ゲームから来た人には、登録した内容を先に入れておく。
  let game=(window.Handoff&&window.Handoff.data)||null;
  function fromGame() {
    if(!game)return {};
    const g=game,a={};
    if(g.retireYear>=2026){a.retireYear=g.retireYear;a.retireMonth=g.retireMonth;}
    if(g.age!=null)a.age=g.age;
    if(g.pay!=null){a.monthlyPay=g.pay;a.priorIncome=g.pay*12;if(a.retireMonth)a.income=g.pay*a.retireMonth;}
    if(g.bonus>0){a.retirementPay='yes';a.retirementGross=g.bonus;if(g.years!=null){a.serviceYears=g.years;a.serviceMonths=0;}}
    return a;
  }
  const gameAnswers=fromGame();
  const gameNote=step=>{
    if(!game)return null;
    if(step.id==='employer')return '🎮 ゲームで登録した内容を引き継ぎました。分かる欄には、先に数字が入っています。';
    if(!fields(step).some(f=>f.key in gameAnswers))return null;
    if(step.id==='priorIncome')return '🎮 ゲームで登録した月給 × 12か月分を入れてあります。ボーナスがある方は足してください。';
    if(step.id==='income')return '🎮 ゲームで登録した月給 × 1月から退職月までの月数で入れてあります。ボーナスがある方は足してください。';
    return '🎮 ゲームで登録した内容を入れてあります。ちがうときは直してください。';
  };
  let answers={...defaults(),...gameAnswers}, stepId='employer';
  const shown=()=>steps.filter(s=>!s.when||s.when(answers));
  const fields=s=>s.fields.filter(f=>!f.when||f.when(answers));
  const el=(tag,text,cls)=>{ const e=document.createElement(tag); if(text!=null)e.textContent=text;if(cls)e.className=cls;return e; };
  const button=(text,fn,cls='secondary')=>{const b=el('button',text,cls);b.type='button';b.addEventListener('click',fn);return b;};
  const money=x=>x.toLocaleString('ja-JP')+'円';
  const example=f=>f.key==='retirementGross'?'15000000':f.key==='serviceYears'?'29':f.key==='serviceMonths'?'3':f.key==='retireYear'?'2026':f.unit==='月'?'9':f.unit==='歳'?'55':f.unit==='人'?'1':f.unit==='%'?'7.51':['monthlyPay','stdMonthly','unionCap'].includes(f.key)?'300000':f.key==='kyosaiMonthly'?'30000':f.unit==='円'?'3000000':'1';
  const focusTitle=()=>{const title=root.querySelector('h2');if(title){title.tabIndex=-1;title.focus();}};
  function readDraft(form,step) {
    const data=new FormData(form);
    for(const f of fields(step)) {const raw=normalizeNumber(data.get(f.key)||'');answers[f.key]=f.type==='checkbox'?data.has(f.key):f.type==='number'?(raw===''?null:Number(raw)):raw||null;}
  }
  function collect(form,step) {
    const data=new FormData(form), error=form.querySelector('[role=alert]');
    const fail=(f,message)=>{error.textContent=message;const input=form.elements.namedItem(f.key);const extra=input?.closest?.('details');if(extra)extra.open=true;if(typeof input?.focus==='function')input.focus();else input?.[0]?.focus();return false;};
    for(const f of fields(step)) {
      const raw=normalizeNumber(data.get(f.key)||'');
      if(f.key==='retirementGross'&&(!/^\d+$/.test(raw)||!Number.isSafeInteger(Number(raw))))return fail(f,'退職金の額を数字で入れてください（例：15000000）');
      if(!raw&&!f.optional) return fail(f,f.type==='number'?'まだ数字が入っていないようです。下の欄に入れてください（例：'+example(f)+'）。':'近いものを1つ選んでください。');
      if(f.type==='number'&&raw) {
        const value=Number(raw);
        if(!/^\d+(\.\d+)?$/.test(raw)||!Number.isFinite(value)||value<(f.min||0)||value>f.max||(!f.decimal&&!Number.isInteger(value))) return fail(f,'数字をもう一度確認してみてください（例：'+example(f)+'）。'+(f.min||0)+'〜'+f.max.toLocaleString('ja-JP')+'の範囲で、'+(f.decimal?'小数も使えます。':'小数を使わずに入れてください。'));
        const monthly=['monthlyPay','stdMonthly','kyosaiMonthly','unionCap'].includes(f.key);
        const limit=monthly?R.estimates.largeMonthly:R.estimates.largeAnnual;
        if(f.unit==='円'&&value>limit) {
          const marker=f.key+':'+value;
          if(!form.largeValues)form.largeValues=new Set();
          if(!form.largeValues.has(marker)) {form.largeValues.add(marker);return fail(f,'入力された金額は '+money(value)+' です。'+(monthly?'年収ではありませんか？ 1か月分の額を確認してください。':'桁や単位を確認してください。')+'正しい場合は、もう一度「次へ」を押してください。');}
        }
      }
    }
    readDraft(form,step);
    if(step.id==='salary'&&answers.monthlyPay==null&&answers.stdMonthly==null) {error.textContent='1か月のお給料を数字で入れてください（例：300000）。補足欄の標準報酬月額が分かれば、そちらだけでも大丈夫です。';return false;}
    if(step.id==='family'&&yes(answers)&&answers.spouseDependent==='yes'&&answers.spouseOwnHealth==='yes') {error.textContent='お相手の健康保険をもう一度確認してみてください。「あなたの扶養」と「自分の勤務先の健康保険」は、どちらか一方が「はい」になります。';return false;}
    return true;
  }
  function field(f,form,step) {
    const box=el('fieldset',null,'field');box.append(el('legend',f.label));
    const value=answers[f.key];
    const hint={rate:'収入に応じてかかる部分の割合です。',perCapita:'1人ごとにかかる金額です。子ども支援分は18歳以上1人あたりです。',perHousehold:'1世帯ごとにかかる金額です。ない場合は0を入れてください。',cap:'1年間に払う金額の上限です。'}[f.key.split('_')[1]];
    if(hint)box.append(el('p',hint,'hint'));
    const changed=()=>{readDraft(form,step);renderStep(false);const input=root.querySelector('[name="'+f.key+'"]');input?.focus();};
    if(f.type==='checkbox') {box.firstChild.remove();const label=el('label',null,'choice'),input=el('input');input.type='checkbox';input.name=f.key;input.checked=!!value;label.append(input,el('span',f.label));box.append(label);}
    else if(f.type==='choice') for(const [v,label] of f.options) {const l=el('label',null,'choice'),input=el('input');input.type='radio';input.name=f.key;input.value=v;input.checked=value===v;input.addEventListener('change',changed);l.append(input,el('span',label));box.append(l);}
    else if(f.type==='select') {const input=el('select');input.name=f.key;input.setAttribute('aria-label',f.label);const blank=el('option','選んでください');blank.value='';input.append(blank);for(const [v,label] of f.options) {const o=el('option',label);o.value=v;o.selected=value===v;input.append(o);} input.addEventListener('change',changed);box.append(input);}
    else {const input=el('input');input.type='text';input.name=f.key;input.inputMode=f.decimal?'decimal':'numeric';input.autocomplete='off';input.placeholder='例：'+example(f);input.maxLength=20;input.value=value==null?'':value;input.setAttribute('aria-label',f.label);const row=el('div',null,'input-row');row.append(input,el('span',f.unit));box.append(row);if(f.optional)box.append(el('p','分からなければ空欄のままでOKです。','hint'));}
    return box;
  }
  function renderStep(moveFocus) {
    const list=shown(),index=Math.max(0,list.findIndex(s=>s.id===stepId)),step=list[index];stepId=step.id;
    root.replaceChildren();const progress=el('div',null,'progress-area');progress.append(el('p','質問 '+(index+1)+' / '+list.length+(index>=list.length-3?'　あと少し！':'')+'（回答に応じて質問数が変わります）','hint'));const bar=el('progress');bar.max=list.length;bar.value=index+1;bar.setAttribute('aria-label','質問の進み具合');progress.append(bar);root.append(progress);
    const form=el('form',null,'panel');form.autocomplete='off';
    const back=button('← 戻る',()=>{readDraft(form,step);stepId=list[index-1].id;renderStep(true);},'back');back.disabled=index===0;const title=el('h2'),icon=el('span',questionIcons[step.id],'question-icon');icon.setAttribute('aria-hidden','true');title.append(icon,document.createTextNode(step.title));form.append(back,title);const note=gameNote(step);if(note)form.append(el('p',note,'notice'));
    fields(step).forEach(f=>{if(f.key==='stdMonthly'){const extra=el('details');extra.append(el('summary','分かる人だけ：標準報酬月額'),field(f,form,step));form.append(extra);}else form.append(field(f,form,step));});
    const help=el('details');help.append(el('summary','これは何？ どこを見れば分かる？'),el('p',step.help+(step.id==='priorIncome'?' 例：'+answers.retireYear+'年'+(answers.retireMonth||3)+'月に辞めるなら、'+(answers.retireYear-1)+'年1〜12月の分です。':step.id==='income'?' 例：'+answers.retireYear+'年'+(answers.retireMonth||9)+'月に辞めるなら、その年の1〜'+(answers.retireMonth||9)+'月の合計です。':'')));form.append(help);
    const error=el('p','','error');error.setAttribute('role','alert');form.append(error);
    const next=el('button',index===list.length-1?'結果を見る →':'次へ →','primary');next.type='submit';form.append(next);
    form.addEventListener('submit',e=>{e.preventDefault();const oldMonth=answers.retireMonth;if(!collect(form,step))return;
      // 退職月を直したら、月給から出したお給料の合計も合わせる（自分で書きかえた後は触らない）。
      if(step.id==='retire'&&'income' in gameAnswers&&answers.income===game.pay*oldMonth)answers.income=game.pay*answers.retireMonth;
      const current=shown(),i=current.findIndex(s=>s.id===stepId);if(i<current.length-1){stepId=current[i+1].id;renderStep(true);}else {try{renderResults();}catch(err){error.textContent=err.message;}}});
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
  const chartParts=[['residentTax','住民税','tax'],['healthInsurance','健康保険','health'],['nationalPension','国民年金','pension']];
  function fold(label,...contents) {const d=el('details');d.append(el('summary',label),...contents);return d;}
  function stackedBar(values,maximum,label,vertical=false) {
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox',vertical?'0 0 28 600':'0 0 600 28');svg.setAttribute('preserveAspectRatio','none');svg.setAttribute('role','img');svg.setAttribute('aria-label',label);svg.classList.add('stacked-bar');if(vertical)svg.classList.add('vertical-bar');
    let offset=0;
    for(const [key,,color] of chartParts) {
      const width=maximum>0?values[key]/maximum*600:0;
      const rect=document.createElementNS(svg.namespaceURI,'rect');
      for(const [k,v] of Object.entries({x:vertical?0:offset,y:vertical?Math.max(0,600-offset-width):0,width:vertical?28:width,height:vertical?width:28,class:'fill-'+color}))rect.setAttribute(k,v);
      svg.append(rect);offset+=width;
    }
    return svg;
  }
  function legend(values,total,percent=false) {
    const list=el('ul',null,'chart-legend');
    for(const [key,name,color] of chartParts)list.append(el('li',name+' '+money(values[key])+(percent?'（'+(total?values[key]/total*100:0).toFixed(1)+'%）':''),'tone-'+color));
    return list;
  }
  function summaryChart(result) {
    const values={residentTax:result.tax.total,healthInsurance:result.selectedHealth.total,nationalPension:result.pension.total};
    const box=el('div',null,'summary-chart');box.append(stackedBar(values,result.headline.total,'翌年の合計の内訳。金額と割合はすぐ下にあります。'),legend(values,result.headline.total,true));return box;
  }
  function monthlyChart(result) {
    const chart=el('div',null,'monthly-chart'),max=Math.max(...result.schedule.map(m=>m.total));
    for(const m of result.schedule) {
      const row=el('div',null,'monthly-row');const label=m.month+'月：'+chartParts.map(([key,name])=>name+' '+money(m[key])).join('、')+'。合計 '+money(m.total);row.append(el('strong',m.month+'月'),el('span',money(m.total),'monthly-total'),stackedBar(m,max,label),stackedBar(m,max,label,true));chart.append(row);
    }
    return chart;
  }
  function healthChart(result) {
    const chart=el('div',null,'health-chart');chart.append(el('h3','健康保険の比べっこ'),el('p','翌年1〜12月の合計を比べます。参考の軽減額を除き、計算できる候補の中でいちばん安いものを合計に使っています。','hint'));
    const max=Math.max(1,...result.healthOptions.map(o=>o.total||0));
    const cheapest=result.selectedHealth.total;
    for(const o of result.healthOptions) {
      const row=el('div',null,'comparison-row'+(!o.eligible?' reference-option':''));row.append(el('strong',o.title));
      if(o.eligible&&o.total===cheapest)row.append(el('span','いちばん安い ✓','badge likely'));
      if(!o.eligible)row.append(el('span','条件が認められた場合の参考額','badge check'));
      if(o.total==null)row.append(el('p','共済に確認','notice'));
      else {row.append(el('p',money(o.total)+' ／ 月平均 '+money(o.monthlyAverage)),stackedBar({residentTax:0,healthInsurance:o.total,nationalPension:0},max,o.title+'：'+money(o.total)));}
      chart.append(row);
    }
    if(!result.healthOptions.some(o=>o.id==='dependent'))chart.append(el('div','家族の扶養：'+(answers.familyHealth==='unknown'?'入れるかどうか、ご家族の勤務先に確認しましょう。認められれば保険料は0円です。':'今回は入れないという回答のため、比較の候補に含めていません。'),'notice'));
    return chart;
  }
  function paymentCalendar(result) {
    const section=el('section',null,'panel payment-calendar');section.append(el('h2','いつ払う？ カレンダー'),el('p',result.year+'年の目安です。住民税のしるしは納付する月を表します。','hint'));
    if(result.retirementPay) {
      section.append(el('p','退職金の税金は、退職金を受け取るとき（多くは退職後1〜2か月以内）に差し引かれて終わるので、このカレンダーには入れていません。','calendar-band tone-other'));
      if(result.retirementPay.declaration==='no')section.append(el('p','退職金を受け取った翌年の1月から、確定申告で払いすぎ分を取り戻せます。','hint'));
    }
    const months=el('div',null,'calendar-months');
    for(const m of result.schedule) {
      const cell=el('div',null,'calendar-month'+([1,6,8,10].includes(m.month)?' tax-month':''));cell.append(el('strong',m.month+'月'));
      if([1,6,8,10].includes(m.month))cell.append(el('span',m.month===1?'前年分の残り':'住民税'),el('span',money(m.residentTax)));
      else cell.append(el('span','—'));months.append(cell);
    }
    section.append(months,el('p','健康保険：毎月の分を計算しています。国保の実際の納付月・回数は市区町村の通知書で確認してください。','calendar-band tone-health'),el('p','国民年金：20〜59歳の対象月は毎月。通常は翌月末までに払います。対象外の月は0円です。','calendar-band tone-pension'),el('p','1月の残りは、1〜5月退職なら0円です。翌年度の住民税の4回目は、さらに翌年の1月に払うため、この合計には含めていません。','hint'));return section;
  }
  function taxTiming(year) {
    const box=el('div',null,'tax-timing');box.append(el('h3','住民税は、前の年の収入で決まります'));
    for(const y of [year-1,year]) {
      const row=el('div',null,'timing-row');row.append(el('span',y+'年の収入'+(y===year?'（辞める年）':''),'timing-node'),el('span','→','timing-arrow'),el('span',(y+1)+'年6月からの住民税','timing-node'));box.append(row);
    }
    return box;
  }
  function retirementCard(result) {
    const p=result.retirementPay,no=p.declaration==='no';
    const received=p.gross-(no?p.withheldIfNoDeclaration:p.incomeTax)-p.residentTax.total;
    const section=el('section',null,'panel result-card tone-other retirement-card');section.id='result-retirement-pay';
    section.append(el('h2','💰 退職金にかかる税金'));
    const flow=el('div',null,'retirement-flow');
    flow.append(el('p','退職金 '+money(p.gross),'amount'));
    const parts=[[no?'手取り（精算後）':'手取り',p.net,'other'],['所得税',p.incomeTax,'pension'],['住民税',p.residentTax.total,'tax']];
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 600 32');svg.classList.add('stacked-bar');svg.setAttribute('role','img');svg.setAttribute('aria-label','退職金の内訳（精算後）：'+parts.map(([name,value])=>name+' '+money(value)).join('、'));
    let offset=0;const labels=el('ul',null,'chart-legend');
    for(const [name,value,color] of parts) {
      const width=p.gross?value/p.gross*600:0,rect=document.createElementNS(svg.namespaceURI,'rect');
      for(const [key,v] of Object.entries({x:offset,y:0,width,height:32,class:'fill-'+color}))rect.setAttribute(key,v);
      svg.append(rect);offset+=width;labels.append(el('li',name+' '+money(value)+'（'+(p.gross?value/p.gross*100:0).toFixed(1)+'%）','tone-'+color));
    }
    flow.append(svg,labels,el('p','→ 手取り '+money(p.net)+(no?'（精算後）':''),'retirement-net'));section.append(flow);
    if(no)section.append(el('p','受取日の振込額は '+money(received)+' です。上の図は、確定申告で精算したあとの目安です。','notice'));
    const timing=el('div',null,'retirement-timing');timing.append(el('h3','いつ引かれる？'));
    const timeline=el('ol',null,'retirement-timeline');
    const first=el('li');first.append(el('strong',answers.retireYear+'年'+answers.retireMonth+'月 退職'));timeline.append(first);
    const second=el('li');second.append(el('strong','退職金を受け取る日'),el('p','多くは退職後1〜2か月以内です。会社の規程で決まります。'));
    if(no)second.append(el('p','所得税として20.42%（'+money(p.withheldIfNoDeclaration)+'）が引かれます。住民税 '+money(p.residentTax.total)+' も差し引かれ、残りの '+money(received)+' が振り込まれます。'));
    else {const line=el('p');line.append(document.createTextNode('会社が所得税 '+money(p.incomeTax)+' と住民税 '+money(p.residentTax.total)+' を'),el('strong','先に差し引いて'),document.createTextNode('、残りの '+money(p.net)+' が振り込まれます。'));second.append(line);}
    timeline.append(second);const third=el('li');
    third.append(el('strong',no?'受け取った翌年の1月以降に確定申告します':'手続きはここで終わります。'),el('p',no?'確定申告をすると、払いすぎた約 '+money(p.refundEstimate)+' が戻ってきます（目安）。':'確定申告はいりません。会社が翌月10日までに税金を納めます。'));timeline.append(third);timing.append(timeline);
    if(!no)timing.append(el('p','あとから請求書が届くことはありません。退職金の税金は、受け取るときに引かれて終わる「その場で精算」のしくみです。','retirement-note'));
    if(no)timing.append(el('p','申告書を出さない場合は、払いすぎた分を取り戻すために確定申告をしてください。','hint'));
    section.append(timing,el('p','退職金は、翌年の住民税や国民健康保険料の計算には入りません（ほかの所得と分けて計算するため）。','retirement-reassurance'));
    const ask='〔聞く先：会社の人事・総務〕退職金はいつ、いくら振り込まれますか。「退職所得の受給に関する申告書」はいつまでに、どこへ出せばよいですか。差し引かれた税金は、どの書類（退職所得の源泉徴収票・特別徴収票）で確認できますか。';
    const quote=el('blockquote',ask),feedback=el('p','','hint');feedback.setAttribute('role','status');section.append(el('h3','窓口で聞く一文'),quote,button('質問文をコピー',()=>copyText(ask,feedback,quote),'secondary copy-button'),feedback);
    const method={standard:'控除後の金額を1/2にします。',shortTerm:'控除後300万円までは1/2、超えた分はそのまま計算します。',officerShort:'1/2にせず計算します。'}[p.method];
    const rows=[['勤続年数（切り上げ後）',p.serviceYearsRounded+'年'],['退職所得控除',money(p.deduction)],['退職所得',money(p.retirementIncome)+'（'+method+'）'],['課税退職所得',money(p.taxableIncome)],['所得税（復興特別所得税を含む）',money(p.incomeTax)],['住民税（市区町村分）',money(p.residentTax.city)],['住民税（都道府県分）',money(p.residentTax.pref)],['税金の合計（精算後）',money(p.totalTax)],['手取り（精算後）',money(p.net)]];
    if(no)rows.push(['受取日に差し引かれる額',money(p.withheldIfNoDeclaration+p.residentTax.total)],['受取日の振込額',money(received)],['確定申告で戻る目安',money(p.refundEstimate)]);
    section.append(fold('計算のくわしい中身',table(['項目','目安'],rows,'退職金の税金と手取り','retirement-details')));
    listBlock(section,'知っておくと安心です',[
      ...p.notes,
      '同じ年に別の会社からも退職金を受け取る、または前の年までの数年以内に iDeCo や企業年金の一時金を受け取った（受け取る予定）場合は、控除の調整があるので税務署か会社に確認してください。',
      '退職金を年金の形で分けて受け取る場合は、この計算とは別の扱いです。',
      '役員の勤続5年以下、障害による退職は、くわしい条件があります。',
      '金額は目安です。正確な額は「退職所得の源泉徴収票」で確認できます。'
    ]);return section;
  }
  function renderResults() {
    const result=E.evaluate(completeAnswers());root.replaceChildren();
    const hero=el('section',null,'panel');hero.append(el('p','退職の翌年 '+result.year+'年1〜12月','eyebrow'),el('h2','退職の翌年（'+result.year+'年）に払うお金の目安'),el('p','合計 '+money(result.headline.total),'headline-total'),el('p','月平均 '+money(result.headline.monthlyAverage)),el('p','健康保険は「'+result.headline.healthLabel+'」で計算しました。金額が分かる候補の中から、いちばん安いものを選んでいます。','notice'),el('p','家族の保険に入れるか、保険料が安くなるか、実際の割合はいくらかは、窓口で確認してください。65歳以上の介護保険料など、金額を出していないものは合計に含めていません。','hint'));hero.append(summaryChart(result));if(result.retirementPay) {const p=result.retirementPay;hero.append(el('p','💰 退職金の税金 '+money(p.totalTax)+'（退職金を受け取るときに差し引かれます。翌年の合計とは別です）','retirement-note'));if(p.declaration==='no')hero.append(el('p','上の税額は精算後の目安です。受取日に差し引かれる額は '+money(p.withheldIfNoDeclaration+p.residentTax.total)+' です。','hint'));}root.append(hero);
    for(const card of result.cards) {
      const section=el('section',null,'panel result-card tone-'+card.id);section.id='result-'+card.id;
      const cardTitle=el('h2'),cardIcon=el('span',{tax:'¥',health:'＋',pension:'○',other:'…'}[card.id],'item-icon');cardIcon.setAttribute('aria-hidden','true');cardTitle.append(cardIcon,document.createTextNode(card.title));
      section.append(el('span',card.status==='check'?'？ 窓口で確認しましょう':'✓ 目安を計算しました','badge '+card.status),cardTitle);
      const amount=el('div',null,'amount');amount.append(el('p',card.amount==null?'金額は計算せず、窓口で確認します。':result.year+'年1〜12月の目安'),el('strong',card.amount==null?'説明のみ':money(card.amount)));section.append(amount);
      section.append(el('h3','いつ払う？'),el('p',card.period));
      section.append(el('h3','窓口で聞く一文'));const quote=el('blockquote',card.askLine),feedback=el('p','','hint');feedback.setAttribute('role','status');section.append(quote,button('質問文をコピー',()=>copyText(card.askLine,feedback,quote),'secondary copy-button'),feedback);
      if(card.id==='health')section.append(healthChart(result),fold('表で見る',table(['選択肢','翌年合計','月平均'],result.healthOptions.map(o=>[o.title+(o.id===result.headline.healthOption?'（合計に採用）':''),o.total==null?'共済に確認':money(o.total),o.monthlyAverage==null?'—':money(o.monthlyAverage)]),'健康保険の比較','comparison')));
      if(card.id==='tax')section.append(taxTiming(result.year-1));
      listBlock(section,'知っておくと安心です',card.notes);
      const calculation=fold('計算のくわしい中身');listBlock(calculation,'金額の出し方',card.breakdown);section.append(calculation);
      const sources=el('details',null,'sources');sources.append(el('summary','出典・適用日'));const ul=el('ul');for(const s of card.sources) {const li=el('li'),link=el('a',s.title);link.href=s.url;link.target='_blank';link.rel='noopener noreferrer';li.append(link,el('p','確認日：'+s.checkedAt+' ／ '+s.applies,'hint'));ul.append(li);}sources.append(ul,el('p','リンクを開くと外部の公式サイトへ移動します。回答内容は送信しません。','hint'));section.append(sources);
      if(card.id==='other'){const a=el('a','退職金 手取りシミュレーター');a.href=R.sisterSimulator;a.target='_blank';a.rel='noopener noreferrer';section.append(a);}
      root.append(section);
    }
    const schedule=el('section',null,'panel');schedule.append(el('h2','月ごとのお金の目安'),el('p','住民税は払う月に、健康保険・年金は加入する月に分けています。国保の実際の支払月や、年金の翌月末払いとは異なります。色ごとの金額は「表で見る」で確認できます。','hint'));
    const rows=result.schedule.map(m=>[m.month+'月',m.residentTax.toLocaleString('ja-JP'),m.healthInsurance.toLocaleString('ja-JP'),m.nationalPension.toLocaleString('ja-JP'),m.total.toLocaleString('ja-JP')]);rows.push(['合計',result.tax.total.toLocaleString('ja-JP'),result.selectedHealth.total.toLocaleString('ja-JP'),result.pension.total.toLocaleString('ja-JP'),result.headline.total.toLocaleString('ja-JP')]);schedule.append(monthlyChart(result),fold('表で見る',table(['月','住民税','健康保険','国民年金','合計'],rows,result.year+'年の月別目安（円）','schedule')));hero.after(...(result.retirementPay?[retirementCard(result)]:[]),schedule,paymentCalendar(result));
    const assumptions=el('section',null,'panel');assumptions.append(el('h2','試算の前提と確認事項'));listBlock(assumptions,'計算上の注意',result.notes);listBlock(assumptions,'窓口で確認すること',result.checkPoints);root.append(assumptions);
    const summary=el('details',null,'panel input-summary');summary.append(el('summary','入力内容のまとめ（タップで開く）'));const dl=el('dl',null,'summary-list');shown().forEach(s=>fields(s).forEach(f=>{const value=answers[f.key];
const label=f.type==='checkbox'?(value?'あてはまります':'あてはまりません'):value==null?'未入力（推定または要確認）':f.options?(f.options.find(o=>o[0]===value)||[])[1]:value.toLocaleString('ja-JP')+(f.unit||'');dl.append(el('dt',f.label),el('dd',label));}));summary.append(dl,el('p','制度データ確認日：'+R.dataCheckedAt+'（このアプリに収録している制度の情報です）','hint'));root.append(summary);
    root.append(el('p','これは目安であり、納付額を確定するものではありません。制度改正や自治体・加入先によって変わります。通知書と各窓口で最終額をご確認ください。','notice'));
    const actions=el('div',null,'actions');actions.append(button('回答を修正',()=>{stepId='employer';renderStep(true);},'primary'),button('印刷する',()=>window.print()),button('最初からやり直す',()=>{answers=defaults();game=null;stepId='employer';renderStep(true);}));root.append(actions);focusTitle();
  }
  let printDetails=[];
  window.addEventListener('beforeprint',()=>{printDetails=Array.from(root.querySelectorAll('details')).filter(d=>!d.open);printDetails.forEach(d=>{d.open=true;});});
  window.addEventListener('afterprint',()=>{printDetails.forEach(d=>{d.open=false;});printDetails=[];});
  window.Gate.open(root,()=>renderStep(false));
})();
