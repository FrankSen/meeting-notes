<div align="center">
  <img src="docs/images/logo.svg" width="110" alt="MeetingNotes Logo" />

  <h1>MeetingNotes — Local-First AI Meeting Transcription &amp; Notes</h1>

  <p>
    <strong>English</strong> &nbsp;|&nbsp; <a href="./README.zh-CN.md">简体中文</a>
  </p>

  <p>
    A clean, standalone, <strong>zero-telemetry</strong> desktop app for macOS and Windows that captures dual-channel meeting audio (microphone + system audio), transcribes locally or via your own STT engine (including self-hosted FunASR), and generates structured meeting summaries — with no bot joining your call.
  </p>

  <p>
    <a href="https://github.com/FrankSen/meeting-notes/releases/latest">
      <img src="https://img.shields.io/github/v/release/FrankSen/meeting-notes?style=flat-square&color=6D4AE8&label=Release" alt="Latest Release" />
    </a>
    <img src="https://img.shields.io/badge/Platform-macOS%20%7C%20Windows-7C5CFF?style=flat-square" alt="Platform" />
    <img src="https://img.shields.io/badge/Privacy-Zero%20Telemetry-16A34A?style=flat-square" alt="Zero Telemetry" />
    <img src="https://img.shields.io/badge/Storage-Local%20SQLite%20FTS5-0284C7?style=flat-square" alt="Local SQLite FTS5" />
    <img src="https://img.shields.io/badge/STT-Apple%20Speech%20%7C%20FunASR%20%7C%20Whisper%20%7C%20Qwen-8B5CF6?style=flat-square" alt="STT Engines" />
    <a href="https://github.com/FrankSen/meeting-notes/stargazers">
      <img src="https://img.shields.io/github/stars/FrankSen/meeting-notes?style=flat-square&color=F59E0B" alt="GitHub Stars" />
    </a>
    <a href="https://github.com/FrankSen/meeting-notes/releases">
      <img src="https://img.shields.io/github/downloads/FrankSen/meeting-notes/total?style=flat-square&color=10B981" alt="Downloads" />
    </a>
  </p>

  <p>
    <a href="https://franksen.github.io/meeting-notes/">
      <img src="https://img.shields.io/badge/Official%20Website%20%26%20Docs-6D4AE8?style=for-the-badge&logo=githubpages&logoColor=white" alt="Visit Website" />
    </a>
    <a href="https://github.com/FrankSen/meeting-notes/releases/latest">
      <img src="https://img.shields.io/badge/Download-macOS%20(Apple%20Silicon)-1D1D1F?style=for-the-badge&logo=apple&logoColor=white" alt="Download macOS" />
    </a>
    <a href="https://github.com/FrankSen/meeting-notes/releases/latest">
      <img src="https://img.shields.io/badge/Download-Windows%20(x64)-0078D4?style=for-the-badge&logo=windows&logoColor=white" alt="Download Windows" />
    </a>
  </p>

  <p>
    <sub>Requires macOS 14.2+ (Apple Silicon; Apple Speech offline requires macOS 26+) or Windows 10/11 (x64) · 100% Free &amp; Open-Source · No Account Required</sub>
  </p>
</div>

---

## Screenshots

<div align="center">

### Main Workspace &amp; Structured Meeting Summary
<img src="docs/images/app-main.png" width="900" alt="MeetingNotes Main Workspace — Lavender light UI with structured meeting summary, key decisions, and action items" />
<sub>Lavender light/dark workspace with instant full-text search, 27 structured templates, and grounded V3 meeting summaries powered by Ollama or cloud LLMs.</sub>

<br/><br/>

### Floating Overlay Pill, Live Transcript &amp; Timestamped Notes
<img src="docs/images/app-overlay.png" width="660" alt="MeetingNotes Floating Overlay — Draggable glass pill with Hide button, dual-channel live transcript, and quick timestamped note input" />
<sub>Draggable translucent pill stays on top during calls — expand for live dual-channel subtitles and quick timestamped notes, or hide instantly with <kbd>⌘</kbd>/<kbd>Ctrl</kbd> + <kbd>\</kbd> while recording continues in the background.</sub>

