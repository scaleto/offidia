// ---- 정화: 인라인 서식만 허용 ------------------------------------------------
const INERT = document.implementation.createHTMLDocument('')
// 색은 이름만 허용한다: 글자 색 'red', 배경 색 'red_bg'. 블록(b.color)과 인라인 <span data-color>이 같은 이름을 쓴다.
const COLOR_NAMES = ['gray', 'brown', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'red']
function validColor(c) {
  c = str(c)
  return COLOR_NAMES.includes(c.endsWith('_bg') ? c.slice(0, -3) : c) ? c : null
}
const INLINE_OK = new Set(['B', 'I', 'U', 'S', 'CODE', 'A', 'MARK', 'BR', 'SPAN'])
const RENAME = nullMap({ STRONG: 'B', EM: 'I', STRIKE: 'S', DEL: 'S', INS: 'U' })
const DROP = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'TEMPLATE', 'NOSCRIPT', 'META', 'LINK', 'TITLE', 'HEAD',
  'SVG', 'MATH', 'CANVAS', 'VIDEO', 'AUDIO', 'IMG', 'PICTURE', 'INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'FORM'])
const CTL_RE = /[\u0000-\u001f\u007f]/
const cleanUrlRaw = (v) => str(v).replace(/[\u0000-\u001f\u007f]+/g, '').trim()
const urlSchemeCheck = (v) => v.replace(/[\u0000-\u0020\u007f]+/g, '')
function safeHref(v) {
  const raw = str(v)
  if (CTL_RE.test(raw)) return null
  v = raw.trim()
  if (!v) return null
  const c = urlSchemeCheck(v)
  if (c.startsWith('//')) return null
  if (/^(https?:|mailto:|tel:|#)/i.test(c)) return /^(https?:|mailto:|tel:|#)/i.test(v) ? v : null
  if (/^[a-z][\w+.-]*:/i.test(c)) return null
  if (/^[\w-]+(\.[\w-]+)+(\/|$)/i.test(v)) return 'https://' + v
  return v
}
function safeSrc(v) {
  const raw = str(v)
  if (CTL_RE.test(raw)) return ''
  v = raw.trim()
  if (!v) return ''
  const c = urlSchemeCheck(v)
  if (c.startsWith('//')) return ''
  if (/^asset:[\w.-]+$/.test(v)) return v
  if (/^data:image\/[a-z0-9.+-]+[;,]/i.test(c) && /^data:image\/[a-z0-9.+-]+[;,]/i.test(v)) return v
  if (/^https?:/i.test(c) && /^https?:/i.test(v)) return v
  if (/^[a-z][\w+.-]*:/i.test(c)) return ''
  return v
}
function cleanTree(node, depth = 0) {
  if (depth > 64) { node.textContent = node.textContent; return }
  for (const child of Array.from(node.childNodes)) {
    if (child.nodeType === 3) continue
    if (child.nodeType !== 1) { child.remove(); continue }
    if (DROP.has(child.tagName)) { child.remove(); continue }
    if (child.tagName === 'SPAN' && child.hasAttribute('data-tex')) {
      // 인라인 수식: TeX 원문만 남긴다(화면의 MathML은 그릴 때 다시 만든다 — decorateMath)
      const tex = child.getAttribute('data-tex').trim()
      if (!tex) { child.remove(); continue }
      const el = INERT.createElement('span')
      el.setAttribute('data-tex', tex)
      el.textContent = tex
      child.replaceWith(el)
      continue
    }
    cleanTree(child, depth + 1)
    const tag = RENAME[child.tagName] || child.tagName
    if (tag === 'TIME') { const t = cleanDateChip(child); if (t) child.replaceWith(t); else child.replaceWith(...child.childNodes); continue } // 날짜 멘션
    if (tag === 'SPAN' && child.hasAttribute('data-person')) { const t = cleanPersonChip(child); if (t) { child.replaceWith(t); continue } } // 사람 멘션
    const href = tag === 'A' ? safeHref(child.getAttribute('href')) : null
    const color = tag === 'SPAN' ? validColor(child.getAttribute('data-color')) : null
    const page = href && href.startsWith('#p/') && child.getAttribute('data-page') === href.slice(3) ? href.slice(3) : null
    const blink = href && !page ? blockLinkAttrs(child, href) : null // 블록 링크 멘션
    const cmark = tag === 'SPAN' ? commentMark(child) : null // 글 일부 댓글 표시
    if (!INLINE_OK.has(tag) || (tag === 'A' && !href) || (tag === 'SPAN' && !color && !cmark)) { child.replaceWith(...child.childNodes); continue }
    // 블록을 나눌 때 남는 <b></b> 같은 빈 껍데기는 버린다
    if (tag !== 'BR' && !child.textContent && !child.querySelector('br')) { child.remove(); continue }
    const el = INERT.createElement(tag)
    if (href) el.setAttribute('href', href)
    if (color) el.setAttribute('data-color', color)
    if (page) el.setAttribute('data-page', page)
    if (blink) { el.setAttribute('data-page', blink.page); el.setAttribute('data-block', blink.block) }
    if (cmark) { el.setAttribute('data-comment', cmark); if (child.hasAttribute('data-resolved')) el.setAttribute('data-resolved', '') }
    el.append(...child.childNodes)
    child.replaceWith(el)
  }
}
function sanitizeInline(html) {
  html = str(html).replace(/​/g, '')
  if (!/[<&]/.test(html)) return html
  const root = INERT.createElement('div')
  root.innerHTML = html
  cleanTree(root)
  const out = root.innerHTML
  return out === '<br>' ? '' : out
}
function htmlToText(html) {
  const d = INERT.createElement('div')
  d.innerHTML = str(html).replace(/<br\s*\/?>/gi, '\n')
  return d.textContent || ''
}

