# Registro de Modificaciones, Seguridad, Optimizaciones y Comandos `/` — Offidia (`feat/security-perf-slash`)

Este documento resume todas las mitigaciones de seguridad, optimizaciones de rendimiento/memoria y nuevas funcionalidades integradas en el código fuente modular (`src/`, `tools/`, `tests/`) de esta rama respecto a `upstream/main` (`cr545l/offidia`).

La compilación del archivo único final `offidia.html` se realiza de forma reproducible con:

```bash
node tools/build.mjs
```

---

## 1. Mitigaciones de Seguridad Implementadas (18 Hallazgos)

### 1.1 Severidad Alta

| ID | Vulnerabilidad | Mitigación aplicada en `src/` y `tools/` |
|---|---|---|
| **SEC-01** | Bypass de esquema URL mediante caracteres de control C0 y espacios (`java\tscript:`, `\x01javascript:`, `//evil.com`). | `src/js/core-sanitize.js`, `src/js/block-media.js`, `src/js/db-files-button.js`, `src/js/db-render.js`, `src/js/export.js`: limpieza previa (`CTL_RE`, `cleanUrlRaw`, `urlSchemeCheck`), bloqueo de URLs *protocol-relative* (`//`), validación estricta `asset:[\w.-]+` y `httpUrl`, y saneamiento de `url`/`email` en `renderValue`. |
| **SEC-02** | `<iframe>` de PDF remoto sin `sandbox` en `renderMediaFile`. | `src/js/block-media.js`: los PDF incrustados (`asset:`) mantienen `application/pdf` forzado en Blob; para PDFs remotos se descarga vía CORS (`credentials: 'omit'`, `referrerPolicy: 'no-referrer'`), se validan los bytes mágicos `%PDF-` antes de crear el Blob `application/pdf`, o se degrada a `mediaFileCard`. |
| **SEC-03** | Sandbox de `<iframe>` demasiado permisivo + escape *same-origin* (`allow-popups-to-escape-sandbox`, `clipboard-write`). | `src/js/block-media.js`: eliminación de `allow-popups-to-escape-sandbox` y `clipboard-write`; bloqueo de embeds del mismo origen (`u.origin === location.origin`); separación entre `EMBED_SANDBOX_KNOWN` y `EMBED_SANDBOX_GENERIC` (sin `allow-same-origin` ni `allow-forms`). |
| **SEC-04** | Inyección SVG en Mermaid y DoS por grafos masivos. | `src/js/block-mermaid.js`: implementación de `sanitizeSvg()` sobre documento `INERT` eliminando `<script>`, `<foreignObject>`, `<animate>`, `<set>`, `<use>` externos, `on*`, `srcdoc` y `href` peligrosos; `securityLevel: 'strict'`, `htmlLabels: false`; límites en `mmdLines`, `mmdFlowParse` (DFS iterativo, topes de nodos/subgrafos/aristas) y `mmdSeqParse`. |
| **SEC-05** | Ausencia de Content-Security-Policy (CSP) y `Referrer-Policy`. | `src/index.html` + `tools/assemble.mjs` + `tests/lib/harness.js`: inclusión de `<meta name="referrer" content="no-referrer">` y `<meta http-equiv="Content-Security-Policy" ... script-src 'sha256-...' https://cdn.jsdelivr.net; object-src 'none'; base-uri 'none'; form-action 'self'>`. `assemble.mjs` calcula y sella automáticamente el hash `SHA-256` exacto del `<script>` compilado sin `'unsafe-inline'` ni `'unsafe-eval'`. |
| **NEW-01** | Inyección DOM vía `exportBlocksHtml` / `exportValHtml` / `mediaHtml` / `exportIcon`. | `src/js/export.js`, `src/js/block-media.js`: uso de `Object.hasOwn`, `sanitizeInline(b.caption)`, bloqueo de enlaces `data:text/html` e `image/svg+xml`, y validación de `b.color`, `b.align` y `exportIcon`. |

### 1.2 Severidad Media y Baja