<br/><br/>

### Transparent STT Settings &amp; Self-Hosted FunASR Support
<img src="docs/images/app-settings-audio.png" width="880" alt="MeetingNotes Settings — 6-tab settings showing Custom / FunASR (HTTP) with visible effective request URL" />
<sub>Unified 6-tab settings displaying the exact effective request URL for every STT provider, with custom URL overrides, live mic level testing, and real connection probes.</sub>

<br/><br/>

### Official Website &amp; Documentation Hub
<img src="docs/images/website-hero.png" width="900" alt="MeetingNotes Official Website — Download hub and interactive configuration docs" />
<sub>Visit <a href="https://franksen.github.io/meeting-notes/">franksen.github.io/meeting-notes</a> for OS-aware downloads and complete setup guides.</sub>

</div>

---

## Why MeetingNotes?

| Capability | What MeetingNotes Provides |
| :--- | :--- |
| **Driverless Dual-Channel Audio &amp; Local Playback** | **macOS**: Native Swift CoreAudio Process Tap + `AVAudioEngine` (no BlackHole/Loopback required).<br>**Windows**: Built-in Chromium WASAPI Loopback (`audio: 'loopback'`) + microphone capture.<br>Auto-merges fragmented sentences into readable paragraphs, supports Newest-First sorting, inline correction (`E` / double-click), quick copy (`C` / `⌘⇧C`), batch speaker renaming, and seekable local WAV playback with variable speeds (`0.75x–2.0x`). |
| **Flexible &amp; Transparent STT** | On-device **Apple Speech** (macOS 26+), **Custom / FunASR (HTTP)**, **Alibaba Qwen ASR**, **OpenAI Whisper / Realtime**, **Groq Whisper**, and **Deepgram Nova-3**. Displays every active request URL and supports custom endpoints. |
| **Fast V3 Summary, Mind Map &amp; Chapters** | Single-pass 24K long-context extraction + bounded parallel chunking for ultra-fast summaries. Includes **27 structured templates**, interactive **Mind Map / Viewpoint Tree**, **Chapters &amp; Timeline**, inline summary editing, clickable action checkboxes, timestamp evidence jumps, and one-click **EN/ZH Bilingual Translation**. |
| **Streaming AI Copilot &amp; Cross-Meeting Memory** | Collapsible 3-column workspace with a right-hand streaming AI assistant featuring auto-generated **Suggested Questions**, one-click **Mind Map / Key Insights / Follow-up Brief**, SQLite-persisted chat, and **Cross-Meeting Memory** across past local meetings. |
| **Floating Pill &amp; Tray Workflow** | Compact floating pill, expandable live transcript (with smart merge &amp; newest-first toggle) + quick note input, one-click **Hide**, customizable global shortcuts, and system tray controls. |
| **True Local-First Privacy** | Built-in Node 24 / Electron 43 `node:sqlite` + FTS5 (zero native C++ `.node` binaries), OS-encrypted API keys via `safeStorage` (macOS Keychain / Windows DPAPI), **zero telemetry**, and automated `audit:privacy` scanning. |
| **Bilingual &amp; Adaptive Themes** | Instant **English / 简体中文** UI switching and **Light / Dark / System** Lavender themes. |

---

## Supported Speech-to-Text (STT) Providers

Every provider displays its exact **Effective Request URL** inside **Settings → Audio** and supports custom URL overrides:

| Provider | Protocol | Default Request URL | Highlights |
| :--- | :---: | :--- | :--- |
| **Apple Speech** | `LOCAL` | On-device (`SpeechAnalyzer`) | Free, 100% offline on macOS 26+ |
| **Custom / FunASR (HTTP)** | `POST` | User-defined (`/v1/audio/transcriptions`) | Self-hosted FunASR (`funasr-offline`), `whisper.cpp`, Speaches |
| **Qwen ASR** | `WSS` | `wss://dashscope.aliyuncs.com/api-ws/v1/realtime?model=qwen3-asr-flash-realtime` | Low-latency Alibaba Cloud Chinese/English streaming |
| **OpenAI Whisper** | `POST` | `https://api.openai.com/v1/audio/transcriptions` | Standard Whisper REST or compatible endpoint |
| **OpenAI Realtime** | `WSS` | `wss://api.openai.com/v1/realtime?intent=transcription` | Low-latency WebSocket streaming |
| **Groq Whisper** | `POST` | `https://api.groq.com/openai/v1/audio/transcriptions` | Ultra-fast `whisper-large-v3-turbo` |
| **Deepgram Nova-3** | `WSS` | `wss://api.deepgram.com/v1/listen` | Real-time multilingual streaming |

### Self-Hosted FunASR Quick Setup
Open **Settings → Audio → Custom / FunASR (HTTP)**, enter your endpoint URL (e.g. `https://your-asr-host/v1/audio/transcriptions`), set model to `funasr-offline`, save your optional Bearer API key, and click **Test Connection**. Equivalent request:

```bash
curl https://your-asr-host/v1/audio/transcriptions \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -F file=@audio.wav \
  -F model=funasr-offline
```

---

## Supported Summarization Models (LLM)

| Provider | Setup | Notes |
| :--- | :--- | :--- |
| **Ollama (Local)** | `ollama pull qwen2.5:7b` | 100% offline, zero cost, auto-discovers local models |
| **OpenAI-Compatible** | Base URL + Model + API Key | Works with DeepSeek, DashScope, OneAPI, vLLM, or private gateways |
| **OpenAI / Anthropic / Gemini** | Official API Key | Direct connection from your device — no middleman proxy |

---

## Default Global Shortcuts

All shortcuts can be customized in **Settings → Keybinds**:

| Action | macOS | Windows |
| :--- | :---: | :---: |
| Show / Hide Floating Overlay | <kbd>⌘</kbd> + <kbd>\</kbd> | <kbd>Ctrl</kbd> + <kbd>\</kbd> |
| Expand / Collapse Overlay Panel | <kbd>⌘</kbd> + <kbd>⇧</kbd> + <kbd>O</kbd> | <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>O</kbd> |
| Start / Stop Recording | <kbd>⌥</kbd> + <kbd>Space</kbd> | <kbd>Alt</kbd> + <kbd>Space</kbd> |
| Show / Hide Main Window | <kbd>⌘</kbd> + <kbd>⇧</kbd> + <kbd>M</kbd> | <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>M</kbd> |

---

## Build &amp; Audit from Source

```bash
# 1. Clone & install dependencies
git clone https://github.com/FrankSen/meeting-notes.git
cd meeting-notes
npm install

# 2. (macOS) Compile zero-dependency Swift audio & Apple Speech helpers
npm run build:macos-audio
npm run build:apple-speech

# 3. Verify types, summary pipeline tests, and zero-telemetry privacy audit
npm run typecheck
npm run test:summary
npm run audit:privacy

# 4. Run locally or package installers
npm run dev          # Development mode
npm run package      # macOS arm64 DMG
npm run package:win  # Windows x64 NSIS Installer (.exe) & Portable (.zip)

# 5. Official website preview / build
npm run website:dev
npm run website:build
```

---

## Privacy &amp; Security Guarantees

- **Zero Telemetry**: No Google Analytics, PostHog, Axiom, crash reporters, or hidden phone-home pings.
- **Zero Stealth / Keyloggers**: No `CGEventTap`, `WH_KEYBOARD_LL`, or process-disguise code.
- **Encrypted Credentials**: API keys are encrypted via OS-native `safeStorage` (macOS Keychain / Windows DPAPI) and never written in plaintext or echoed back to the renderer.
- **Local SQLite Database**: All transcripts, notes, and summaries live strictly on your machine.
