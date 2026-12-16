/* ===== offidia-ext ===== */
const EXT={inited:false,rendering:false,changeTimer:0,qf:new Map(),outline:false,olEl:null,olTimer:0,find:{open:false,repOpen:false,q:'',r:'',case:false,matches:[],cur:-1,el:null,qEl:null,rEl:null,cntEl:null,caseBtn:null,repRow:null},splitBusy:false,split:{id:'',dir:'v',ratio:50,el:null,slot:null,rz:null,pane:null,bar:null,sc:null,cover:null,article:null,renderedId:''}}
const TAG_RE=/(^|\s)#([\p{L}\p{N}_-]{2,40})/gu
function extAfterRender(){if(!EXT.inited||EXT.rendering)return
  EXT.rendering=true
  try{extUpdateTodoBadge()
    extRenderOutline()
    extFindSync()
    extRenderQuickFilters()
    extApplyCondFormat(ui.page)
    extHighlightTags()
    extSyncSplit()}catch(err){console.error('offidia-ext render error',err)}finally{EXT.rendering=false}}
function extSetToggles(mode){const p=curPage()
  const tgs=p&&!p.db?p.blocks.filter(isToggle):[]
  if(!tgs.length)return
  let lastTop=null
  if(mode==='last'){for(let i=tgs.length-1;i>=0;i--)if(indentOf(tgs[i])===0){lastTop=tgs[i];break}
    if(!lastTop)lastTop=tgs[tgs.length-1]}
  const apply=()=>{for(const b of tgs){const on=mode==='expand'||(mode==='last'&&b===lastTop);if(on)b.open=true;else delete b.open}}
  if(S.mode==='edit'&&!pageLocked()){commit(apply)}else{apply();renderBlocks()}
  toast(mode==='expand'?tt("토글을 모두 펼쳤습니다"):mode==='last'?tt("마지막 토글만 열어 두었습니다"):tt("토글을 모두 접었습니다"),1400)}
function extCollectTodos(){const out=[],tplEd=tplEditIds()
  for(const p of S.doc.pages){if(p.tpl||tplEd.has(p.id))continue
    for(const b of p.blocks||[])if(b.type==='todo'&&!b.checked)out.push({p,b})}
  return out}
function extUpdateTodoBadge(){if(!ui.extTodoBadge)return
  const n=extCollectTodos().length
  ui.extTodoBadge.hidden=!n
  ui.extTodoBadge.textContent=n>99?'99+':n?String(n):''}
function extOpenTodos(anchor){let q=''
  openPop(anchor||ui.extTodoBtn,()=>{const all=extCollectTodos()
    const ql=q.trim().toLowerCase()
    const filtered=(ql?all.filter(({p,b})=>(htmlToText(b.html)+' '+p.title).toLowerCase().includes(ql)):all).slice(0,300)
    const inp=h('input',{type:'text',class:'pq ext-tq',value:q,placeholder:tt("할 일 걸러내기…"),'aria-label':tt("할 일 걸러내기…")})
    inp.addEventListener('input',()=>{q=inp.value;rebuildPop()})
    const list=h('div',{class:'ext-todo-list'})
    for(const{p,b}of filtered){const txt=htmlToText(b.html).replace(/\s+/g,' ').trim()
      const label=txt.length>80?txt.slice(0,80)+'…':txt||tt("(빈 값)")
      const ck=h('input',{type:'checkbox'})
      ck.addEventListener('click',(e)=>e.stopPropagation())
      ck.addEventListener('change',()=>{if(S.mode!=='edit'){ck.checked=false;toast(tt("편집 모드로 전환"));return}
        if(pageLocked(p)){ck.checked=false;toast(tt("잠긴 페이지입니다", null, "ext"));return}
        commit(()=>{b.checked=true;p.updated=nowIso()})
        rebuildPop()})
      list.append(h('div',{class:'ext-todo-row',onclick:()=>{closePop();go(p.id);jumpToBlock(b.id)}},ck,h('span',{class:'ext-td-txt'},label),h('span',{class:'ext-td-pg'},p.title||tt("제목 없음"))))}
    if(!filtered.length)list.append(h('div',{class:'faint pad'},all.length?tt("일치하는 할 일이 없습니다"):tt("남은 할 일이 없습니다")))
    return h('div',{class:'ext-todo-pop'},h('div',{class:'sec'},tt("전체 할 일")+` (${all.length})`),inp,list)},{focus:'.ext-tq'})}
function extOpenCapture(){if(S.mode!=='edit'){toast(tt("편집 모드로 전환"));return}
  const tplEd=tplEditIds(),dests=[]
  for(const p of S.doc.pages){if(p.tpl||tplEd.has(p.id))continue
    if(p.db)dests.push(['db:'+p.id,tt("DB에 새 행: {name}",{name:p.title||tt("데이터베이스")})])
    else dests.push(['p:'+p.id,p.title||tt("제목 없음")])}
  if(!dests.length)return
  const key='offidia:capture:'+S.doc.docId,cur=curPage()
  let target=lsGet(key,'')
  if(!dests.some(([v])=>v===target))target=cur&&!cur.db?'p:'+cur.id:dests[0][0]
  const sel=popSel(dests,target,(v)=>{target=v;lsSet(key,v)})
  const ta=h('textarea',{placeholder:tt("메모나 할 일을 적으세요(한 줄에 하나)…")})
  const ckTodo=h('input',{type:'checkbox'}),ckTime=h('input',{type:'checkbox'})
  const box=h('div',{class:'ext-cap'},h('div',{class:'row'},h('span',{class:'faint'},tt("넣을 곳")),sel),ta,h('div',{class:'row'},h('label',{class:'chk'},ckTodo,tt("할 일로")),h('label',{class:'chk'},ckTime,tt("앞에 시각 붙이기"))))
  let closeFn=null
  const save=()=>{const lines=ta.value.split(/\r?\n/).map((s)=>s.trim()).filter(Boolean)
    if(!lines.length)return false
    const d=new Date(),pfx=ckTime.checked?`[${pad2(d.getHours())}:${pad2(d.getMinutes())}] `:''
    const kind=target.slice(0,target.indexOf(':')),id=target.slice(target.indexOf(':')+1)
    if(kind==='p'){const pg=pageById(id)
      if(!pg||pageLocked(pg)){toast(tt("잠긴 페이지입니다", null, "ext"));return false}
      commit(()=>{for(const ln of lines)pg.blocks.push(newBlock(ckTodo.checked?'todo':'p',{html:escapeHtml(pfx+ln)}));pg.updated=nowIso()})}
    else{const dbp=dbPageOf(id)
      if(!dbp||dbLocked(id)){toast(tt("잠긴 데이터베이스입니다. 보기와 속성을 바꾸려면 잠금을 해제하세요."));return false}
      commit(()=>{for(const ln of lines){const row=newRowPage(id);templateForNewRow(dbp,row,null);row.title=pfx+ln;insertRowPage(id,row);autoOnAdd(id,row)}})}
    const lbl=(dests.find(([v])=>v===target)||[])[1]||''
    toast(tt("{target}에 저장했습니다",{target:lbl}))
    return true}
  ta.addEventListener('keydown',(e)=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();if(save()&&closeFn)closeFn(true)}})
  modal({title:tt("빠른 메모"),body:box,actions:[{label:tt("취소")},{label:tt("저장"),primary:true,run:save}],onOpen:({close})=>{closeFn=close;ta.focus()}})}
function extToggleOutline(){EXT.outline=!EXT.outline
  lsSet('offidia:outline',EXT.outline?true:null)
  extRenderOutline()}
function extRenderOutline(){if(!EXT.olEl){EXT.olEl=h('aside',{class:'ext-outline',hidden:true});document.body.append(EXT.olEl)}
  const p=curPage()
  if(!EXT.outline||!p||p.db){EXT.olEl.hidden=true;return}
  const hds=(p.blocks||[]).filter((b)=>isHeading(b.type))
  EXT.olEl.textContent=''
  EXT.olEl.append(h('div',{class:'ext-ol-hd'},h('span',null,tt("개요 (Outline)")),h('button',{type:'button',title:tt("닫기"),onclick:extToggleOutline},'✕')))
  if(!hds.length){EXT.olEl.append(h('div',{class:'faint pad'},tt("제목이 없습니다")))}
  else{for(const b of hds){const txt=htmlToText(b.html).replace(/\s+/g,' ').trim()||tt("제목 없음")
      EXT.olEl.append(h('button',{type:'button',class:'ext-ol-it',dataset:{lv:b.type[1],bid:b.id},title:txt,onclick:()=>jumpToBlock(b.id)},txt))}}
  EXT.olEl.hidden=false
  extOutlineScroll()}
