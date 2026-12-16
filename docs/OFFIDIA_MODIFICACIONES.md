# Changelog, Security Hardening, and Optimizations — Offidia

Comparative document detailing all changes applied to `offidia.html` relative to the baseline file `offidia_Original.html` (Offidia `v1.4.120`).

---

## 1. Executive Summary and File Comparison

| Metric | Original (`offidia_Original.html`) | Current (`offidia.html`) | Difference / Improvement |
|---|---:|---:|---:|
| **Total file size** | `4,250,522 B` (4.05 MiB) | `8,728,140 B` (8.32 MiB) | Includes `+5,926,943 B` of user notes/history/assets in `#offidia-doc` |
| **Total lines** | `52,228` | `31,212` | **-21,016 lines (-40.24%)** |
| **Embedded document (`#offidia-doc`)** | `157,442 B` | `6,084,385 B` | User workspace journal, pages, databases, history, and assets |
| **`<style>` block (CSS)** | `189,163 B` | `184,303 B` | **-4,860 B (-2.57%)** *(includes minification + `offidia-ext` CSS)* |
| **`<script>` block (JS + data + icons)** | `3,897,988 B` | `2,452,894 B` | **-1,445,094 B (-37.07%)** *(includes minification + `offidia-ext` suite & `ES_UI`)* |
| **CSP policy (`<meta>`)** | None | Strict `'sha256-...'` hash policy | **Protection against injected scripts** |
| **`Referrer-Policy` header** | None | `<meta name="referrer" content="no-referrer">` | **No origin leakage on outbound requests** |
| **Full-file SHA-256** | `fc9cb513...5c99f52d` | `926d3f70...32f98e4a` | — |
| **`<script>` SHA-256 (base64 CSP)** | `PbMPVJPi...VAJKe8=` | `huiFVkJmdNT5Ggy0dwhvBOhNx3qbaZW0K5yoI8zk/ng=` | Verified after each phase |

### Phase Progression

| Phase | Description | File size / `<script>` block | Status |
|---|---|---:|---|
| **Baseline** | Untouched `offidia_Original.html` | `4,250,522 B` (script `3,897,988 B`) | Initial reference |
| **Phase 1** | Security hardening (`SEC-01`–`SEC-12`, `NEW-01`–`NEW-06`) and optimizations (`OPT-01`–`OPT-06`) | `3,296,183 B` (`-22.45%`) | Completed |
| **Phase 2** | Complete (100%) English translation and removal of redundant i18n dictionaries (`ko`/`zh`/`ja`) | `2,705,128 B` (`-36.36%`) | Completed |
| **Phase 3** | `/` menu extensions (`Date`, `Time`, and Custom Commands manager) | `2,710,542 B` (script `2,376,029 B`) | Completed |
| **Phase 4** | `/` commands with *Toggle heading* (`>> #`) and `<details>` (`h1d`) + `Toggle date` command | Script `2,370,161 B` | Completed |
| **Phase 5** | Native reminders on Database `Date` columns (`row.reminds`) | CSP `jxQrQnNC...` | Completed |
| **Phase 6** | *Open at bottom* (`page.openBottom`) option from the `⋯` menu | CSP `NzvBwaOJ...` | Completed |
| **Phase 7** | Full `offidia-ext` suite (productivity, navigation/Vertical+Horizontal Split View, advanced DB features, utilities, cleanup, and Spanish UI `ES_UI`) | `8,728,140 B` (script `2,452,894 B`, CSS `184,303 B`) | Completed |

---

## 2. Security Mitigations (18 Findings Fixed)

All 52,228 lines of `offidia_Original.html` were audited and **18 vulnerabilities** (`SEC-01`–`SEC-12` and `NEW-01`–`NEW-06`) were mitigated.

### 2.1 High Severity

