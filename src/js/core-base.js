// ===================================================================
// A. 기반: 유틸, 파일 형식(splice), 정화(sanitize), 모델, 시작 문서
// ===================================================================
const FORMAT = 'offidia/notes'
const DOC_BLOCK_ID = 'offidia-doc'
// 이 코드는 script 요소 안에 실려 있으므로 닫는 태그를 문자열 그대로 쓰면 안 된다.
const SCRIPT_CLOSE = '</scr' + 'ipt>'
const APP_NAME = 'offidia'
// 앱 버전 '주.부.리비전'. 소스에는 틀만 두고 빌드(tools/assemble.mjs)가 x 를 리비전 수(git rev-list --count HEAD)로 바꿔 넣는다.
// 릴리즈 태그는 v<버전>이고, 업데이트(app-update.js)는 받은 파일의 이 줄로 버전을 확인한다. 주 · 부 번호만 손으로 고친다.
const APP_VERSION = '1.4.x'

// 큰 문서는 그림 · 파일을 문서 블록 바로 뒤의 자산 블록에 하나씩 담는다(core-fileformat.js의 머리 주석). 셸을 복제하기 전에 읽고 DOM에서 뗀다:
// 복제한 셸(PRISTINE)과 화면의 DOM이 자산을 한 벌씩 더 붙잡지 않게. 읽는 자리는 파일에서 읽을 때(splitDocHtml)와 같다: 문서 블록 바로 뒤에 이어진 것만.
const ASSET_TYPE = 'application/offidia' + '+asset' // 이 코드 안에 블록의 첫머리가 그대로 적히지 않게 나눠 쓴다
const assetTrim = (v) => (v.charCodeAt(0) <= 32 || v.charCodeAt(v.length - 1) <= 32 ? v.trim() : v) // 빈칸이 없으면 그대로(큰 글을 베끼지 않는다)
const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype'])
const safeKey = (k) => typeof k === 'string' && k !== '' && !BAD_KEYS.has(k) && !(k in Object.prototype)
const BOOT_ASSETS = (() => {
  const out = Object.create(null), block = document.getElementById(DOC_BLOCK_ID)
  for (let el = block && block.nextElementSibling; el && el.localName === 'script' && el.getAttribute('type') === ASSET_TYPE;) {
    const next = el.nextElementSibling, k = el.getAttribute('data-key'), v = el.textContent, gap = el.previousSibling
    if (safeKey(k) && v) out[k] = assetTrim(v)
    if (gap && gap.nodeType === 3 && !gap.data.trim()) gap.remove()
    el.remove()
    el = next
  }
  return out
})()
const BOOT_HTML_OPEN = document.documentElement.cloneNode(false).outerHTML.replace(/<\/html>$/i, '')
const BOOT_APP_SCRIPT = document.currentScript
const BOOT_HEAD_NODES = Array.from(document.head.childNodes, (n) =>
  n.nodeType === 1 && n.localName === 'style' ? n
    : n.nodeType === 1 && n.id === DOC_BLOCK_ID ? n.cloneNode(false)
      : n.cloneNode(true))
const _bootDocEl = document.getElementById(DOC_BLOCK_ID)
const BOOT_BLOCK = (_bootDocEl ? _bootDocEl.textContent : '').trim()
if (_bootDocEl) _bootDocEl.textContent = ''
const FILE_NAME = (() => { try { return decodeURIComponent(location.pathname.split('/').pop() || '') } catch { return '' } })()

const $ = (sel, root = document) => root.querySelector(sel)
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel))
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v)
const str = (v) => (typeof v === 'string' ? v : '')
function cleanObj(o) {
  if (!isObj(o)) return {}
  const out = {}
  for (const k of Object.keys(o)) if (!BAD_KEYS.has(k)) out[k] = o[k]
  return out
}
function nullMap(o) {
  const m = Object.create(null)
  if (o) for (const k of Object.keys(o)) if (!BAD_KEYS.has(k)) m[k] = o[k]
  return m
}
function mergeAssets(a, b) {
  const out = Object.create(null)
  if (a) for (const k of Object.keys(a)) if (safeKey(k)) out[k] = a[k]
  if (b) for (const k of Object.keys(b)) if (safeKey(k)) out[k] = b[k]
  return out
}
const nowIso = () => new Date().toISOString()
const uid = (p = 'b') => p + '-' + Math.random().toString(36).slice(2, 10)
const uuid = () => (crypto.randomUUID ? crypto.randomUUID()
  : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 3) | 8).toString(16) }))
const ESC_HTML = nullMap({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })
const ESC_HTML_TEST = /[&<>"]/
const ESC_HTML_RE = /[&<>"]/g
const escapeHtml = (s) => { s = String(s); return ESC_HTML_TEST.test(s) ? s.replace(ESC_HTML_RE, (c) => ESC_HTML[c]) : s }

/** 작은 엘리먼트 빌더. style은 문자열, on* 은 이벤트, dataset은 객체. */
function h(tag, props, ...kids) {
  const el = document.createElement(tag)
  if (props) for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue
    if (k === 'class') el.className = v
    else if (k === 'html') el.innerHTML = v
    else if (k === 'text') el.textContent = v
    else if (k === 'dataset') Object.assign(el.dataset, v)
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v)
    else el.setAttribute(k, v === true ? '' : v)
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : String(kid))
  return el
}

function cyrb53(s, seed = 0) {
  let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677) }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return 4294967296 * (2097151 & h2) + (h1 >>> 0)
}

