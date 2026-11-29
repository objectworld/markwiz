# Markwiz — 프로젝트 사양

## 목표
Typora와 동등한 사용 경험을 제공하는 마크다운 WYSIWYG 에디터를, 웹과 데스크탑 양쪽에서
동작하는 단일 코드베이스로 구축한다. Tiptap(ProseMirror 기반)을 에디터 엔진으로 사용한다.

## 기술 스택 (고정)
- 언어: TypeScript
- UI 프레임워크: React
- 에디터 엔진: Tiptap (@tiptap/core, @tiptap/react, @tiptap/starter-kit)
- 데스크탑 래퍼: Tauri (Rust 기반, 경량 우선)
- 스타일링: Tailwind CSS
- 마크다운 파싱/직렬화: Tiptap의 마크다운 확장 또는 markdown-it 조합 (직렬화 왕복 무손실 검증 필수)
- 패키지 매니저: pnpm

## 핵심 요구사항

### 1. WYSIWYG 마크다운 편집 (Typora 동작 재현)
- 마크다운 문법(`# `, `**`, `- `, `> `, ` ``` `, `[]()` 등)을 입력하는 즉시 서식으로 변환
  (Tiptap `inputRules` 활용)
- 커서가 해당 블록에 있을 때만 원본 마크업 문자를 노출하고, 벗어나면 숨김
  (decoration 기반, Typora의 "포커스 라인만 raw 문법 노출" 동작과 동일하게)
- 지원 문법: 헤딩(H1-H6), 굵게/기울임/취소선, 인용, 순서/비순서 리스트, 체크박스,
  코드블록(구문 강조 포함), 표(GFM), 링크, 이미지, 수평선, 각주

### 2. 파일 시스템 연동 (데스크탑)
- Tauri의 Rust 파일시스템 API로 `.md` 파일 열기/저장/다른 이름으로 저장
- 저장 시 Tiptap 문서 트리 → 마크다운 텍스트 직렬화
- 불러오기 시 마크다운 텍스트 → Tiptap 문서 트리 파싱
- 왕복 변환 시 원본과 100% 동일해야 함 (round-trip 테스트 작성)

### 3. Typora 동일 단축키 (완성도 최우선)
아래 구조로 구현할 것 — 임의 구조로 바꾸지 말 것:

1. `src/commands/registry.ts` : 커맨드 ID → 실행 함수의 단일 레지스트리
   예) `format.bold`, `format.heading1`, `file.save`, `view.outline` 등
2. `src/commands/keymap.json` : 커맨드 ID별 Windows/Linux, macOS 단축키 매핑 데이터
   (아래 Typora 공식 단축키 표를 정확히 반영 — 단순 Ctrl→Cmd 치환 금지,
   macOS에서 `Cmd+Control+숫자`처럼 조합 자체가 다른 경우가 있으므로 개별 지정)

   | 커맨드 | Windows/Linux | macOS |
   |---|---|---|
   | file.new | Ctrl+N | Cmd+N |
   | file.save | Ctrl+S | Cmd+S |
   | file.saveAs | Ctrl+Shift+S | Cmd+Shift+S |
   | file.print | Ctrl+P | Cmd+P |
   | edit.find | Ctrl+F | Cmd+F |
   | edit.replace | Ctrl+H | Cmd+Alt+F |
   | format.bold | Ctrl+B | Cmd+B |
   | format.italic | Ctrl+I | Cmd+I |
   | format.clearFormat | Ctrl+\ | Cmd+\ |
   | format.heading1~6 | Ctrl+1~6 | Cmd+1~6 |
   | view.toggleSidebar | Ctrl+Shift+L | Cmd+Shift+L |
   | view.outline | Ctrl+Shift+1 | Cmd+Control+1 |
   | view.sourceMode | Ctrl+/ | Cmd+/ |
   | view.focusMode | F8 | F8 |
   | view.typewriterMode | F9 | F9 |

   (전체 목록은 https://support.typora.io/Shortcut-Keys/ 참고하여 빠짐없이 매핑)

3. 앱 레벨 단축키(파일/뷰 관련)는 Tauri의 네이티브 메뉴 accelerator에 바인딩
4. 서식 레벨 단축키(굵게/헤딩 등)는 Tiptap `addKeyboardShortcuts()`에 `Mod-` 접두사로 바인딩
   (Mod는 플랫폼에 따라 Cmd/Ctrl 자동 변환됨을 활용하되, 표에서 조합 자체가 다른 항목은
   플랫폼 분기 처리)
5. 두 바인딩 레이어 모두 registry.ts의 동일 커맨드 ID를 참조해야 함 (중복 로직 금지)
6. 사용자가 `keymap.json`을 직접 수정해 재매핑할 수 있도록 설정 파일 경로를 노출

### 4. 다이어그램 지원 — Mermaid + PlantUML (둘 다 클라이언트 사이드, 서버 불필요)

둘 다 브라우저/웹뷰 내에서만 렌더링하고, 별도 백엔드 서버를 두지 않는다.

**공통 구조**
- Tiptap 커스텀 Node로 ` ```mermaid `, ` ```plantuml ` 코드블록을 각각 감지, NodeView로 렌더링
- 코드블록 내용이 바뀔 때마다 디바운스(약 300~500ms) 처리 후 재렌더링
- 렌더링 실패 시 에러 메시지를 다이어그램 영역에 표시하고, 원본 코드는 항상 편집 가능한 상태 유지
- 코드/렌더링 결과 토글 버튼 제공 (Typora의 다이어그램 표시 방식과 동일)

**Mermaid**
- `mermaid` npm 패키지를 그대로 사용 (경량, 초기 로드 시 함께 포함해도 무방)
- `mermaid.render()` API로 SVG 문자열을 얻어 NodeView에 삽입

**PlantUML**
- npm 패키지 **`@plantuml/core`** (TeaVM으로 PlantUML Java 코드베이스를 JS로 컴파일, MIT) 사용.
  GitHub `plantuml/plantuml.js` 저장소는 CheerpJ 기반의 별개 프로젝트(PNG 전용)라 이 사양과 맞지 않는다
- 필요한 스크립트(`plantuml.js`, `viz-global.js`, 합산 약 8MB)는 앱 초기 로드에 포함하지 말고,
  **문서 안에 실제로 ` ```plantuml ` 코드블록이 처음 등장할 때 동적 import로 지연 로딩**할 것
  (`import()` dynamic import 또는 Tiptap extension의 lazy init 패턴 사용)
- WebAssembly를 실행하므로, Tauri의 CSP 설정에서 `script-src`에 `'wasm-unsafe-eval'`을 허용해야 함
  (Tauri `tauri.conf.json`의 `security.csp` 항목에 반영)
- 웹 배포판에서도 동일하게 CSP 헤더에 WebAssembly 허용 설정 필요
- 렌더링은 워커 스레드(Web Worker)에서 수행하여 메인 UI 스레드 블로킹을 방지할 것
  (특히 클래스/컴포넌트/배치 다이어그램처럼 Graphviz 레이아웃 연산이 무거운 경우 중요)

### 5. 웹/데스크탑 공통 코드베이스
- React 컴포넌트 계층은 웹/데스크탑 100% 공유
- 파일시스템 접근, 네이티브 메뉴 등 플랫폼 종속 기능만 `src/platform/web/`과
  `src/platform/desktop/` 로 분리하고 동일 인터페이스로 추상화
  (예: `PlatformAPI.saveFile()`을 웹에서는 다운로드로, 데스크탑에서는 Tauri fs로 구현)

### 6. 화면 구성 — MS Word 스타일 리본 툴바 + 하단 상태바
구현 위치: `src/ribbon/` (`Ribbon.tsx`, `RibbonButton.tsx`, `ribbonActions.ts`, `StatusBar.tsx`),
레이아웃은 `src/editor/Editor.tsx`.

- **제목 표시줄**: 빠른 실행 도구(저장 / 실행 취소 / 다시 실행) + `문서이름 - Markwiz`
- **문서 탭**: 리본 바로 아래(높이 28px)에 브라우저/VS Code 같은 문서 탭 줄(`src/editor/TabBar.tsx`)을 두어 여러 `.md` 파일을
  동시에 열어 편집할 수 있다. 바로 아래 "툴바는 탭 없이 한 줄" 규칙은 리본 안을 홈/삽입처럼 나누지 말라는
  뜻으로 이 문서 탭과는 무관하다(리본은 여전히 한 줄). 자세한 동작은 "구현 결정"의 "다중 문서 탭" 항목 참고
- **툴바는 탭 없이 한 줄**(홈/삽입 탭으로 나누지 말 것). 그룹 순서와 구성:
  - 파일: 새로 만들기, 열기, 저장, 다른 이름으로 저장, 인쇄
  - 글꼴: **스타일 드롭다운**(본문, 제목 1~6) + 굵게, 기울임, 취소선, 인라인 코드, 서식 지우기
    (스타일은 별도 그룹이 아니라 글꼴 그룹 안에 둔다)
  - 단락: 글머리 기호, 번호 매기기, 확인란 목록, 인용
  - 삽입: 표, 그림, 링크, 코드 블록, 구분선, 각주
  - 다이어그램: Mermaid, PlantUML (템플릿 코드블록 삽입)
- 버튼은 아이콘만 표시하고(lucide-react) 이름/단축키는 툴팁으로: 단축키는 `keymap.json`에서 읽어 `굵게 (Ctrl+B)`처럼 표시
- 커서 위치의 서식은 버튼 강조(`aria-pressed`), 실행 취소/다시 실행은 기록이 없으면 비활성화
- 레지스트리에 등록된 동작은 반드시 `executeCommand()`로 실행(로직 중복 금지). 단축키가 없는 삽입/실행 취소
  계열만 에디터 커맨드를 직접 호출. 버튼 `mousedown`은 `preventDefault`해서 에디터 선택 영역을 유지
- **상태바**: 문서 이름, 단어 수, 글자 수(공백 제외, 툴팁에 공백 포함), 선택 글자 수(선택 시에만), 현재 블록 종류
  (본문 / 제목 N / 목록 / 인용 / 코드 블록 / 표 …)
- 작업 영역 위에 흰 종이 한 장이 놓인 Word 레이아웃. 문서 타이포그래피(제목 크기, 목록 기호, 표 테두리)는
  Tailwind preflight가 지우므로 `src/styles/editor.css`에서 다시 정의한다
- **색상은 Claude 앱 팔레트**(라이트 테마만). 값은 `src/styles/globals.css`의 Tailwind 테마 토큰
  (`chrome`, `chrome-hover`, `chrome-border`, `canvas`, `ink`, `ink-muted`, `accent`)에 한 곳으로만 정의하고
  컴포넌트에 색상 코드를 하드코딩하지 말 것. (히스토리: 파랑 → 진한 회색 → Claude 앱 색으로 변경됨)

## 진행 방식 (중요)
1. 먼저 위 요구사항을 바탕으로 프로젝트 디렉토리 구조와 마일스톤 계획을 제안할 것
   (바로 코드를 작성하지 말고, 계획을 먼저 보여주고 확인받을 것)
2. 계획 승인 후 다음 순서로 구현:
   ① 기본 Tiptap 에디터 셋업 (React + StarterKit)
   ② 마크다운 문법 실시간 변환 + decoration 기반 raw 노출/숨김
   ③ 커맨드 레지스트리 + 키맵 구조 (Typora 단축키 표 전체 반영)
   ④ 마크다운 직렬화/파싱 (round-trip 테스트 포함)
   ⑤ Tauri 데스크탑 래핑 + 파일 시스템 연동
   ⑥ Mermaid 커스텀 노드 확장 (클라이언트 사이드)
   ⑦ PlantUML 커스텀 노드 확장 (지연 로딩 + Web Worker 기반 클라이언트 사이드)
3. 각 단계마다 실행 가능한 상태로 커밋하고, 테스트(가능하면 Vitest)를 함께 작성할 것

## 비목표 (지금 범위에 포함하지 않음)
- 실시간 협업(Yjs/CRDT) — 추후 별도 단계
- 서버 동기화(SaaS 계정/클라우드 저장) — 추후 별도 단계
- 모바일 앱
- 코드 서명 — 보류(아래 "빌드 / 배포" 참고)
- `view.*`는 `src/commands/viewCommands.ts`가 등록하고 상태는 `viewState.ts`가 소유한다. 사이드바는 개요 패널뿐이고
  (`toggleSidebar`/`outline`이 같은 패널을 토글), 소스 모드는 textarea 편집 후 끌 때 파싱해 반영한다.
  에디터에 포커스가 없어도 view 단축키가 먹도록 `Editor.tsx`에 window keydown 리스너가 있다(`defaultPrevented`면 건너뜀).
- **메뉴**: 리본과 같은 그룹/항목(파일 / 편집 / 글꼴 / 단락 / 삽입 / 다이어그램 / 보기) + 끝에 **도움말**(README 보기).
  단, 리본의 "내보내기" 그룹은 메뉴에서 최상위가 아니라 **파일 > 내보내기 서브메뉴**다(`EXPORT_MENU_TEXT`, 같은 `exportActions`를 재사용).
  `src/menu/menuModel.ts`가 `ribbonActions.ts`에서 모델을 만들고(리본에 항목을 추가하면 메뉴에도 자동 반영),
  Windows/Linux 데스크탑과 웹은 앱 안 `MenuBar`(툴바와 같은 `chrome` 색)로, macOS 데스크탑만 네이티브 메뉴(`platform/desktop/menu.ts`)로 그린다
  (`Editor.tsx`의 `USE_IN_APP_MENU = !isTauri() || platform !== 'mac'`).
  Windows 네이티브 메뉴 바는 OS가 흰색으로 그려 색을 바꿀 수 없어서 앱 안 메뉴 바로 바꿨다(Alt+문자 니모닉은 없음).
  웹에도 같은 메뉴 바가 있어 도움말/언어 전환을 쓸 수 있다. 단 웹은 최근 파일을 기록하지 않으므로(`openFileAt` 없음) `Editor.tsx`가 `MenuBar`에
  `showRecent={isTauri()}`를 넘겨 `buildMenuModel(…, { showRecent })`로 "최근에 연 파일" 서브메뉴를 뺀다.
  앱 안 메뉴 바/웹에서는 파일·보기 단축키를 `Editor.tsx`의 window keydown 리스너가 처리한다(에디터가 처리한 키는 건너뜀).
  서식 항목은 accelerator 없이 단축키 표시만 한다(Tiptap 키맵과 이중 실행 방지).
- **파일 > 최근에 연 파일**(최대 10개, `MAX_RECENT_FILES`): 목록은 `src/commands/recentFiles.ts`가 localStorage(`markwiz:recent-files`)에 두고
  `useRecentFiles`로 구독한다. 메뉴 모델은 `buildMenuModel(keymap, recentFiles)`가 서브메뉴로 만들고 `MenuBar`가 목록이 바뀔 때 다시 만든다
  (macOS 네이티브 메뉴는 `installNativeMenu`가 구독해서 통째로 다시 설정, 반환값이 구독 해제 함수). 기록은 `file.open`/`file.save*`에서
  `rememberFile`이 하며, **`PlatformAPI.openFileAt`이 있는 플랫폼(데스크탑)에서만** 기록한다(웹의 "경로"는 파일명일 뿐이라). 여는 함수는
  `fileCommands.openRecentFile` — 열기 실패 시 목록에서 빼고 `showNotice`(상태바 안내)로 알린다. 경로 비교는 윈도우 경로면 대소문자/`\`·`/` 무시.
  레지스트리 커맨드가 아니라 메뉴 항목의 `run` 클로저다(경로 인자가 필요하고 단축키가 없어서)
- **`.md`/`.markdown` 파일 연결**: `tauri.conf.json`의 `bundle.fileAssociations`(NSIS/MSI가 설치 시 등록; `markwiz.exe` 단독 실행에는
  적용 안 됨). `description`은 반드시 ASCII만 쓴다 — WiX(MSI)의 기본 코드페이지(1252)가 한글을 못 담아 `light.exe`가
  `LGHT0311`로 조용히 실패한다(에러 메시지 자체는 상세하되 기본 `pnpm tauri build` 로그엔 안 보임, `--verbose` 필요).
  실행 파일이 파일 경로를 인자로 받았을 때 실제로 그 문서를 여는 것은 별도 배선: Rust `lib.rs`가 `tauri-plugin-single-instance`를
  **맨 처음** 플러그인으로 등록(두 번째 실행이 인자를 콜백으로 넘기고 새 창 없이 종료 — 이 창 포커스 로직도 여기서),
  최초 실행 인자는 `StartupFile` managed state에 담아 `take_startup_file` 커맨드로 한 번만 꺼내 간다.
  프런트는 `platform/desktop/startupFile.ts`가 마운트 시 `take_startup_file`을 부르고 `open-file` 이벤트(2차 실행분)를 구독,
  두 경로 모두 `fileCommands.openRecentFile`로 위임해 최근 파일 기록/실패 처리 로직을 그대로 재사용한다.
  **연결 확인 체크박스 — NSIS**: 원본 템플릿(tauri-cli-v2.11.4, `gh api repos/tauri-apps/tauri/contents/...`로 받음)은 확인 없이
  무조건 연결한다. `src-tauri/nsis/installer.nsi`에 커스텀 페이지(`Var AssociateFiles` + `Page custom PageFileAssociation …`,
  StartMenu 페이지와 Install 페이지 사이, `{{#if file_associations}}`로 감쌈)를 추가하고 `bundle.windows.nsis.template`으로 연결했다.
  `.onInit`에서 `$AssociateFiles`를 기본 체크(`BST_CHECKED`)로 초기화해야 한다 — 안 하면 무인 설치(`/P`, 이 페이지가
  `SkipIfPassive`로 생략됨)에서 값이 빈 문자열로 남아 연결이 전혀 안 된다(이전 버전 대비 회귀). 새 LangString(`mwAssocQuestion` 등)은
  `${LANG_ENGLISH}`와 `${LANG_KOREAN}` 둘 다 정의한다 — `languages`에 언어를 늘리면 여기도 추가해야 한다.
  **연결 확인 체크박스 — MSI(WiX)**: 같은 방식으로 `tauri-cli-v2.11.4`의 원본 `main.wxs`를 받아 `src-tauri/msi/main.wxs`로
  커스터마이징하고 `bundle.windows.wix.template`으로 연결했다. `ASSOCIATEMD` Property(기본값 `"1"`)를 만들고, `WixUI_InstallDir`의
  InstallDirDlg/VerifyReadyDlg 사이에 체크박스가 있는 `FileAssocDlg`를 끼워 넣었다(같은 파일에 이미 있던 라이선스
  건너뛰기 블록처럼, 기본 `Publish` 규칙을 더 높은 `Order`로 덮어쓰는 방식). **파일 연결 항목은 실행 파일(`Path`)
  컴포넌트에서 분리한 별도 `FileAssociations` 컴포넌트**에 두고 `<Condition>ASSOCIATEMD</Condition>`을 건다 — 안 그러면 체크
  해제 시 실행 파일 자체가 설치되지 않는다. 또한 원본의 `ProgId Advertise="yes"`/`Extension Advertise="yes"` 방식은 그
  컴포넌트의 키패스가 반드시 File이어야 한다는 WiX 제약(ICE19)이 있어 조건부 컴포넌트에 못 쓰므로, 같은 효과를 내는
  일반 `RegistryKey`/`RegistryValue`(`HKCR`, perMachine 설치에서 `HKLM\Software\Classes`로 매핑됨)로 직접 썼다.
  MSI는 무인 설치(`/qn`, `/qb`)에서 UI 시퀀스 자체를 건너뛰므로 NSIS와 달리 별도 스킵 처리가 필요 없다(Property 기본값이
  그대로 적용됨)
- **도움말**: `HelpDialog`가 `README.md?raw`를 읽기 전용 에디터로 보여준다. 사용자 문서와 별개 인스턴스이며
  `commandKeymap`/`focusLineDecoration`을 뺀다(넣으면 Ctrl+S가 README를 저장함). raw HTML 배너는 제거하고 이미지 경로를 번들 URL로 바꾼다
  README.md/README.en.md 둘 다 `?raw`로 들어 있고, **README 안의 링크는 창 안에서 처리**한다(`onClickCapture`): `README.en.md`/`README.md`는 언어 전환,
  `#앵커`는 GitHub 규칙(`slugifyHeading`)으로 제목을 찾아 스크롤, 그 밖의 상대 경로는 `preventDefault`만 한다 — 안 막으면 웹뷰가 앱 화면을
  없는 경로로 이동시켜 버린다. `https:` 등 절대 주소는 건드리지 않는다. 참고: 인라인 코드 서식 안의 링크(`` [`CLAUDE.md`](CLAUDE.md) ``)는
  Tiptap code 마크가 다른 마크를 배제해 링크로 남지 않는다
- **도움말 > Markwiz 정보**(`AboutDialog`): 버전은 `src/appInfo.ts`가 package.json에서 읽고, 소개글·라이선스도 그 파일에 둔다.
  `appInfo.test.ts`가 package.json / Cargo.toml / tauri.conf.json 버전이 같은지 검사한다
- 창 제목(파일명)은 `document.title`로는 Tauri 창에 반영되지 않아 `platform/desktop/windowTitle.ts`가 창 API로 설정한다
- **다국어(ko/en)**: 라이브러리 없이 `src/i18n/`(`messages.ts` 사전 + `i18n.ts`). 사용자에게 보이는 문자열은 **하드코딩하지 말고**
  `messages.ts`에 키를 추가해 `t()`(React 밖) 또는 `useLanguage()`+`t()`(컴포넌트, 언어 바뀌면 재렌더)로 쓴다. `en`은
  `Record<MessageKey, string>`이라 `ko`에 키를 추가하고 `en`에 빠뜨리면 타입 에러가 난다. 리본 항목은 `label`이 아니라 `labelKey`
  (`actionLabel()`로 렌더 시점에 해석)이고 메뉴 모델은 `buildMenuModel` 호출 시점에 `t()`를 부르므로 `MenuBar`/네이티브 메뉴는 언어
  구독으로 다시 만든다. 새 언어는 `messages.ts` 사전 + `LANGUAGES` + (설치 프로그램은) NSIS `languages`/LangString, WiX `wix.language`+`.wxl`.
  **언어 우선순위**: 사용자가 도움말 > 언어에서 고른 값(`markwiz:language`) > 설치 프로그램 언어 > 브라우저/OS 언어.
  설치 프로그램 언어는 레지스트리 `HKCU\Software\objectworld\Markwiz`의 `Installer Language`(Windows LCID: 1042 한국어, 1033 영어)에
  NSIS(Tauri 기본 템플릿)와 MSI(우리 `main.wxs`가 `!(loc.TauriLanguage)`로 기록)가 쓰고, Rust `installer_language` 커맨드가 `reg query`로
  읽어 `platform/desktop/installerLanguage.ts`가 `persist:false`로 적용한다(저장하지 않아야 이후 사용자가 직접 고르기 전까진 설치 언어를 따름).
  WiX는 실행 중 언어 전환이 안 돼 **언어마다 MSI가 따로** 나온다(`Markwiz_<ver>_x64_ko-KR.msi`/`_en-US.msi`, 한국어는 코드페이지 949라
  MSI 안에 한글이 들어가도 된다 — 단 `fileAssociations.description`은 en-US 빌드가 1252라 여전히 ASCII). 예제 문서(`editor.initialContent`)는
  그 탭이 아직 손대지 않았으면(`tab.dirty === false`) 언어 전환에 맞춰 교체된다. 테스트는 한국어 UI를 가정하므로 `src/test/setup.ts`가 매번 `ko`로 되돌린다.
  웹도 메뉴 바의 도움말 > 언어에서 전환한다(고른 값이 없으면 브라우저 언어). macOS 네이티브 메뉴의 체크 항목/재구성은 코드만 작성했고 실행 검증은 못 했다.
  NSIS 설치 프로그램은 내용이 압축돼 있어 빌드 후 문자열을 검색해 검증할 수 없다(빌드 성공까지만 확인). MSI는 `dark.exe`
  (`%LOCALAPPDATA%\tauri\WixTools314`)로 풀어 대화상자 문자열과 `Installer Language` 값을 확인했다
- **다중 문서 탭**: `src/commands/tabsState.ts`가 열려 있는 탭 목록(`DocumentTab[]` — id/path/name/dirty)과 활성 탭 id를 들고 있는
  유일한 소스다. **탭마다 독립된 Tiptap `Editor` 인스턴스**가 있고(`src/editor/DocumentPane.tsx`), 비활성 탭도 계속 마운트해
  둔 채 `hidden`(=display:none)으로만 숨긴다 — 그래야 탭을 오가도 실행 취소 기록/커서/스크롤 위치/다이어그램 NodeView 상태가
  남는다(소스 모드의 기존 "숨기기만 하고 언마운트 안 함" 패턴과 동일). `Editor.tsx`는 모든 탭의 `DocumentPane`을 렌더링하면서
  각자가 등록하는 Editor 인스턴스를 `Map<tabId, Editor>`로 모아 두고, 그중 활성 탭의 Editor만 Ribbon/StatusBar/MenuBar/Sidebar/
  InsertDialog 등 기존 "단일 에디터" 컴포넌트에 그대로 넘긴다 — 그래서 탭이 여러 개가 돼도 그 컴포넌트들은 고칠 필요가 없었다.
  - **기존 `documentState.ts`(path/name)는 "활성 탭"만 보여주는 하위 호환 창구**로 남겨 뒀다(대부분의 코드가 이것만 쓰면 된다).
    `useSyncExternalStore`는 상태가 안 바뀌면 `getSnapshot()`이 매번 같은 참조를 돌려줘야 하므로, 매번 새 객체를 만들지 않고
    path/name이 실제로 바뀐 경우에만 새로 만든다(안 그러면 "Maximum update depth exceeded" 무한 루프가 난다)
  - **이미지의 상대 경로/`file://` 해석은 전역 `documentState`가 아니라 `editor.storage.documentMeta.path`(그 에디터 자신의 경로)로
    읽는다**(`src/editor/extensions/documentMeta.ts`) — 화면에 안 보이는 다른 탭의 이미지가 활성 탭의 경로로 잘못 풀리면 안 되기 때문
  - **파일을 열 때의 규칙**(`fileCommands.ts`의 `loadIntoTabs`): 같은 경로가 이미 열려 있으면 그 탭으로 옮기기만 하고 디스크에서
    다시 읽지 않는다(편집 중인 내용을 덮어쓰지 않으려는 의도 — "최근에 연 파일"로 또 열 때도 동일). 그 외에는 활성 탭이
    아직 손대지 않은 빈 "제목 없음"이면 그 탭을 재사용하고, 아니면 새 탭을 연다. `file.new`는 항상 새 빈 탭을 연다(기존 탭은
    건드리지 않음) — Typora에는 없는 동작이라 Typora 단축키 표와 무관하게 결정했다
  - **탭 전환/닫기에는 단축키를 두지 않았다**(마우스로만) — 브라우저에 배포했을 때 Ctrl+W(탭 닫기)/Ctrl+Tab(탭 전환)은 페이지가
    `preventDefault`해도 브라우저 자신의 탭을 닫거나 전환해 버려서 안전하지 않기 때문
  - **탭을 소스 모드로 보는 중에 다른 탭으로 옮기면 소스 모드가 꺼진다**(`tabCommands.ts`의 `activateTab`이 떠나는 탭에
    `view.sourceMode` 커맨드를 한 번 더 실행해 textarea 내용을 반영한 뒤 끈다) — 탭마다 소스 모드를 따로 두지 않고 단순화
  - **dirty(바뀐 내용) 추적**: 사용자의 실제 편집(`editor.on('update')`)에서만 켠다. 파일을 불러올 때도 `setContent`가 'update'를
    내길래(경로가 콘텐츠보다 먼저 반영됐는지 보는 기존 테스트가 이 이벤트에 기대고 있어 `emitUpdate:false`로 막을 수 없었다)
    `editor.storage.documentMeta.loading` 플래그로 불러오는 동안만 무시한다. 되돌리기(Undo)로 저장 시점 내용까지 돌아와도
    dirty는 그대로 켜져 있다(한 방향 플래그, 추가 추적 안 함)
  - **바뀐 내용이 있는 탭을 닫으려 하면** `CloseTabDialog`(저장/저장 안 함/취소)가 뜬다. "저장"은 그 탭을 활성화한 뒤
    `file.save`와 같은 로직(`saveActiveDocument`, 둘이 공유)을 실행한다 — "다른 이름으로 저장" 대화상자를 취소하면 탭을 닫지 않는다
  - 마지막 탭을 닫으면 항상 빈 탭 하나를 새로 연다(탭이 하나도 없는 상태를 만들지 않음)
- **문서 확대/축소**: `viewState.zoom`(1 = 100%, `MIN_ZOOM` 0.5 ~ `MAX_ZOOM` 3, `clampZoom`)이 소유하고, 커맨드 `view.zoomIn`/`zoomOut`/`actualSize`
  (`viewCommands.ts`, 단축키는 Typora 표대로 `Ctrl+Shift+=`/`-`/`9`)가 바꾼다. 키보드/메뉴는 10% 눈금(`stepZoom`, 휠로 눈금 사이에 있으면 다음 눈금으로),
  `Ctrl/Cmd+휠`·핀치는 `DocumentPane`의 non-passive wheel 리스너가 연속값으로 바꾼다(React `onWheel`은 passive라 `preventDefault` 불가).
  적용은 종이(`.markwiz-paper`)와 `SourceEditor`에 **CSS `zoom`**을 거는 방식이다 — `transform: scale`은 레이아웃/스크롤 영역이 안 따라와서 쓰지 않았다.
  종이는 **창 폭과 무관하게 항상 A4 폭(794px = 210mm)**이고 `zoom` 배율만큼 폭도 같이 커지고 작아진다(줄바꿈이 배율/창 크기와 무관하게 인쇄물과 같아야 해서 `max-w` 제한을
  뺐다 — 창보다 넓으면 `main`이 가로 스크롤). 화면 종이 안쪽 여백 72px(0.75in)에 맞춰 `@page { margin: 0.75in }`로 인쇄 여백도 같게 했다. `@media print`는 `zoom: 1 !important`로 PDF에 반영하지 않는다.
  `matchesShortcut`은 `=`/`-` 키를 `event.key`가 아니라 물리 키 코드(`Equal`/`Minus`, 숫자패드 포함)로 비교한다 — Shift를 누르면 `+`/`_`로 바뀌기 때문.
  상태바 오른쪽 배율 버튼은 100%로 되돌린다. 확대 상태는 저장하지 않는다(새로 열면 100%).
- **다이어그램 팝업**(`nodeviews/DiagramDialog.tsx`): 렌더링된 그림(`.markwiz-diagram-enlargeable`)을 클릭하면 `DiagramView`의 로컬 상태로 열린다(`createPortal`로
  `document.body`에 그려서 문서 CSS `zoom`/NodeView DOM과 무관). 문서 확대/축소와는 **별개의 자기 배율**(10%~800%, 버튼은 ×1.25, 휠은 지수)을 갖고, 처음에는 창에 맞춘
  배율(최대 200%)로 연다. 배율은 SVG의 `viewBox`(없으면 숫자 width/height — `svgSize.ts`)에 곱해 `<svg>`의 width/height/style을 직접 덮어쓴다 — Mermaid가
  넣는 `width:100%`/`max-width`를 눌러야 해서다. 배율을 바꿔도 보고 있던 중심이 유지되고, 마우스로 끌어 이동한다. 키보드(`+`/`-`/`0`/`Esc`)는 capture 단계에서
  처리하고 `preventDefault`+`stopPropagation`해서 에디터/앱 단축키로 안 흘러가게 한다. 그림에는 키보드 접근(tabindex)을 두지 않았다 — NodeView 안의 포커스 가능 요소가
  Enter를 ProseMirror에 넘겨 블록을 쪼갤 수 있어서. 코드 편집은 기존 "코드 보기" 토글로 한다.
- **표 오른쪽 버튼 메뉴**(`editor/TableContextMenu.tsx`): `DocumentPane`의 종이 `onContextMenu`가 `findCellElement`로 셀(`td`/`th`)을 찾아 `preventDefault`하고 메뉴를 연다
  (표 밖에서는 건드리지 않아 브라우저 메뉴가 그대로 뜬다). 컨텍스트 메뉴 키(Shift+F10)는 이벤트 대상이 에디터 루트 자체일 때만 커서 위치에서 셀을 찾는다 —
  표 밖 문단을 클릭했는데 커서가 표 안에 있다는 이유로 표 메뉴가 뜨면 안 되기 때문. `selectCellForMenu`는 클릭한 셀이 이미 `CellSelection` 안이면 선택을 유지하고(셀 병합 대상),
  아니면 그 셀로 커서를 옮긴다. 항목은 Tiptap Table 커맨드(`addRowBefore/After`, `deleteRow`, `addColumnBefore/After`, `deleteColumn`, `mergeCells`, `splitCell`,
  `deleteTable`)이고 `editor.can()`으로 꺼짐 표시한다(병합/분할은 이유를 툴팁으로). 단축키가 없는 편집 메뉴라 레지스트리 커맨드가 아니라 컴포넌트 안의 목록이다.
- **병합된 셀이 있는 표의 저장**(`markdown/tableHtml.ts`): GFM은 colspan/rowspan을 표현할 수 없어서, **병합이 있는 표만** 마크다운 안에 HTML `<table>` 블록으로
  직렬화한다(없는 표는 기존 GFM 그대로). 줄 사이에 빈 줄이 없어야 한 덩어리의 HTML 블록이므로 행마다 한 줄로 쓰고, 셀 내용은 스키마의 `DOMSerializer`를 쓰되
  이미지는 `renderHTML`의 화면용 주소(asset URL)가 아니라 문서의 원래 `src`로 적는다. 읽을 때는 markdown-it `html` 옵션을 켜지 **않고**(켜면 모든 HTML 토큰이 바뀐다)
  `html_table` 블록 규칙(`<table`로 시작 ~ `</table>`이 있는 줄)만 추가해 한 토큰으로 잡고, `parser.ts`가 `MarkdownParser.tokenHandlers.html_table`을 직접 달아
  `DOMParser.fromSchema`로 만든 table 노드를 그대로 끼워 넣는다(`tokenHandlers`/`push`는 공개 타입에 없지만 실제 멤버). `</table>`이 없으면 이전처럼 문단 텍스트로 남는다.
  스키마가 아는 요소만 들어오므로 `<script>` 등은 버려진다. round-trip 테스트는 `markdown/__tests__/roundtrip.test.ts`.
- **개요 영역 크기 조절**: 폭은 `viewState.sidebarWidth`(기본 256, `SIDEBAR_MIN_WIDTH` 160 ~ `SIDEBAR_MAX_WIDTH` 640, 창 폭 − 200px 이하로도 제한 — `clampSidebarWidth`)가 소유하고
  `markwiz:sidebar-width`(localStorage)에 저장해 다시 켜거나 앱을 다시 열어도 유지한다. `Sidebar.tsx`의 `SidebarResizer`(오른쪽 경계의 `role="separator"` 손잡이)가
  포인터 캡처로 끌기(포인터 x − 개요 영역 왼쪽 = 새 폭), ←/→(Shift는 64px)·Home/End 키, 더블클릭 초기화를 처리한다. 손잡이는 `aside` 안에 있어 인쇄 때 같이 숨는다.
- **넓은 표 / 표 주변 커서**: 표는 Tiptap이 감싸는 `.tableWrapper`에 `overflow-x: auto`(editor.css)라 종이 폭을 넘으면 표 안에서 가로 스크롤되고,
  커서 이동(Tab/화살표/타이핑) 때 ProseMirror `scrollIntoView`/브라우저가 그 상자를 커서 위치로 맞춘다(인쇄 때는 `overflow: visible`).
  종이 여백·작업 영역 빈 곳 클릭은 예전엔 `focus('end')`로 문서 끝으로 보냈는데(넓은 표 옆 여백을 누르면 커서가 맨 아래로 튐), 이제 `clickToCaret.ts`의
  `placeCaretNearPoint`가 누른 높이의 줄에 커서를 둔다(문서 내용보다 아래를 누를 때만 끝으로). 문서 첫 노드가 표면 표 위에 글을 쓸 곳이 없으므로
  `extensions/tableEscape.ts`가 첫 행에서 ↑(셀 첫 줄일 때, `endOfTextblock('up')`) 또는 첫 셀 맨 앞에서 ←를 누르면 표 앞에 빈 문단을 만든다
  (키맵 커맨드가 아닌 커서 이동이라 레지스트리 밖의 플러그인). 문서 끝의 표 뒤 문단은 StarterKit의 TrailingNode가 이미 붙인다(테스트에서 문단 개수가 늘어나는 이유).
- 미연결: `!theme`, PlantUML 표준 라이브러리 번들, 다크 모드

## 진행 현황
- ①~⑦ 마일스톤 모두 완료, 이어서 리본 툴바 + 상태바(섹션 6), 다중 문서 탭 완료. 테스트는 Vitest(327개) + Rust `cargo test`(5개), `pnpm test`
- 현재 버전 **0.1.7**(2026-11-29). 이전: 0.1.6(2026-11-16), 0.1.5(2026-11-15), 0.1.4(2026-11-12), 0.1.3(2026-10-29), 0.1.2(2026-09-23), 0.1.1(2026-09-23), 0.1.0(2026-09-20 첫 릴리즈). 버전은 `package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json` 세 곳을
  함께 올리고 README의 버전/릴리즈 노트/설치 파일명도 같이 갱신한다. 릴리즈는 `v0.1.0` 형식의 git 태그
- 원격: `origin/main` (github.com/objectworld/markwiz)

## 구현 결정 (코드만 봐서는 알기 어려운 것)
- **마크다운 round-trip**: `prosemirror-markdown` + `markdown-it`(+footnote)로 직접 구현(`src/markdown/`).
  Tiptap 3.31 core에 `parseMarkdown/renderMarkdown` 필드가 있으나 공개 소비 API가 없어 쓰지 않음.
  새 커스텀 노드/마크를 추가하면 `serializer.ts`와 `parser.ts`에 수동 등록해야 한다(자동 유도 안 됨)
- **단축키 단일 소스**: StarterKit/개별 확장이 내장한 단축키는 `addKeyboardShortcuts: () => ({})`로 모두 비우고
  `CommandKeymap`(keymap.json → registry) 하나만 바인딩한다. 안 그러면 keymap.json 재매핑이 무력화됨.
  네이티브 메뉴 accelerator도 같은 keymap.json을 `toTauriAccelerator`로 변환해 사용
- **다이어그램은 별도 노드 타입이 아니라 `codeBlock` + `language`** 기반 NodeView(`DiagramView`)다. 그래서
  M4 round-trip을 그대로 재사용한다. NodeView 규칙: 미리보기 영역은 `contentEditable={false}`,
  `NodeViewContent`는 항상 마운트(CSS로만 숨김), **빈 블록은 코드 모드로 시작**(소스가 `display:none`이면
  생성 직후 커서 배치가 실패해 문서 맨 앞으로 튐)
- **PlantUML**: 엔진이 `window`/`document`(createElementNS, XMLSerializer, DOMParser)와 SVG `getBBox`/canvas
  측정을 직접 호출하므로 순수 Web Worker에서는 안 돈다 → `src/workers/plantumlWorkerShims.ts`가
  `@xmldom/xmldom` + `OffscreenCanvas`로 채운다. `viz-global.js`(UMD)는 번들 시 `globalThis.Viz`가 설정되지 않아
  엔진이 조용히 Smetana 레이아웃으로 폴백하므로 로더가 명시적으로 연결한다(회귀 테스트 있음 — 콘솔에
  "falling back to the Smetana" 메시지가 뜨면 안 됨). 결과 SVG는 DOMPurify로 sanitize 후 삽입
- **CSP 단일 소스**: `csp.ts`. 웹 빌드는 vite 플러그인이 index.html에 meta로 삽입(dev 서버 제외),
  `src-tauri/tauri.conf.json`의 `security.csp`는 같은 값을 복제하고 `src/csp.test.ts`가 일치를 검증.
  `'wasm-unsafe-eval'`과 `worker-src 'self'` 필수
- Tiptap `Image`는 기본이 block 노드라 `inline: true`로 설정(문단 안에서 텍스트와 섞이려면 필요)
- 에디터가 `null`에서 생성되는 시점에 `useEditorState` 초기 스냅샷이 갱신되지 않으므로 `Ribbon`/`StatusBar`에
  서로 다른 `key`를 줘서 재마운트한다(같은 key를 쓰면 형제 요소가 중복 렌더링됨)
- **링크/이미지 삽입**은 `window.prompt`가 아니라 `InsertDialog`(주소 입력 + 파일 선택)다. `format.hyperlink`/`format.image` 커맨드는
  `viewState.insert`만 채워 창을 연다. 파일 선택은 `PlatformAPI.pickLocalFile`(데스크탑: dialog 플러그인 → `file:///` URL,
  웹: 이미지만 data URL·1MB 제한). 로컬 파일은 마크다운에 `file:///C:/…`(경로 인코딩)로 저장한다 — 이를 위해
  ① markdown-it `validateLink`에 `file:` 추가(안 하면 재열기 시 링크/이미지가 깨짐), ② Tiptap Link `protocols: ['file']`,
  ③ 이미지 `renderHTML`이 `file://`을 `convertFileSrc`(asset 프로토콜)로 바꿔 그린다(문서 값은 그대로).
  asset 프로토콜은 `tauri` 크레이트의 `protocol-asset` feature + `tauri.conf.json`의 `assetProtocol`(scope `**`, fs scope와 동일 수준) +
  CSP `img-src`의 `asset: http://asset.localhost`가 모두 있어야 동작한다.
  **상대 경로**: 문서 폴더 또는 그 하위 폴더의 파일은 삽입 시 `relativizeLocalUrl`이 `./img/a.png`(항상 `./` 접두, `normalizeUrl`이 `a.png`를
  도메인으로 오해하지 않게)로 바꿔 저장한다. 상위 폴더/다른 곳/저장 전 문서는 절대 `file://` 유지. 화면 표시는 `resolveDisplaySrc(src, 문서경로)`가
  상대 경로를 문서 폴더 기준으로 풀어 asset URL로 바꾼다 — 그래서 `file.open`은 **문서 경로를 먼저 갱신한 뒤** 내용을 넣어야 한다(순서 바꾸지 말 것).
  Save As로 폴더가 바뀌어도 기존 상대 경로는 재작성하지 않는다 외부 `http:` 이미지도 보이도록 `img-src`에 `http:`를 허용했다
- **PDF/Word 내보내기**(`src/export/`, 툴바·메뉴의 "내보내기" 그룹). `insert.*`처럼 레지스트리 커맨드가 아니라 `ribbonActions.ts`의
  `run` 클로저다(단축키 없는 단발성 동작).
  - **PDF**(`exportPdf.ts`): 별도 라이브러리 없이 `window.print()`. 소스 코드 모드면 `view.sourceMode` 커맨드로 먼저 미리보기로
    돌아가고(파싱 실패 시 `showNotice`로 알리고 인쇄하지 않음), 화면 구성은 `editor.css`의 `@media print`가 담당한다
    (메뉴/툴바/사이드바/상태바/raw 마커 숨김, 다이어그램은 토글 상태와 무관하게 항상 `.markwiz-diagram-preview` 강제 표시).
  - **Word**(`exportDocx.ts` + `docxConvert.ts`): `docx` 패키지로 문서 트리를 직접 `.docx`로 변환한다(마크다운 재파싱이 아니라
    ProseMirror 노드를 그대로 순회). **PlantUML처럼 무거워서 동적 `import('docx')`로만 쓴다** — `docxConvert.ts`는 `docx`를
    정적으로 import하지 않고 `DocxLib`(`typeof import('docx')`) 타입 값을 `ConvertContext.docx`로 주입받는다(정적 import 시
    웹 번들에 `docx` 전체가 섞여 들어감). 목록은 문서 안에서 서로 다른 목록이 번호를 이어받지 않도록 최상위 목록마다
    새 numbering reference를 만들고(`allocateListRef`), 중첩 하위 목록은 부모 reference를 그대로 물려받는다 — 이렇게 안 하면
    docx 라이브러리가 같은 reference의 카운터를 문서 전체에서 공유해 버린다. 체크박스 목록은 네이티브 numbering을 안 쓰고
    `☐`/`☑` 글자를 붙인다. 각주는 `Document({ footnotes })` + `FootnoteReferenceRun`으로 진짜 Word 각주가 된다.
    이미지/다이어그램은 **이미 화면에 렌더링된 DOM에서 캔버스로 래스터화**한다(`collectImages.ts` + `rasterize.ts`) —
    `editor.view.nodeDOM(pos)`로 그 노드의 실제 DOM을 찾아(문서 위치 기반이라 다이어그램 오류/미렌더링으로 svg가
    없는 블록이 섞여도 순서가 어긋나지 않는다) 이미지는 캔버스 `drawImage`+`toDataURL`, 다이어그램은 svg를
    `data:image/svg+xml`로 만든 `Image`를 캔버스에 그려 PNG로 만든다(비동기 — 이미지 수집은 트리 생성 전에 먼저 끝낸다).
    두 번째 네트워크 요청이 없어 CSP `connect-src`와 무관하고 `file://`/`asset://`/`data:` 이미지는 항상 되지만,
    CORS를 안 여는 외부 `https:` 이미지는 캔버스가 오염돼(`SecurityError`) 읽을 수 없다 — 이 경우 텍스트 대체로 내려간다.
  - 이진 파일 저장을 위해 `PlatformAPI.saveBinaryFileAs`를 추가했다(데스크탑: `writeFile`, `fs:allow-write-file` 권한 필요;
    웹: Blob 다운로드). 테스트는 `docx`가 실제로 만든 `.docx`(zip)를 `jszip`(devDependency, 프로덕션 번들에는 안 들어감)으로
    열어 `word/document.xml`/`footnotes.xml`/`numbering.xml` 내용을 검사한다(마크다운 round-trip 테스트와 같은 취지)
- **인쇄(`file.print`, Ctrl+P / Cmd+P)와 HTML 내보내기**(`export.html`): `file.print`는 단축키가 있어 레지스트리 커맨드(`fileCommands.ts`)이고 툴바 파일 그룹/파일 메뉴에
  `fromCommand`로 들어간다. `export.html`은 PDF/Word처럼 `exportActions`의 `run` 클로저다. 인쇄와 PDF 내보내기는 같은 `printWhenReady`(`exportPdf.ts`)를 쓴다 —
  소스 모드면 `ensurePreviewMode`로 미리보기로 돌아간 뒤(실패하면 `notice.*SourceError` 안내) **`waitForRender`(`waitForRender.ts`)로 NodeView/다이어그램 SVG가 그려질 때까지
  기다렸다가** 인쇄한다(소스 모드에서 막 돌아온 시점에는 코드 블록/다이어그램 NodeView가 아직 DOM에 없다 — 기다리지 않으면 빈 블록이 나온다). 이미 미리보기 상태면 지연 없이 동기로 `window.print()`. 실제 호출은 `printWithFileName`이 감싼다 — PDF 기본 파일명은 `document.title`에서 나오므로(평소 제목은 `이름.md - Markwiz`) 인쇄하는 동안만 제목을 확장자 뗀 문서 이름(`pdfTitleFor`)으로 바꾸고 `afterprint`에서 되돌린다(네이티브 인쇄 대화상자에서는 검증 못 함).
  HTML(`exportHtml.ts` + `htmlConvert.ts`)은 문서 트리를 다시 직렬화하지 않고 **화면에 렌더링된 `editor.view.dom`을 복제해 정리**한다(`cleanEditorDom`): 원본 마커/위젯/다이어그램 토글/
  `contenteditable` 등 편집 흔적 제거, 그려진 다이어그램은 SVG만 남기고 못 그린 것(오류/빈 내용)은 원본 코드 표시, 체크박스는 원본 상태를 `checked` 속성으로 옮겨 읽기 전용,
  이미지는 http(s)/data:는 그대로 두고 로컬(`file://`/asset/상대 경로)은 화면 픽셀을 `rasterizeImage`로 PNG data URL로 끼워 넣는다(읽을 수 없으면 alt 텍스트).
  CSS는 `editor.css?raw`를 통째로 넣고(Tailwind `@apply` 없는 순수 CSS라야 한다), 쪽 모양(A4 794px, 안쪽 여백 72px, `@page` 0.75in)은 `PAGE_CSS`가 덧붙인다.
  복제본의 `<img>`와 원본의 `<img>`는 같은 순서라서 인덱스로 짝짓는다. 파일은 `PlatformAPI.saveBinaryFileAs`(웹: 다운로드, 데스크탑: 저장 대화상자)로 저장한다.
  PDF는 여전히 시스템 인쇄 대화상자의 "PDF로 저장"을 거치며 파일을 직접 만들지 않는다(README 한계 항목).
- **찾기/바꾸기**(`edit.find` Ctrl+F, `edit.replace` Ctrl+H): 레지스트리 커맨드(`editCommands.ts`)는 `viewState.find`만 채우고 `FindDialog`가 문서 오른쪽 위에 뜬다(모달 아님, 인쇄 때는 숨음).
  검색어/대소문자 옵션/일치 목록은 에디터마다 `extensions/search.ts`의 플러그인 상태가 들고, 일치 표시는 데코레이션이라 문서(마크다운)에 영향이 없다(HTML 내보내기에서는 클래스 제거).
  일치는 한 문단 안에서만 찾는다. 바꾸기는 바꾼 글자 바로 뒤부터 다음 일치를 찾고(바꾼 글자가 검색어를 포함해도 무한 반복 안 함), 모두 바꾸기는 한 트랜잭션(실행 취소 1번).
  소스 모드에서는 동작하지 않고 안내만 띄운다(textarea는 웹뷰 자체 찾기). 메뉴 항목은 `findActions`로 **편집 메뉴에만** 있고 리본에는 없다. `edit.*`는 `Editor.tsx` 전역 keydown 처리 대상에 포함된다.
- **외부 파일 변경 감지**(데스크탑만): `PlatformAPI.fileMtime`/`OpenedDocument.mtime`(Tauri `stat`, 권한 `fs:allow-stat`). `externalChange.ts`가 경로별 "열거나 저장한 시점의 수정 시각"을 들고 있고
  (열기/저장 직후 `rememberMtime`/`refreshMtime`으로 기록 — 저장을 변경으로 오인하지 않으려면 저장 뒤에 다시 기록해야 한다), 창이 포커스를 받을 때(`focus`/`visibilitychange`) 열린 탭마다 비교해
  달라졌으면 `viewState.externalChange`(탭 id)로 `ExternalChangeDialog`를 띄운다. "다시 불러오기"는 그 탭을 활성화한 뒤 `reloadActiveFromDisk`(편집 중 내용은 버려지고 dirty 해제),
  "현재 내용 유지"는 지금 수정 시각을 새 기준으로 삼아 같은 변경으로는 다시 묻지 않는다. 파일이 사라졌거나 시각을 못 읽으면 묻지 않는다. 웹은 `fileMtime`이 없어 동작하지 않는다.
  Windows 네이티브 창의 실제 포커스 이벤트로는 검증하지 못했고(단위 테스트만), 브라우저에서는 이 기능이 꺼져 있다.

## 빌드 / 배포
- 개발 `pnpm dev`, 웹 빌드 `pnpm build`, 데스크탑 `pnpm tauri build` (Tauri v2, Rust + MSVC Build Tools 필요 — 설치됨)
- 산출물: 기본 `src-tauri/target/release/`(오래된 기본 폴더는 0.1.5 때 삭제함 — 실행 중인 앱 때문에 `CARGO_TARGET_DIR=D:\dev\markwiz-build`로 빌드해 왔고 그 경우 `D:\dev\markwiz-build
elease\`) 의 `markwiz.exe`, `bundle/nsis/*-setup.exe`, `bundle/msi/*.msi` (x64 전용)
- `markwiz.exe`가 실행 중이면 덮어쓰기가 실패한다. 사용자의 실행 중인 앱을 강제 종료하지 말고, 사용자가 닫게 하거나
  `CARGO_TARGET_DIR`을 다른 폴더로 지정해 빌드한다(전체 재컴파일 약 8분, 1.5GB)
- 코드 서명은 하지 않는다(사용자가 보류 결정). 서명 시 SmartScreen 경고가 사라지지 않는 자체 서명은 의미가 적고,
  OV/EV/Azure Trusted Signing이 필요. 적용하려면 `tauri.conf.json`의 `bundle.windows`에 설정
- exe 단독 실행은 가능하나 대상 PC에 WebView2 런타임이 있어야 한다(설치 프로그램은 자동 설치). VC++ 재배포
  패키지는 불필요. `Cargo.lock`은 애플리케이션이므로 커밋한다

## 작업 규칙
- 커밋과 push는 사용자가 요청할 때만 한다 (지금까지 요청 시에만 진행함)
- 화면 확인은 **브라우저 탭 스크린샷만** 사용한다. 데스크탑 전체 화면 캡처는 하지 않는다 — 무관한 개인 창(증권 앱 등)이
  찍힌 적이 있다. 네이티브 창 자체는 시각 검증이 불가능하므로 그 사실을 명시한다
- UI 변경은 실제 브라우저에서 동작을 확인한 뒤 완료로 보고한다. 브라우저 자동화의 Enter/타이핑 입력은 불안정하므로
  결과를 DOM으로 확인하고 안 되면 재시도한다