| ID | Issue in `offidia_Original.html` | Mitigation implemented in `offidia.html` |
|---|---|---|
| **SEC-01** | **URL scheme bypass via C0 control characters and whitespace** (`java\tscript:`, `\x01javascript:`, `//evil.com`) in `safeHref`, `safeSrc`, `mediaSrc`, `safeFileSrc`, `bookmark.thumb`, `exportValHtml`, and `renderValue`. | Centralized pre-sanitization (`CTL_RE` / `cleanUrlRaw` / `urlSchemeCheck`) stripping `[\u0000-\u001f\u007f]` controls before scheme checks; rejects protocol-relative URLs (`//`); strictly validates `asset:[\w.-]+` and `httpUrl`; and sanitizes `url`/`email` in `renderValue`. |
| **SEC-02** | **Unsandboxed remote PDF `<iframe>`** in `renderMediaFile`: a third-party server returning `text/html` under a `.pdf` URL could execute scripts without isolation. | Embedded PDFs (`asset:`) retain forced `application/pdf` Blobs; remote PDFs are fetched over CORS (`credentials: 'omit'`, `referrerPolicy: 'no-referrer'`), checked for `%PDF-` magic bytes before creating an `application/pdf` Blob, and fall back safely to a link card (`mediaFileCard`) on failure. |
| **SEC-03** | **Overly permissive `<iframe>` sandbox + same-origin escape** (`allow-scripts allow-same-origin allow-popups-to-escape-sandbox` + `clipboard-write` on arbitrary URLs). | Removed `allow-popups-to-escape-sandbox` and `clipboard-write`. Same-origin embeds (`u.origin === location.origin`) are blocked and downgraded to links. Separated `EMBED_SANDBOX_KNOWN` (trusted providers only) from `EMBED_SANDBOX_GENERIC` (without `allow-same-origin` or `allow-forms`). |
| **SEC-04** | **Unsanitized SVG injection in Mermaid and DoS via massive graphs** (direct `view.innerHTML = svg` and unbounded recursive DFS). | Added `sanitizeSvg()` over an `INERT` document stripping `<script>`, `<foreignObject>`, `<animate>`, `<set>`, external `<use>`, `on*` attributes, `srcdoc`, and dangerous `href`s in both renderers; configured `mmdLoad` with `securityLevel: 'strict'` and `htmlLabels: false`; enforced caps in `mmdLines`, `mmdFlowParse`, iterative DFS, and `mmdSeqParse`. |
| **SEC-05** | **Missing Content-Security-Policy (CSP) and `Referrer-Policy`**. | Added `<meta name="referrer" content="no-referrer">` and a strict `'sha256-...'` hash CSP (no `'unsafe-inline'` or `'unsafe-eval'` in `script-src`, `object-src 'none'`, `base-uri 'none'`, `form-action 'self'`). |
| **NEW-01** | **Live DOM injection via `printRoot.innerHTML` / `exportBlocksHtml` / `mediaHtml`**: lookups without `Object.hasOwn`, `data:text/html` links, or unsanitized `b.caption` during PDF printing. | Added `Object.hasOwn` checks, `sanitizeInline(b.caption)`, blocking of `data:text/html` and `image/svg+xml` links on export, and defense-in-depth validation for `b.color`, `b.align`, and `exportIcon`. |

#### Active CSP Policy in `offidia.html`

*(Automatically recalculated and updated whenever the main `<script>` changes)*

```html
<meta http-equiv="Content-Security-Policy" content="default-src 'self' data: blob:; script-src 'sha256-huiFVkJmdNT5Ggy0dwhvBOhNx3qbaZW0K5yoI8zk/ng=' https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https: http:; media-src 'self' data: blob: https: http:; font-src 'self' data:; connect-src 'self' data: blob: https: http:; frame-src blob: https: http:; object-src 'none'; base-uri 'none'; form-action 'self'">
```

---

### 2.2 Medium and Low Severity

