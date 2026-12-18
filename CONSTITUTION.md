# MeetingNotes 项目宪法与研发发布规范 (CONSTITUTION)

本文件是 **MeetingNotes** 项目的最高研发与发布规范。所有参与本项目的开发者与 AI 协作助手在修改代码、打包安装包、更新官网或执行发布前，**必须严格遵守本规范中的每一项条款**。

---

## 一、提交与发布审批铁律（最高优先级）

1. **严禁未经确认擅自提交或推送**：
   - 未获得项目负责人明确确认前，**禁止**执行 `git commit`、`git push`、`git tag`、`gh release create/edit/upload` 或推送 `gh-pages`。
   - 每次改动完成后，必须先在本地完成自检与构建，向负责人清晰列出「修改文件清单、验证结果、是否涉及版本号变更」，待负责人确认后再执行提交与发布。
2. **禁止在未测试前直接发 Release**：
   - 新功能或打包脚本变更后，优先在本地生成安装包并完成自测，确认无误后再打 Tag 并发布 GitHub Release。
3. **Git 提交身份隔离**：
   - 本仓库为个人开源公开仓库（`github.com/FrankSen/meeting-notes`），提交前必须确认本地 Git 身份为个人 GitHub 账号，**严禁将公司工作邮箱或工号带入 commit 历史**。
4. **Git 推送与官网部署传输规范（SSH 优先）**：
   - **首选标准**：代码、Tag 与 `gh-pages` 官网部署统一使用 SSH 远程地址（`git@github.com:FrankSen/meeting-notes.git`），避开国内网络环境下 `github.com:443` HTTPS 推送大包易超时断连的问题。
   - **受限网络兜底**（若协作者网络禁用 22 端口或暂未配置 SSH Key）：① 使用 GitHub 官方 SSH over 443（`ssh.github.com:443`）；或 ② 使用 HTTPS 配合代理及 `git -c http.version=HTTP/1.1`。
   - **Release 安装包上传**：统一使用 `gh release create / upload`（专用上传通道，大文件传输稳定）。
   - **官网部署命令**：使用统一脚本 `npm run website:deploy`（自动构建 `website/` 并复用 `origin` 的 SSH 地址推送 `gh-pages`，禁止手工拼临时目录命令）。

---

## 二、隐私、安全与合规红线（零容忍）

1. **零遥测、零追踪、零隐身监控**：
   - 严禁引入任何分析埋点（GA4、PostHog、Axiom 等）、崩溃上报、第三方商业代理或闭源二进制。
   - 严禁添加防录屏/防共享屏幕隐身功能（如 `setContentProtection`）、系统级键盘钩子（`CGEventTap`、`WH_KEYBOARD_LL`）或进程伪装代码。
2. **密钥与私有地址绝不入库**：
   - 严禁将任何真实 API Key、Token、内网域名、公司名称、员工工号或个人本地绝对路径写入源码、配置、截图、文档或测试用例。
   - `release/` 下的临时测试文件（如测试 curl 脚本）用完应及时清理；每次提交前必须执行 `npm run audit:privacy` 及敏感词扫描。
3. **本机凭据加密存储**：
   - 所有 STT / LLM 密钥只能通过 `electron/security/CredentialsStore.ts`（Electron `safeStorage`，即 macOS Keychain / Windows DPAPI）加密保存。
   - 严禁将密钥写入 `settings.json` 或明文回传给前端渲染进程。

---

## 三、历史问题复盘与产品体验基线（禁止回归）

以下条款总结自项目迭代中明确发现并修复的关键问题，后续迭代**不得破坏或回退**：

