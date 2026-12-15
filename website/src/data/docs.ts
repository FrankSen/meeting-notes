export type Lang = 'zh' | 'en';

export interface DocCodeBlock {
  label?: string;
  code: string;
}

export interface DocTable {
  headers: string[];
  rows: string[][];
}

export interface DocBlock {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
  codeBlocks?: DocCodeBlock[];
  table?: DocTable;
  tip?: string;
}

export interface DocSection {
  id: string;
  titleZh: string;
  titleEn: string;
  summaryZh: string;
  summaryEn: string;
  blocksZh: DocBlock[];
  blocksEn: DocBlock[];
}

export const DOC_SECTIONS: DocSection[] = [
  {
    id: 'quick-start',
    titleZh: '快速上手与安装',
    titleEn: 'Quick Start & Installation',
    summaryZh: '3 分钟完成 macOS / Windows 安装与首次权限授权，无需安装虚拟声卡。',
    summaryEn: 'Install on macOS or Windows in minutes with zero virtual audio drivers required.',
    blocksZh: [
      {
        heading: '1. macOS（Apple Silicon）安装与权限',
        paragraphs: [
          '下载最新版 .dmg 安装包，双击挂载后将 MeetingNotes.app 拖入 Applications 目录即可。',
          '由于开源版本未购买商业 Apple Developer 签名证书，首次启动若提示“无法验证开发者”，请右键点击应用图标选择「打开」，或执行下方命令清除隔离属性：',
        ],
        codeBlocks: [
          {
            label: '解除 macOS 首次未签名隔离提示',
            code: 'xattr -cr /Applications/MeetingNotes.app',
          },
        ],
        bullets: [
          '麦克风权限：用于采集你自己的发言（标记为「我」）。',
          '屏幕与系统音频录制权限：用于通过原生 CoreAudio Process Tap 采集会议软件声音（标记为「对方」），无需 BlackHole 或 Loopback。',
        ],
      },
      {
        heading: '2. Windows（x64）安装与运行',
        paragraphs: [
          '支持两种获取方式：标准安装向导（MeetingNotes-Setup-x64.exe）或免安装绿色便携版（MeetingNotes-win-x64.zip）。',
          'Windows 版本直接调用 Chromium 内置 WASAPI Loopback 采集系统声音 + 麦克风双路音频，开箱即用。',
        ],
        tip: '未签名安装包首次启动时，Windows SmartScreen 可能弹出蓝色提示，点击「更多信息」->「仍要运行」即可。',
      },
    ],
    blocksEn: [
      {
        heading: '1. macOS (Apple Silicon) Setup & Permissions',
        paragraphs: [
          'Download the latest .dmg, mount it, and drag MeetingNotes.app to your Applications folder.',
          'Because community builds are ad-hoc signed, right-click → Open on first launch or clear quarantine:',
        ],
        codeBlocks: [
          {
            label: 'Clear macOS quarantine attribute',
            code: 'xattr -cr /Applications/MeetingNotes.app',
          },
        ],
        bullets: [
          'Microphone permission: captures your own voice (labeled "Me").',
          'Screen & System Audio Recording permission: captures meeting participants via native CoreAudio Process Tap (labeled "Other"), no virtual audio driver needed.',
        ],
      },
      {
        heading: '2. Windows (x64) Setup',
        paragraphs: [
          'Choose either the NSIS installer (MeetingNotes-Setup-x64.exe) or the portable archive (MeetingNotes-win-x64.zip).',
          'Windows uses built-in WASAPI Loopback + microphone dual-channel capture out of the box.',
        ],
        tip: 'If Windows SmartScreen shows a warning for unsigned installers, click "More info" → "Run anyway".',
      },
    ],
  },
  {
    id: 'stt-providers',
    titleZh: '语音识别（STT）与 FunASR 配置',
    titleEn: 'Speech-to-Text & FunASR Setup',
    summaryZh: '支持 7 种本地/自建/云端语音识别引擎，清晰展示每个请求地址并支持任意自定义代理或私有部署。',
    summaryEn: 'Configure local, self-hosted FunASR/Whisper, or cloud streaming STT engines with transparent request URLs.',
    blocksZh: [
      {
        heading: '各语音提供商默认请求地址一览',
        paragraphs: [
          '打开「设置 -> 音频与语音」，选中任意提供商即可在卡片顶部直接查看「当前实际请求地址」，并可在下方填入自定义地址覆盖默认域名。',
        ],
        table: {
          headers: ['语音提供商', '协议', '默认请求地址', '适用场景'],
          rows: [
            ['Apple Speech', 'LOCAL', '本地离线引擎（零网络请求）', 'macOS 26+ 免费离线高精度识别'],
            ['自定义 / FunASR (HTTP)', 'POST', '用户自定义（自动补全 /v1/audio/transcriptions）', '企业内网 FunASR / whisper.cpp / Speaches'],
            ['Qwen ASR', 'WSS', 'wss://dashscope.aliyuncs.com/api-ws/v1/realtime?model=qwen3-asr-flash-realtime', '阿里云北京节点，中英文实时流式'],
            ['OpenAI Whisper', 'POST', 'https://api.openai.com/v1/audio/transcriptions', 'OpenAI 或兼容 HTTP 转写服务'],
            ['OpenAI Realtime', 'WSS', 'wss://api.openai.com/v1/realtime?intent=transcription', 'OpenAI 低延迟实时流式'],
            ['Groq Whisper', 'POST', 'https://api.groq.com/openai/v1/audio/transcriptions', '超高速 Whisper Large v3 Turbo'],
            ['Deepgram Nova-3', 'WSS', 'wss://api.deepgram.com/v1/listen', '跨国多语种会议实时流式'],
          ],
        },
      },
      {
        heading: '接入自建 FunASR（OpenAI 兼容接口）',
        paragraphs: [
          '如果你在公司内网或个人服务器部署了兼容 OpenAI `/v1/audio/transcriptions` 协议的 FunASR 网关（例如 `model=funasr-offline`），按以下 4 步即可接入：',
        ],
        bullets: [
          '进入「设置 -> 音频与语音 -> 语音识别提供商」，选择「自定义 / FunASR (HTTP)」。',
          '在「请求地址」填入你的完整接口（如 `https://your-asr-host/v1/audio/transcriptions`）或基础路径（如 `https://your-asr-host/v1`）。',
          '在「模型名称」填入服务端约定的模型名（默认为 `funasr-offline`，可按需修改）。',
          '填入 Bearer API Key 后点击「保存」（使用系统钥匙串 / DPAPI 加密存储），再点击「测试连接」验证真实音频 POST 返回 HTTP 200 即可。',
        ],
        codeBlocks: [
          {
            label: 'MeetingNotes 发起的标准 multipart/form-data 请求等价示例',
            code: `curl https://your-asr-host/v1/audio/transcriptions \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -F file=@audio.wav \\
  -F model=funasr-offline`,
          },
        ],
        tip: '所有音频均按 16kHz / 16-bit / 单声道 WAV 分段发送，并自动支持返回 JSON 的 text / transcript / result 字段或纯文本响应。',
      },
    ],
    blocksEn: [
      {
        heading: 'Supported STT Providers & Effective Request URLs',
        paragraphs: [
          'Open Settings → Audio to inspect the exact effective request URL for every provider and override any endpoint for proxies or self-hosted gateways.',
        ],
        table: {
          headers: ['Provider', 'Protocol', 'Default Request URL', 'Best For'],
          rows: [
            ['Apple Speech', 'LOCAL', 'On-device offline engine (no network)', 'macOS 26+ free offline transcription'],
            ['Custom / FunASR (HTTP)', 'POST', 'User-defined (/v1/audio/transcriptions)', 'Self-hosted FunASR, whisper.cpp, Speaches'],
            ['Qwen ASR', 'WSS', 'wss://dashscope.aliyuncs.com/api-ws/v1/realtime?model=qwen3-asr-flash-realtime', 'Alibaba Cloud real-time Chinese/English'],
            ['OpenAI Whisper', 'POST', 'https://api.openai.com/v1/audio/transcriptions', 'OpenAI or compatible Whisper REST'],
            ['OpenAI Realtime', 'WSS', 'wss://api.openai.com/v1/realtime?intent=transcription', 'Low-latency OpenAI streaming'],
            ['Groq Whisper', 'POST', 'https://api.groq.com/openai/v1/audio/transcriptions', 'Ultra-fast Whisper Large v3 Turbo'],
            ['Deepgram Nova-3', 'WSS', 'wss://api.deepgram.com/v1/listen', 'Multilingual streaming'],
          ],
        },
      },
      {
        heading: 'Connecting Self-Hosted FunASR',
        bullets: [
          'Open Settings → Audio → select "Custom / FunASR (HTTP)".',
          'Enter your endpoint URL (e.g. `https://your-asr-host/v1/audio/transcriptions`) and model name (default `funasr-offline`).',
          'Save your optional Bearer API key (stored in OS Keychain / DPAPI) and click "Test Connection" to run a real silent-WAV POST probe.',
        ],
        codeBlocks: [
          {
            label: 'Equivalent HTTP multipart request',
            code: `curl https://your-asr-host/v1/audio/transcriptions \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -F file=@audio.wav \\
  -F model=funasr-offline`,
          },
        ],
      },
    ],
  },
  {
    id: 'llm-models',
    titleZh: 'AI 会议总结模型配置',
    titleEn: 'AI Summarization Models',
    summaryZh: '支持 Ollama 全离线本地总结，也兼容 DeepSeek、通义千问、OpenAI、Claude 与 Gemini。',
    summaryEn: 'Summarize meetings 100% locally via Ollama or connect DeepSeek, OpenAI, Claude, or Gemini.',
    blocksZh: [
      {
        heading: '方案 A：Ollama 本地完全离线（推荐，零费用）',
        paragraphs: [
          '安装 Ollama 并拉取中文能力优秀的开源模型后，在「设置 -> AI 提供商」选择「Ollama（本地模型）」，点击「刷新本地模型」即可开始总结。',
        ],
        codeBlocks: [
          {
            label: '拉取推荐本地中文总结模型',
            code: `# 16GB 内存推荐（速度快、中文结构化稳定）
ollama pull qwen2.5:7b

# 32GB+ 内存推荐（长会议归纳质量更高）
ollama pull qwen2.5:14b`,
          },
        ],
      },
      {
        heading: '方案 B：OpenAI 兼容接口（DeepSeek / 阿里云百炼 / 企业私有网关）',
        bullets: [
          '进入「设置 -> AI 提供商」，选择「OpenAI 兼容接口」。',
          '填入接口地址（例如 DeepSeek：`https://api.deepseek.com/v1`，阿里云百炼：`https://dashscope.aliyuncs.com/compatible-mode/v1`）。',
          '填写模型名（如 `deepseek-chat`、`qwen-plus`）与 API Key，点击「测试连接」验证。',
        ],
      },
      {
        heading: '方案 C：OpenAI / Anthropic Claude / Google Gemini',
        paragraphs: [
          '直接填入你自己的官方 API Key 即可使用 `gpt-4.1-mini`、`claude-sonnet-4` 或 `gemini-2.5-flash`，所有请求均由你的电脑直连官方接口，不经过任何中间代理。',
        ],
      },
    ],
    blocksEn: [
      {
        heading: 'Option A: 100% Local Offline via Ollama',
        paragraphs: [
          'Install Ollama, pull a local model, then pick Ollama in Settings → AI Providers and click Refresh Models.',
        ],
        codeBlocks: [
          {
            label: 'Pull recommended local models',
            code: `ollama pull qwen2.5:7b
ollama pull qwen2.5:14b`,
          },
        ],
      },
      {
        heading: 'Option B: OpenAI-Compatible Gateways & Cloud Providers',
        bullets: [
          'Supports DeepSeek, DashScope, OneAPI, vLLM, or private corporate gateways via OpenAI-compatible Chat Completions.',
          'Also supports direct OpenAI, Anthropic Claude, and Google Gemini APIs with zero middleman proxy.',
        ],
      },
    ],
  },
  {
    id: 'templates',
    titleZh: '中文会议模板与导出',
    titleEn: 'Chinese Note Templates & Export',
    summaryZh: '内置 27 套覆盖 7 大业务场景的全中文结构化会议模板，支持 Markdown / PDF / TXT / JSON 一键导出。',
    summaryEn: '27 structured meeting templates across 7 categories with one-click Markdown, PDF, TXT, and JSON export.',
    blocksZh: [
      {
        heading: '内置 7 大分类 27 套中文模板',
        table: {
          headers: ['分类', '内置模板示例', '自动提炼核心章节'],
          rows: [
            ['常用', '自动结构（推荐）、一对一沟通、每日站会、团队周会、客户需求调研、候选人面试', '会议总览、核心进展、挑战阻碍、双向反馈、下一步里程碑'],
            ['产品', '需求评审与对齐、产品演示与反馈、客户上线与导入、故障排查、用户深度访谈', '需求背景、方案权衡、根因分析、用户原话与待办拆解'],
            ['团队', '项目启动会、项目进度同步、迭代规划会 (Sprint)、头脑风暴、全员大会', '交付范围、风险阻塞、迭代目标、分工与排期节点'],
            ['商务', '大客户维护与复盘、老客户回访、销售漏斗复盘', '使用满意度、增购机会、成单风险与跟进计划'],
            ['招聘 / 管理 / 投资', '终面深度评估、专家顾问咨询、董事会、投资人沟通、项目路演评估', '专业评估、战略决议、核心问答与尽调跟进'],
          ],
        },
        tip: '在「设置 -> 通用 -> 会议总结默认偏好」中可固定默认模板与输出语言（默认简体中文）。',
      },
    ],
    blocksEn: [
      {
        heading: '27 Built-in Structured Templates',
        paragraphs: [
          'Every meeting runs through a deterministic V3 pipeline (normalize → chunk → structured extraction → dedup reducer → constrained polish) so action items, owners, deadlines, decisions, and risks are grounded strictly in the transcript and your notes.',
        ],
        bullets: [
          'Categories: Popular, Product, Team, Commercial, Recruiting, Leadership, and VC.',
          'Export formats: Markdown (.md), PDF (.pdf), Plain Text (.txt), and Structured JSON (.json), plus one-click Copy Markdown.',
        ],
      },
    ],
  },
  {
    id: 'overlay-shortcuts',
    titleZh: '悬浮窗与全局快捷键',
    titleEn: 'Floating Overlay & Global Keybinds',
    summaryZh: '以极简毛玻璃胶囊常驻桌面，随时展开查看实时双路字幕、记时间戳批注或一键完全隐藏。',
    summaryEn: 'Stay focused with a draggable glass pill, expandable live transcript & note bar, instant Hide, and system tray.',
    blocksZh: [
      {
        heading: '悬浮窗三种形态',
        bullets: [
          '悬浮最小化胶囊：紧凑圆角毛玻璃条，可自由拖拽并记忆位置，显示实时录音计时、展开/收起、一键「隐藏」及启停圆钮。',
          '展开实时面板：滚动展示双路实时转写字幕（区分「我」/「对方」），提供「标记重点」快捷按钮与底部批注输入框（回车自动附带 `[MM:SS]` 时间戳写入当前会议笔记）。',
          '完全隐藏 + 系统托盘：点击「隐藏」或按全局快捷键立即隐藏悬浮窗，录音在后台稳定运行；通过 macOS 菜单栏 / Windows 托盘随时恢复。',
        ],
      },
      {
        heading: '默认全局快捷键（可在设置中自定义录制）',
        table: {
          headers: ['功能', 'macOS 默认', 'Windows 默认'],
          rows: [
            ['显示 / 隐藏悬浮窗', '⌘ + \\', 'Ctrl + \\'],
            ['展开 / 收起悬浮面板', '⌘ + ⇧ + O', 'Ctrl + Shift + O'],
            ['开始 / 停止会议录音', '⌘ + ⇧ + R', 'Ctrl + Shift + R'],
            ['显示 / 隐藏主窗口', '⌘ + ⇧ + M', 'Ctrl + Shift + M'],
          ],
        },
      },
    ],
    blocksEn: [
      {
        heading: 'Three Seamless Overlay Modes',
        bullets: [
          'Compact Floating Pill: draggable translucent pill with live timer, Expand/Collapse, Hide, and Start/Stop controls.',
          'Expanded Live Panel: streams dual-channel transcript with one-click Highlight bookmarking and a quick timestamped note input.',
          'Instant Hide + System Tray: hide the overlay completely while recording continues uninterrupted in the background.',
        ],
      },
      {
        heading: 'Default Global Keybinds',
        table: {
          headers: ['Action', 'macOS', 'Windows'],
          rows: [
            ['Show / Hide Overlay', '⌘ + \\', 'Ctrl + \\'],
            ['Expand / Collapse Overlay', '⌘ + ⇧ + O', 'Ctrl + Shift + O'],
            ['Start / Stop Recording', '⌘ + ⇧ + R', 'Ctrl + Shift + R'],
            ['Show / Hide Main Window', '⌘ + ⇧ + M', 'Ctrl + Shift + M'],
          ],
        },
      },
    ],
  },
  {
    id: 'privacy-build',
    titleZh: '隐私安全与源码构建',
    titleEn: 'Privacy Architecture & Build from Source',
    summaryZh: '代码 100% 开源可审计，零埋点、零闭源二进制、零云端强制账号。',
    summaryEn: '100% open-source, auditable local-first architecture with zero telemetry and OS-encrypted keys.',
    blocksZh: [
      {
        heading: '数据与密钥安全设计',
        bullets: [
          '本地数据库：使用 Electron 43 / Node 24 内置 `node:sqlite` + FTS5 全文索引，所有会议转录、笔记与纪要仅保存于本机应用数据目录。',
          'API 密钥加密：所有 STT / LLM 密钥通过 Electron `safeStorage`（macOS Keychain / Windows DPAPI）加密保存于独立凭据文件，永不以明文落盘，也不回传给渲染进程。',
          '零遥测审计：项目内置 `npm run audit:privacy` 自动化扫描脚本，杜绝任何分析埋点、键盘钩子或第三方闭源 SaaS 域名。',
        ],
      },
      {
        heading: '从源码本地运行与打包',
        codeBlocks: [
          {
            label: '克隆、开发调试、审计与跨平台打包',
            code: `git clone https://github.com/FrankSen/meeting-notes.git
cd meeting-notes
npm install

# 隐私安全审计与单元测试
npm run audit:privacy
npm run test:summary

# 打包 macOS (Apple Silicon DMG)
npm run package

# 打包 Windows (x64 EXE 安装包 + 绿色 ZIP)
npm run package:win`,
          },
        ],
      },
    ],
    blocksEn: [
      {
        heading: 'Local-First Privacy Guarantees',
        bullets: [
          'Built-in `node:sqlite` + FTS5 local database — transcripts, notes, and summaries never leave your machine unless you call your own configured API.',
          'OS-level encryption via Electron `safeStorage` (macOS Keychain / Windows DPAPI).',
          'Automated `npm run audit:privacy` gate guaranteeing zero analytics SDKs or background tracking.',
        ],
      },
      {
        heading: 'Build from Source',
        codeBlocks: [
          {
            label: 'Clone, audit, and package',
            code: `git clone https://github.com/FrankSen/meeting-notes.git
cd meeting-notes
npm install
npm run audit:privacy
npm run package      # macOS DMG
npm run package:win  # Windows EXE + ZIP`,
          },
        ],
      },
    ],
  },
];