| ID | Finding | Mitigation applied |
|---|---|---|
| **SEC-06** | `window.open` missing `noopener,noreferrer` (9 call sites, including `openFile`), `<a target="_blank">` links missing `noreferrer` (14 sites), and unrestricted Blob MIME types. | All `window.open` calls include `'noopener,noreferrer'`, all `<a target="_blank">` elements set `rel="noopener noreferrer"`, and `openFile` clamps the Blob MIME type to the `SAFE_OPEN` allowlist. |
| **SEC-07** | **ReDoS/DoS in the formula engine and prototype leakage in MathML** (`\toString` exposed native JS source; `\begin{toString}` threw `TypeError`). | `fxRe` caps regex patterns at `256` chars and rejects backreferences, lookbehinds, and nested quantifiers (falling back to literal matching); `fxParse`/`fxEval` enforce max depth `64`, `10,000` evaluation steps, and `100,000`-char strings; all `TEX_*` lookup tables in `texToMathML` use `Object.create(null)` with escaped outputs and depth limit `48`. |
| **SEC-08** | **ZIP Bomb / OOM, unvalidated offsets, and path traversal** in `zipRead`/`zipReadDeep`. | `pipeBytes` uses bounded streaming chunks capped at `128 MB`; `zipRead` validates local header signature `0x04034b50`, buffer/ZIP64 bounds, and a `50,000`-entry limit; `zipCleanPath` strips `\0`, `../`, and drive prefixes; `zipReadDeep` enforces a cumulative byte/entry budget. |
| **SEC-09** | **CSV Formula Injection (CWE-1236)** in `csvOf` and `exportCsvAll`. | `csvSafeCell()` neutralizes non-numeric cells starting with `=`, `+`, `-`, `@`, `\t`, or `\r` by prefixing `'`, while preserving signed numbers and percentages (`-42`, `+3.14`, `100%`). |
| **SEC-10** | **Prototype Pollution and `Object.prototype` key collisions** across `assets`, `props`, normalizers, and dispatch tables. | `safeKey()` rejects `__proto__`, `constructor`, `prototype`, and all keys present on `Object.prototype`; `assets` and 17 dispatch tables were migrated to `Object.create(null)` and `Object.hasOwn` checks. |
| **SEC-11** | **Automatic GitHub telemetry on startup and unbounded downloads in `app-update.js`**. | `updAutoOn()` now defaults to `false` (privacy opt-in; queries only on manual *Check for updates*); `updCheck`/`updFetch` pass `credentials: 'omit'` and `referrerPolicy: 'no-referrer'`; `html_url` is restricted to the official repo releases prefix; `verParse` was tightened and downloads are capped at `25 MB`. |
| **SEC-12** | **OAuth / Cloud / WebDAV / ENML / Tooltip hardening**. | Validated `Location` (`*.googleapis.com`) in `gdResumable` and `verification_url` (`google.com`) in `deviceStart`; added pure-JS SHA-256 fallback so Dropbox PKCE always uses `S256` even on `file://`; added `referrerPolicy: 'no-referrer'` to `davFetch`; cleared secret `<input>` fields on modal close (AI, Cloud, Notion); enforced strict image MIME allowlist in `enmlToHtml` (no `image/svg+xml`); applied `sanitizeInline` in `showTip`. |
| **NEW-02 to NEW-06** | **Unbounded recursion, uncapped pasted `data:` images, remote shell adoption, import quotas, and `aiTame`**. | Enforced recursion caps in `normalizeButton` (`≤ 4`), `mdToBlocks` (`≤ 8`), and `cleanTree`/`htmlToBlocks` (`≤ 64`); `safeSrc` + `FILE_MAX` cap on pasted `data:` images; structural validation of remote shells in `sync-file.js`; `34 MB` base64 cap in `enexEntries` and `400 KB` streaming cap in `fetchPageMeta`; `AI_TOOL` using `Object.create(null)` and C0 control stripping in `aiTame`. |

---

## 3. Performance, Memory, and Size Optimizations (`OPT-01`–`OPT-06`)

### 3.1 Implemented Optimizations

- **OPT-01 (Lightweight startup & RAM savings):** Removed `const PRISTINE = document.cloneNode(true)` (which synchronously cloned ~4.25 MB of DOM on every load), replacing it with a lightweight HTML opener capture (`pristineShell()`), direct `document.currentScript` reference, and selective cloning of `<head>` nodes only, while clearing `#offidia-doc` from the DOM after reading `BOOT_BLOCK`.
- **OPT-02 (i18n deduplication & simplification):** First deduplicated the 2,603 repeated `I18N` and `DEMO_I18N` strings with lazy parsing; subsequently (Phase 2), upon standardizing the file 100% to English, removed redundant dictionaries (`ko`/`zh`/`ja`), keeping `UI_LANG='en'` and `UI_LOCALE='en-US'`.
- **OPT-03 (O(1) indexes & cached `usedAssets`):** Added a revision-validated structural index `P_IDX` (invalidated at all model mutation sites) for `pageById`, `childPages`, `dbRows`, and `pageMap`, along with an iterative revision-cached `scanAssets` scanner replacing `JSON.stringify(doc.pages)`.
- **OPT-04 (Hot-path micro-optimizations):** Static-map fast path in `escapeHtml`, in-memory `LS_RAW` string cache in `lsGet`/`lsSet` (synchronized via `storage` events), precomputed `aiToolCtx` hoisted outside model `.map()`/`.filter()` loops, lazy loading of `EMOJI_DATA`, removal of 6,811 unnecessary newlines in icon/emoji packs, and selective `tidyColumns` running only on pages containing column blocks.
- **OPT-05 (Memory leak prevention):** Implemented `pruneBlobUrls()` to revoke stale `Blob` URLs via `URL.revokeObjectURL` on document swaps or when exceeding 64 active entries.
- **OPT-06 (Safe CSS & JS minification):** Safe CSS minifier (preserving spaces in `calc()`, strings, and pseudo-selectors) and ASI-safe tokenizer JS minifier (preserving `\nconst APP_VERSION = '1.4.120'\n`, regex/template literals, and zero literal `</script>` occurrences).

