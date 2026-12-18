<div align="center">
  <img src="docs/images/logo.svg" width="110" alt="MeetingNotes 图标" />

  <h1>MeetingNotes — 纯净本地的 AI 会议转写与纪要</h1>

  <p>
    <a href="./README.md">English</a> &nbsp;|&nbsp; <strong>简体中文</strong>
  </p>

  <p>
    一款独立精简、本地优先、<strong>零遥测</strong>的 macOS / Windows 桌面端会议录音转文字与结构化总结工具。支持无驱动双路采集（麦克风 + 系统声音）、离线 Apple Speech / 自建 FunASR / 云端流式转写、Ollama 本地总结与轻量悬浮胶囊，<strong>无需任何机器人加入你的会议</strong>。
  </p>

  <p>
    <a href="https://github.com/FrankSen/meeting-notes/releases/latest">
      <img src="https://img.shields.io/github/v/release/FrankSen/meeting-notes?style=flat-square&color=6D4AE8&label=%E6%9C%80%E6%96%B0%E7%89%88%E6%9C%AC" alt="最新版本" />
    </a>
    <img src="https://img.shields.io/badge/%E6%94%AF%E6%8C%81%E5%B9%B3%E5%8F%B0-macOS%20%7C%20Windows-7C5CFF?style=flat-square" alt="支持平台" />
    <img src="https://img.shields.io/badge/%E9%9A%90%E7%A7%81%E5%AE%89%E5%85%A8-%E9%9B%B6%E9%81%A5%E6%B5%8B%E7%BA%AF%E6%9C%AC%E5%9C%B0-16A34A?style=flat-square" alt="零遥测" />
    <img src="https://img.shields.io/badge/%E6%9C%AC%E5%9C%B0%E5%AD%98%E5%82%A8-SQLite%20FTS5-0284C7?style=flat-square" alt="SQLite FTS5" />
    <img src="https://img.shields.io/badge/%E8%AF%AD%E9%9F%B3%E5%BC%95%E6%93%8E-Apple%20Speech%20%7C%20FunASR%20%7C%20Whisper%20%7C%20Qwen-8B5CF6?style=flat-square" alt="语音引擎" />
    <a href="https://github.com/FrankSen/meeting-notes/stargazers">
      <img src="https://img.shields.io/github/stars/FrankSen/meeting-notes?style=flat-square&color=F59E0B" alt="GitHub Stars" />
    </a>
    <a href="https://github.com/FrankSen/meeting-notes/releases">
      <img src="https://img.shields.io/github/downloads/FrankSen/meeting-notes/total?style=flat-square&color=10B981" alt="下载量" />
    </a>
  </p>

  <p>
    <a href="https://franksen.github.io/meeting-notes/">
      <img src="https://img.shields.io/badge/%E8%AE%BF%E9%97%AE%E5%AE%98%E6%96%B9%E7%BD%91%E7%AB%99%20%26%20%E9%85%8D%E7%BD%AE%E6%96%87%E6%A1%A3-6D4AE8?style=for-the-badge&logo=githubpages&logoColor=white" alt="访问官网" />
    </a>
    <a href="https://github.com/FrankSen/meeting-notes/releases/latest">
      <img src="https://img.shields.io/badge/%E4%B8%8B%E8%BD%BD-macOS%20(Apple%20Silicon)-1D1D1F?style=for-the-badge&logo=apple&logoColor=white" alt="下载 macOS" />
    </a>
    <a href="https://github.com/FrankSen/meeting-notes/releases/latest">
      <img src="https://img.shields.io/badge/%E4%B8%8B%E8%BD%BD-Windows%20(x64)-0078D4?style=for-the-badge&logo=windows&logoColor=white" alt="下载 Windows" />
    </a>
  </p>

  <p>
    <sub>支持 macOS 14.2+（Apple Silicon；Apple Speech 离线识别需 macOS 26+）及 Windows 10/11（x64）· 开源免费 · 无需注册账号</sub>
  </p>
</div>

---

## 界面与功能截图

<div align="center">

### 主界面与中文结构化会议纪要
<img src="docs/images/app-main.png" width="900" alt="MeetingNotes 主界面 — 薰衣草浅色风格、会议列表、会议总览、关键决策与待办事项" />
<sub>清爽的薰衣草浅/深双主题工作区：支持本地全文检索、27 套全中文结构化会议模板、Ollama 本地离线总结与 Markdown / PDF / JSON 一键导出。</sub>

<br/><br/>

