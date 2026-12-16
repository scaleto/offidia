// ===================================================================
// B. 상태: 실행 취소, 타이핑 런, 블록/페이지 트리 도우미, 캐럿
// ===================================================================
const S = {
  doc: null, pageId: null, mode: 'view',
  rev: 0, savedRev: 0, // rev는 변경마다 증가, savedRev는 디스크(또는 다운로드)에 반영된 rev
  undo: [], redo: [], run: null, runTimer: 0,
  expanded: new Set(),
  carried: null, // 묻지 않고 이어 와서 이 HTML 파일에 없던 문서: { from, cloud } — 위쪽 [버리기]로 이 파일의 문서로 돌아간다(discardCarried)
  detached: false, // 문서 메뉴 "새 문서"로 시작한, 이 HTML 파일과 따로인 새 문서: 저장은 새 파일이나 클라우드에 한다(startNewDocument)
}
const dirty = () => S.rev !== S.savedRev
const EMPTY_PAGES = Object.freeze([])
const P_IDX = { rev: -1, doc: null, pages: null, len: -1, byId: new Map(), children: new Map(), rows: new Map(), hasCols: new Set() }
let _colsDirty = true
const invalidatePageIndex = () => { P_IDX.rev = -1; _uaCache.rev = -1 }
function pageIndex() {
  const pages = S.doc && S.doc.pages
  if (!pages) return P_IDX
  if (P_IDX.rev === S.rev && P_IDX.doc === S.doc && P_IDX.pages === pages && P_IDX.len === pages.length) return P_IDX
  const byId = new Map(), children = new Map(), rows = new Map()
  const scanCols = _colsDirty || P_IDX.doc !== S.doc || P_IDX.pages !== pages
  const hasCols = scanCols ? new Set() : P_IDX.hasCols
  for (let i = 0; i < pages.length; i++) {
    const p = pages[i]
    byId.set(p.id, p)
    const pid = p.parent ?? null
    let ch = children.get(pid)
    if (!ch) { ch = []; children.set(pid, ch) }
    ch.push(p)
    if (pid && !p.tpl) {
      let r = rows.get(pid)
      if (!r) { r = []; rows.set(pid, r) }
      r.push(p)
    }
    if (scanCols && Array.isArray(p.blocks)) {
      for (let j = 0; j < p.blocks.length; j++) {
        const t = p.blocks[j].type
        if (t === 'columns' || t === 'column') { hasCols.add(p); break }
      }
    }
  }
  if (scanCols) _colsDirty = false
  P_IDX.rev = S.rev; P_IDX.doc = S.doc; P_IDX.pages = pages; P_IDX.len = pages.length
  P_IDX.byId = byId; P_IDX.children = children; P_IDX.rows = rows; P_IDX.hasCols = hasCols
  return P_IDX
}
const pageById = (id) => pageIndex().byId.get(id)
const curPage = () => pageById(S.pageId) || trashedPage(S.pageId) // 휴지통의 페이지는 읽기 전용으로만 열린다
const blockIndex = (id, page = curPage()) => page.blocks.findIndex((b) => b.id === id)
const blockById = (id, page = curPage()) => page.blocks.find((b) => b.id === id)
const indentOf = (b) => (b && b.indent) || 0
function setIndent(b, n) { n = Math.max(0, Math.min(8, n)); if (n) b.indent = n; else delete b.indent }
/** blocks[i]와 그 자손(더 깊이 들여쓴 뒤따르는 블록)의 끝(배타). */
function subtreeEnd(blocks, i) {
  const ind = indentOf(blocks[i])
  let j = i + 1
  while (j < blocks.length && indentOf(blocks[j]) > ind) j++
  return j
}
const childPages = (id) => (pageIndex().children.get(id ?? null) || EMPTY_PAGES).slice()
function pageDescendants(id) {
  const out = []
  const walk = (pid) => { for (const c of childPages(pid)) { out.push(c); walk(c.id) } }
  walk(id)
  return out
}
function ancestors(page) {
  const out = [], seen = new Set()
  for (let q = pageById(page.parent); q && !seen.has(q.id); q = pageById(q.parent)) { out.unshift(q); seen.add(q.id) }
  return out
}

