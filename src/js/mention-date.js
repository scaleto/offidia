// ---- 날짜 멘션 · 알림 ----------------------------------------------------------------
// 글 안의 날짜는 <time data-date="YYYY-MM-DD[THH:MM]" [data-remind="1d"]>2026년 12월 25일</time>.
// 문서에는 늘 온전한 날짜 글자를 담고(다른 도구가 읽기 쉽게), 그릴 때 "오늘 · 내일 · 12월 25일" 같은 상대 표기로 바꿔 보여 준다.
// 편집 모드에서는 한 덩어리(contenteditable=false)이고, 누르면 달력 팝오버가 열린다.
// 알림(data-remind): 기준 시각(시간이 없으면 그날 오전 9시)에서 얼마나 앞서 알릴지. 확인 여부는 문서가 아니라 이 브라우저에 둔다.
const REMIND_MIN = { '0': 0, '5m': 5, '10m': 10, '15m': 15, '30m': 30, '1h': 60, '2h': 120, '1d': 1440, '2d': 2880, '1w': 10080 }
// [값, 화면 글] — 값('0', '1d' …)은 문서의 data-remind에 저장되는 키라 그대로 둔다. 'remind' 맥락: "~ 전에 알림"(지난 시각 "~ 전"과 다르게 옮긴다)
const REMIND_DAY = [['0', tt('당일 (오전 9시)')], ['1d', tt('하루 전 (오전 9시)')], ['2d', tt('이틀 전 (오전 9시)')], ['1w', tt('일주일 전 (오전 9시)')]]
const REMIND_TIME = [['0', tt('정각')], ['5m', tt('{n}분 전', { n: 5 }, 'remind')], ['10m', tt('{n}분 전', { n: 10 }, 'remind')], ['15m', tt('{n}분 전', { n: 15 }, 'remind')], ['30m', tt('{n}분 전', { n: 30 }, 'remind')],
  ['1h', tt('{n}시간 전', { n: 1 }, 'remind')], ['2h', tt('{n}시간 전', { n: 2 }, 'remind')], ['1d', tt('하루 전', null, 'remind')], ['2d', tt('이틀 전', null, 'remind')]]