### 轻量悬浮胶囊、实时双路字幕与时间戳批注
<img src="docs/images/app-overlay.png" width="660" alt="MeetingNotes 悬浮窗 — 毛玻璃迷你胶囊、一键隐藏、双路实时字幕与时间戳快捷批注" />
<sub>顶部可拖拽毛玻璃胶囊常驻桌面：展开可实时查看区分「我 / 对方」的字幕并回车记录时间戳批注；点击「隐藏」或按 <kbd>⌘</kbd>/<kbd>Ctrl</kbd> + <kbd>\</kbd> 瞬间收起，后台录音持续运行。</sub>

<br/><br/>

### 透明语音请求地址展示与自建 FunASR 接入
<img src="docs/images/app-settings-audio.png" width="880" alt="MeetingNotes 设置面板 — 音频与语音提供商展示当前实际请求地址并支持自定义 FunASR" />
<sub>6 栏统一设置结构：为每个语音识别提供商明文展示当前实际请求地址，支持自定义地址覆盖、实时麦克风电平测试与一键真实连通性校验。</sub>

<br/><br/>

### 官方网站下载中心与配置文档
<img src="docs/images/website-hero.png" width="900" alt="MeetingNotes 官方网站 — 平台自动下载与全套配置文档" />
<sub>访问 <a href="https://franksen.github.io/meeting-notes/">franksen.github.io/meeting-notes</a> 查看完整安装指引、FunASR / Ollama 配置文档并获取最新版安装包。</sub>

</div>

---

## 核心特性一览

| 模块 | 能力说明 |
| :--- | :--- |
| **无驱动双路采集与本地倍速回放** | **macOS**：零 Xcode 依赖的原生 Swift CoreAudio Process Tap + `AVAudioEngine`（无需 BlackHole / Loopback）。<br>**Windows**：内置 Chromium WASAPI Loopback（`audio: 'loopback'`）+ 麦克风采集，开箱即用。<br>支持智能合并自然段落、最新在顶 / 从早到晚排序、双击或按 `E` 原地改错字、`C` / `⌘⇧C` 快捷复制、发言人一键批量改名，以及纯本地 WAV 录音倍速（`0.75x–2.0x`）跳播播放器。 |
| **多语音引擎 + 自建 FunASR** | 支持 **Apple Speech**（macOS 26+ 免费离线）、**自定义 / FunASR (HTTP)**、**阿里云 Qwen ASR**、**OpenAI Whisper / Realtime**、**Groq Whisper**、**Deepgram Nova-3**。每个引擎均直接展示实际请求地址并支持自定义覆盖。 |
| **极速单次直出总结、思维导图与章节** | 启用 24K 单次长上下文直出 + 超长会议并发分片大幅提速；内置 **27 套全中文会议模板**、交互式 **思维导图 / 观点树**、**章节时间线**、纪要所见即所得在线编辑、可勾选待办、原文时间戳溯源与一键 **中英双语对照翻译**。 |
| **流式 AI 会议助手 & 跨会记忆问答** | 可折叠三栏工作台右侧常驻流式 AI 助手：提供「思维导图 / 关键洞察 / 会后简报」快捷卡、随纪要生成的「猜你想问」、SQLite 持久化多轮对话，以及可联动检索本机历史会议的 **跨会记忆问答**。 |
| **悬浮窗最小化与一键隐藏** | 迷你毛玻璃悬浮胶囊、展开实时字幕（支持智能合并、最新置顶与悬停复制）及时间戳批注输入、一键隐藏、自定义全局快捷键、macOS 菜单栏 / Windows 托盘常驻控制。 |
| **纯本地隐私与零遥测** | 基于 Electron 43 / Node 24 内置 `node:sqlite` + FTS5（**零原生 C++ `.node` 编译依赖**）；API 密钥通过 `safeStorage`（macOS Keychain / Windows DPAPI）加密存储；内置 `audit:privacy` 自动化隐私审计。 |
| **双语界面与浅/深色外观** | 支持 **简体中文 / English** 实时切换，默认浅色薰衣草主题，支持 **浅色 / 深色 / 跟随系统**。 |

---

## 支持的语音识别（STT）提供商与请求地址

在 **设置 → 音频与语音** 中可随时核对每个引擎的「当前实际请求地址」，并支持自定义覆盖：