function extOutlineScroll(){if(!EXT.olEl||EXT.olEl.hidden)return
  const top=ui.scroller.getBoundingClientRect().top+80
  let active=''
  for(const it of EXT.olEl.querySelectorAll('.ext-ol-it')){const r=rowEl(it.dataset.bid)
    if(r&&r.getBoundingClientRect().top<=top)active=it.dataset.bid}
  for(const it of EXT.olEl.querySelectorAll('.ext-ol-it'))it.classList.toggle('on',it.dataset.bid===active)}
function extBuildFindBar(){const F=EXT.find
  if(F.el)return F.el
  F.qEl=h('input',{type:'text',placeholder:tt("페이지에서 찾기…"),'aria-label':tt("페이지에서 찾기…")})
  F.rEl=h('input',{type:'text',placeholder:tt("바꿀 글…"),'aria-label':tt("바꿀 글…")})
  F.cntEl=h('span',{class:'ext-f-cnt'},'0/0')
  F.caseBtn=h('button',{type:'button',title:tt("대소문자 구분"),onclick:()=>{F.case=!F.case;F.caseBtn.classList.toggle('on',F.case);extFindSync(true)}},'Aa')
  F.repRow=h('div',{class:'ext-f-row',hidden:true},F.rEl,h('button',{type:'button',onclick:extReplaceOne},tt("바꾸기")),h('button',{type:'button',onclick:extReplaceAll},tt("모두 바꾸기", null, "ext")))
  F.el=h('div',{class:'ext-find',hidden:true},h('div',{class:'ext-f-row'},F.qEl,F.cntEl,h('button',{type:'button',title:tt("이전"),onclick:()=>extFindStep(-1)},'↑'),h('button',{type:'button',title:tt("다음"),onclick:()=>extFindStep(1)},'↓'),F.caseBtn,h('button',{type:'button',title:tt("바꾸기"),onclick:()=>{F.repOpen=!F.repOpen;extFindSync()}},'⇄'),h('button',{type:'button',title:tt("닫기 (Esc)"),onclick:extCloseFind},'✕')),F.repRow)
  F.qEl.addEventListener('input',()=>{F.q=F.qEl.value;extFindSync(true)})
  F.rEl.addEventListener('input',()=>{F.r=F.rEl.value})
  F.qEl.addEventListener('keydown',(e)=>{if(e.isComposing||e.keyCode===229)return
    if(e.key==='Enter'){e.preventDefault();extFindStep(e.shiftKey?-1:1)}
    else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();extCloseFind()}})
  F.rEl.addEventListener('keydown',(e)=>{if(e.isComposing||e.keyCode===229)return
    if(e.key==='Enter'){e.preventDefault();extReplaceOne()}
    else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();extCloseFind()}})
  if(ui.scroller)ui.scroller.prepend(F.el)
  return F.el}
function extOpenFind(withReplace=false){const F=extBuildFindBar()&&EXT.find
  if(F.el.parentNode!==ui.scroller)ui.scroller.prepend(F.el)
  F.open=true
  if(withReplace)F.repOpen=true
  F.el.hidden=false
  const sel=getSelection()
  if(sel&&!sel.isCollapsed&&ui.page.contains(sel.anchorNode)){const t=sel.toString().trim();if(t&&!t.includes('\n')){F.q=t;F.qEl.value=t}}
  extFindSync(true)
  F.qEl.focus();F.qEl.select()}
function extCloseFind(){const F=EXT.find
  F.open=false;F.matches=[];F.cur=-1
  if(F.el)F.el.hidden=true
  if(typeof CSS!=='undefined'&&CSS.highlights){CSS.highlights.delete('ext-find');CSS.highlights.delete('ext-find-cur')}}
function extBlockTextOffsetRanges(el,offsets,len){const out=[]
  if(!el||!offsets.length)return out
  const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT)
  const segs=[]
  let pos=0,n
  while((n=w.nextNode())){const l=n.data.length;segs.push({n,s:pos,e:pos+l});pos+=l}
  for(const st of offsets){const en=st+len
    let si=-1,so=0,ei=-1,eo=0
    for(const g of segs){if(si<0&&st>=g.s&&st<=g.e){si=segs.indexOf(g);so=st-g.s}
      if(en>=g.s&&en<=g.e){ei=segs.indexOf(g);eo=en-g.s;break}}
    if(si>=0&&ei>=0){try{const r=document.createRange();r.setStart(segs[si].n,so);r.setEnd(segs[ei].n,eo);out.push(r)}catch{}}}
  return out}
function extFindSync(jumpFirst=false){const F=EXT.find
  if(!F.open||!F.el)return
  if(F.el.parentNode!==ui.scroller)ui.scroller.prepend(F.el)
  F.repRow.hidden=!(F.repOpen&&S.mode==='edit'&&!pageLocked())
  const p=curPage(),q=F.q
  F.matches=[]
  if(p&&!p.db&&q){const needle=F.case?q:q.toLowerCase()
    for(const b of p.blocks||[]){if(b.type!=='code'&&!isRich(b.type))continue
      const txt=b.type==='code'?str(b.text):htmlToText(b.html)
      const hay=F.case?txt:txt.toLowerCase()
      let i=0
      while((i=hay.indexOf(needle,i))>=0){F.matches.push({blockId:b.id,start:i,len:q.length});i+=Math.max(1,q.length)}}}
  if(!F.matches.length)F.cur=-1
  else if(jumpFirst||F.cur<0||F.cur>=F.matches.length)F.cur=0
  F.cntEl.textContent=F.matches.length?`${F.cur+1}/${F.matches.length}`:'0/0'
  extFindPaint()
  if(jumpFirst&&F.cur>=0)extFindGo(F.cur)}
function extFindPaint(){const F=EXT.find
  if(typeof CSS==='undefined'||!CSS.highlights)return
  CSS.highlights.delete('ext-find');CSS.highlights.delete('ext-find-cur')
  if(!F.open||!F.matches.length)return
  const byBlock=new Map()
  F.matches.forEach((m,idx)=>{if(!byBlock.has(m.blockId))byBlock.set(m.blockId,[]);byBlock.get(m.blockId).push({m,idx})})
  const all=[],cur=[]
  for(const[bid,list]of byBlock){const row=rowEl(bid),txt=row&&row.querySelector('.txt')
    if(!txt)continue
    const rs=extBlockTextOffsetRanges(txt,list.map((x)=>x.m.start),F.q.length)
    rs.forEach((r,k)=>{all.push(r);if(list[k]&&list[k].idx===F.cur)cur.push(r)})}
  if(all.length)CSS.highlights.set('ext-find',new Highlight(...all))
  if(cur.length)CSS.highlights.set('ext-find-cur',new Highlight(...cur))}
function extFindGo(idx){const F=EXT.find,p=curPage()
  if(!F.matches.length||!p)return
  F.cur=((idx%F.matches.length)+F.matches.length)%F.matches.length
  const m=F.matches[F.cur]
  F.cntEl.textContent=`${F.cur+1}/${F.matches.length}`
  const bi=blockIndex(m.blockId,p)
  if(bi>=0){let ind=indentOf(p.blocks[bi]),opened=false
    for(let j=bi-1;j>=0&&ind>0;j--){const a=p.blocks[j];if(indentOf(a)>=ind)continue;ind=indentOf(a);if(isToggle(a)&&!a.open){a.open=true;opened=true}}
    if(opened)renderBlocks()}
  extFindPaint()
  const row=rowEl(m.blockId)
  if(row){row.scrollIntoView({block:'center'})
    if(typeof CSS==='undefined'||!CSS.highlights){row.classList.remove('blk-flash');void row.offsetWidth;row.classList.add('blk-flash');setTimeout(()=>row.classList.remove('blk-flash'),1200)}}}
function extFindStep(d){if(EXT.find.matches.length)extFindGo(EXT.find.cur+d)}
function extReplaceInHtml(html,start,len,rep){const d=INERT.createElement('div');d.innerHTML=html
  const w=INERT.createTreeWalker(d,NodeFilter.SHOW_TEXT)
  let pos=0,n
  while((n=w.nextNode())){const l=n.data.length
    if(start>=pos&&start+len<=pos+l){const o=start-pos;n.data=n.data.slice(0,o)+rep+n.data.slice(o+len);return{ok:true,html:sanitizeInline(d.innerHTML)}}
    pos+=l}
  return{ok:false}}
function extReplaceOne(){const F=EXT.find,p=curPage()
  if(!F.open||S.mode!=='edit'||pageLocked()||!p||p.db||!F.matches.length||F.cur<0)return
  const m=F.matches[F.cur],b=blockById(m.blockId)
  if(!b)return
  if(b.type==='code'){commit(()=>{b.text=str(b.text).slice(0,m.start)+F.r+str(b.text).slice(m.start+m.len);p.updated=nowIso()})}
  else{const res=extReplaceInHtml(b.html,m.start,m.len,F.r)
    if(!res.ok){toast(tt("서식이 다른 구간은 바꿀 수 없습니다"));extFindStep(1);return}
    commit(()=>{b.html=res.html;p.updated=nowIso()})}
  extFindSync(true)}