### 3.2 Measured Benchmark Comparison

| Benchmark | `offidia_Original.html` | Optimized (`offidia.html`) | Improvement |
|---|---:|---:|---:|
| **Cold JS compile (`vm.Script`, 5-run median)** | `71.23 ms` | `62.16 ms` | **12.74% faster** |
| **`pageById` ×1,999 (2,000-page benchmark)** | `33.05 ms` | `2.86 ms` | **11.5× faster** |
| **`dbRows` ×200 (20 DBs × 50 rows)** | `7.63 ms` | `0.18 ms` | **43.3× faster** |
| **`usedAssets` ×19 cached (per revision)** | `34.80 ms` | `0.015 ms` | **2,245× faster** |
| **Boot DOM cloning (`PRISTINE`)** | `4.25 MB` in RAM | `~6 KB` (lightweight capture) | **~4.2 MB less boot RAM** |

---

## 4. Additional Modifications Included

### 4.1 Complete English Translation (100%)
- **HTML & metadata:** `<html lang="en">`, `<title>My Notes</title>`, header comments, and internal format documentation translated into English (preserving Lucide ISC, Twemoji CC-BY 4.0, and `@twemoji/svg` MIT license attributions).
- **Styles:** Removed the Korean font fallback (`,"바탕"`).
- **Demo content (`#offidia-doc`):** All 30 demo pages and 6 base64 SVG/CSV assets localized to English (`offidia demo`).
- **Code & UI:** All 3,682 `tt()`/`ttParts()` calls (including 154 plurals), search/emoji/color/date keywords, console logs, and error messages converted to English, switching comparators and segmenters (`localeCompare`, `Intl.Segmenter`) from `'ko'` to `'en'`. Result: **0 Korean, Chinese, or Japanese characters** across the document.

### 4.2 Slash Command Extensions (`/`)
- **`Insert` section in the `/` menu:**
  - **`Date`** (`/date`): inserts the current local date in English long format (e.g., `Tuesday, December 15, 2026`).
  - **`Time`** (`/time`): inserts the current local time in 12-hour format with standard space (e.g., `8:52 AM`).
- **`Custom commands` section in `/` and built-in manager:**
  - Lists all user-defined commands and adds **Add custom command…** / **Manage custom commands…** at the bottom of the section (also accessible from the workspace menu → **Custom slash commands**).
  - **Portable storage:** commands are stored inside the HTML file itself in `S.doc.slashCommands` and validated by `normSlashCmds()` (max `100` commands, names ≤ `60` chars, templates ≤ `5,000` chars, sanitized unique IDs).
  - **Rich templates:** supports multi-line Markdown text (inserted as blocks via `mdToBlocks` + `pasteBlocks`) and dynamic variables `{date}`, `{time}`, `{datetime}`, and `{isodate}` evaluated on insertion *(extended in Phases 4 and 7; see Section 5)*.

---

## 5. New Features and Extensions (Phases 4–7)

### 5.1 `/` Commands with *Toggle Headings* and `<details>` (Phase 4)
- **Markdown support in `mdToBlocks`:**
  - `>> # `, `>> ## `, `>> ### ` generate `h1`–`h3` blocks with `{toggle: true, open: true}`.
  - `>> ` generates a `toggle` block with `{open: true}`.
  - HTML `<details>` blocks (such as `<details><summary><h1>...</h1></summary>...</details>`) are now parsed via `htmlToBlocks` even when `opt.join` is `false` (custom commands such as `h1d`).
