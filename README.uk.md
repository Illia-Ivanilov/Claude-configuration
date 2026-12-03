<div align="center">

# Claude configuration

**Налаштування Claude Code для проєктів за специфікацією: субагенти, скіли, захисні хуки та шаблони документів однією командою.**

[![template-test](https://github.com/Illia-Ivanilov/Claude-configuration/actions/workflows/template-test.yml/badge.svg)](https://github.com/Illia-Ivanilov/Claude-configuration/actions/workflows/template-test.yml)
[![Release](https://img.shields.io/github/v/release/Illia-Ivanilov/Claude-configuration)](CHANGELOG.md)
[![License: MIT](https://img.shields.io/github/license/Illia-Ivanilov/Claude-configuration)](LICENSE)
![Node.js 20+](https://img.shields.io/badge/node-%E2%89%A520-339933?logo=nodedotjs&logoColor=white)
![Dependencies: none](https://img.shields.io/badge/dependencies-none-brightgreen)
[![Claude Code](https://img.shields.io/badge/Claude_Code-ready-D97757?logo=claude&logoColor=white)](https://code.claude.com/docs)
[![Use this template](https://img.shields.io/badge/Use_this_template-2ea44f?logo=github&logoColor=white)](https://github.com/Illia-Ivanilov/Claude-configuration/generate)

[English](README.md) · [Русский](README.ru.md) · **Українська**

</div>

## Навіщо

Claude Code добре пише код і погано тримається процесу: домислює обсяг роботи, звалює кілька задач в один коміт, пропускає тести й без вагань читає `.env`. Цей шаблон дає кожному проєкту ті самі рамки: специфікація за підсумками інтерв'ю, малі сплановані задачі, один коміт на задачу разом із тестами, незалежне рев'ю та хуки, які блокують небезпечні команди ще до виконання.

Шаблон винесено з реального проєкту (монорепо на Next.js і pnpm), очищено від проєктної специфіки, і він підходить для TypeScript, Rust та будь-якого іншого стеку.

## Швидкий старт

```bash
git clone https://github.com/Illia-Ivanilov/Claude-configuration.git my-project
cd my-project
node init.mjs
```

Або натисніть **Use this template** на GitHub, склонуйте новий репозиторій і запустіть `node init.mjs` у ньому.

`init.mjs` питає пресет, профіль, чи дозволена AI-атрибуція в комітах, назву проєкту та чи починати історію git наново. Потім застосовує вибір, видаляє файли, потрібні лише шаблону, робить перший коміт у `main` (hard: потім перемикається на `develop`) і пропонує запустити Claude Code з `/spec`: він проведе інтерв'ю й напише специфікацію.

Далі перевірте специфікацію та закомітьте її (hard: з гілки `chore/*`). У `medium` і `hard` продовжуйте командою `/run-stage 0`; у `lite` попросіть Claude взятися за перший пункт `docs/PLAN.md`.

Пресет, профіль і атрибуцію можна передати аргументами: `node init.mjs hard --profile=rust --attribution=off`.

## Пресети

Пресет задає суворість процесу.

| | `lite` | `medium` | `hard` |
|---|---|---|---|
| **Для чого** | портфоліо, лендинг, невеликі застосунки | за специфікацією, один розробник або мала команда | за специфікацією, команди |
| **Специфікація** | короткий `docs/PLAN.md` | повний `docs/SPEC.md`, етапи | повна SPEC з ID вимог, етапи |
| **Агенти** | coder, reviewer | planner, coder, reviewer | planner, coder, qa, reviewer |
| **Скіли** | `/spec` | `/spec`, `/run-stage`, `/prepare-mr` | `/spec`, `/run-stage`, `/prepare-mr` |
| **Гілки** | коміти в `main` дозволені | `feat/*` у захищений `main` | `feat/*` у `develop`, захищені `main` і `develop` |
| **ID задачі в комітах** | ні | ні | обов'язковий `(S1-T3)` |

## Як це працює

Повний процес `hard`. У `medium` немає кроку qa; у `lite` лише coder і reviewer.

```mermaid
flowchart LR
    S["/spec<br/>інтерв'ю → SPEC.md"] --> P["planner<br/>задачі за вимогою"]
    P --> A{{"ви затверджуєте план"}}
    A --> C["coder<br/>задача = коміт + тести"]
    C -->|наступна задача| C
    C --> Q["qa<br/>критерії приймання → тести"]
    Q -->|прогалини| C
    Q --> R["reviewer<br/>уся гілка"]
    R -->|блокери| C
    R --> M["/prepare-mr<br/>перевірки + текст MR"]
    M --> H{{"ви мержите"}}
```

`/run-stage <етап|ID>` веде цей цикл і зупиняється на кожній контрольній точці: затвердження плану, відкриті питання, підсумки рев'ю та передача роботи. Рішення, які потрібні від вас, записуються в `docs/questions.md` у фіксованому форматі (проблема, варіанти, рекомендація, що заблоковано); дрібні рішення — у `docs/decisions.md`.

## Профілі

Профіль задає тип проєкту, незалежно від пресету.

| Профіль | Для чого | Що входить |
|---|---|---|
| `web` (за замовчуванням) | сайти, вебзастосунки | команди TypeScript і pnpm, `typescript-lsp`, плагіни для UI-дизайну (impeccable, frontend-design, modern-web-guidance), перевірка через Playwright у `qa`, CI на GitHub Actions |
| `rust` | Rust, насамперед Windows (трей-застосунки, CLI, сервіси) | `cargo fmt` / `clippy -D warnings` / `test` як check-команда, `rust-analyzer-lsp`, файли тулчейну та форматування, `.cargo/config.toml` зі статичним CRT, CI на `windows-latest` |
| `generic` | усе інше | без плагінів для стеку та UI; `/spec` заповнює команди встановлення, запуску й перевірки в `CLAUDE.md`; без CI |

<details>
<summary>Докладніше: CI для web, тулчейн Rust на Windows, проєкти з двома стеками</summary>

**CI для web** запускає `lint`, `typecheck` і `test` з `--if-present`, потім `pnpm audit --prod`. Поки немає `pnpm-lock.yaml`, CI нічого не робить і лишається зеленим на етапі 0. Потрібне поле `packageManager` у `package.json` (його додає `corepack use pnpm@latest`).

**Тулчейн Rust на Windows** ставиться вручну: `rustup` з хостом `stable-x86_64-pc-windows-msvc`, Visual Studio Build Tools 2022 («Desktop development with C++» і Windows 11 SDK), потім `rustup component add rustfmt clippy rust-analyzer`. Dev Drive для `CARGO_HOME` і `target/` та виняток у Defender суттєво пришвидшують збірку. Запустіть `cargo build` один раз на початку: холодна збірка великих крейтів довга, а Stop-хук при тайм-ауті лише попереджає.

**Два стеки** (наприклад, Tauri: `package.json` і `Cargo.toml`): беріть профіль `web`. Хуки самі визначають стеки, тож Stop-хук запускає і перевірки JS, і перевірки Rust (у корені або в `src-tauri/`).

</details>

## Захисні хуки

Звичайні скрипти Node.js у `.claude/hooks/`, підключені в `.claude/settings.json`. Заблокований виклик повертає Claude причину, і він змінює підхід.

| Хук | Коли | Що робить |
|---|---|---|
| `guard-secrets` | перед будь-яким файловим або shell-інструментом | Блокує читання й запис `.env*` (крім `.env.example`) і файлів ключів, команди, що друкують змінні середовища, та рекурсивний пошук, який прочитав би `.env` |
| `guard-git` | перед shell-командами | Блокує `reset --hard`, `clean -f`, rebase, force push, `--no-verify`, коміти й пуші в захищені гілки; вимагає Conventional Commits та ID задачі. Правила беруться з репозиторію, до якого звертається команда |
| `guard-readonly` | перед shell-командами | Залишає субагентів `reviewer` і `qa` лише для читання: жодних записів у git, редиректів у файли, видалень і встановлення пакетів |
| `format-lint` | після правок | Prettier і ESLint `--fix` (коли встановлені), `rustfmt` для `.rs`; синтаксична помилка блокує |
| `stop-check` | перед тим як Claude завершить хід | Запускає typecheck і тести (або `cargo clippy` і `cargo test`) для кожного стеку, де змінювалися файли; у разі помилки Claude повертається виправляти. Зелений результат запам'ятовується, тому незмінене дерево не перевіряється двічі |

> [!IMPORTANT]
> Хуки розбирають команди регулярними виразами. Вони захищають від випадковостей, а не від цілеспрямованого обходу. Для справжньої межі ввімкніть sandbox Claude Code (`"sandbox": { "enabled": true }` у `.claude/settings.local.json`); він працює на macOS, Linux і WSL2, але не на звичайному Windows, тому шаблон його не вмикає.

## Додавання в наявний репозиторій і оновлення

```bash
node init.mjs --into ../my-repo          # або: node init.mjs medium --into ../my-repo
```

Запускайте з клону цього шаблону. Скрипт показує план (`+` додати, `~` оновити, `-` видалити) і питає підтвердження. У цільовому репозиторії нічого не комітиться.

- **Файли шаблону** (`.claude/agents`, `skills`, `hooks`, `settings.json`) оновлюються до версії шаблону. Ваші власні агенти й скіли не зачіпаються.
- **Файли проєкту** (`CLAUDE.md`, `docs/`, `.gitattributes`, CI та файли налаштувань Rust) створюються, лише якщо їх немає. У `.gitignore` і `.mcp.json` дописуються відсутні записи.
- **Ваш вибір** (пресет, профіль, атрибуція) зберігається в `.claude/template.json`, тож пізніше достатньо `git pull` тут і тієї самої команди.

Особисті налаштування кладіть у `.claude/settings.local.json`: `settings.json` перезаписується під час оновлення.

## Налаштування

### AI-атрибуція

**Вимкнена** (за замовчуванням): `settings.json` приховує трейлер `Co-Authored-By` і підпис у PR від Claude Code, `guard-git` блокує коміти з ними, а `CLAUDE.md` це прямо забороняє. **Увімкнена**: лишаються типові значення Claude Code, і `guard-git` їх пропускає (`"aiAttribution": true` у `.claude/hooks/git-rules.json`). Під час зміни налаштування через `--into` файл `CLAUDE.md` наявного проєкту не змінюється; цей рядок правте вручну.

### Context7

`.mcp.json` підключає безкоштовний сервер [Context7](https://context7.com), який дає агентам актуальну документацію бібліотек. Ключ не потрібен; Claude Code один раз спитає дозвіл на MCP-сервери проєкту. Для вищих лімітів додайте `"headers": { "Authorization": "Bearer ${CONTEXT7_API_KEY}" }` у запис `context7` і задайте `CONTEXT7_API_KEY` у середовищі, ніколи не у файлі.

### Правила git

Для кожного пресету в `.claude/hooks/git-rules.json`: захищені гілки `protected` (за замовчуванням `main`, `master`, `develop`), `requireTaskId` (за замовчуванням `true`) і `aiAttribution`.

## Що всередині

<details>
<summary>Карта файлів</summary>

| Шлях | Призначення |
|---|---|
| `CLAUDE.md` | Інструкції проєкту; `/spec` заповнює плейсхолдери `{{…}}`. Тут єдина **check-команда**, яку запускають усі агенти й скіли |
| `.claude/agents/` | `planner` (opus), `coder` (sonnet), `qa` (sonnet), `reviewer` (opus) |
| `.claude/skills/spec` | `/spec [ідея]`: інтерв'ю раундами із запропонованими відповідями, потім специфікація та заповнений `CLAUDE.md` |
| `.claude/skills/run-stage` | `/run-stage <етап\|ID>`: цикл план → код → qa → рев'ю з контрольними точками |
| `.claude/skills/prepare-mr` | `/prepare-mr [--create]`: перевірки, контроль комітів і розміру diff, текст MR/PR; `--create` відкриває його через `gh` або `glab` |
| `.claude/hooks/` | Захисні хуки вище та `lib.mjs` |
| `.claude/settings.json` | Хуки, права (заборона для секретів, дозвіл для read-only git і check-команд), плагіни |
| `.mcp.json` | MCP-сервер Context7 |
| `docs/` | Заготовка `SPEC.md`, `tasks/`, `decisions.md`, `questions.md`, `guidelines/` |
| `presets/`, `profiles/` | Накладання, які застосовує `init.mjs` (лише в шаблоні) |
| `init.mjs`, `test.mjs` | Інсталятор і самоперевірка шаблону (лише в шаблоні) |

</details>

## Часті питання

**Чи працює на Windows?** Так, Windows — основна платформа. Хуки розуміють шляхи PowerShell і Git Bash, а CI ганяє самоперевірку на Windows і Ubuntu.

**Чому Claude відмовляється комітити в `main`?** У `medium` і `hard` гілка `main` (і `develop`) захищена: робота йде в гілках `feat/*` або `chore/*`, а мержать люди. Якщо потрібно інакше, змініть `protected` у `git-rules.json`.

**Claude завершив, а Stop-хук повернув його назад. Чому?** Упав typecheck або тест. Claude має одну спробу виправити; після неї хід усе одно завершується, тож нескінченного циклу не буде. Тайм-аут або відсутній інструмент дають лише попередження.

**Можна взяти лише хуки?** Так: скопіюйте `.claude/hooks/` і блок `hooks` з `.claude/settings.json`. Потрібен лише Node.js 20+. Без `git-rules.json` хук `guard-git` застосовує правила `hard` (захищені `main`/`master`/`develop`, ID задачі обов'язковий); для м'якших правил скопіюйте файл із `presets/lite` або `presets/medium`.

## Зміна шаблону

- **Новий пресет**: створіть `presets/<назва>/` з відмінними файлами та необов'язковим `remove.txt`, потім додайте рядок у `PRESETS` в `init.mjs`.
- **Новий профіль**: створіть `profiles/<назва>.json` (що прибрати, додати або замінити) і за потреби `profiles/<назва>/` з файлами, які копіюються поверх шаблону.
- **Тести**: `node test.mjs` ставить кожен пресет і профіль у тимчасову теку, перевіряє `--into`, усі хуки та однакову структуру трьох README. CI запускає його на кожному PR.
- **Реліз**: опишіть зміни в `CHANGELOG.md` під новою версією, змержте, потім поставте тег `vX.Y.Z` на `main` і опублікуйте реліз на GitHub. `--into` показує проєктам встановлену й поточну версію.
- **Переклади**: змінюйте `README.md`, `README.ru.md` і `README.uk.md` в одному PR.

Вимоги: Node.js 20+ і git. Залежностей немає.

## Ліцензія

[MIT](LICENSE) © Illia Ivanilov