function extReplaceAll(){const F=EXT.find,p=curPage()
  if(!F.open||S.mode!=='edit'||pageLocked()||!p||p.db||!F.q)return
  const q=F.q,needle=F.case?q:q.toLowerCase(),rep=F.r
  let count=0
  commit(()=>{for(const b of p.blocks||[]){if(b.type==='code'){const s=str(b.text),hay=F.case?s:s.toLowerCase()
        let out='',i=0,k
        while((k=hay.indexOf(needle,i))>=0){out+=s.slice(i,k)+rep;i=k+q.length;count++}
        if(i){b.text=out+s.slice(i)}}
      else if(isRich(b.type)){const d=INERT.createElement('div');d.innerHTML=b.html
        const w=INERT.createTreeWalker(d,NodeFilter.SHOW_TEXT)
        let n,changed=false
        while((n=w.nextNode())){const s=n.data,hay=F.case?s:s.toLowerCase()
          let out='',i=0,k
          while((k=hay.indexOf(needle,i))>=0){out+=s.slice(i,k)+rep;i=k+q.length;count++}
          if(i){n.data=out+s.slice(i);changed=true}}
        if(changed)b.html=sanitizeInline(d.innerHTML)}}
    if(count)p.updated=nowIso()})
  toast(tt("{n}개 바꿈",{n:count}))
  extFindSync(true)}
function extHighlightTags(){if(typeof CSS==='undefined'||!CSS.highlights)return
  CSS.highlights.delete('ext-tag')
  const ranges=[],roots=[ui.blocks,EXT.split.article].filter((x)=>x&&x.isConnected)
  for(const root of roots){for(const txt of root.querySelectorAll('.blk:not([data-type="code"]) .txt')){const w=document.createTreeWalker(txt,NodeFilter.SHOW_TEXT)
      let n
      while((n=w.nextNode())){if(n.parentElement&&n.parentElement.closest('a,code'))continue
        TAG_RE.lastIndex=0;let m
        while((m=TAG_RE.exec(n.data))){const s=m.index+m[1].length,e=s+1+m[2].length
          try{const r=document.createRange();r.setStart(n,s);r.setEnd(n,e);ranges.push(r)}catch{}}}}}
  if(ranges.length)CSS.highlights.set('ext-tag',new Highlight(...ranges))}
function extCollectTags(){const map=new Map(),tplEd=tplEditIds()
  for(const p of S.doc.pages){if(p.tpl||tplEd.has(p.id))continue
    for(const b of p.blocks||[]){if(!isRich(b.type))continue
      const txt=htmlToText(b.html)
      TAG_RE.lastIndex=0;let m
      const seenInBlk=new Set()
      while((m=TAG_RE.exec(txt))){const tag=m[2].toLowerCase()
        if(seenInBlk.has(tag))continue;seenInBlk.add(tag)
        if(!map.has(tag))map.set(tag,{tag,items:[]})
        map.get(tag).items.push({p,b,txt:txt.replace(/\s+/g,' ').trim()})}}}
  return[...map.values()].sort((a,b)=>b.items.length-a.items.length||a.tag.localeCompare(b.tag))}
function extOpenTags(anchor,initialTag=''){let q='',selTag=initialTag?initialTag.toLowerCase():''
  openPop(anchor||ui.extTagBtn,()=>{const tags=extCollectTags(),ql=q.trim().toLowerCase()
    if(selTag){const entry=tags.find((x)=>x.tag===selTag)
      const back=popBtn('← '+tt("모든 태그"),()=>{selTag='';q='';rebuildPop()})
      const list=h('div',{class:'ext-todo-list'})
      if(entry)for(const{p,b,txt}of entry.items.slice(0,200)){const label=txt.length>80?txt.slice(0,80)+'…':txt
        list.append(h('div',{class:'ext-todo-row',onclick:()=>{closePop();go(p.id);jumpToBlock(b.id)}},h('span',{class:'ext-td-txt'},label),h('span',{class:'ext-td-pg'},p.title||tt("제목 없음"))))}
      else list.append(h('div',{class:'faint pad'},tt("일치하는 블록이 없습니다")))
      return h('div',{class:'ext-todo-pop'},h('div',{class:'row'},back,h('b',null,'#'+selTag)),list)}
    const inp=h('input',{type:'text',class:'pq ext-tagq',value:q,placeholder:tt("태그 걸러내기…"),'aria-label':tt("태그 걸러내기…")})
    inp.addEventListener('input',()=>{q=inp.value;rebuildPop()})
    const list=h('div',{class:'ext-todo-list'})
    for(const it of tags.filter((x)=>!ql||x.tag.includes(ql))){list.append(h('div',{class:'ext-todo-row',onclick:()=>{selTag=it.tag;rebuildPop()}},h('span',{class:'ext-td-txt'},'#'+it.tag),h('span',{class:'ext-td-pg'},String(it.items.length))))}
    if(!list.children.length)list.append(h('div',{class:'faint pad'},tt("태그가 없습니다")))
    return h('div',{class:'ext-todo-pop'},h('div',{class:'sec'},tt("태그")),inp,list)},{focus:'.ext-tagq'})}
function extTagClick(e){if(!(e.ctrlKey||e.metaKey)||e.button!==0)return
  const t=e.target
  if(!t||!ui.blocks||!ui.blocks.contains(t))return
  let node=null,off=0
  if(document.caretRangeFromPoint){const r=document.caretRangeFromPoint(e.clientX,e.clientY);if(r){node=r.startContainer;off=r.startOffset}}
  else if(document.caretPositionFromPoint){const p=document.caretPositionFromPoint(e.clientX,e.clientY);if(p){node=p.offsetNode;off=p.offset}}
  if(!node||node.nodeType!==3)return
  if(node.parentElement&&node.parentElement.closest('a,code'))return
  TAG_RE.lastIndex=0;let m
  while((m=TAG_RE.exec(node.data))){const s=m.index+m[1].length,en=s+1+m[2].length
    if(off>=s&&off<=en){e.preventDefault();e.stopPropagation();extOpenTags(ui.extTagBtn,m[2]);return}}}
const extSplitKey=()=>'offidia:split:'+S.doc.docId
function extSaveSplit(){const SP=EXT.split
  lsSet(extSplitKey(),SP.id?{id:SP.id,dir:SP.dir,ratio:SP.ratio}:null)}
function extEnsureSplitDom(){const SP=EXT.split
  if(SP.el)return
  SP.slot=h('div',{class:'ext-main-slot'})
  SP.rz=h('div',{class:'ext-split-rz',title:tt("끌어서 너비 조절")})
  SP.bar=h('div',{class:'ext-pane-bar'})
  SP.cover=h('figure',{class:'page-cover',hidden:true})
  SP.article=h('article',{class:'page'})
  SP.sc=h('div',{class:'scroller ext-pane-sc'},SP.cover,SP.article)
  SP.pane=h('div',{class:'ext-pane'},SP.bar,SP.sc)
  SP.el=h('div',{class:'ext-split ext-split-v'},SP.slot,SP.rz,SP.pane)
  SP.rz.addEventListener('pointerdown',(e)=>{if(e.button!==0)return
    e.preventDefault()
    const rect=SP.el.getBoundingClientRect(),vert=SP.dir==='v'
    const move=(ev)=>{const pct=vert?((ev.clientX-rect.left)/Math.max(1,rect.width))*100:((ev.clientY-rect.top)/Math.max(1,rect.height))*100
      SP.ratio=Math.max(20,Math.min(80,Math.round(pct)))
      SP.el.style.setProperty('--ext-split-r',SP.ratio+'%')}
    const up=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);document.body.classList.remove('ext-split-resizing');extSaveSplit()}
    document.body.classList.add('ext-split-resizing')
    window.addEventListener('pointermove',move);window.addEventListener('pointerup',up)})
  const guardPane=(e)=>{if(e.target===SP.sc)return
    const a=e.target.closest&&e.target.closest('a[href^="#p/"]')
    if(a){if(e.type==='click'){e.preventDefault();e.stopPropagation();const pid=(a.dataset.page||(a.getAttribute('href')||'').slice(3).split('/')[0]);if(pageById(pid)){SP.id=pid;extSaveSplit();extRenderSplit()}}else{e.preventDefault();e.stopPropagation()}return}
    const mk=e.target.closest&&e.target.closest('.blk[data-toggle]>.marker')
    if(mk){e.preventDefault();e.stopPropagation()
      if(e.type==='click'){const blk=mk.closest('.blk[data-id]'),pg=pageById(SP.id),b=pg&&blk&&pg.blocks&&pg.blocks.find((x)=>x.id===blk.dataset.id)
        if(b){if(b.open)delete b.open;else b.open=true;extRenderSplit()}}
      return}
    e.preventDefault();e.stopPropagation();e.stopImmediatePropagation()}
  SP.sc.addEventListener('mousedown',guardPane,true)
  SP.sc.addEventListener('click',guardPane,true)}