| 维度 | 强制规范（防回归基线） |
| :--- | :--- |
| **页面风格与外观** | 保持 Lavender（薰衣草紫）+ Apple 灰语义色板；**首次启动默认浅色（Light）**，支持浅色 / 深色 / 跟随系统三态切换，且同步作用于主窗口、设置弹窗与悬浮窗。 |
| **界面语言与设置结构** | 完整支持 **简体中文（默认）/ English** 实时切换（覆盖主界面、设置、悬浮窗、系统托盘）；设置弹窗保持「左侧导航 + 右侧分组卡片」的 **6 栏统一结构**（通用 / AI 提供商 / 音频与语音 / 悬浮窗 / 快捷键 / 关于）。 |
| **悬浮窗最小化与隐藏** | 悬浮窗必须支持三种形态无缝切换：① 迷你可拖拽毛玻璃胶囊；② 展开态展示**双路实时字幕 + 底部时间戳批注输入框**；③ 一键隐藏（后台录音不中断）+ 全局快捷键 + 系统托盘恢复。 |
| **STT 透明化与 FunASR** | 设置页必须对**所有语音识别提供商明文展示「当前实际请求地址（协议 + URL）」**并支持自定义覆盖；完整保留「自定义 / FunASR (HTTP)」提供商（兼容 `/v1/audio/transcriptions` + `model=funasr-offline` + Bearer Token + 真实 WAV POST 连接测试）。 |
| **中文会议模板与总结** | 所有内置会议纪要模板（名称、分组、场景说明、章节标题）与默认总结输出须采用自然规范的**中文表述**，并由 V3 总结管线输出结构化纪要。 |
| **跨平台零原生 C++ 依赖** | 数据库必须使用 Electron 内置 `node:sqlite` + FTS5，**禁止重新引入 `better-sqlite3` 等需跨平台编译 `.node` 的 C++ 依赖**；macOS 音频使用零 Xcode 依赖的 Swift 助手，Windows 使用 Chromium 内置 WASAPI Loopback。 |
| **macOS & Windows 品牌图标** | 严禁出现默认 Electron 图标或 Dock 显示 `"Electron"`：<br>• `electron/main.ts` 设置 `app.setName('MeetingNotes')`、`app.setAppUserModelId` 及 macOS `app.dock.setIcon`；<br>• `WindowController.ts` 传入 `icon`；<br>• `package.json` 与 `scripts/package-win.mjs` 分别绑定 `build/icon.icns` 与 `build/icon.ico`，Windows 打包必须使用 **`signExecutable: false`**（禁止使用会跳过图标写入的 `signAndEditExecutable: false`）；<br>• 打包日志中**不得出现 `default Electron icon is used`** 警告。 |
| **官网布局、内容与版本一致** | 官网首屏需保持宽幅容器（`max-w-[1320px]`）与充足高度及天空留白，山峦轮廓置于下半区避免遮挡标题与正文；**每次发版必须同步更新官网**：更新 `website/src/data/releases.ts`（版本、日期、链接、产物精确体积及最新中英文 `highlightsEn`/`highlightsZh`），涉及核心新能力时同步更新 `website/src/App.tsx` 功能特性卡片与双语 README，确保官网与最新 Release 100% 一致并具备版本防回退保护与浏览器 Favicon。 |
| **双语文档与 Release 说明** | `README.md`（英文默认）与 `README.zh-CN.md`（简体中文）保持双向互换，并附最新真实截图与 Badges；GitHub Release 说明**默认使用英文**，底部附 `<details>` 折叠中文说明（官网下载区更新日志卡片同样默认英文并支持 `English / 中文` 切换）。 |

---

## 四、分支管理与 Commit 规范（轻量级 GitHub Flow）

### 1. 长期分支（仅保留 2 个）
- **`main`（受保护主干）**：始终保持可构建、通过 `audit:privacy`、随时可打包的稳定状态。已开启 GitHub 分支保护（禁止 `force-push` 与删除分支）；日常新功能与实验性改造**不得直接在 `main` 上开发**。
- **`gh-pages`（官网产物专用分支）**：由 `npm run website:deploy` 自动生成并覆盖，**严禁人工在其上编写代码或合回 `main`**。

### 2. 短期开发分支（按前缀命名，合并即删）
所有开发、修复与文档改造统一从最新 `main` 切出短期分支，格式 `<type>/<kebab-case-topic>`：
- `feat/<主题>`：新功能开发（如 `feat/local-whisper`、`feat/speaker-labels`）
- `fix/<主题>`：缺陷修复（如 `fix/win-audio-loopback`、`fix/overlay-bounds`）
- `docs/<主题>`：README、配置文档、官网内容与工程规范更新（如 `docs/funasr-guide`）
- `chore/<主题>`：构建脚本、依赖升级、工具链维护（如 `chore/upgrade-electron`）
- `hotfix/v<版本>-<主题>`：线上紧急修复（从对应 `vX.Y.Z` Tag 切出，修复后合并回 `main` 并发布 `patch` 版）