function validDateAttr(v) {
  v = str(v)
  const m = v.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/)
  if (!m) return null
  const d = new Date(+m[1], +m[2] - 1, +m[3])
  if (d.getFullYear() !== +m[1] || d.getMonth() !== +m[2] - 1 || d.getDate() !== +m[3]) return null
  return !m[4] || (+m[4] < 24 && +m[5] < 60) ? v : null
}
const REPEAT_OPTS = [['', tt('없음')], ['d', tt('매일')], ['w', tt('매주')], ['m', tt('매월')], ['y', tt('매년')]]
const validRepeat = (v) => (v === 'd' || v === 'w' || v === 'm' || v === 'y' ? v : null)
const validRemind = (v, iso) => ((iso.includes('T') ? REMIND_TIME : REMIND_DAY).some(([k]) => k === v) ? v : null)
function dbDateStart(v) { const r = dateRange(v); return r ? validDateAttr(r.start) : null }
function dbDateRemind(row, p) {
  if (!row || !p || p.type !== 'date' || !isObj(row.reminds)) return null
  const iso = dbDateStart(propVal(row, p))
  return iso ? validRemind(row.reminds[p.id], iso) : null
}
function setDbDateRemind(row, p, rm) {
  if (!row || !p || p.type !== 'date') return
  const iso = dbDateStart(propVal(row, p))
  const v = iso && rm ? validRemind(rm, iso) || '0' : null
  if (v) { if (!isObj(row.reminds)) row.reminds = {}; row.reminds[p.id] = v }
  else if (isObj(row.reminds)) { delete row.reminds[p.id]; if (!Object.keys(row.reminds).length) delete row.reminds }
  row.updated = nowIso()
}
function dbDateRepeat(row, p) {
  if (!row || !p || p.type !== 'date' || !isObj(row.repeats)) return null
  const iso = dbDateStart(propVal(row, p))
  return iso ? validRepeat(row.repeats[p.id]) : null
}
function setDbDateRepeat(row, p, rep) {
  if (!row || !p || p.type !== 'date') return
  const iso = dbDateStart(propVal(row, p))
  const v = iso && rep ? validRepeat(rep) : null
  if (v) { if (!isObj(row.repeats)) row.repeats = {}; row.repeats[p.id] = v }
  else if (isObj(row.repeats)) { delete row.repeats[p.id]; if (!Object.keys(row.repeats).length) delete row.repeats }
  row.updated = nowIso()
}
/** 정화: 믿을 수 없는 <time> → 깨끗한 날짜 칩(속성은 날짜·알림·반복만, 글자는 온전한 날짜). 날짜가 아니면 null. */
function cleanDateChip(src) {
  const iso = validDateAttr(src.getAttribute('data-date'))
  if (!iso) return null
  const el = INERT.createElement('time')
  el.setAttribute('data-date', iso)
  const rm = validRemind(src.getAttribute('data-remind'), iso)
  if (rm) el.setAttribute('data-remind', rm)
  const rep = validRepeat(src.getAttribute('data-repeat'))
  if (rep) el.setAttribute('data-repeat', rep)
  el.textContent = fmtDate(iso)
  return el
}
const isoToDate = (iso) => { const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/); return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)) }
const plusDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
const timeLabel = (hm) => { const [hh, mm] = hm.split(':').map(Number); return fmtHM(hh, mm) }
/** 상대 표기: 오늘 · 내일 · 어제 · 12월 25일 · (다른 해면) 2027년 1월 3일, 시간이 있으면 뒤에 "오후 3:00" (영어: Today · Dec 25 · Jan 3, 2027 · 3:00 PM) */
function dateLabel(iso, now = new Date()) {
  const d = isoToDate(iso)
  const diff = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5)
  const day = diff === 0 ? tt('오늘') : diff === 1 ? tt('내일') : diff === -1 ? tt('어제')
    : d.getFullYear() !== now.getFullYear() ? fmtYMD(d.getFullYear(), d.getMonth() + 1, d.getDate()) : fmtMD(d.getMonth() + 1, d.getDate())
  return iso.includes('T') ? `${day} ${timeLabel(iso.slice(11))}` : day
}
const remindAt = (iso, rm) => new Date(isoToDate(iso.includes('T') ? iso : iso + 'T09:00').getTime() - REMIND_MIN[rm] * 60000)
const remindText = (iso, rm) => ((iso.includes('T') ? REMIND_TIME : REMIND_DAY).find(([k]) => k === rm) || ['', ''])[1]
/** 날짜 칩을 지금 날짜 기준으로 꾸민다(상대 표기, 알림 표시, 편집 모드에서는 한 덩어리). 날이 바뀌면 다시 부른다. */
function decorateDates(root, edit = S.mode === 'edit') {
  const now = new Date()
  for (const t of root.querySelectorAll('time[data-date]')) {
    const iso = validDateAttr(t.getAttribute('data-date'))
    if (!iso) continue
    const label = dateLabel(iso, now)
    if (t.textContent !== label) t.textContent = label
    const rm = validRemind(t.getAttribute('data-remind'), iso)
    t.classList.add('date-chip')
    t.classList.toggle('remind', !!rm)
    t.classList.toggle('due', !!rm && remindAt(iso, rm) <= now)
    const title = fmtDate(iso) + (rm ? ' · ' + tt('알림: {when}', { when: remindText(iso, rm) }) : '')
    if (t.title !== title) t.title = title
    if (edit && t.contentEditable !== 'false') t.contentEditable = 'false'
  }
  for (const s of root.querySelectorAll('.db-date[data-remind-date]')) {
    const iso = validDateAttr(s.dataset.remindDate), rm = iso && validRemind(s.dataset.remind, iso)
    if (rm) s.classList.toggle('due', remindAt(iso, rm) <= now)
  }
}
/** '@' 뒤에 친 글자 → 날짜. 2026-12-25 · 2026.12.25 · 2026년 12월 25일 · 12/25 · 12월 25일 · 오늘/내일/어제/모레,
 *  영어 today/tomorrow/yesterday · Dec 25 · December 25 · Dec 25, 2026, 중국어 今天/明天/昨天/后天/前天 · 12月25日 · 2026年12月25日,
 *  일본어 今日/明日/昨日/明後日/一昨日(가나 きょう/あした/あす/きのう/あさって/おととい도) · 12月25日
 *  — 화면 언어와 상관없이 모두 알아듣는다. 뒤에 " 15:00"을 붙일 수 있다. */