function extMountSplit(){const SP=EXT.split
  if(!SP.id||innerWidth<760)return extUnmountSplit()
  extEnsureSplitDom()
  SP.el.className='ext-split ext-split-'+(SP.dir==='h'?'h':'v')
  SP.el.style.setProperty('--ext-split-r',(SP.ratio||50)+'%')
  if(!SP.el.isConnected){const host=(typeof PEEK!=='undefined'&&PEEK&&PEEK.split&&PEEK.split.parentNode===ui.main)?PEEK.split:ui.scroller
    host.replaceWith(SP.el)
    SP.slot.append(host)}}
function extUnmountSplit(){const SP=EXT.split
  if(!SP.el||!SP.el.isConnected)return
  const inner=SP.slot.firstChild
  if(inner)SP.el.replaceWith(inner)
  else SP.el.remove()}
function extRenderSplit(){const SP=EXT.split
  if(EXT.splitBusy)return
  if(!SP.id||innerWidth<760){extUnmountSplit();return}
  const p=pageById(SP.id)
  if(!p){SP.id='';extSaveSplit();extUnmountSplit();return}
  EXT.splitBusy=true
  try{extMountSplit()
    const samePage=SP.renderedId===p.id,top=samePage?SP.sc.scrollTop:0
    SP.renderedId=p.id
    SP.bar.replaceChildren(h('button',{type:'button',class:'ext-pane-pick',title:tt("페이지 선택"),onclick:(e)=>extPickSplitPage(e.currentTarget,(pid)=>extOpenSplit(pid,SP.dir))},pageIcon(p),h('span',null,p.title||tt("제목 없음")),' ▾'),h('span',{class:'ext-pane-ro'},tt("읽기 전용")),h('span',{class:'grow'}),h('button',{type:'button',class:'tb-btn',title:tt("창 위치 바꾸기"),onclick:extSwapSplit},'⇄'),h('button',{type:'button',class:'tb-btn',title:SP.dir==='v'?tt("위아래 분할로 전환"):tt("좌우 분할로 전환"),onclick:()=>{SP.dir=SP.dir==='v'?'h':'v';extSaveSplit();extMountSplit();extRenderSplit()}},SP.dir==='v'?'⇅':'⇆'),h('button',{type:'button',class:'tb-btn',title:tt("분할 보기 닫기"),onclick:extCloseSplit},'✕'))
    initPageLook()
    const dummyLock=document.createElement('button')
    const keep=[ui.page,ui.blocks,ui.cover,ui.lockBadge,S.pageId,S.mode]
    ui.page=SP.article;ui.cover=SP.cover;ui.lockBadge=dummyLock;S.pageId=p.id;S.mode='view'
    try{renderPage()}finally{[ui.page,ui.blocks,ui.cover,ui.lockBadge,S.pageId,S.mode]=keep}
    extApplyCondFormat(SP.article)
    for(const el of SP.cover.querySelectorAll('button'))el.remove()
    for(const el of SP.article.querySelectorAll('[contenteditable]'))el.removeAttribute('contenteditable')
    for(const el of SP.article.querySelectorAll('[data-edit]'))el.removeAttribute('data-edit')
    for(const el of SP.article.querySelectorAll('[data-row]'))el.removeAttribute('data-row')
    for(const el of SP.article.querySelectorAll('[data-prop]'))el.removeAttribute('data-prop')
    SP.sc.scrollTop=top}finally{EXT.splitBusy=false}}
function extSyncSplit(){const SP=EXT.split
  if(SP.id)extRenderSplit();else extUnmountSplit()}
function extOpenSplit(id,dir='v'){if(innerWidth<760){toast(tt("분할 보기를 쓰려면 창 너비가 더 넓어야 합니다"));return}
  if(!pageById(id))return
  EXT.split.id=id;EXT.split.dir=dir==='h'?'h':'v'
  if(!EXT.split.ratio)EXT.split.ratio=50
  extSaveSplit();extRenderSplit()}
function extCloseSplit(){EXT.split.id='';EXT.split.renderedId='';extSaveSplit();extUnmountSplit()}
function extSwapSplit(){const SP=EXT.split
  if(!SP.id||!pageById(SP.id))return
  const nextMain=SP.id,nextPane=S.pageId
  SP.id=nextPane;extSaveSplit();go(nextMain)}
function extToggleSplitDir(dir){const SP=EXT.split
  if(SP.id&&SP.dir===dir){extCloseSplit();return}
  if(SP.id){extOpenSplit(SP.id,dir);return}
  const saved=lsGet(extSplitKey(),null)
  if(saved&&saved.id&&pageById(saved.id)){extOpenSplit(saved.id,dir);return}
  extPickSplitPage(ui.modeBtn,(pid)=>extOpenSplit(pid,dir))}
function extPickSplitPage(anchor,onPick){let q=''
  openPop(anchor,()=>{const tplEd=tplEditIds(),ql=q.trim().toLowerCase()
    const list=S.doc.pages.filter((p)=>!p.tpl&&!tplEd.has(p.id)&&(!ql||(p.title||'').toLowerCase().includes(ql))).slice(0,120)
    const inp=h('input',{type:'text',class:'pq ext-spq',value:q,placeholder:tt("페이지 검색…"),'aria-label':tt("페이지 검색…")})
    inp.addEventListener('input',()=>{q=inp.value;rebuildPop()})
    const box=h('div',{class:'mv-list'})
    for(const p of list)box.append(h('div',{class:'oi',onclick:()=>{closePop();onPick(p.id)}},pageIcon(p),' ',h('span',{class:'mv-t'},p.title||tt("제목 없음"))))
    if(!list.length)box.append(h('div',{class:'faint pad'},tt("페이지가 없습니다")))
    return h('div',null,h('div',{class:'sec'},tt("분할 보기로 열 페이지 선택")),inp,box)},{focus:'.ext-spq'})}

const EXT_CF_COLORS=[['red',tt("빨강")],['orange',tt("주황")],['yellow',tt("노랑")],['green',tt("초록")],['blue',tt("파랑")],['purple',tt("보라")],['gray',tt("회색")]]
const EXT_CF_OPS={
  date:[['overdue',tt("기한 지남")],['today',tt("오늘")],['next7',tt("다음 7일")],['empty',tt("비었는가")],['not_empty',tt("비어 있지 않음", null, "filter")]],
  select:[['is',tt("같음", null, "filter")],['is_not',tt("같지 않음", null, "filter")]],
  status:[['is',tt("같음", null, "filter")],['is_not',tt("같지 않음", null, "filter")],['done',tt("완료")],['not_done',tt("미완료")]],
  checkbox:[['checked',tt("체크됨")],['unchecked',tt("체크 안 됨")]],
  number:[['gt',tt("보다 큼")],['lt',tt("보다 작음")],['eq',tt("같음", null, "cf")]],
  text:[['contains',tt("포함하는가")],['empty',tt("비었는가")],['not_empty',tt("비어 있지 않음", null, "filter")]]
}
function extCfKind(p){const t=effType(p);if(t==='date')return'date';if(t==='status')return'status';if(t==='select')return'select';if(t==='checkbox')return'checkbox';if(t==='number')return'number';return'text'}
function extMatchCond(row,p,rule){const k=extCfKind(p),op=rule.op,val=str(rule.value)
  if(k==='date'){const d=dateOf(row,p),today=ymd(new Date())
    if(op==='empty')return!d
    if(op==='not_empty')return!!d
    if(!d)return false
    if(op==='overdue')return d<today
    if(op==='today')return d===today
    if(op==='next7')return d>=today&&d<=addDays(today,7)
    return false}
  if(k==='select'||k==='status'){const v=propVal(row,p)
    if(op==='done'&&k==='status'){const o=optOf(p,v);return!!(o&&statusGroup(o)==='done')}
    if(op==='not_done'&&k==='status'){const o=optOf(p,v);return!o||statusGroup(o)!=='done'}
    if(op==='is')return v===val
    if(op==='is_not')return v!==val
    return false}
  if(k==='checkbox'){const v=!!propVal(row,p);return op==='checked'?v:!v}
  if(k==='number'){const n=numOf(row,p),tgt=parseFloat(val)
    if(n===null||!Number.isFinite(tgt))return false
    if(op==='gt')return n>tgt
    if(op==='lt')return n<tgt
    if(op==='eq')return n===tgt
    return false}
  const txt=valText(row,p).toLowerCase()
  if(op==='empty')return!txt.trim()
  if(op==='not_empty')return!!txt.trim()
  if(op==='contains')return!!val&&txt.includes(val.toLowerCase())
  return false}