- **Smart insertion in `slashInsert`:** single-line custom commands that expand into one Markdown block or multiple blocks (such as `Toggle date` or single-line `<details>`) are inserted as real blocks via `pasteBlocks()` instead of plain text.
- **Built-in command in `#offidia-doc`:** added `"Toggle date"` (`>> # {date}`), which inserts a *Toggle heading 1* with today's long English date.

### 5.2 Native Reminders on Database `Date` Columns (Phase 5)
- **Non-invasive storage:** reminders on `Date` cells are stored in `row.reminds[propId]` without altering the ISO/range value in `row.props[propId]`, keeping filters, sorts, formulas, and *Calendar* / *Timeline* views 100% intact.
- **Normalization & lifecycle:** `normalizeDoc`, `normalizeExtras`, `normalizeDbRows`, `setPropVal`, `convertProp`, and `deleteProp` automatically validate, sync, and clean up `row.reminds`.
- **UI & `RM` engine integration:**
  - `openDatePop` includes a **`🔔 Reminder`** selector (`REMIND_DAY` or `REMIND_TIME` depending on *Include time*) and a button to request browser notification permission.
  - `renderValue` and `decorateDates` apply `.db-date.remind` (blue with `⏰`) and `.db-date.due` (red when due).
  - `collectReminders` gathers DB reminders (`key: db:<rowId>:<propId>|...`) alongside `@date` chips, and `gotoReminder` opens the target row directly from the banner or Inbox.

### 5.3 *Open at bottom* per Page (Phase 6)
- **Per-page setting:** added boolean property `page.openBottom` in `normalizePageLook` and the **↓ Open at bottom** toggle in `pageLookItems` (`⋯` menu).
- **Behavior (`applyOpenBottom`):** when opening or reloading a page/subpage with `openBottom: true` (via `go`, `onHashChange`, `boot`, or `resumeConnection`), scrolls to the bottom (`ui.scroller.scrollHeight`) and, in unlocked edit mode, places the caret at the end of the last editable block. Respects direct block links (`#p/<id>/b/<blockId>`).

### 5.4 `offidia-ext` Extension Suite (Phase 7)

All extensions are encapsulated in a single modular block (`/* ===== offidia-ext ===== */ … /* ===== /offidia-ext ===== */`) initialized from `boot()` via `extInit()`, paired with its CSS block (`/* offidia-ext css */`), safe rebinding of `renderAll`, `renderBlocks`, `viewRows`, `refreshDb`, a debounced listener in `changeHooks`, a **`Tools`** section in the `⋯` menu (available in both view and edit modes), and two buttons in the sidebar header (`☑` and `#`).

#### A. Daily Journal & Productivity
- **Bulk toggle controls (`extSetToggles`):** actions in `⋯` → *Tools* and shortcuts to **collapse all** (`Alt+Shift+C`), **expand all** (`Alt+Shift+E`), or **keep only the last top-level toggle open** (`Alt+Shift+L`).
- **Global to-do panel (*All To-dos*):** **`☑`** button in the sidebar (with counter badge) and shortcut `Alt+Shift+T`; lists up to 300 unchecked `[ ]` tasks across the entire document (excluding templates and trash), with search, direct completion checkbox in edit mode, and jump-to-block navigation.
- **Quick capture (`Alt+Shift+N`):** `extOpenCapture` modal remembering the last destination (`offidia:capture:<docId>`), target page or new DB row selector, *As to-do* and *Prefix with time* (`[HH:mm]`) options, and `Ctrl+Enter` save shortcut.
- **Recurring reminders & *Snooze*:**
  - Recurrence (`d` daily, `w` weekly, `m` monthly, `y` yearly) via `data-repeat` on `@date` chips (preserved in `cleanDateChip` and `inlineHtmlOf`) and `row.repeats[propId]` in DBs. Upon acknowledgement (`ackReminders`), `advanceIso` automatically advances to the next occurrence (handling month-end clamping and leap years).
  - *Snooze* persisted in `offidia:remind-snooze:<docId>`: **`⏰ Snooze`** button in the banner and on each due reminder in the Inbox (*15 min*, *1 hour*, *Tomorrow 9:00 AM*).