// [한국어, 날 수, 영어, 중국어, 일본어(띄어 쓴 여러 낱말)]
const DAY_WORDS = [['오늘', 0, 'today', '今天', '今日 きょう'], ['내일', 1, 'tomorrow', '明天', '明日 あした あす'], ['어제', -1, 'yesterday', '昨天', '昨日 きのう'], // i18n-ignore — 입력을 알아듣는 낱말
  ['모레', 2, '', '后天', '明後日 あさって'], ['그저께', -2, '', '前天', '一昨日 おととい']] // i18n-ignore — 입력을 알아듣는 낱말
/** 메뉴에 보일 이름(DAY_WORDS의 날 수 → 화면 언어) */
const dayWordLabel = (d) => (d === 0 ? tt('오늘') : d === 1 ? tt('내일') : d === -1 ? tt('어제') : d === 2 ? tt('모레') : tt('그저께'))
const EN_MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
/** 영어 달 이름(앞 세 글자 이상): 'dec' · 'dec.' · 'december' → 12, 아니면 0 */
const enMonthOf = (w) => { w = str(w).toLowerCase().replace(/\.$/, ''); return w.length >= 3 ? EN_MONTHS.findIndex((m) => m.startsWith(w)) + 1 : 0 }
function parseMentionDate(s, now = new Date()) {
  s = str(s).trim().toLowerCase()
  let time = ''
  const tm = s.match(/\s+(\d{1,2}):(\d{2})$/)
  if (tm) { time = `T${pad2(tm[1])}:${tm[2]}`; s = s.slice(0, tm.index) }
  let day = ''
  const word = DAY_WORDS.find(([k, , en, zh, ja]) => s === k || (en && s === en) || s === zh || ja.split(' ').includes(s))
  let m
  if (word) day = ymd(plusDays(now, word[1]))
  else if ((m = s.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})\.?$/) || s.match(/^(\d{4})[년年]\s*(\d{1,2})[월月]\s*(\d{1,2})[일日号]?$/))) day = `${m[1]}-${pad2(m[2])}-${pad2(m[3])}`
  else if ((m = s.match(/^(\d{1,2})[-./](\d{1,2})$/) || s.match(/^(\d{1,2})[월月]\s*(\d{1,2})[일日号]?$/))) day = `${now.getFullYear()}-${pad2(m[1])}-${pad2(m[2])}`
  else if ((m = s.match(/^([a-z]+\.?)\s*(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(\d{4}))?$/)) && enMonthOf(m[1])) day = `${m[3] || now.getFullYear()}-${pad2(enMonthOf(m[1]))}-${pad2(m[2])}` // Dec 25 · December 25 · Dec 25, 2026
  return day ? validDateAttr(day + time) : null
}
/** 멘션(@) 메뉴의 날짜 항목. 날짜를 치는 중(@2026-1… · @Dec …)이면 메뉴가 닫히지 않게 안내 항목을 둔다. */
function mentionDateItems(q, ctx) {
  const ql = q.trim().toLowerCase(), now = new Date()
  const item = (label, iso) => ({ date: true, label, icon: '📅', hint: fmtDate(iso), action: () => insertDateChip(ctx, iso) })
  const exact = ql && parseMentionDate(ql, now)
  if (exact) return [item(dateLabel(exact, now), exact)]
  const out = DAY_WORDS.filter(([k, d, en, zh, ja]) => (ql ? k.includes(ql) || (en && en.startsWith(ql)) || zh.includes(ql) || ja.split(' ').some((w) => w.startsWith(ql)) : Math.abs(d) <= 1)).map(([, d]) => item(dayWordLabel(d), ymd(plusDays(now, d))))
  const typingEn = /^[a-z]{3,}\.?(\s[\d,: ]*)?$/.test(ql) && !!enMonthOf(ql.match(/^[a-z]+/)[0])
  if (!out.length && (/^\d[\d\-./년월일年月日号 :]*$/.test(ql) || typingEn)) out.push({ date: true, label: tt('날짜 입력 중…'), icon: '📅', hint: tt('예: 2026-12-25 · 12/25 · 12월 25일 · 내일 15:00'), action: () => {} })
  return out
}
function dateChipClick(e) {
  const chip = e.target.closest && e.target.closest('time[data-date]')
  if (!chip || !ui.page.contains(chip)) return false
  const el = editableOf(chip)
  if (S.mode !== 'edit' || pageLocked() || !el || !el.isContentEditable) return false // 보기 모드·잠긴 페이지·뒤 페이지: 읽기만
  e.preventDefault()
  openDateChipPop(chip)
  return true
}
/** 칩을 누르면: 달력으로 날짜 바꾸기, 시간, 알림, 삭제. 바꿀 때마다 실행 취소 한 번. */
function openDateChipPop(chip) {
  const el = editableOf(chip)
  if (!el || pageLocked()) return
  let view = null // 보고 있는 달의 1일
  const cur = () => (document.contains(chip) ? validDateAttr(chip.getAttribute('data-date')) : null)
  const curRep = () => (document.contains(chip) ? validRepeat(chip.getAttribute('data-repeat')) : null)
  const apply = (iso, rm, rep = curRep()) => {
    if (!cur() || !validDateAttr(iso)) return closePop()
    rm = rm ? validRemind(rm, iso) || '0' : null
    rep = rm && rep ? validRepeat(rep) : null
    domEdit(el, () => {
      chip.setAttribute('data-date', iso)
      if (rm) chip.setAttribute('data-remind', rm); else chip.removeAttribute('data-remind')
      if (rep) chip.setAttribute('data-repeat', rep); else chip.removeAttribute('data-repeat')
    })
    decorateDates(el)
    rebuildPop()
    checkReminders()
  }
  openPop(chip, () => {
    const iso = cur()
    if (!iso) return null
    const day = iso.slice(0, 10), time = iso.slice(11), rm = validRemind(chip.getAttribute('data-remind'), iso), rep = curRep(), sel = isoToDate(day), today = ymd(new Date())
    if (!view) view = new Date(sel.getFullYear(), sel.getMonth(), 1)
    const withTime = (d) => d + (time ? 'T' + time : '')
    const nav = (n) => { view = new Date(view.getFullYear(), view.getMonth() + n, 1); rebuildPop() }
    const grid = h('div', { class: 'dc-grid' }, [0, 1, 2, 3, 4, 5, 6].map((i) => h('span', { class: 'dc-w' }, fmtDow(i))))
    const first = plusDays(view, -view.getDay())
    for (let i = 0; i < 42; i++) {
      const d = plusDays(first, i), k = ymd(d)
      grid.append(h('button', { type: 'button', class: 'dc-day' + (d.getMonth() !== view.getMonth() ? ' out' : '') + (k === today ? ' today' : '') + (k === day ? ' on' : ''),
        onclick: () => { view = null; apply(withTime(k), rm, rep) } }, String(d.getDate())))
    }
    const ck = h('input', { type: 'checkbox' })
    ck.checked = !!time
    ck.addEventListener('change', () => apply(ck.checked ? day + 'T09:00' : day, rm, rep))
    const ti = time ? h('input', { type: 'time', class: 'dc-time', value: time, 'aria-label': tt('시간') }) : null
    if (ti) ti.addEventListener('change', () => { if (/^\d{2}:\d{2}/.test(ti.value)) apply(day + 'T' + ti.value.slice(0, 5), rm, rep) })
    const canNotify = 'Notification' in window && Notification.permission === 'default'
    return h('div', { class: 'dpop' },
      h('div', { class: 'cur-date' }, fmtDate(day) + (time ? ' ' + timeLabel(time) : ''), h('small', null, ' · ' + dateLabel(iso))),
      h('div', { class: 'dc-head' }, popBtn('‹', () => nav(-1), 'x'), h('span', null, fmtYM(view.getFullYear(), view.getMonth() + 1)), popBtn('›', () => nav(1), 'x')),
      grid,
      h('label', { class: 'row' }, ck, ' ' + tt('시간 포함'), ti),
      h('label', { class: 'row' }, h('span', { class: 'lb' }, ico(tt('🔔 알림'))),
        popSel([['', tt('없음')], ...(time ? REMIND_TIME : REMIND_DAY)], rm || '', (v) => apply(iso, v || null, rep))),
      rm ? h('label', { class: 'row' }, h('span', { class: 'lb' }, ico(tt('🔁 반복'))),
        popSel(REPEAT_OPTS, rep || '', (v) => apply(iso, rm, v || null))) : null,
      rm && canNotify ? popBtn(tt('브라우저 알림도 받기…'), () => { Promise.resolve(Notification.requestPermission()).then(() => { rebuildPop(); checkReminders() }, () => {}) }, 'wide') : null,
      h('div', { class: 'acts' },
        popBtn(tt('오늘로'), () => { view = null; apply(withTime(today), rm, rep) }),
        popBtn(tt('🗑 삭제'), () => { closePop(); if (cur()) { domEdit(el, () => chip.remove()); checkReminders(); if (el.isContentEditable) el.focus({ preventScroll: true }) } }, 'danger')))
  }, { cls: 'datepop', focus: '.dc-day.on', onClose: () => {
    // 닫으면 캐럿을 칩 바로 뒤로 돌려놓는다(이어서 글을 쓸 수 있게)
    if (!document.contains(chip) || !el.isContentEditable || S.mode !== 'edit') return
    el.focus({ preventScroll: true })
    const c = document.createRange()
    c.setStartAfter(chip)
    c.collapse(true)
    getSelection().removeAllRanges()
    getSelection().addRange(c)
  } })
}