function extApplyCondFormat(root){if(!root)return
  for(const cls of CF_COLORS_SET){for(const el of root.querySelectorAll('.ext-cf-'+cls))el.classList.remove('ext-cf-'+cls)}
  for(const dbEl of root.querySelectorAll('.db[data-db]')){const dbp=dbPageOf(dbEl.dataset.db),view=dbp&&(viewOf(dbp.id,dbEl.dataset.view)||activeView(dbp,dbEl.dataset.lk))
    if(!dbp||!view||!Array.isArray(view.cond)||!view.cond.length)continue
    const rules=view.cond.map((r)=>({r,p:propById(dbp,r.prop)})).filter((x)=>x.p)
    if(!rules.length)continue
    const rowEls=dbEl.querySelectorAll('.db-tr[data-row], .db-card[data-row], .db-gcard[data-row], .db-li[data-row]')
    for(const rEl of rowEls){const row=pageById(rEl.dataset.row)
      if(!row)continue
      for(const{r,p}of rules){if(!extMatchCond(row,p,r))continue
        const cls='ext-cf-'+(CF_COLORS_SET.has(r.color)?r.color:'blue')
        if(r.scope==='cell'){const cell=rEl.querySelector(`[data-row="${CSS.escape(row.id)}"][data-prop="${CSS.escape(p.id)}"]`);if(cell)cell.classList.add(cls)}
        else rEl.classList.add(cls)}}}}
function extOpenCondFormat(dbId,viewId){const dbp=dbPageOf(dbId),view=dbp&&viewOf(dbId,viewId)
  if(!dbp||!view||viewLockGuard(dbId,viewId))return
  const props=dbp.db.props
  if(!props.length)return
  let rules=(Array.isArray(view.cond)?view.cond:[]).map((r)=>({...r}))
  const list=h('div',{class:'ext-cf-list'})
  const NO_VAL=new Set(['overdue','today','next7','empty','not_empty','done','not_done','checked','unchecked'])
  const paint=()=>{list.textContent=''
    if(!rules.length)list.append(h('div',{class:'faint pad'},tt("아직 규칙이 없습니다. 아래 “규칙 추가”를 누르세요.")))
    rules.forEach((r,idx)=>{const p=propById(dbp,r.prop)||props[0];r.prop=p.id
      const ops=EXT_CF_OPS[extCfKind(p)]||EXT_CF_OPS.text
      if(!ops.some(([k])=>k===r.op))r.op=ops[0][0]
      const pSel=popSel(props.map((x)=>[x.id,x.name]),r.prop,(v)=>{r.prop=v;const np=propById(dbp,v);const nops=EXT_CF_OPS[extCfKind(np)];r.op=nops[0][0];r.value='';paint()})
      const oSel=popSel(ops,r.op,(v)=>{r.op=v;paint()})
      let vEl=null
      if(!NO_VAL.has(r.op)){if(p.type==='select'||p.type==='status'){const opts=(p.options||[]).map((o)=>[o.id,o.name])
          if(opts.length){if(!opts.some(([id])=>id===r.value))r.value=opts[0][0]
            vEl=popSel(opts,r.value,(v)=>{r.value=v})}}
        if(!vEl){vEl=h('input',{type:'text',value:str(r.value),placeholder:tt("값…")});vEl.addEventListener('input',()=>{r.value=vEl.value})}}
      const cSel=popSel(EXT_CF_COLORS,r.color||'blue',(v)=>{r.color=v})
      const sSel=popSel([['row',tt("행")],['cell',tt("칸")]],r.scope||'row',(v)=>{r.scope=v})
      const del=h('button',{type:'button',class:'sc-del',title:tt("삭제"),onclick:()=>{rules.splice(idx,1);paint()}},'✕')
      list.append(h('div',{class:'ext-cf-row'},pSel,oSel,vEl,cSel,sSel,del))})}
  paint()
  const add=h('button',{type:'button',class:'sc-add',onclick:()=>{const p=props[0],ops=EXT_CF_OPS[extCfKind(p)];rules.push({prop:p.id,op:ops[0][0],value:'',color:'red',scope:'row'});paint()}},tt("규칙 추가"))
  modal({title:tt("조건부 서식"),body:h('div',null,list,add),actions:[{label:tt("취소")},{label:tt("저장"),primary:true,run:()=>{dbCommit(()=>{const v=viewOf(dbId,viewId);if(!v)return;if(rules.length)v.cond=rules.map((r)=>({prop:r.prop,op:r.op,value:str(r.value),color:r.color||'blue',scope:r.scope==='cell'?'cell':'row'}));else delete v.cond});return true}}]})}
function extDbQuickProps(dbp,view){const dp=(view.date&&propById(dbp,view.date))||dbp.db.props.find((p)=>p.type==='date')||null
  const sp=dbp.db.props.find((p)=>p.type==='status')||dbp.db.props.find((p)=>p.type==='checkbox')||null
  return{dp,sp}}
function extRenderQuickFilters(){if(!ui.page)return
  for(const dbEl of ui.page.querySelectorAll('.db[data-db]')){for(const old of dbEl.querySelectorAll(':scope > .ext-qf'))old.remove()
    const dbp=dbPageOf(dbEl.dataset.db),view=dbp&&(viewOf(dbp.id,dbEl.dataset.view)||activeView(dbp,dbEl.dataset.lk))
    const body=dbEl.querySelector(':scope > .db-body')
    if(!dbp||!view||!body)continue
    const{dp,sp}=extDbQuickProps(dbp,view)
    const chips=[]
    if(dp)chips.push(['today',tt("오늘")],['week',tt("이번 주")],['overdue',tt("기한 지남")])
    if(sp)chips.push(['pending',tt("진행 예정")])
    if(!chips.length)continue
    const key=dbp.id+'|'+view.id,cur=EXT.qf.get(key)||''
    const bar=h('div',{class:'ext-qf'})
    for(const[id,lbl]of chips)bar.append(h('button',{type:'button',class:'ext-qf-btn'+(cur===id?' on':''),onclick:()=>{if(EXT.qf.get(key)===id)EXT.qf.delete(key);else EXT.qf.set(key,id);renderAll()}},lbl))
    body.before(bar)}}
function extFilterQuickRows(dbp,view,rows){const act=EXT.qf.get(dbp.id+'|'+view.id)
  if(!act)return rows
  const{dp,sp}=extDbQuickProps(dbp,view),today=ymd(new Date())
  if(act==='pending'&&sp){if(sp.type==='status')return rows.filter((r)=>{const o=optOf(sp,propVal(r,sp));return!o||statusGroup(o)!=='done'})
    return rows.filter((r)=>!propVal(r,sp))}
  if(!dp)return rows
  if(act==='today')return rows.filter((r)=>dateOf(r,dp)===today)
  if(act==='week'){const end=addDays(today,7);return rows.filter((r)=>{const d=dateOf(r,dp);return d>=today&&d<=end})}
  if(act==='overdue')return rows.filter((r)=>{const d=dateOf(r,dp);return d&&d<today})
  return rows}
function extDownloadBlob(filename,content,mime){const blob=new Blob([content],{type:mime})
  const url=URL.createObjectURL(blob)
  const a=document.createElement('a')
  a.href=url;a.download=filename;document.body.append(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(url),4000)}