| ID | Hallazgo | Mitigación aplicada en `src/` |
|---|---|---|
| **SEC-06** | `window.open` sin `noopener,noreferrer`, enlaces `<a target="_blank">` sin `noreferrer` y Blob MIME abierto. | Todos los `window.open` actualizados a `noopener,noreferrer`; todos los `<a target="_blank">` con `rel="noopener noreferrer"`; `openFile` restringe el MIME según `SAFE_OPEN` (`src/js/db-files-button.js`, `block-button.js`, `db-button-steps.js`, `app-update.js`, `ui-more-menu.js`, `ui-page-menu.js`, `block-image-tools.js`, `import-html-blocks.js`). |
| **SEC-07** | ReDoS/DoS en motor de fórmulas (`fxRe`, `fxParse`, `fxEval`) y fuga de prototipos / DoS en MathML (`texToMathML`). | `src/js/db-formula.js`: `fxRe` limita patrones a `256` chars y rechaza *backreferences*, *lookbehinds* y cuantificadores anidados; `fxParse`/`fxEval` imponen profundidad `≤ 64`, `≤ 10,000` pasos y cadenas `≤ 100k`. `src/js/tex-mathml.js`: mapas `TEX_*` con `Object.create(null)`, salidas escapadas, límites de entrada (`20k`) / tokens (`5k`) / profundidad (`48`). |
| **SEC-08** | ZIP Bomb / OOM, *bounds checks* y *path traversal* en `zipRead`/`zipReadDeep`. | `src/js/zip.js`: `pipeBytes` por *chunks* con tope de `128 MB`; validación de firma local `0x04034b50`, límites de buffer/ZIP64 y tope de `50,000` entradas; `zipCleanPath` contra `\0`, `../` y prefijos de unidad; presupuesto acumulado en `zipReadDeep` (`512 MB`). |
| **SEC-09** | Inyección de fórmulas CSV (CWE-1236). | `src/js/db-csv.js` y `src/js/export.js`: función compartida `csvSafeCell()` neutralizando celdas no numéricas que inicien por `=`, `+`, `-`, `@`, `\t` o `\r`, preservando números con signo y porcentajes (`-42`, `+3.14`, `100%`). |
| **SEC-10** | Prototype Pollution y colisiones de `Object.prototype`. | `src/js/core-base.js`: `BAD_KEYS`, `safeKey()`, `cleanObj()`, `nullMap()`, `mergeAssets()`; migración de `assets` y tablas de despacho (`BLOCK_DEFS`, `XTYPE_INIT`, `BTN_ACTIONS`, `COVER_PRESETS`, `HIST_KINDS`, `RENAME`, `DB_TYPES`, `VIEW_TYPES`, `ROLLUP_CALCS`, `NUM_FORMATS`, `LANG_ALIAS`, `OFFICE_IMG`, `IMG_EXT`, `IMG_DL_EXT`, `CLOUD`, `AI_TOOL`, etc.) a `Object.create(null)` y `Object.hasOwn`. |
| **SEC-11** | Telemetría automática a GitHub en arranque y descarga sin límites en `app-update.js`. | `src/js/app-update.js`: `updAutoOn()` en `false` por defecto (*opt-in* de privacidad); `credentials: 'omit'` y `referrerPolicy: 'no-referrer'`; restricción de `html_url` al prefijo oficial del repositorio; `verParse` endurecido y descarga limitada a `25 MB`. |
| **SEC-12** | Endurecimiento OAuth / Cloud / WebDAV / ENML / Tooltips. | `src/js/cloud-core.js` (`sha256Bytes` en JS puro para Dropbox PKCE `S256` incluso bajo `file://`), `src/js/cloud-gdrive.js` (validación `Location` `*.googleapis.com` y `verification_url` `google.com`), `src/js/sync-dav.js` (`referrerPolicy: 'no-referrer'`), borrado de inputs secretos al cerrar modales (`ai-providers.js`, `cloud-ui.js`, `import-notion.js`), lista blanca estricta MIME en `enmlToHtml` (`import-office.js`), `sanitizeInline` en `showTip` (`ui-dialog.js`). |
| **NEW-02 a NEW-06** | Recursión sin límite, pegado `data:` sin tope, shell remoto en `sync-file.js`, cuotas de importación y `aiTame`. | Topes de recursión en `cleanTree` (`≤ 64`), `normalizeButton` (`≤ 4`), `mdToBlocks` (`≤ 8`), `htmlToBlocks` (`≤ 64`); `safeSrc` + límite `FILE_MAX` al pegar imágenes `data:`; `safeAdoptedShell` en `sync-file.js`/`sync-connect.js`; streaming cap `400 KB` en `fetchPageMeta` (`block-media.js`) y `34 MB` base64 en `enexEntries` (`import-office.js`); `aiTame` reforzado (`ai-agent.js`). |