// 알림: 문서의 모든 날짜 칩을 훑어 기한이 된 것을 앱 안 배너 · 사이드바(🔔 알림, 페이지 옆 점) · (권한이 있으면) 브라우저 알림으로 알린다.
const RM = { all: [], due: [], sig: '', timer: 0, tick: 0 }
const remindSeenKey = () => 'offidia:remind-seen:' + S.doc.docId
const remindSnoozeKey = () => 'offidia:remind-snooze:' + S.doc.docId
function advanceIso(iso, rep, rm, now = Date.now()) {
  const m = str(iso).match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}:\d{2}))?$/)
  if (!m || !rep) return iso
  let y = +m[1], mo = +m[2] - 1, d = +m[3], tm = m[4] ? 'T' + m[4] : ''
  const step = () => {
    if (rep === 'd') d += 1
    else if (rep === 'w') d += 7
    else if (rep === 'm') { mo += 1; y += Math.floor(mo / 12); mo = ((mo % 12) + 12) % 12; const max = new Date(y, mo + 1, 0).getDate(); d = Math.min(d, max) }
    else if (rep === 'y') { y += 1; const max = new Date(y, mo + 1, 0).getDate(); d = Math.min(d, max) }
    const dt = new Date(y, mo, d); y = dt.getFullYear(); mo = dt.getMonth(); d = dt.getDate()
    return `${y}-${pad2(mo + 1)}-${pad2(d)}${tm}`
  }
  let next = step(), guard = 0
  while (rm && remindAt(next, rm).getTime() <= now && ++guard < 5000) next = step()
  return next
}
function extSnoozeMenu(anchor, keys) {
  const now = Date.now(), d = new Date()
  const tom = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 9, 0, 0).getTime()
  const goSnz = (until) => {
    const snz = lsGet(remindSnoozeKey(), {}) || {}
    for (const k of keys) snz[k] = until
    lsSet(remindSnoozeKey(), snz)
    RM.sig = ''
    checkReminders()
    toast(tt('알림을 미뤘습니다'))
  }
  openMenu(anchor.getBoundingClientRect(), [
    { section: tt('다시 알림 기한') },
    { label: tt('15분'), icon: '⏰', action: () => goSnz(now + 15 * 60000) },
    { label: tt('1시간'), icon: '⏰', action: () => goSnz(now + 3600000) },
    { label: tt('내일 오전 9:00'), icon: '⏰', action: () => goSnz(tom) },
  ], { keyboard: true })
}
/** [{ key, pageId, blockId, propId?, iso, rm, repeat, at, text }] — 시간순 */
function collectReminders() {
  const out = [], dup = new Set() // 동기화 블록의 사본처럼 같은 글·같은 날짜는 한 번만
  const tplEd = tplEditIds()
  for (const p of S.doc.pages) if (!p.tpl && !tplEd.has(p.id)) {
    for (const b of p.blocks || []) for (const html of blockHtmls(b)) { // 글 · 캡션 · 표의 칸
      if (typeof html !== 'string' || !html.includes('data-remind')) continue
      const d = INERT.createElement('div')
      d.innerHTML = html
      for (const t of d.querySelectorAll('time[data-date][data-remind]')) {
        const iso = validDateAttr(t.getAttribute('data-date')), rm = iso && validRemind(t.getAttribute('data-remind'), iso)
        if (!rm) continue
        const rep = validRepeat(t.getAttribute('data-repeat'))
        const text = (d.textContent || '').replace(/\s+/g, ' ').trim()
        if (dup.has(`${iso}|${rm}|${text}`)) continue
        dup.add(`${iso}|${rm}|${text}`)
        out.push({ key: `${b.id}|${iso}|${rm}`, pageId: p.id, blockId: b.id, iso, rm, repeat: rep, at: remindAt(iso, rm).getTime(), text: text.length > 60 ? text.slice(0, 60) + '…' : text })
      }
    }
    if (isObj(p.reminds) && isObj(p.props)) {
      const dbp = dbPageOf(p.parent)
      if (dbp) for (const prop of dbp.db.props) {
        if (prop.type !== 'date') continue
        const iso = dbDateStart(p.props[prop.id]), rm = iso && validRemind(p.reminds[prop.id], iso)
        if (!rm) continue
        const rep = isObj(p.repeats) ? validRepeat(p.repeats[prop.id]) : null
        const dbTitle = dbp.title || tt('데이터베이스'), text = `${dbTitle} · ${prop.name}`
        out.push({ key: `db:${p.id}:${prop.id}|${iso}|${rm}`, pageId: p.id, blockId: null, propId: prop.id, iso, rm, repeat: rep, at: remindAt(iso, rm).getTime(), text: text.length > 60 ? text.slice(0, 60) + '…' : text })
      }
    }
  }
  return out.sort((a, b) => a.at - b.at)
}
/** 기한이 된 알림을 다시 계산하고 화면(배너 · 사이드바 · 칩 색)에 반영한다. 확인한 알림·미룬 알림과 30일 넘게 지난 알림은 빼 둔다. */
function checkReminders() {
  if (!S.doc || !ui.remindBtn) return
  const now = Date.now(), seen = lsGet(remindSeenKey(), {}) || {}, snz = lsGet(remindSnoozeKey(), {}) || {}
  RM.all = collectReminders()
  const alive = new Set(RM.all.map((r) => r.key))
  let changed = false, snzChanged = false
  for (const k of Object.keys(snz)) {
    if (!alive.has(k)) { delete snz[k]; snzChanged = true }
    else if (snz[k] <= now) { delete snz[k]; delete seen[k]; snzChanged = true; changed = true }
  }
  RM.due = RM.all.filter((r) => r.at <= now && now - r.at < 30 * 864e5 && seen[r.key] !== 'a' && !(snz[r.key] > now))
  // 브라우저 알림은 알림마다 한 번만
  for (const r of RM.due) {
    if (seen[r.key]) continue
    seen[r.key] = 'n'
    changed = true
    if ('Notification' in window && Notification.permission === 'granted') {
      const p = pageById(r.pageId)
      try { new Notification(`🔔 ${dateLabel(r.iso)} · ` + ((p && p.title) || tt('제목 없음')), { body: r.text, tag: r.key }) } catch { /* 지원하지 않는 환경 */ }
    }
  }
  for (const k of Object.keys(seen)) if (!alive.has(k)) { delete seen[k]; changed = true }
  if (changed) lsSet(remindSeenKey(), Object.keys(seen).length ? seen : null)
  if (snzChanged) lsSet(remindSnoozeKey(), Object.keys(snz).length ? snz : null)
  const sig = RM.due.map((r) => r.key).join(',') + '#' + RM.all.length + '#' + RM.all.filter((r) => r.at > now).length + '#' + ymd(new Date()) + '#' + Object.keys(snz).length
  if (ui.page) decorateDates(ui.page)
  if (sig === RM.sig) return
  RM.sig = sig
  renderReminderUi()
}
function renderReminderUi() {
  const due = RM.due, n = due.length, now = Date.now()
  if (n) {
    const r = due[0], p = pageById(r.pageId)
    ui.remindBanner.replaceChildren(...[h('span', null, svgIcon('bell')),
      h('span', { class: 'grow' }, h('b', null, dateLabel(r.iso)), ' · ' + ((p && p.title) || tt('제목 없음')) + (r.text ? ` — ${r.text}` : '') + (n > 1 ? ' ' + tt('(외 {n}개)', { n: n - 1 }) : '')),
      h('button', { onclick: () => gotoReminder(r) }, tt('열기')),
      n > 1 && h('button', { onclick: (e) => openReminderList(e.currentTarget) }, tt('모두 보기')),
      h('button', { onclick: (e) => extSnoozeMenu(e.currentTarget, due.map((x) => x.key)) }, tt('⏰ 다시 알림')),
      h('button', { class: 'primary', onclick: () => ackReminders(due.map((x) => x.key)) }, tt('확인'))].filter(Boolean))
  } else ui.remindBanner.textContent = ''
  ui.remindBanner.hidden = !n
  const upcoming = RM.all.filter((r) => r.at > now).length
  const detail = n ? tt('기한이 된 알림 {n}개', { n }) : upcoming ? tt('예정된 알림 {n}개', { n: upcoming }) : ''
  ui.remindBtn.title = tt('수신함')
  ui.remindBtn.setAttribute('aria-label', detail ? `${tt('수신함')} · ${detail}` : tt('수신함'))
  ui.remindBadge.hidden = !n
  ui.remindBadge.textContent = n ? String(n) : ''
  markReminderTree()
}
/** 사이드바 트리에서 기한이 된 알림이 있는 페이지(보이지 않으면 가장 가까운 조상)에 점을 찍는다. */
function markReminderTree() {
  if (!ui.tree || !RM.due.length) return
  const nodes = new Map($$('.tnode', ui.tree).map((n) => [n.dataset.id, n]))
  for (const r of RM.due) {
    let p = pageById(r.pageId)
    const seen = new Set()
    while (p && !nodes.has(p.id) && !seen.has(p.id)) { seen.add(p.id); p = pageById(p.parent) }
    const node = p && nodes.get(p.id)
    if (node) { node.classList.add('has-remind'); node.title = tt('기한이 된 알림이 있습니다') }
  }
}
function ackReminders(keys) {
  const seen = lsGet(remindSeenKey(), {}) || {}, snz = lsGet(remindSnoozeKey(), {}) || {}
  const byKey = new Map(RM.all.map((r) => [r.key, r]))
  const roll = []
  for (const k of keys) {
    const r = byKey.get(k)
    if (r && r.repeat) roll.push(r); else seen[k] = 'a'
    if (k in snz) delete snz[k]
  }
  if (roll.length) {
    const now = Date.now()
    commit(() => {
      for (const r of roll) {
        const next = advanceIso(r.iso, r.repeat, r.rm, now), p = pageById(r.pageId)
        if (!p) continue
        if (r.blockId) {
          const b = p.blocks && p.blocks.find((x) => x.id === r.blockId)
          if (b && typeof b.html === 'string') {
            const d = INERT.createElement('div')
            d.innerHTML = b.html
            for (const t of d.querySelectorAll('time[data-date][data-remind]')) {
              if (t.getAttribute('data-date') === r.iso && t.getAttribute('data-remind') === r.rm) {
                t.setAttribute('data-date', next)
                t.textContent = fmtDate(next)
              }
            }
            b.html = sanitizeInline(d.innerHTML)
          }
        } else if (r.propId) {
          const dbp = dbPageOf(p.parent), prop = dbp && propById(dbp, r.propId)
          if (prop) {
            const cur = dateRange(propVal(p, prop))
            let nv = next
            if (cur && cur.end) { const diff = dayDiff(next.slice(0, 10), r.iso.slice(0, 10)); nv = next + '/' + addDays(cur.end, diff) }
            setPropVal(p, prop, nv)
          }
        }
        delete seen[r.key]
      }
    })
  }
  lsSet(remindSeenKey(), Object.keys(seen).length ? seen : null)
  lsSet(remindSnoozeKey(), Object.keys(snz).length ? snz : null)
  RM.sig = ''
  checkReminders()
  renderTree()
}
function gotoReminder(r) {
  if (!pageById(r.pageId)) return
  if (sideNarrow()) setSideHidden(true)
  if (r.pageId !== S.pageId) go(r.pageId)
  if (r.blockId) jumpToBlock(r.blockId)
}
function openReminderList(anchor) {
  const now = Date.now()
  const item = (r) => {
    const p = pageById(r.pageId)
    return {
      label: `${dateLabel(r.iso)} · ` + ((p && p.title) || tt('제목 없음')),
      icon: r.at <= now ? '🔔' : '🕒',
      hint: (r.text || '') + ' (' + tt('알림: {when}', { when: remindText(r.iso, r.rm) }) + (r.repeat ? ' · 🔁' : '') + ')',
      r,
      action: () => gotoReminder(r),
    }
  }
  const due = RM.due, next = RM.all.filter((r) => r.at > now).slice(0, 20)
  const m = openMenu(anchor.getBoundingClientRect(), [
    { section: tt('수신함') },
    ...(due.length ? [{ section: tt('기한이 된 알림') }, ...due.map(item), { label: tt('모두 확인으로 표시'), icon: '✓', action: () => ackReminders(due.map((r) => r.key)) }] : []),
    ...(next.length ? [{ section: tt('예정된 알림') }, ...next.map(item)] : []),
    ...(!due.length && !next.length ? [{ label: tt('알림 없음'), off: true }] : []),
    RM.all.length && typeof extExportRemindersIcs === 'function' && { label: tt('알림 내보내기 (.ics)'), icon: '📅', action: extExportRemindersIcs },
  ], { keyboard: true, cls: 'inbox-menu' })
  if (m) for (const it of m.items) if (it.r && it.r.at <= now) {
    it.row.append(h('button', { type: 'button', class: 'ext-snz-btn', title: tt('다시 알림'), onmousedown: (e) => e.preventDefault(), onclick: (e) => { e.stopPropagation(); const btn = e.currentTarget; extSnoozeMenu(btn, [it.r.key]) } }, '⏰'))
  }
}
/** 부팅 때 한 번: 이모지 짧은 이름을 사전에 더하고, 알림 확인을 시작한다. */
function initInputExtras() {
  emojiShortNames()
  changeHooks.push(() => { clearTimeout(RM.timer); RM.timer = setTimeout(checkReminders, 600) })
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkReminders() })
  RM.tick = setInterval(checkReminders, 20000)
  checkReminders()
}
/** 고른 날짜를 글자가 아니라 날짜 칩(<time data-date>)으로 넣는다. iso: 'YYYY-MM-DD' 또는 'YYYY-MM-DDTHH:MM' */
function insertDateChip(ctx, iso) {
  const el = ctx.el
  if (!document.contains(el) || !validDateAttr(iso) || pageLocked()) return
  const end = Math.max(caretOffset(el), ctx.start + ctx.len)
  domEdit(el, () => {
    const r = rangeOf(el, ctx.start, end)
    r.deleteContents()
    const chip = document.createElement('time')
    chip.setAttribute('data-date', iso)
    chip.textContent = fmtDate(iso)
    const sp = document.createTextNode(' ') // 칩 뒤에 캐럿이 설 자리
    r.insertNode(sp)
    r.insertNode(chip)
    decorateDates(el)
    const c = document.createRange()
    c.setStart(sp, 1)
    c.collapse(true)
    getSelection().removeAllRanges()
    getSelection().addRange(c)
  })
}