function extIcsEsc(s){return str(s).replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;')}
function extIcsStamp(d=new Date()){const p=(n)=>String(n).padStart(2,'0');return`${d.getUTCFullYear()}${p(d.getUTCMonth()+1)}${p(d.getUTCDate())}T${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`}
function extIcsDt(iso,addDay=false){let s=iso
  if(addDay&&!s.includes('T'))s=addDays(s,1)
  return s.includes('T')?s.replace(/[-:]/g,'')+'00':s.replace(/-/g,'')}
function extBuildIcs(events){const stamp=extIcsStamp(),lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Offidia//Notes//EN']
  const FREQ={d:'DAILY',w:'WEEKLY',m:'MONTHLY',y:'YEARLY'}
  for(const ev of events){if(!ev.start)continue
    const timed=ev.start.includes('T')
    lines.push('BEGIN:VEVENT')
    lines.push('UID:'+extIcsEsc(ev.uid)+'@offidia')
    lines.push('DTSTAMP:'+stamp)
    lines.push((timed?'DTSTART:':'DTSTART;VALUE=DATE:')+extIcsDt(ev.start,false))
    if(ev.end){const endTimed=ev.end.includes('T');lines.push((endTimed?'DTEND:':'DTEND;VALUE=DATE:')+extIcsDt(ev.end,!endTimed))}
    lines.push('SUMMARY:'+extIcsEsc(ev.summary||tt("제목 없음")))
    if(ev.desc)lines.push('DESCRIPTION:'+extIcsEsc(ev.desc))
    if(ev.repeat&&FREQ[ev.repeat])lines.push('RRULE:FREQ='+FREQ[ev.repeat])
    if(ev.rm&&ev.rm in REMIND_MIN){lines.push('BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:Reminder')
      if(timed){lines.push('TRIGGER:'+(REMIND_MIN[ev.rm]===0?'PT0S':'-PT'+REMIND_MIN[ev.rm]+'M'))}
      else{const off=540-REMIND_MIN[ev.rm];lines.push('TRIGGER;RELATED=START:'+(off>=0?'PT'+off+'M':'-PT'+(-off)+'M'))}
      lines.push('END:VALARM')}
    lines.push('END:VEVENT')}
  lines.push('END:VCALENDAR')
  return lines.join('\r\n')+'\r\n'}
function extExportRemindersIcs(){if(!RM.all.length){toast(tt("알림 없음"));return}
  const events=RM.all.map((r)=>{const p=pageById(r.pageId);return{uid:r.key,start:r.iso,summary:(p&&p.title)||tt("제목 없음"),desc:r.text||'',rm:r.rm,repeat:r.repeat}})
  extDownloadBlob('offidia-reminders.ics',extBuildIcs(events),'text/calendar;charset=utf-8')
  toast(tt(".ics 파일을 내보냈습니다"))}
function extExportDbIcs(dbId,viewId){const dbp=dbPageOf(dbId),view=dbp&&viewOf(dbId,viewId)
  const dp=dbp&&((view&&view.date&&propById(dbp,view.date))||dbp.db.props.find((p)=>p.type==='date'))
  if(!dbp||!dp){toast(tt("날짜 열이 없습니다"));return}
  const events=[]
  for(const row of dbRows(dbp)){const rng=dateRange(propVal(row,dp))
    if(!rng)continue
    const rm=dbDateRemind(row,dp),rep=dbDateRepeat(row,dp)
    events.push({uid:`db-${row.id}-${dp.id}`,start:rng.start,end:rng.end||'',summary:row.title||tt("제목 없음"),desc:dbp.title||'',rm,repeat:rep})}
  if(!events.length){toast(tt("내보낼 날짜가 없습니다"));return}
  const slug=(dbp.title||'database').replace(/[^\w-]+/g,'-').slice(0,40)||'database'
  extDownloadBlob(`${slug}.ics`,extBuildIcs(events),'text/calendar;charset=utf-8')
  toast(tt(".ics 파일을 내보냈습니다"))}
function extParseTsv(text){const rows=[];let row=[],cur='',q=false
  const s=str(text).replace(/\r\n?/g,'\n')
  for(let i=0;i<s.length;i++){const ch=s[i]
    if(q){if(ch==='"'&&s[i+1]==='"'){cur+='"';i++}else if(ch==='"')q=false;else cur+=ch}
    else{if(ch==='"'&&!cur)q=true
      else if(ch==='\t'){row.push(cur);cur=''}
      else if(ch==='\n'){row.push(cur);rows.push(row);row=[];cur=''}
      else cur+=ch}}
  if(cur.length||row.length){row.push(cur);rows.push(row)}
  while(rows.length&&rows[rows.length-1].every((c)=>!c.trim()))rows.pop()
  return rows}
function extDbPaste(e){if(S.mode!=='edit')return
  const t=e.target
  if(!t||!t.closest)return
  const dbEl=t.closest('.db[data-db]')
  if(!dbEl)return
  const text=e.clipboardData&&e.clipboardData.getData('text/plain')
  if(!text)return
  const isInput=!!t.closest('.db-cell-input')
  if(isInput&&!/[\t\n]/.test(text))return
  if(!text.includes('\t')&&text.trim().split(/\r?\n/).length<2)return
  const dbp=dbPageOf(dbEl.dataset.db),view=dbp&&(viewOf(dbp.id,dbEl.dataset.view)||activeView(dbp,dbEl.dataset.lk))
  if(!dbp||!view||(view.type!=='table'&&view.type!=='list')||dbLocked(dbp.id))return
  const grid=extParseTsv(text)
  if(!grid.length)return
  e.preventDefault();e.stopPropagation();e.stopImmediatePropagation()
  const vis=orderedProps(dbp,view).filter((p)=>!view.hidden.includes(p.id))
  if(!vis.length)return
  const cell=t.closest('[data-prop]')
  let startIdx=cell?vis.findIndex((p)=>p.id===cell.dataset.prop):-1
  if(startIdx<0)startIdx=Math.max(0,vis.findIndex((p)=>p.type==='title'))
  const byName=new Map(dbp.db.props.map((p)=>[p.name.trim().toLowerCase(),p]))
  let colMap=grid[0].map((_,ci)=>vis[startIdx+ci]||null),dataStart=0
  const headerMatches=grid[0].filter((c)=>byName.has(c.trim().toLowerCase())).length
  if(grid.length>1&&(headerMatches>=2||(grid[0].length===1&&headerMatches===1))){colMap=grid[0].map((c)=>byName.get(c.trim().toLowerCase())||null);dataStart=1}
  const dataRows=grid.slice(dataStart).filter((r)=>r.some((c)=>c.trim()))
  if(!dataRows.length)return
  dbCommit(()=>{for(const cols of dataRows){const row=newRowPage(dbp.id);templateForNewRow(dbp,row,null)
      cols.forEach((raw,ci)=>{const p=colMap[ci];if(!p||READONLY_TYPES.has(p.type))return
        const v=raw.trim()
        if(p.type==='title')row.title=v.replace(/\n/g,' ')
        else if(v){const parsed=fromText(p,v);if(parsed!=null&&parsed!==''&&parsed!==false)setPropVal(row,p,parsed)}})
      insertRowPage(dbp.id,row);autoOnAdd(dbp.id,row)}})
  toast(tt("{n}개 행을 붙여넣었습니다",{n:dataRows.length}))}

function extCodeClick(e){if(e.button!==0)return
  const t=e.target&&e.target.closest&&e.target.closest('.txt code')
  if(!t||t.closest('.blk[data-type="code"]'))return
  if(S.mode==='edit'&&!(e.ctrlKey||e.metaKey))return
  e.preventDefault();e.stopPropagation()
  copyText(t.textContent,tt("복사됨", null, "ext"))}
const EXT_TIMER_KEY='offidia:timer'
const TM={open:false,mode:'pomo',mins:25,phase:'work',running:false,startedAt:0,elapsedMs:0,logOnStop:false,el:null,tickId:0}
function extLoadTimer(){const s=lsGet(EXT_TIMER_KEY,null)
  if(!s)return
  TM.open=!!s.open;TM.mode=s.mode==='sw'?'sw':'pomo'
  TM.mins=Math.max(15,Math.min(60,Number(s.mins)||25))
  TM.phase=s.phase==='break'?'break':'work'
  TM.running=!!s.running;TM.startedAt=Number(s.startedAt)||0;TM.elapsedMs=Number(s.elapsedMs)||0
  TM.logOnStop=!!s.logOnStop}
function extSaveTimer(){lsSet(EXT_TIMER_KEY,TM.open||TM.running||TM.elapsedMs?{open:TM.open,mode:TM.mode,mins:TM.mins,phase:TM.phase,running:TM.running,startedAt:TM.startedAt,elapsedMs:TM.elapsedMs,logOnStop:TM.logOnStop}:null)}
function extBeep(){try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return
    const ac=new C(),osc=ac.createOscillator(),g=ac.createGain()
    osc.type='sine';osc.frequency.value=880;g.gain.value=0.08
    osc.connect(g);g.connect(ac.destination);osc.start()
    setTimeout(()=>{try{osc.stop();ac.close()}catch{}},280)}catch{}}
function extTimerElapsed(){return TM.elapsedMs+(TM.running?Math.max(0,Date.now()-TM.startedAt):0)}
function extLogElapsed(ms,startEpoch){const mins=Math.round(ms/60000)
  if(mins<1)return
  if(S.mode!=='edit'||pageLocked()){toast(tt("편집 모드로 전환"));return}
  const p=curPage()
  if(!p)return
  if(isRowPage(p)){const dbp=dbPageOf(p.parent),np=dbp&&dbp.db.props.find((x)=>x.type==='number'&&/tiempo|time|horas|minutos|min/i.test(x.name))
    if(np){commit(()=>{const cur=numOf(p,np)||0;setPropVal(p,np,cur+mins)})
      toast(tt("{n}분을 기록했습니다",{n:mins}));return}}
  if(p.db)return
  const s=new Date(startEpoch||Date.now()-ms),e=new Date((startEpoch||Date.now()-ms)+ms)
  const hm=(d)=>`${pad2(d.getHours())}:${pad2(d.getMinutes())}`
  commit(()=>{p.blocks.push(newBlock('p',{html:escapeHtml(`⏱ ${hm(s)}–${hm(e)} · ${mins} min`)}));p.updated=nowIso()})
  toast(tt("{n}분을 기록했습니다",{n:mins}))}