- **Placeholders in *Custom slash commands*:** added `{esdate}`, `{time24}`, `{week}` (ISO week), `{month}`, and `{cursor}` in `expandSlashText` and `slashInsert`, keeping `{date}` in English.

#### B. Navigation, Search, and Vertical/Horizontal Split View
- **Floating Outline:** fixed right-hand side panel (`aside.ext-outline`, `Alt+Shift+O`, persisted in `offidia:outline`), with H1–H3 indentation, scroll-synced active heading highlight, hidden on DBs or viewports `< 1100 px`.
- **Find & Replace (`Ctrl+F` / `Ctrl+H`):** fixed top bar (`.ext-find`) with case-sensitive toggle (`Aa`), auto-expansion of collapsed toggles containing matches, highlighting via CSS Custom Highlight API (`::highlight(ext-find)` / `ext-find-cur`, with a visual fallback when unsupported), and safe text-node-only replacement (`INERT` + `sanitizeInline` or `b.text` in code blocks).
- **Global `#tags`:** detection via `TAG_RE` (`(^|\s)#([\p{L}\p{N}_-]{2,40})`), non-destructive DOM highlighting (`::highlight(ext-tag)`), tag explorer in the sidebar **`#`** button with counts and block jumping, and direct opening with `Ctrl+Click` on any inline tag (`caretRangeFromPoint`).
- **Vertical and Horizontal Split View:**
  - Supports **Vertical** (side-by-side) and **Horizontal** (top/bottom) splits with a draggable resizer (`.ext-split-rz`, 20%–80%) and per-document persistence (`offidia:split:<docId>`).
  - The secondary pane is **read-only** (rendered with temporary safe context swapping + `lockBadge` isolation + `EXT.splitBusy` guard), allowing internal `#p/` link navigation, local toggle folding, page switching via the header selector, **panel swapping (`⇄`)**, and orientation switching (`⇅`/`⇆`).
  - Accessible from `⋯` → *Tools* (*Split vertical with…* / *Split horizontal with…*), sidebar tree context menu (**Open in split**), and shortcuts `Alt+Shift+V` / `Alt+Shift+H`. Automatically disabled below `760 px` width and coexists with DB *Side Peek* (`PEEK`).

#### C. Databases (DB)
- **Conditional formatting (`view.cond`):** per-view rules (**Row** or **Cell** scope, 7 translucent colors `.ext-cf-*`) for *Date* (`overdue`/`today`/`next7`/`empty`/`not_empty`), *Select/Status* (`is`/`is_not`/`done`/`not_done`), *Checkbox* (`checked`/`unchecked`), *Number* (`gt`/`lt`/`eq`), and *Text/Title* (`contains`/`empty`/`not_empty`). Includes modal editor under *View settings* → **Conditional formatting**, automatic normalization/pruning in `normalizeViewExtras`, `dbViewFix`, and `viewDropPropExtra`, and rendering inside Split View.
- **Quick filters (`.ext-qf`):** one-click filter chip bar above every DB view (*Today*, *This week*, *Overdue*, *Pending*) integrated with `viewRows` and `refreshDb`.
- **`.ics` Export:** RFC 5545 generator (`extBuildIcs` with `VALARM` and `RRULE`) accessible from the **Inbox** (*Export reminders (.ics)*) and from any DB's view settings (*Export dates (.ics)*).
- **TSV paste from Excel / Google Sheets:** `paste` interceptor in *Table* and *List* views parsing quoted/multi-line tab-separated cells, detecting optional header rows by column name, and creating rows in a single `dbCommit`.

#### D. Utilities
- **Quick copy of inline `<code>`:** click in read mode (or `Ctrl+Click` in edit mode) on any inline `<code>` element to copy its text to the clipboard (`cursor: copy` in read mode). *(The **Copy** button on full code blocks and **Mermaid** diagrams via `mermaid` code blocks were already built into Offidia).*
- **Pomodoro Timer / Stopwatch (`Alt+Shift+P`):** floating bottom-right widget (`offidia:timer`), supporting *Pomodoro* (configurable 15–60 min + 5 min break) and *Stopwatch* modes, `toast` + browser notification + WebAudio chime alerts, and *Log time when stopping* to add elapsed minutes to a matching numeric DB column (`/tiempo|time|horas|minutos|min/i`) or append a `⏱ HH:MM–HH:MM · N min` block at the end of the page.

