'use strict';
const $=id=>document.getElementById(id);
function el(tag,text,cls,fn){
 const x=document.createElement(tag); x.textContent=text;if(cls)x.className=cls;if(fn)x.onclick=fn;return x
}
const say=t=>$('message').textContent=t;
async function api(path,data={}){
 const r=await fetch('/'+path,{method:'POST',headers:{'X-Local':document.querySelector('meta[name=local]').content,'Content-Type':'application/json'},body:JSON.stringify(data)});
 if(!r.ok)throw Error('服務已停止，請重新啟動。');
 const v=await r.json();if(v.error)throw Error(v.error);return v
}
const modes={Python:'python',JavaScript:'javascript',TypeScript:'text/typescript','C# / Unity':'text/x-csharp','C++':'text/x-c++src',C:'text/x-csrc',Java:'text/x-java',PHP:'application/x-httpd-php',Go:'go',Rust:'rust',HTML:'htmlmixed',CSS:'css',SQL:'sql',JSON:'application/json',其他:'text/plain'};
const extensions=['py','js mjs cjs','ts','cs','cpp cc hpp cxx','c h','java','php','go','rs','html htm','css','sql','json','txt'];
const langs=Object.keys(modes);
const detect=name=>langs[extensions.findIndex(x=>x.split(' ').includes(name.split('.').pop().toLowerCase()))];
langs.forEach(l=>$('lang').add(new Option(l,l)));
let light=false,active,docs=[],tab='issues',job=null,skipped=[],seq=0;
const cm=CodeMirror($('editor'),{lineNumbers:true,matchBrackets:true,indentUnit:4,tabSize:4,theme:'material-darker',extraKeys:{'Ctrl-Enter':()=>run(false),Tab:e=>e.somethingSelected()?e.indentSelection('add'):e.replaceSelection('    ')}});
new ResizeObserver(()=>cm.refresh()).observe($('editor'));
$('theme').onclick=()=>{light=!light;document.body.classList.toggle('light',light);cm.setOption('theme',light?'default':'material-darker');$('theme').textContent=light?'☾ 深色':'☼ 淺色'};
async function models(){
 const m=$('model'),prev=m.value;m.length=0;
 try{for(const name of (await api('models')).models)m.add(new Option(name,name));if([...m.options].some(x=>x.value===prev))m.value=prev}
 catch(e){say(e.message)}
 $('status').textContent=m.length?'● 本機已連線':'○ 僅即時檢查';
 if(!m.length)m.add(new Option('未偵測到模型',''))
}
$('refresh').onclick=models;models();
function add(name,text,lang,bom=false,crlf=false){
 const doc=new CodeMirror.Doc(text,modes[lang]);
 const d={name,doc,lang,bom,crlf,rev:0,local:[],ai:[],history:[],state:'尚未分析',marks:[],lint:'等待檢查',ticket:0};
 doc.markClean();docs.push(d);doc.on('change',()=>changed(d));return d
}
function select(d){
 if(active!==d){active=d;cm.swapDoc(d.doc);$('question').value=''}
 $('lang').value=d.lang;refresh();position();drawChat();clearTimeout(d.timer);lint(d)
}
function changed(d){
 d.rev++;d.ai=[];d.local=[];d.state='內容已變更';d.lint='檢查中…';clearTimeout(d.timer);
 d.timer=setTimeout(()=>lint(d),400);
 if(d===active)refresh()
}
$('lang').onchange=()=>{active.lang=$('lang').value;cm.setOption('mode',modes[active.lang]);changed(active)};
function position(){const p=cm.getCursor();$('pos').textContent='行 '+(p.line+1)+'　欄 '+(p.ch+1)}
cm.on('cursorActivity',position);
$('undo').onclick=()=>cm.undo();
$('download').onclick=()=>{
 const d=active,a=el('a','');a.href=URL.createObjectURL(new Blob([d.bom?'\uFEFF':'',d.doc.getValue(d.crlf?'\r\n':'\n')],{type:'text/plain'}));
 a.download=d.name.split('/').pop();a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);say('已要求下載目前檔案的副本，原檔未變更。')
};
window.onbeforeunload=e=>{if(docs.some(d=>!d.doc.isClean())){e.preventDefault();e.returnValue=''}};
$('demo').onclick=()=>{say('試試看先套用冒號修正，再按「AI 檢查本檔」找出空清單的問題。');select(add('example'+(++seq)+'.py','def average(values)\n    return sum(values) / len(values)\n\nprint(average([]))','Python'));show('issues')};
$('open').onclick=()=>$('files').click();$('folder').onclick=()=>$('directory').click();
async function load(input){
 const project=input.id==='directory',files=Array.from(input.files);input.value='';if(!files.length||job)return;
 if(docs.some(d=>!d.doc.isClean())&&!confirm('載入後會取代工作區。尚未下載的修改會遺失，確定繼續？'))return;
 const next=[],skip=[];let size=0;
 for(const f of files){
  const name=f.webkitRelativePath||f.name,l=detect(name);
  if(project&&(!l||l==='其他'||/(^|\/)(\.[^/]+|node_modules|vendor|dist|build|obj|bin|venv|__pycache__|Library|Temp|Packages|target)\/|\.min\.js$|package-lock\.json$|\.env($|\.)/i.test(name))){skip.push(name);continue}
  if(f.size>500000||size+f.size>20000000||next.length>=500){skip.push(name);continue}
  try{
   const bytes=new Uint8Array(await f.arrayBuffer()),text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
   if(text.includes('\0'))throw Error();
   size+=f.size;next.push([name,text,l||'其他',bytes[0]===239&&bytes[1]===187&&bytes[2]===191,text.includes('\r\n')])
  }catch{skip.push(name)}
 }
 if(!next.length)return say('沒有可開啟的 UTF-8 原始碼。單檔上限 500 KB。');
 docs.forEach(d=>clearTimeout(d.timer));docs=[];skipped=skip;$('filter').value='';
 next.sort((a,b)=>a[0].localeCompare(b[0])).forEach(args=>add(...args));
 select(docs[0]);show(project?'summary':'issues');say('已載入 '+docs.length+' 個檔案，略過 '+skip.length+' 個。'+(project?'按「分析整個專案」開始。':''))
}
for(const id of ['directory','files'])$(id).onchange=()=>load($(id));
function basic(d,code){
 if(d.lang==='JavaScript'){
  try{acorn.parse(code,{ecmaVersion:'latest',sourceType:'module'})}
  catch(e){try{acorn.parse(code,{ecmaVersion:'latest',sourceType:'script'})}catch{return [{source:'Acorn',line:e.loc.line,problem:e.message,fix:'檢查第 '+(e.loc.column+1)+' 欄附近的符號、宣告或括號。'}]}}
  return []
 }
 if(['HTML','其他'].includes(d.lang))return [];
 let stack=[],bad=null,n=1;
 CodeMirror.runMode(code,modes[d.lang],(s,style)=>{
  if(s==='\n'){n++;return}
  if(bad||/string|comment|regexp/.test(style))return;
  for(const c of s){
   if('([{'.includes(c))stack.push([c,n]);
   const i=')]}'.indexOf(c);
   if(i>=0&&stack.pop()?.[0]!=='([{'[i]){bad=[c,n];break}
  }
 });
 const x=bad||stack.pop();return x?[{line:x[1],source:'括號',problem:'可能未配對的 '+x[0],fix:'請核對這一行及相鄰區塊的括號。'}]:[]
}
async function lint(d){
 const code=d.doc.getValue(),rev=d.rev,ticket=++d.ticket;
 try{
  const local=['Python','JSON'].includes(d.lang)?(await api('lint',{code,lang:d.lang})).issues:basic(d,code);
  if(rev!==d.rev||ticket!==d.ticket)return;
  d.local=local;
  const label=['Python','JSON','JavaScript'].includes(d.lang)?'語法':d.lang==='HTML'||d.lang==='其他'?'僅 AI':'括號';
  d.lint=label==='僅 AI'?label:'即時'+label+' · '+local.length+' 項';
  for(const x of local){
   const s=d.doc.getLine(x.line-1);
   if(d.lang==='Python'&&x.problem.includes("expected ':'")&&s&&!s.includes('#')){x.before=s;x.after=s.trimEnd()+':'}
  }
 }catch(e){d.lint='檢查失敗';say(e.message)}
 if(d===active)refresh();else if(tab==='summary')draw()
}
const all=d=>d.local.concat(d.ai).sort((a,b)=>a.line-b.line);
function list(){
 $('num').textContent=docs.length+' 檔';const frag=document.createDocumentFragment();
 for(const d of docs){
  if(!d.name.toLowerCase().includes($('filter').value.toLowerCase()))continue;
  const b=el('button','',d===active?'chosen':'',()=>{select(d);show('issues')});
  b.append(el('span',(d.doc.isClean()?'':'• ')+d.name));const count=all(d).length;if(count)b.append(el('em',count));frag.append(b)
 }
 $('list').replaceChildren(frag)
}
$('filter').oninput=list;
function refresh(){
 const d=active;$('filename').textContent=(d.doc.isClean()?'':'• ')+d.name.split('/').pop();$('filename').title=d.name;$('lint').textContent=d.lint;
 cm.operation(()=>{
  for(const line of d.marks){cm.removeLineClass(line,'background','errorLine');cm.removeLineClass(line,'gutter','errnum')}
  d.marks=[];
  for(const n of new Set(all(d).map(x=>x.line-1))){
   const h=cm.getLineHandle(n);if(!h)continue;
   cm.addLineClass(h,'background','errorLine');cm.addLineClass(h,'gutter','errnum');d.marks.push(h)
  }
 });
 list();draw()
}
function show(t){
 tab=t;for(const id of ['issues','summary','chat'])$(id).classList.toggle('chosen',id===t);
 $('results').hidden=t==='chat';$('conversation').hidden=t!=='chat';draw();if(t==='chat')drawChat()
}
for(const id of ['issues','summary','chat'])$(id).onclick=()=>show(id);
function jump(d,n){
 if(d!==active)select(d);show('issues');const p={line:n-1,ch:0};cm.setCursor(p);cm.scrollIntoView(p,90);cm.focus()
}
function apply(d,x,rev){
 const from={line:x.line-1,ch:0},last=x.line+x.before.split('\n').length-2;
 const to={line:last,ch:d.doc.getLine(last)?.length};
 if(active!==d||rev!==d.rev||d.doc.getRange(from,to)!==x.before)return say('內容已變動，請重新檢查。');
 cm.replaceRange(x.after,from,to,'applyFix');jump(d,x.line);say('已套用至編輯區。可按「復原」或下載副本，請再次檢查。')
}
function draw(){
 const d=active,box=$('results'),rows=all(d),rev=d.rev;
 $('issues').textContent='問題 '+rows.length;
 if(tab==='chat')return;box.replaceChildren();
 if(tab==='summary'){
  box.append(el('div',docs.length+' 個檔案 · '+docs.reduce((n,f)=>n+all(f).length,0)+' 個問題 · 略過 '+skipped.length+' 檔','hint'));
  for(const f of docs){
   const c=el('div','','card');c.append(el('button',f.name,'link',()=>{select(f);show('issues')}),el('small',f.state+' · '+f.lint));
   for(const x of all(f))c.append(el('button','第 '+x.line+' 行　'+x.problem,'link',()=>jump(f,x.line)));
   box.append(c)
  }
  if(skipped.length){const det=el('details','');det.append(el('summary','略過的檔案'),el('pre',skipped.join('\n')));box.append(det)}
  return
 }
 box.append(el('div',d.state+(rows.length?'':'\n'+(d.state==='尚未分析'?'按 Ctrl + Enter 檢查目前檔案。':'目前沒有列出的問題。')),'hint'));
 for(const x of rows){
  const c=el('div','','card');c.append(el('button','第 '+x.line+' 行　·　'+x.source,'link',()=>jump(d,x.line)),el('p',x.problem),el('div',x.fix));
  if(x.before&&x.after)c.append(el('small','− 修正前'),el('pre',x.before,'minus'),el('small','＋ 修正後'),el('pre',x.after,'plus'),el('button','套用修正','primary',()=>apply(d,x,rev)));
  else if(x.after)c.append(el('small','建議片段 · 原文未精確匹配，請手動核對'),el('pre',x.after));
  c.append(el('button','追問 AI','',()=>{cm.setCursor({line:x.line-1,ch:0});show('chat');$('question').value='第 '+x.line+' 行的「'+x.problem+'」為什麼會發生？請說明修法。';$('question').focus()}));box.append(c)
 }
}
function chunks(code){
 const out=[];let group=[],size=0,start=1;
 const push=()=>{if(group.length)out.push({start,code:group.join('\n')});group=[];size=0};
 const enc=new TextEncoder();
 code.split('\n').forEach((s,i)=>{
  const n=enc.encode(s).length+8;
  if(size+n>4200){push();start=i+1}
  if(n>4200){out.push({skip:true,start:i+1});start=i+2;return}
  group.push(s);size+=n
 });push();return out
}
function symbols(){
 return docs.map(d=>{
  const names=Array.from(d.doc.getValue().matchAll(/(?:^|\s)(?:def|function|class|interface|struct|fn|func|const|enum|type)\s+(\w+)/gm),x=>x[1]).slice(0,20);
  return {name:d.name,names}
 })
}
function related(d,text,index){
 return index.filter(f=>f.name!==d.name).map(f=>({name:f.name,refs:f.names.filter(n=>text.includes(n))})).filter(f=>f.refs.length).sort((a,b)=>b.refs.length-a.refs.length).map(f=>f.name+' '+f.refs.join(', ')).join('\n').slice(0,850)
}
function lock(on){
 for(const id of ['review','scan','demo','open','folder','model','refresh','send'])$(id).disabled=on;
 $('stop').hidden=!on
}
async function run(project){
 if(job||$('send').disabled)return;
 const model=$('model').value,targets=project?docs:[active],index=project?symbols():[];
 const j=job={stop:false};lock(true);show(project?'summary':'issues');
 let errors=0,finished=0,incomplete=0;
 try{
  for(const [i,d] of targets.entries()){
   if(j.stop)break;
   const rev=d.rev;d.ai=[];d.state='檢查中';await lint(d);
   const parts=chunks(d.doc.getValue());let missed=0;
   for(const [k,part] of parts.entries()){
    if(j.stop||d.rev!==rev||!model)break;
    if(part.skip){missed++;continue}
    if(!part.code.trim())continue;
    say('分析 '+(i+1)+' / '+targets.length+'　'+d.name+'　片段 '+(k+1)+' / '+parts.length);
    try{
     const r=await api('ask',{...part,model,name:d.name,lang:d.lang,symbols:related(d,part.code,index)});
     if(j.stop||d.rev!==rev)break;
     d.ai.push(...r.issues);missed+=r.ignored
    }catch(e){errors++;d.state=e.message;missed++;break}
   }
   if(d.rev!==rev){incomplete++}
   else if(j.stop)d.state='已停止 · 結果可能不完整';
   else{
    finished++;
    if(missed||d.lint==='檢查失敗'){incomplete++;d.state=(d.state==='檢查中'?'':d.state+' ')+'部分結果缺漏，請核對'}
    else d.state=model?'AI 分析完成':'未使用 AI';
   }
   if(d===active)refresh();else{list();draw()}
  }
  say((j.stop?'已停止':'已處理')+' '+finished+' / '+targets.length+' 檔。'+(model?'':'未偵測到模型，僅執行即時檢查。')+(incomplete?'有 '+incomplete+' 檔不完整或已變動。':'')+(errors?'請查看各檔錯誤訊息。':''))
 }finally{lock(false);job=null}
}
$('stop').onclick=()=>{if(job){job.stop=true;say('等待目前片段結束，剩餘片段將停止。')}};
$('review').onclick=()=>run(false);$('scan').onclick=()=>run(true);
function drawChat(){
 const box=$('thread');box.replaceChildren();
 if(!active.history.length)box.append(el('div','可追問檢查結果。優先使用反白程式碼，否則取游標所在片段。每個檔案的對話分開保留。','hint'));
 for(const m of active.history)box.append(el('small',m.role==='user'?'你':'本機 AI'),el('div',m.content,'bubble '+m.role));
 box.scrollTop=box.scrollHeight
}
$('clear').onclick=()=>{active.history=[];drawChat()};
document.querySelector('form').onsubmit=async e=>{
 e.preventDefault();const question=$('question').value.trim(),model=$('model').value,d=active;
 if(!question||job||$('send').disabled)return;
 if(!model)return say('請先啟動 Ollama，再重新偵測。');
 const n=cm.getCursor().line+1;
 const part=cm.somethingSelected()?{code:cm.getSelection(),start:cm.getCursor('from').line+1}:chunks(d.doc.getValue()).find(p=>!p.skip&&p.start<=n&&p.start+p.code.split('\n').length>n);
 if(!part||new TextEncoder().encode(part.code).length>4200)return say('請反白較短片段（最多 4200 UTF-8 位元組）。');
 const history=d.history.slice(-4),ref=d.history;
 $('review').disabled=$('scan').disabled=true;ref.push({role:'user',content:question});$('question').value='';drawChat();$('send').disabled=true;$('send').textContent='思考中…';
 try{
  const r=await api('ask',{...part,name:d.name,lang:d.lang,model,history,question,findings:all(d).map(x=>x.line+' '+x.problem+' '+x.fix).join('\n')});
  ref.push({role:'assistant',content:r.answer})
 }catch(err){ref.push({role:'assistant',content:err.message})}
 finally{$('review').disabled=$('scan').disabled=false;$('send').disabled=!!job;$('send').textContent='送出 ↑';if(active===d)drawChat()}
};
select(add('untitled.py','','Python'));