function extFmtClock(sec){sec=Math.max(0,Math.floor(sec));const m=Math.floor(sec/60),s=sec%60,hr=Math.floor(m/60)
  return hr?`${hr}:${pad2(m%60)}:${pad2(s)}`:`${pad2(m)}:${pad2(s)}`}
function extTimerEnsure(){if(TM.el)return
  TM.el=h('div',{class:'ext-timer',hidden:true})
  document.body.append(TM.el)}
function extTimerSyncTick(){clearInterval(TM.tickId);TM.tickId=0
  if(TM.running)TM.tickId=setInterval(()=>extRenderTimer(true),1000)}
function extTimerFinishPomo(){const wasWork=TM.phase==='work',ms=extTimerElapsed(),st=TM.startedAt||Date.now()-ms
  TM.running=false;TM.elapsedMs=0;TM.startedAt=0
  TM.phase=wasWork?'break':'work'
  extSaveTimer();extTimerSyncTick()
  extBeep()
  const msg=wasWork?tt("포모도로 완료! 5분간 휴식하세요."):tt("휴식이 끝났습니다. 작업을 시작할 준비가 되었습니다.")
  toast(msg,5000)
  if('Notification'in window&&Notification.permission==='granted'){try{new Notification('⏱ '+msg)}catch{}}
  if(wasWork&&TM.logOnStop)extLogElapsed(ms,st)
  extRenderTimer()}
function extRenderTimer(fromTick=false){extTimerEnsure()
  if(!TM.open){TM.el.hidden=true;return}
  const elap=extTimerElapsed(),durMs=(TM.phase==='work'?TM.mins:5)*60000
  if(TM.mode==='pomo'&&TM.running&&elap>=durMs){extTimerFinishPomo();return}
  const shownSec=TM.mode==='pomo'?Math.ceil(Math.max(0,durMs-elap)/1000):Math.floor(elap/1000)
  if(fromTick&&TM.el.querySelector('.ext-tm-clock')){TM.el.querySelector('.ext-tm-clock').textContent=extFmtClock(shownSec);return}
  TM.el.hidden=false
  const toggleRun=()=>{if(TM.running){const tot=extTimerElapsed(),st=TM.startedAt||Date.now()-tot
      TM.running=false;TM.elapsedMs=tot;TM.startedAt=0
      if(TM.logOnStop&&TM.mode==='sw')extLogElapsed(tot,st)}
    else{TM.running=true;TM.startedAt=Date.now()}
    extSaveTimer();extTimerSyncTick();extRenderTimer()}
  const reset=()=>{const tot=extTimerElapsed(),st=TM.startedAt||Date.now()-tot
    if(TM.logOnStop&&tot>=60000&&!(TM.mode==='pomo'&&TM.phase==='break'))extLogElapsed(tot,st)
    TM.running=false;TM.elapsedMs=0;TM.startedAt=0;TM.phase='work'
    extSaveTimer();extTimerSyncTick();extRenderTimer()}
  const minsInp=TM.mode==='pomo'?h('input',{type:'number',min:'15',max:'60',value:String(TM.mins),'aria-label':tt("분", null, "ext"),onchange:()=>{TM.mins=Math.max(15,Math.min(60,Number(minsInp.value)||25));minsInp.value=String(TM.mins);extSaveTimer();extRenderTimer()}}):null
  const ckLog=h('input',{type:'checkbox'});ckLog.checked=TM.logOnStop
  ckLog.addEventListener('change',()=>{TM.logOnStop=ckLog.checked;extSaveTimer()})
  TM.el.replaceChildren(
  h('div',{class:'ext-tm-hd'},
  h('div',{class:'ext-tm-tabs'},
  h('button',{type:'button',class:TM.mode==='pomo'?'on':'',onclick:()=>{TM.mode='pomo';TM.running=false;TM.elapsedMs=0;TM.phase='work';extSaveTimer();extTimerSyncTick();extRenderTimer()}},tt("포모도로")),
  h('button',{type:'button',class:TM.mode==='sw'?'on':'',onclick:()=>{TM.mode='sw';TM.running=false;TM.elapsedMs=0;extSaveTimer();extTimerSyncTick();extRenderTimer()}},tt("스톱워치"))
  ),
  h('button',{type:'button',class:'ext-tm-close',title:tt("닫기"),onclick:()=>{TM.open=false;extSaveTimer();extRenderTimer()}},'✕')
  ),
  h('div',{class:'ext-tm-clock'},extFmtClock(shownSec)),
  TM.mode==='pomo'?h('div',{class:'ext-tm-phase'},TM.phase==='work'?tt("집중 ({n}분)",{n:TM.mins}):tt("휴식 (5분)")):null,
  h('div',{class:'ext-tm-acts'},
  h('button',{type:'button',class:'primary',onclick:toggleRun},TM.running?tt("일시정지"):tt("시작")),
  h('button',{type:'button',onclick:reset},tt("초기화"))
  ),
  minsInp?h('div',{class:'ext-tm-cfg'},h('span',null,tt("집중 시간(분):")),minsInp):null,
  h('label',{class:'ext-tm-log'},ckLog,tt("중지할 때 시간 기록"))
  )}
function extOpenTimer(){TM.open=!TM.open;extSaveTimer();extTimerSyncTick();extRenderTimer()}

function extFmtBytes(n){if(n<1024)return n+' B';if(n<1048576)return(n/1024).toFixed(1)+' KB';return(n/1048576).toFixed(2)+' MB'}
function extJsonBackup(){const d=new Date(),p=(n)=>String(n).padStart(2,'0')
  const stamp=`${d.getFullYear()}${p(d.getMonth()+1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`
  const slug=(S.doc.title||'notes').replace(/[^\w-]+/g,'-').slice(0,40)||'notes'
  extDownloadBlob(`offidia-${slug}-${stamp}.json`,docText(S.doc),'application/json;charset=utf-8')
  toast(tt("백업을 다운로드했습니다"))}
function extOpenCleanup(){const compute=()=>{const docBytes=utf8(docText(S.doc)).length
    const refBlob=JSON.stringify({pages:S.doc.pages,templates:templatesOf(),trash:trashOf(),history:historyOf(),icon:S.doc.icon,emojis:S.doc.emojis})
    const assets=Object.entries(S.doc.assets||{}).map(([k,v])=>({k,size:utf8(str(v)).length,used:refBlob.includes('asset:'+k)})).sort((a,b)=>b.size-a.size)
    const assetBytes=assets.reduce((a,x)=>a+x.size,0),unused=assets.filter((x)=>!x.used)
    const hList=historyOf(),hBytes=histBytes(),tList=trashOf(),tBytes=tList.length?utf8(JSON.stringify(tList)).length:0
    return{docBytes,assets,assetBytes,unused,hList,hBytes,tList,tBytes}}
  const body=h('div',{class:'ext-clean'})
  const daysInp=h('input',{type:'number',min:'1',max:'3650',value:'30'})
  const paint=()=>{const st=compute()
    body.replaceChildren(
    h('div',{class:'ext-clean-grid'},
    h('div',{class:'ext-clean-card'},h('small',null,tt("문서 JSON")),h('b',null,extFmtBytes(st.docBytes))),
    h('div',{class:'ext-clean-card'},h('small',null,tt("첨부 파일", null, "ext")+` (${st.assets.length})`),h('b',null,extFmtBytes(st.assetBytes))),
    h('div',{class:'ext-clean-card'},h('small',null,tt("버전 기록", null, "ext")+` (${st.hList.length})`),h('b',null,extFmtBytes(st.hBytes))),
    h('div',{class:'ext-clean-card'},h('small',null,tt("휴지통")+` (${st.tList.length})`),h('b',null,extFmtBytes(st.tBytes)))
    ),
    st.assets.length?h('div',null,h('div',{class:'sec'},tt("용량이 큰 첨부 파일 상위 10개")),h('div',{class:'ext-clean-assets'},st.assets.slice(0,10).map((a)=>h('div',{class:'ext-clean-arow'},h('span',{class:'k',title:a.k},a.k),h('span',null,extFmtBytes(a.size)),h('span',{class:'st'+(a.used?'':' unused')},a.used?tt("사용 중"):tt("미사용")))))):null,
    h('div',{class:'ext-clean-acts'},
    h('span',{class:'faint'},tt("다음 일수보다 오래된 기록 지우기:")),daysInp,
    h('button',{type:'button',onclick:async()=>{if(!needEdit())return
        const d=Math.max(1,Number(daysInp.value)||30),lim=Date.now()-d*864e5
        if(!(await modal({title:tt("확인", null, "modal"),body:tt("{what}을(를) 영구히 삭제합니다. 계속할까요?",{what:tt("버전 기록", null, "ext")+' > '+d+' '+tt("일", null, "ext")}),actions:[{label:tt("취소")},{label:tt("삭제"),value:true,danger:true}]})))return
        if(dropSnapshots((s)=>Date.parse(s.at)<lim))toast(tt("기록을 지웠습니다"))
        paint()}},tt("오래된 기록 지우기")),
    h('button',{type:'button',class:'danger',disabled:!st.hList.length,onclick:async()=>{if(!needEdit())return
        if(!(await modal({title:tt("확인", null, "modal"),body:tt("{what}을(를) 영구히 삭제합니다. 계속할까요?",{what:tt("버전 기록", null, "ext")}),actions:[{label:tt("취소")},{label:tt("삭제"),value:true,danger:true}]})))return
        if(dropSnapshots(()=>true))toast(tt("기록을 지웠습니다"))
        paint()}},tt("모든 기록 비우기")),
    h('button',{type:'button',class:'danger',disabled:!st.tList.length,onclick:async()=>{if(!needEdit())return
        if(!(await modal({title:tt("확인", null, "modal"),body:tt("{what}을(를) 영구히 삭제합니다. 계속할까요?",{what:tt("휴지통")}),actions:[{label:tt("취소")},{label:tt("삭제"),value:true,danger:true}]})))return
        if(purgeTrash(st.tList.map((t)=>t.id)))toast(tt("휴지통을 비웠습니다"))
        paint()}},tt("휴지통 비우기")),
    h('button',{type:'button',class:'danger',disabled:!st.unused.length,onclick:async()=>{if(!needEdit())return
        if(!st.unused.length){toast(tt("사용하지 않는 첨부 파일이 없습니다"));return}
        if(!(await modal({title:tt("확인", null, "modal"),body:tt("{what}을(를) 영구히 삭제합니다. 계속할까요?",{what:st.unused.length+' '+tt("첨부 파일", null, "ext")}),actions:[{label:tt("취소")},{label:tt("삭제"),value:true,danger:true}]})))return
        for(const a of st.unused)delete S.doc.assets[a.k]
        pruneBlobUrls();quietTouch()
        toast(tt("사용하지 않는 첨부 파일 {n}개를 삭제했습니다",{n:st.unused.length}))
        paint()}},tt("사용하지 않는 첨부 파일 삭제")+` (${st.unused.length})`)
    )
    )}
  paint()
  modal({title:tt("용량 및 정리"),body,actions:[{label:tt("닫기"),primary:true}]})}