#### E. Maintenance, Backup, and Spanish Interface
- **Size & cleanup (`⋯` → Tools → *Size & cleanup*):** displays document JSON size, total count/size and Top 10 `S.doc.assets` (showing used vs. unused status), `history` and `trash` sizes/counts, plus confirmed actions to purge old or all snapshots (`dropSnapshots`), empty trash (`purgeTrash`), and prune unreferenced assets (`pruneBlobUrls` + `quietTouch`).
- **Quick data-only JSON backup (`.json`):** direct download of `docText(S.doc)` as `offidia-<title>-YYYYMMDD-HHmm.json`.
- **Spanish UI (`ES_UI` + `localStorage['offidia:lang']`):** built-in **365-key** dictionary translating the core UI and all new tools when selecting **Language: English (switch to Español)** under `⋯` → *Tools* (requires page reload; keeps `{date}` in English).

#### Added Shortcuts Table (`Extras` in `Ctrl+Shift+/`)

| Action | Shortcut |
|---|---|
| Find in page | `Ctrl+F` |
| Replace in page | `Ctrl+H` |
| Quick capture | `Alt+Shift+N` |
| Collapse all toggles | `Alt+Shift+C` |
| Expand all toggles | `Alt+Shift+E` |
| Keep only last toggle open | `Alt+Shift+L` |
| Floating Outline | `Alt+Shift+O` |
| Global To-dos panel (*All To-dos*) | `Alt+Shift+T` |
| Vertical split view | `Alt+Shift+V` |
| Horizontal split view | `Alt+Shift+H` |
| Pomodoro timer / Stopwatch | `Alt+Shift+P` |

---

## 6. Preserved Invariants and Verification

### Preserved Auto-Save Invariants
Verified that internal self-saving mechanisms (`docOut`, `splitDocHtml`, `retitle`, `serialize`) still satisfy all Offidia file-format constraints:
- `<meta name="generator" content="offidia">` present within the first `4,000` characters.
- `<title>` located before `id="offidia-doc"`.
- Literal `\nconst APP_VERSION = '1.4.120'\n` declaration intact.
- Pure `LF` line endings inside the main `<script>` with `0` literal `</script` occurrences.
- Exact recomputation and preservation of the CSP hash `'sha256-huiFVkJmdNT5Ggy0dwhvBOhNx3qbaZW0K5yoI8zk/ng='` after each `<script>` modification phase.

### Summary of Executed Verification Suites
- **Automated Node suites (Phases 1–3):**
  - Security and optimization audit (`verify_offidia.mjs`): **22/22 checks passed**.
  - 100% English translation: **21/21 checks passed** (`0` CJK/Hangul characters).
  - `/` commands (`verify_slash.mjs`): **15/15 checks passed** (`vm.Script` compilation, CSP SHA-256, date/time formatting, placeholder expansion, and `normSlashCmds` bounds).
- **Automated checks after Phases 4–7 (`verify.js` & unit tests):**
  - `#offidia-doc` JSON validation, full JS compilation via `new Function`, and exact SHA-256 match (raw and LF) against `<meta http-equiv="Content-Security-Policy">` (`VERIFY OK`).
  - Node unit tests for `advanceIso` (month-end clamping & leap years), preservation of `data-repeat` in `cleanDateChip`/`inlineHtmlOf`, normalization of `view.cond`, presence of `offidia-ext` symbols, and `ES_UI` dictionary validation (365 valid keys).
  - Pre-`offidia-ext` backup retained as `offidia.backup-20261216-pre-ext.html`.
- **Real browser verification (headless Google Chrome and Microsoft Edge):**
  - **0 console errors** (`Uncaught`, `SyntaxError`) and **0 Content-Security-Policy violations** (`Refused to execute`) verified after every phase (`smoke.ps1` → `SMOKE OK` verifying `.sidebar` and `.page-title` DOM elements).
  - **0 automatic requests to `api.github.com`** during startup and navigation.
  - Verified live: page rendering, MathML, Mermaid (`sanitizeSvg`), database views, quick search (`Ctrl+P`), theme switching (`Ctrl+Shift+L`), `/date`, `/time`, `/Toggle date`, and creation/execution of multi-line custom slash commands.
