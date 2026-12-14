# MeetingNotes

独立精简、纯本地优先、**零遥测**的会议录音转文字与会议总结桌面应用。

## 核心特性

- **跨平台双路音频采集**：
  - **macOS**：原生 CoreAudio / Process Tap Swift 助手（零 Xcode 依赖、零网络代码），同时捕获麦克风（「我」）与系统播放音频（「对方」）
  - **Windows**：基于 Electron Chromium 内置 WASAPI Loopback（`audio: 'loopback'`）与 `getUserMedia`，无需额外驱动即可同时采集麦克风与系统声音
  - 内置中英文回声过滤（Echo Guard）
- **多引擎语音转文字（STT）**：
  - 本地完全离线：**Apple Speech**（macOS 26+ 原生离线语音识别，已内置 Swift 辅助程序编译脚本）
  - 直连云端 / 自托管（BYOK）：OpenAI Whisper（支持自建 whisper.cpp / Speaches Base URL）、OpenAI Realtime、Groq Whisper、Deepgram Nova-3、阿里云通义千问 Qwen Realtime ASR
- **结构化会议总结（V3 流水线）**：
  - 自动分块与 Map-Reduce 归约（支持短会直出与数小时长会议分段提炼去重）
  - 输出会议总览、主题分段要点、关键决策、带负责人/截止日期的待办事项、待确认问题、风险点
  - 支持内置多种会议模板（自动结构、1 on 1、项目评审、客户沟通等）
  - 支持 **Ollama（纯本地离线）**、OpenAI 官方 API、OpenAI 兼容接口（DeepSeek / 自建网关）、Anthropic Claude、Google Gemini
- **本地存储与导出**：
  - 基于 Electron 43 / Node 24 内置 `node:sqlite` + FTS5 全文检索（**零原生 C++ `.node` 编译依赖**，macOS / Windows 完美跨平台）
  - 导出 Markdown、PDF、纯文本、结构化 JSON
- **隐私与安全基线**：
  - **零遥测、零 Google Analytics、零崩溃上报、零许可证/闭源子模块、零隐身或键盘钩子代码**
  - 全部 API Key 均通过 Electron `safeStorage`（macOS Keychain / Windows DPAPI）加密保存，不落明文、不回传渲染进程

## 快速启动

```bash
# 1. 安装依赖
npm install

# 2. (macOS) 编译原生音频采集 & Apple Speech 离线识别组件
npm run build:macos-audio
npm run build:apple-speech

# 3. 开发模式启动 / 生产构建启动
npm run dev
npm run start

# 4. 打包安装包
npm run package      # macOS arm64 DMG
npm run package:win  # Windows x64 安装包 (.exe) & 免安装绿色包 (.zip)
```

## 校验与安全自检

```bash
npm run typecheck      # 前后端 TypeScript 类型检查
npm run build:all      # 完整编译原生助手 + 前端 + Electron 主进程
npm run test:summary   # 运行会议总结流水线与回声过滤单元测试
npm run audit:privacy  # 静态扫描确认零遥测 / 零隐身钩子 / 零第三方 SaaS 残留
```
