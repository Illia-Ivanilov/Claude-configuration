<div align="center">

# Claude configuration

**Настройка Claude Code для проектов по спецификации: субагенты, скиллы, защитные хуки и шаблоны документов одной командой.**

[![template-test](https://github.com/Illia-Ivanilov/Claude-configuration/actions/workflows/template-test.yml/badge.svg)](https://github.com/Illia-Ivanilov/Claude-configuration/actions/workflows/template-test.yml)
[![Release](https://img.shields.io/github/v/release/Illia-Ivanilov/Claude-configuration)](CHANGELOG.md)
[![License: MIT](https://img.shields.io/github/license/Illia-Ivanilov/Claude-configuration)](LICENSE)
![Node.js 20+](https://img.shields.io/badge/node-%E2%89%A520-339933?logo=nodedotjs&logoColor=white)
![Dependencies: none](https://img.shields.io/badge/dependencies-none-brightgreen)
[![Claude Code](https://img.shields.io/badge/Claude_Code-ready-D97757?logo=claude&logoColor=white)](https://code.claude.com/docs)
[![Use this template](https://img.shields.io/badge/Use_this_template-2ea44f?logo=github&logoColor=white)](https://github.com/Illia-Ivanilov/Claude-configuration/generate)

[English](README.md) · **Русский** · [Українська](README.uk.md)

</div>

## Зачем

Claude Code хорошо пишет код и плохо держится процесса: додумывает объём работы, сваливает несколько задач в один коммит, пропускает тесты и без колебаний читает `.env`. Этот шаблон даёт каждому проекту одни и те же рамки: спецификация по итогам интервью, маленькие спланированные задачи, один коммит на задачу вместе с тестами, независимое ревью и хуки, которые блокируют опасные команды до выполнения.

Шаблон вынесен из реального проекта (монорепо на Next.js и pnpm), очищен от проектной специфики и подходит для TypeScript, Rust и любого другого стека.

## Быстрый старт

```bash
git clone https://github.com/Illia-Ivanilov/Claude-configuration.git my-project
cd my-project
node init.mjs
```

Или нажмите **Use this template** на GitHub, склонируйте новый репозиторий и запустите `node init.mjs` в нём.

`init.mjs` спрашивает пресет, профиль, разрешена ли AI-атрибуция в коммитах, название проекта и начинать ли историю git заново. Затем применяет выбор, удаляет файлы, нужные только шаблону, делает первый коммит в `main` (hard: потом переключается на `develop`) и предлагает запустить Claude Code с `/spec`: он проведёт интервью и напишет спецификацию.

Дальше проверьте спецификацию и закоммитьте её (hard: из ветки `chore/*`). В `medium` и `hard` продолжайте командой `/run-stage 0`; в `lite` попросите Claude взяться за первый пункт `docs/PLAN.md`.

Пресет, профиль и атрибуцию можно передать аргументами: `node init.mjs hard --profile=rust --attribution=off`.

## Пресеты

Пресет задаёт строгость процесса.

| | `lite` | `medium` | `hard` |
|---|---|---|---|
| **Для чего** | портфолио, лендинг, небольшие приложения | по спецификации, один разработчик или маленькая команда | по спецификации, команды |
| **Спецификация** | короткий `docs/PLAN.md` | полный `docs/SPEC.md`, этапы | полная SPEC с ID требований, этапы |
| **Агенты** | coder, reviewer | planner, coder, reviewer | planner, coder, qa, reviewer |
| **Скиллы** | `/spec` | `/spec`, `/run-stage`, `/prepare-mr` | `/spec`, `/run-stage`, `/prepare-mr` |
| **Ветки** | коммиты в `main` разрешены | `feat/*` в защищённый `main` | `feat/*` в `develop`, защищены `main` и `develop` |
| **ID задачи в коммитах** | нет | нет | обязателен `(S1-T3)` |

## Как это работает

Полный процесс `hard`. В `medium` нет шага qa; в `lite` только coder и reviewer.

```mermaid
flowchart LR
    S["/spec<br/>интервью → SPEC.md"] --> P["planner<br/>задачи по требованию"]
    P --> A{{"вы утверждаете план"}}
    A --> C["coder<br/>задача = коммит + тесты"]
    C -->|следующая задача| C
    C --> Q["qa<br/>критерии приёмки → тесты"]
    Q -->|пробелы| C
    Q --> R["reviewer<br/>вся ветка"]
    R -->|блокеры| C
    R --> M["/prepare-mr<br/>проверки + текст MR"]
    M --> H{{"вы мержите"}}
```

`/run-stage <этап|ID>` ведёт этот цикл и останавливается на каждой контрольной точке: утверждение плана, открытые вопросы, итоги ревью и передача работы. Решения, которые нужны от вас, записываются в `docs/questions.md` в фиксированном формате (проблема, варианты, рекомендация, что заблокировано); мелкие решения — в `docs/decisions.md`.

## Профили

Профиль задаёт тип проекта, независимо от пресета.

| Профиль | Для чего | Что входит |
|---|---|---|
| `web` (по умолчанию) | сайты, веб-приложения | команды TypeScript и pnpm, `typescript-lsp`, плагины для UI-дизайна (impeccable, frontend-design, modern-web-guidance), проверка через Playwright в `qa`, CI на GitHub Actions |
| `rust` | Rust, в первую очередь Windows (трей-приложения, CLI, сервисы) | `cargo fmt` / `clippy -D warnings` / `test` как check-команда, `rust-analyzer-lsp`, файлы тулчейна и форматирования, `.cargo/config.toml` со статическим CRT, CI на `windows-latest` |
| `generic` | всё остальное | без плагинов для стека и UI; `/spec` заполняет команды установки, запуска и проверки в `CLAUDE.md`; без CI |

<details>
<summary>Подробнее: CI для web, тулчейн Rust на Windows, проекты с двумя стеками</summary>

**CI для web** запускает `lint`, `typecheck` и `test` с `--if-present`, затем `pnpm audit --prod`. Пока нет `pnpm-lock.yaml`, CI ничего не делает и остаётся зелёным на этапе 0. Нужно поле `packageManager` в `package.json` (его добавляет `corepack use pnpm@latest`).

**Тулчейн Rust на Windows** ставится вручную: `rustup` с хостом `stable-x86_64-pc-windows-msvc`, Visual Studio Build Tools 2022 («Desktop development with C++» и Windows 11 SDK), затем `rustup component add rustfmt clippy rust-analyzer`. Dev Drive для `CARGO_HOME` и `target/` и исключение в Defender сильно ускоряют сборку. Запустите `cargo build` один раз в начале: холодная сборка больших крейтов долгая, а Stop-хук при таймауте только предупреждает.

**Два стека** (например, Tauri: `package.json` и `Cargo.toml`): берите профиль `web`. Хуки сами определяют стеки, так что Stop-хук запускает и проверки JS, и проверки Rust (в корне или в `src-tauri/`).

</details>

## Защитные хуки

Обычные скрипты Node.js в `.claude/hooks/`, подключены в `.claude/settings.json`. Заблокированный вызов возвращает Claude причину, и он меняет подход.

| Хук | Когда | Что делает |
|---|---|---|
| `guard-secrets` | перед любым файловым или shell-инструментом | Блокирует чтение и запись `.env*` (кроме `.env.example`) и файлов ключей, команды, печатающие переменные окружения, и рекурсивный поиск, который прочитал бы `.env` |
| `guard-git` | перед shell-командами | Блокирует `reset --hard`, `clean -f`, rebase, force push, `--no-verify`, коммиты и пуши в защищённые ветки; требует Conventional Commits и ID задачи. Правила берутся из репозитория, к которому обращается команда |
| `guard-readonly` | перед shell-командами | Оставляет субагентов `reviewer` и `qa` только для чтения: никаких записей в git, редиректов в файлы, удалений и установки пакетов |
| `format-lint` | после правок | Prettier и ESLint `--fix` (когда установлены), `rustfmt` для `.rs`; синтаксическая ошибка блокирует |
| `stop-check` | перед тем как Claude закончит ход | Запускает typecheck и тесты (или `cargo clippy` и `cargo test`) для каждого стека, где менялись файлы; при ошибке Claude возвращается чинить. Зелёный результат запоминается, поэтому неизменённое дерево не проверяется дважды |

> [!IMPORTANT]
> Хуки разбирают команды регулярными выражениями. Они защищают от случайностей, а не от целенаправленного обхода. Для настоящей границы включите sandbox Claude Code (`"sandbox": { "enabled": true }` в `.claude/settings.local.json`); он работает на macOS, Linux и WSL2, но не на обычном Windows, поэтому шаблон его не включает.

## Добавление в существующий репозиторий и обновление

```bash
node init.mjs --into ../my-repo          # или: node init.mjs medium --into ../my-repo
```

Запускайте из клона этого шаблона. Скрипт показывает план (`+` добавить, `~` обновить, `-` удалить) и спрашивает подтверждение. В целевом репозитории ничего не коммитится.

- **Файлы шаблона** (`.claude/agents`, `skills`, `hooks`, `settings.json`) обновляются до версии шаблона. Ваши собственные агенты и скиллы не трогаются.
- **Файлы проекта** (`CLAUDE.md`, `docs/`, `.gitattributes`, CI и файлы настроек Rust) создаются, только если их нет. В `.gitignore` и `.mcp.json` дописываются недостающие записи.
- **Ваш выбор** (пресет, профиль, атрибуция) хранится в `.claude/template.json`, поэтому позже достаточно `git pull` здесь и той же команды.

Личные настройки кладите в `.claude/settings.local.json`: `settings.json` перезаписывается при обновлении.

## Настройка

### AI-атрибуция

**Выключена** (по умолчанию): `settings.json` скрывает трейлер `Co-Authored-By` и подпись в PR от Claude Code, `guard-git` блокирует коммиты с ними, а `CLAUDE.md` это прямо запрещает. **Включена**: остаются значения Claude Code по умолчанию, и `guard-git` их пропускает (`"aiAttribution": true` в `.claude/hooks/git-rules.json`). При смене настройки через `--into` файл `CLAUDE.md` существующего проекта не меняется; эту строку правьте вручную.

### Context7

`.mcp.json` подключает бесплатный сервер [Context7](https://context7.com), который даёт агентам актуальную документацию библиотек. Ключ не нужен; Claude Code один раз спросит разрешение на MCP-серверы проекта. Для более высоких лимитов добавьте `"headers": { "Authorization": "Bearer ${CONTEXT7_API_KEY}" }` в запись `context7` и задайте `CONTEXT7_API_KEY` в окружении, никогда не в файле.

### Правила git

Для каждого пресета в `.claude/hooks/git-rules.json`: защищённые ветки `protected` (по умолчанию `main`, `master`, `develop`), `requireTaskId` (по умолчанию `true`) и `aiAttribution`.

## Что внутри

<details>
<summary>Карта файлов</summary>

| Путь | Назначение |
|---|---|
| `CLAUDE.md` | Инструкции проекта; `/spec` заполняет плейсхолдеры `{{…}}`. Здесь единственная **check-команда**, которую запускают все агенты и скиллы |
| `.claude/agents/` | `planner` (opus), `coder` (sonnet), `qa` (sonnet), `reviewer` (opus) |
| `.claude/skills/spec` | `/spec [идея]`: интервью раундами с предложенными ответами, затем спецификация и заполненный `CLAUDE.md` |
| `.claude/skills/run-stage` | `/run-stage <этап\|ID>`: цикл план → код → qa → ревью с контрольными точками |
| `.claude/skills/prepare-mr` | `/prepare-mr [--create]`: проверки, контроль коммитов и размера diff, текст MR/PR; `--create` открывает его через `gh` или `glab` |
| `.claude/hooks/` | Защитные хуки выше и `lib.mjs` |
| `.claude/settings.json` | Хуки, права (запрет для секретов, разрешение для read-only git и check-команд), плагины |
| `.mcp.json` | MCP-сервер Context7 |
| `docs/` | Заготовка `SPEC.md`, `tasks/`, `decisions.md`, `questions.md`, `guidelines/` |
| `presets/`, `profiles/` | Наложения, которые применяет `init.mjs` (только в шаблоне) |
| `init.mjs`, `test.mjs` | Установщик и самопроверка шаблона (только в шаблоне) |

</details>

## Частые вопросы

**Работает ли на Windows?** Да, Windows — основная платформа. Хуки понимают пути PowerShell и Git Bash, а CI гоняет самопроверку на Windows и Ubuntu.

**Почему Claude отказывается коммитить в `main`?** В `medium` и `hard` ветка `main` (и `develop`) защищена: работа идёт в ветках `feat/*` или `chore/*`, а мержат люди. Если нужно иначе, поменяйте `protected` в `git-rules.json`.

**Claude закончил, а Stop-хук вернул его обратно. Почему?** Упал typecheck или тест. У Claude есть одна попытка исправить; после неё ход всё равно заканчивается, так что бесконечного цикла не будет. Таймаут или отсутствующий инструмент дают только предупреждение.

**Можно взять только хуки?** Да: скопируйте `.claude/hooks/` и блок `hooks` из `.claude/settings.json`. Нужен только Node.js 20+. Без `git-rules.json` хук `guard-git` применяет правила `hard` (защищены `main`/`master`/`develop`, ID задачи обязателен); для мягких правил скопируйте файл из `presets/lite` или `presets/medium`.

## Изменение шаблона

- **Новый пресет**: создайте `presets/<имя>/` с отличающимися файлами и необязательным `remove.txt`, затем добавьте строку в `PRESETS` в `init.mjs`.
- **Новый профиль**: создайте `profiles/<имя>.json` (что убрать, добавить или заменить) и при необходимости `profiles/<имя>/` с файлами, которые копируются поверх шаблона.
- **Тесты**: `node test.mjs` ставит каждый пресет и профиль во временную папку, проверяет `--into`, все хуки и одинаковую структуру трёх README. CI запускает его на каждом PR.
- **Релиз**: опишите изменения в `CHANGELOG.md` под новой версией, смержите, затем поставьте тег `vX.Y.Z` на `main` и опубликуйте релиз на GitHub. `--into` показывает проектам установленную и текущую версию.
- **Переводы**: меняйте `README.md`, `README.ru.md` и `README.uk.md` в одном PR.

Требования: Node.js 20+ и git. Зависимостей нет.

## Лицензия

[MIT](LICENSE) © Illia Ivanilov