// ---- 변경 알림과 실행 취소 ----------------------------------------------------
const changeHooks = []
/** p: 수정 시각을 움직일 페이지(기본은 지금 페이지. 할 일 모음처럼 다른 페이지를 고치는 곳은 그 페이지를 준다) */
function touched(p = curPage()) {
  S.rev++
  invalidatePageIndex()
  const t = nowIso()
  S.doc.modified = t
  if (p && !pageLocked(p)) p.updated = t // 잠긴 페이지는 내용이 바뀌지 않는다(가져오기·하위 페이지 추가처럼 다른 곳을 바꾸는 일로 수정 시각이 움직이지 않게)
  for (const fn of changeHooks) fn()
}
function snapshot() {
  return { pages: JSON.stringify(S.doc.pages), title: S.doc.title, icon: S.doc.icon, home: S.doc.home, pageId: S.pageId, caret: captureCaret(), sel: BS.ids.slice(), x: extraSnap() }
}
function checkpoint() {
  S.undo.push(snapshot())
  if (S.undo.length > 200) S.undo.shift()
  S.redo.length = 0
}
function endRun() { S.run = null; clearTimeout(S.runTimer) }
/**
 * 타이핑 런: 한 편집 영역에서 구조 변경 없이 이어지는 입력. 첫 입력에서 한 번만 체크포인트를 찍고
 * 그 뒤로는 제자리에서 바꾼다. 쉬거나(1초), 다른 곳으로 가거나, 구조 변경이 오면 닫힌다.
 * 런 하나 = 실행 취소 한 번.
 */
let preInput = null // beforeinput 때의 캐럿 { key, offset }: 런의 실행 취소 지점은 첫 글자가 들어가기 전의 캐럿을 가진다
/** 런을 연다. 모델을 바꾸기 **전에** 불러야 첫 입력이 실행 취소 지점에 섞이지 않는다(이미 열린 런이면 아무 일도 없다). */
function beginRun(key) {
  const pre = preInput
  preInput = null
  if (S.run === key) return
  endRun()
  checkpoint()
  if (pre && pre.key === key) S.undo[S.undo.length - 1].caret = pre
  S.run = key
}
function noteInput(key) {
  beginRun(key)
  clearTimeout(S.runTimer)
  S.runTimer = setTimeout(endRun, 1000)
  touched()
}
/** 구조 변경 하나 = 실행 취소 한 번. focus: [편집키, 오프셋|'end'], page: 바뀐 페이지(수정 시각, 기본은 지금 페이지) */
function commit(fn, { render = true, focus = null, page } = {}) {
  endRun()
  checkpoint()
  const depW = depWatch() // 종속성: 날짜가 바뀐 행의 후행을 같은 실행 취소 단계에서 옮긴다
  fn()
  invalidatePageIndex()
  depSettle(depW)
  const pi = pageIndex(), cp = curPage()
  if (_colsDirty) {
    for (const pg of S.doc.pages) if (Array.isArray(pg.blocks)) { if (tidyColumns(pg.blocks)) pi.hasCols.add(pg); else pi.hasCols.delete(pg) }
    _colsDirty = false
  } else {
    if (cp && Array.isArray(cp.blocks)) { if (tidyColumns(cp.blocks)) pi.hasCols.add(cp); else pi.hasCols.delete(cp) }
    for (const pg of [...pi.hasCols]) if (pg !== cp && Array.isArray(pg.blocks)) { if (!tidyColumns(pg.blocks)) pi.hasCols.delete(pg) }
  }
  touched(page)
  if (render) renderAll()
  if (focus) focusEditable(focus[0], focus[1])
}
function restore(snap) {
  peekBeforeRestore(snap)
  BS.ids = []
  S.doc.pages = JSON.parse(snap.pages)
  _colsDirty = true
  invalidatePageIndex()
  pruneBlobUrls()
  extraRestore(snap.x)
  S.doc.title = snap.title
  S.doc.icon = str(snap.icon)
  S.doc.home = snap.home
  const target = pageById(snap.pageId) ? snap.pageId : pageById(S.pageId) ? S.pageId : S.doc.home
  if (target !== S.pageId) { S.pageId = target; setHash(target, true) }
  touched()
  renderAll()
  if (snap.caret) focusEditable(snap.caret.key, snap.caret.offset)
  else if (snap.sel && snap.sel.length && S.mode === 'edit') selectBlocks(snap.sel) // 블록을 골라 놓고 한 조작: 고른 것을 되살린다
}
function undo() { endRun(); const s = S.undo.pop(); if (!s) return; S.redo.push(snapshot()); restore(s) }
function redo() { endRun(); const s = S.redo.pop(); if (!s) return; S.undo.push(snapshot()); restore(s) }