async function extToggleLang() {
  const nextEs = !EXT_ES_ON
  if (!(await modal({ title: nextEs ? 'Idioma: Español' : 'Language: English', body: nextEs ? '¿Recargar la página para aplicar el idioma?' : 'Reload page to apply language change?', actions: [{ label: tt('취소') }, { label: nextEs ? 'Recargar' : 'Reload', value: true, primary: true }] }))) return
  await uiSettingReload(EXT_ES_KEY, nextEs ? 1 : null)
}
function extToolItems(anchor){const p=curPage(),hasTgs=!!(p&&!p.db&&p.blocks.some(isToggle))
  return[{section:tt("도구", null, "ext")},hasTgs&&{label:tt("모든 토글 접기"),icon:'▸',hint:'Alt+Shift+C',action:()=>extSetToggles('collapse')},hasTgs&&{label:tt("모든 토글 펼치기"),icon:'▾',hint:'Alt+Shift+E',action:()=>extSetToggles('expand')},hasTgs&&{label:tt("마지막 토글만 열어 두기"),icon:'↴',hint:'Alt+Shift+L',action:()=>extSetToggles('last')},p&&!p.db&&{label:tt("개요 (Outline)"),icon:'☰',hint:'Alt+Shift+O',toggle:EXT.outline,action:()=>{extToggleOutline();openMoreMenu(anchor)}},{label:tt("페이지에서 찾기"),icon:'🔍',hint:'Ctrl+F',action:()=>extOpenFind(false)},{label:tt("빠른 메모"),icon:'✎',hint:'Alt+Shift+N',action:extOpenCapture},{label:tt("전체 할 일"),icon:'☑',hint:'Alt+Shift+T',action:()=>extOpenTodos(anchor)},{label:tt("태그"),icon:'#',action:()=>extOpenTags(anchor)},{label:tt("타이머"),icon:'⏱',hint:'Alt+Shift+P',toggle:TM.open,action:()=>{extOpenTimer();openMoreMenu(anchor)}},innerWidth>=760&&{label:tt("좌우로 분할하여 열기…"),icon:'◫',hint:'Alt+Shift+V',action:()=>extPickSplitPage(anchor,(pid)=>extOpenSplit(pid,'v'))},innerWidth>=760&&{label:tt("위아래로 분할하여 열기…"),icon:'⊟',hint:'Alt+Shift+H',action:()=>extPickSplitPage(anchor,(pid)=>extOpenSplit(pid,'h'))},{label:tt("용량 및 정리"),icon:'📦',action:extOpenCleanup},{label:tt("데이터 백업 (.json)"),icon:'💾',action:extJsonBackup},{label:EXT_ES_ON?'Idioma: Español (cambiar a English)':'Language: English (switch to Español)',icon:'🌐',action:extToggleLang},].filter(Boolean)}
function extKey(e){if(e.isComposing||e.keyCode===229)return
  const c=e.code
  if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&(c==='KeyF'||c==='KeyH')){const ae=document.activeElement
    const blocked=ae&&((ae.matches&&ae.matches('input,textarea,select')&&!ae.closest('.ext-find'))||ae.closest('.modal-back,.menu,.dbpop,.ai-panel'))
    if(blocked)return
    e.preventDefault();e.stopPropagation();extOpenFind(c==='KeyH');return}
  if(e.altKey&&e.shiftKey&&!e.ctrlKey&&!e.metaKey){const hit=(fn)=>{e.preventDefault();e.stopPropagation();fn()}
    if(c==='KeyN')return hit(extOpenCapture)
    if(c==='KeyC')return hit(()=>extSetToggles('collapse'))
    if(c==='KeyE')return hit(()=>extSetToggles('expand'))
    if(c==='KeyL')return hit(()=>extSetToggles('last'))
    if(c==='KeyT')return hit(()=>extOpenTodos(ui.extTodoBtn))
    if(c==='KeyO')return hit(extToggleOutline)
    if(c==='KeyV')return hit(()=>extToggleSplitDir('v'))
    if(c==='KeyH')return hit(()=>extToggleSplitDir('h'))
    if(c==='KeyP')return hit(extOpenTimer)}}
function extInit(){if(EXT.inited)return
  EXT.inited=true
  EXT.outline=!!lsGet('offidia:outline',false)
  const sp=lsGet(extSplitKey(),null)
  if(sp&&sp.id&&pageById(sp.id))Object.assign(EXT.split,{id:sp.id,dir:sp.dir==='h'?'h':'v',ratio:Number(sp.ratio)||50})
  const _renderAll=renderAll
  renderAll=function(...a){const r=_renderAll.apply(this,a);extAfterRender();return r}
  const _renderBlocks=renderBlocks
  renderBlocks=function(...a){const r=_renderBlocks.apply(this,a);extAfterRender();return r}
  const _viewRows=viewRows
  viewRows=function(dbp,view,query=''){return extFilterQuickRows(dbp,view,_viewRows.call(this,dbp,view,query))}
  const _refreshDb=refreshDb
  refreshDb=function(...a){const r=_refreshDb.apply(this,a);extAfterRender();return r}
  document.addEventListener('paste',extDbPaste,true)
  changeHooks.push(()=>{clearTimeout(EXT.changeTimer);EXT.changeTimer=setTimeout(()=>extAfterRender(),250)})
  ui.scroller.addEventListener('scroll',()=>{if(!EXT.olTimer)EXT.olTimer=requestAnimationFrame(()=>{EXT.olTimer=0;extOutlineScroll()})},{passive:true})
  ui.scroller.addEventListener('click',extTagClick,true)
  ui.scroller.addEventListener('click',extCodeClick,true)
  extLoadTimer();extTimerSyncTick();if(TM.open)extRenderTimer()
  window.addEventListener('resize',()=>{if(EXT.split.id)extSyncSplit()})
  window.addEventListener('keydown',extKey,true)
  SHORTCUTS.push([tt("추가 기능"),[[tt("페이지에서 찾기"),'Ctrl+F'],[tt("페이지에서 바꾸기"),'Ctrl+H'],[tt("빠른 메모"),'Alt+Shift+N'],[tt("모든 토글 접기"),'Alt+Shift+C'],[tt("모든 토글 펼치기"),'Alt+Shift+E'],[tt("마지막 토글만 열어 두기"),'Alt+Shift+L'],[tt("개요 (Outline)"),'Alt+Shift+O'],[tt("전체 할 일"),'Alt+Shift+T'],[tt("좌우 분할"),'Alt+Shift+V'],[tt("위아래 분할"),'Alt+Shift+H'],[tt("타이머"),'Alt+Shift+P']]])
  extAfterRender()}
/* ===== /offidia-ext ===== */