---

## 2. Optimizaciones de Rendimiento y Memoria (`OPT-01`, `OPT-03`, `OPT-04`, `OPT-05`)

- **OPT-01 (Arranque ligero sin clonación completa del DOM):** Se eliminó `const PRISTINE = document.cloneNode(true)` en `core-base.js`/`core-fileformat.js`, sustituyéndolo por `BOOT_HTML_OPEN`, `BOOT_APP_SCRIPT` (`document.currentScript`) y clonado exclusivo de nodos de `<head>`, liberando además `#offidia-doc` del DOM tras el arranque.
- **OPT-03 (Índices O(1) `P_IDX` y caché iterativo `usedAssets`):** `src/js/core-state.js`, `core-fileformat.js`, `db-core.js`, `db-prop-types.js` y puntos de mutación de páginas: reemplazo de búsquedas lineales en `pageById`, `childPages`, `dbRows` y `pageMap` por índices `Map` cacheados por revisión (`S.rev`), y escáner iterativo `scanAssets` en lugar de `JSON.stringify(doc.pages)`.
- **OPT-04 (Rutas calientes):** *Fast-path* con `ESC_HTML` en `escapeHtml` (`core-base.js`), caché `LS_RAW` en `lsGet`/`lsSet` sincronizada con el evento `storage` (`view-shell.js`), contexto precomputado `aiToolCtx` en `ai-providers.js`, carga perezosa `piKo()` en `page-icons.js`, y `tidyColumns` selectivo por páginas con columnas (`block-extra-common.js`, `core-state.js`).
- **OPT-05 (Fugas de `Blob URL`):** Implementación de `pruneBlobUrls()` y límite LRU de 64 entradas en `blobUrls` (`block-media.js`), revocando URLs obsoletas al cambiar de documento o restaurar historial.

---

## 3. Extensión de Comandos `/` (`Date`, `Time` y Comandos Personalizados)

- **Sección `Insert` en el menú `/`** (`src/js/ui-slash.js`, `src/js/block-registry.js`):
  - **`Date`** (`/date`): inserta la fecha local en formato `Weekday, Month D, YYYY` (ejemplo: `Tuesday, December 15, 2026`).
  - **`Time`** (`/time`): inserta la hora local en formato `h:mm AM/PM` con espacio estándar (ejemplo: `8:52 AM`).
- **Sección `Custom commands` y administrador** (`src/js/ui-slash.js`, `src/js/shortcuts.js`, `src/css/popups.css`):
  - Permite crear, editar y eliminar comandos personalizados desde el menú `/` (**Add / Manage custom commands…**) o desde el menú del workspace (**Custom slash commands**).
  - Los comandos se almacenan dentro del documento en `S.doc.slashCommands`, validados mediante `normSlashCmds()` (máximo `100` comandos, nombre `≤ 60` caracteres, texto `≤ 5,000` caracteres, IDs únicos).
  - Soporta texto multilínea en Markdown (insertado como bloques mediante `mdToBlocks` + `pasteBlocks`) y *placeholders* dinámicos: `{date}`, `{time}`, `{datetime}` e `{isodate}`.
- **Soporte multi-idioma:** Claves registradas y traducidas en `src/js/i18n-en.js`, `src/js/i18n-zh.js` y `src/js/i18n-ja.js` cumpliendo `node tools/i18n.mjs --check`.