> **多版本预留**：常规迭代不维护长期 `develop` 分支；未来仅当需要并行维护多个大版本（如 `v1.x` 与 `v2.x`）时，再从对应 Tag 按需切出 `release/v1.x`。

### 3. Commit 信息与合并策略
- **Conventional Commits 前缀**：统一使用 `feat:` / `fix:` / `docs:` / `style:` / `refactor:` / `chore:`，便于自动提炼中英文 Release Notes。
- **合并与清理**：特性分支在本地通过 `typecheck`、`build`、`test:summary`、`audit:privacy` 并获负责人确认后，优先使用 **PR / Squash Merge** 合入 `main`，合并后及时删除已合入的本地与远端特性分支，保持 `main` 历史线性整洁。

---

## 五、版本号规则与统一更新机制

### 1. 语义化版本规则（SemVer：`vMAJOR.MINOR.PATCH`）

| 递增类型 | 版本示例 | 适用场景 |
| :--- | :--- | :--- |
| **`patch`**（修订号） | `1.1.0` → `1.1.1` | Bug 修复、图标/样式/文案微调、兼容性修复、安全加固、文档同步 |
| **`minor`**（次版本号） | `1.1.0` → `1.2.0` | 向后兼容的新功能（新增 STT/LLM 提供商、悬浮窗新能力、新模板、官网重要改版） |
| **`major`**（主版本号） | `1.x.x` → `2.0.0` | 不兼容的本地数据库结构大改、核心架构重构或里程碑级大版本 |

> **规则**：已经正式对外发布的 `vX.Y.Z` Tag 原则上不再反复覆盖；后续任何新功能或修复发布时，统一递增版本号再打新 Tag 与新 Release。

### 2. 统一版本号更新命令（禁止手工散改）

所有版本号引用位置（桌面端 `package.json`、`package-lock.json`、官网 `website/package.json`、`website/package-lock.json`、官网 `website/src/data/releases.ts` 回退版本与下载链接）统一通过脚本同步更新：

```bash
# 预览将要变更的版本号与文件（不写入磁盘）
npm run version:bump -- patch --dry-run

# 按语义规则递增版本号（支持 patch / minor / major 或指定具体版本号如 1.2.0）
npm run version:bump -- patch
npm run version:bump -- minor
npm run version:bump -- 1.2.0

# 打包完成后可自动回填最新安装包精确体积到官网配置
npm run version:bump -- sync-sizes
```

---

## 六、标准发布检查清单（Release Checklist）

发布新版本时必须严格按以下顺序执行，**并在第 5 步前获得负责人明确确认**：

1. **统一升级版本号并同步更新官网与双语文档**：
   - 运行 `npm run version:bump -- <patch|minor|major|X.Y.Z>`；
   - **【强制】更新官网发布记录与特性展示**：更新 `website/src/data/releases.ts` 中的中英文更新亮点（`highlightsEn` / `highlightsZh`），涉及核心新特性时同步更新 `website/src/App.tsx` 特性卡片以及 `README.md` / `README.zh-CN.md`。
2. **全量构建与静态审计**：
   ```bash
   npm run typecheck
   npm run build
   npm run test:summary
   npm run website:build
   npm run audit:privacy
   ```
3. **打包双平台安装包并核验图标与产物**：
   ```bash
   npm run package      # 检查 release/mac-arm64/MeetingNotes.app/Contents/Resources/icon.icns 与 DMG
   npm run package:win  # 检查无 default Electron icon 警告，确认 EXE & ZIP 生成
   ```
4. **同步官网产物大小（可选）并本地测试**：运行 `npm run version:bump -- sync-sizes`、`npm run website:build`，本地安装验证核心流程。
5. **【必须】向负责人汇报并请求确认**：列出改动清单、版本号、变更文件及验证结果，获得明确批准后方可继续。
6. **提交并推送源码与 Tag**：使用 SSH 通道（`git@github.com:FrankSen/meeting-notes.git`）推送 `main` 与 `vX.Y.Z` Tag。
7. **创建 GitHub Release 并上传安装包**：Release 说明遵循「**英文默认 + 折叠中文**」，通过 `gh release create` 上传 `.dmg`、`Setup.exe`、`.zip` 三个安装包。
8. **【强制】部署官网至 `gh-pages`**：在 Release 创建完成后运行 `npm run website:deploy`，确保官网版本号、中英文更新日志、功能特性说明与最新 Release 安装包 100% 同步上线。