| 提供商 | 协议 | 默认请求地址 | 适用场景 |
| :--- | :---: | :--- | :--- |
| **Apple Speech** | `LOCAL` | 本地离线引擎（无网络请求） | macOS 26+ 免费离线高精度识别 |
| **自定义 / FunASR (HTTP)** | `POST` | 用户自定义（自动补全 `/v1/audio/transcriptions`） | 企业内网 FunASR（`funasr-offline`）、`whisper.cpp`、Speaches |
| **Qwen ASR** | `WSS` | `wss://dashscope.aliyuncs.com/api-ws/v1/realtime?model=qwen3-asr-flash-realtime` | 阿里云北京节点，中文流式识别极佳 |
| **OpenAI Whisper** | `POST` | `https://api.openai.com/v1/audio/transcriptions` | OpenAI 或兼容 HTTP 转写服务 |
| **OpenAI Realtime** | `WSS` | `wss://api.openai.com/v1/realtime?intent=transcription` | 低延迟流式语音转录 |
| **Groq Whisper** | `POST` | `https://api.groq.com/openai/v1/audio/transcriptions` | 超高速 `whisper-large-v3-turbo` |
| **Deepgram Nova-3** | `WSS` | `wss://api.deepgram.com/v1/listen` | 跨国多语种实时流式转写 |

### 自建 FunASR 快速配置
进入 **设置 → 音频与语音 → 选择「自定义 / FunASR (HTTP)」**，填入你的接口地址（如 `https://your-asr-host/v1/audio/transcriptions`）、模型名 `funasr-offline` 及 Bearer API Key（无鉴权可留空），点击 **测试连接** 即可发起真实 WAV POST 验证：

```bash
curl https://your-asr-host/v1/audio/transcriptions \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -F file=@audio.wav \
  -F model=funasr-offline
```

---

## 支持的会议总结大模型（LLM）

| 提供商 | 配置方式 | 特点 |
| :--- | :--- | :--- |
| **Ollama（本地离线）** | `ollama pull qwen2.5:7b` | 100% 离线零费用，自动拉取本地模型列表 |
| **OpenAI 兼容接口** | Base URL + 模型名 + API Key | 兼容 DeepSeek、阿里云百炼、OneAPI、vLLM 及企业私有网关 |
| **OpenAI / Anthropic / Gemini** | 官方 API Key | 本机直连官方接口，零中间代理转发 |

---

## 默认全局快捷键

均可在 **设置 → 快捷键** 中自定义录制或一键恢复默认：

| 功能 | macOS 默认 | Windows 默认 |
| :--- | :---: | :---: |
| 显示 / 隐藏悬浮窗 | <kbd>⌘</kbd> + <kbd>\</kbd> | <kbd>Ctrl</kbd> + <kbd>\</kbd> |
| 展开 / 收起悬浮面板 | <kbd>⌘</kbd> + <kbd>⇧</kbd> + <kbd>O</kbd> | <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>O</kbd> |
| 开始 / 停止会议录音 | <kbd>⌥</kbd> + <kbd>Space</kbd> | <kbd>Alt</kbd> + <kbd>Space</kbd> |
| 显示 / 隐藏主窗口 | <kbd>⌘</kbd> + <kbd>⇧</kbd> + <kbd>M</kbd> | <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>M</kbd> |

---

## 从源码运行、审计与打包

```bash
# 1. 克隆并安装依赖
git clone https://github.com/FrankSen/meeting-notes.git
cd meeting-notes
npm install

# 2. (macOS) 编译原生音频采集 & Apple Speech 离线识别助手
npm run build:macos-audio
npm run build:apple-speech

# 3. 类型检查、会议总结单测与零遥测隐私审计
npm run typecheck
npm run test:summary
npm run audit:privacy

# 4. 本地运行或打包安装包
npm run dev          # 开发模式启动
npm run package      # 打包 macOS arm64 DMG
npm run package:win  # 打包 Windows x64 安装包 (.exe) & 绿色便携版 (.zip)

# 5. 官方网站本地预览与构建
npm run website:dev
npm run website:build
```

---

## 隐私与安全基线

- **零遥测与埋点**：无 Google Analytics、PostHog、Axiom、崩溃上报或任何后台静默请求。
- **零隐身监控与键盘钩子**：不含 `CGEventTap`、`WH_KEYBOARD_LL` 或任何进程伪装代码。
- **系统级密钥加密**：所有 API 密钥均通过 Electron `safeStorage`（macOS Keychain / Windows DPAPI）加密保存，不落明文、不回传前端渲染进程。
- **本地 SQLite 数据主权**：所有会议转录、笔记与纪要仅保存于本机应用数据目录。
