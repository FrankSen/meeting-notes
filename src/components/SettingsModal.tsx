import React, { useEffect, useState } from 'react';
import {
  X,
  Mic,
  Cpu,
  ShieldCheck,
  Volume2,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Trash2,
} from 'lucide-react';
import type {
  AppSettings,
  AppleSpeechLocales,
  AudioDeviceList,
  CredentialStatusResponse,
  LlmProviderType,
  SttProviderType,
} from '../types';

interface Props {
  open: boolean;
  onClose: () => void;
  onSettingsChanged?: (settings: AppSettings) => void;
}

type Tab = 'audio' | 'stt' | 'llm' | 'privacy';

const LANGUAGE_CHOICES = [
  { value: 'auto', label: '自动检测 (Auto)' },
  { value: 'chinese', label: '中文 (zh-CN)' },
  { value: 'english-us', label: 'English (US)' },
  { value: 'japanese', label: '日本語 (ja-JP)' },
  { value: 'korean', label: '한국어 (ko-KR)' },
  { value: 'german', label: 'Deutsch (de-DE)' },
  { value: 'french', label: 'Français (fr-FR)' },
  { value: 'spanish', label: 'Español (es-ES)' },
];

export const SettingsModal: React.FC<Props> = ({ open, onClose, onSettingsChanged }) => {
  const [tab, setTab] = useState<Tab>('audio');
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [creds, setCreds] = useState<CredentialStatusResponse | null>(null);
  const [devices, setDevices] = useState<AudioDeviceList>({
    inputs: [],
    outputs: [],
    defaultInput: '',
    defaultOutput: '',
  });
  const [appleLocales, setAppleLocales] = useState<AppleSpeechLocales | null>(null);
  const [perms, setPerms] = useState<{ microphone: string; screen: string } | null>(null);
  const [ollamaModels, setOllamaModels] = useState<string[]>([]);
  const [keyDrafts, setKeyDrafts] = useState<Record<string, string>>({});
  const [dictDraft, setDictDraft] = useState('');
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [testing, setTesting] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const load = async () => {
      const [s, c, d, a, p] = await Promise.all([
        window.meetingApi.getSettings(),
        window.meetingApi.getCredentialStatus(),
        window.meetingApi.listAudioDevices(),
        window.meetingApi.getAppleSpeechLocales(),
        window.meetingApi.getPermissions(),
      ]);
      if (!active) return;
      setSettings(s);
      setDictDraft(s.userDictionary.join('\n'));
      setCreds(c);
      setDevices(d);
      setAppleLocales(a);
      setPerms(p);
      setTestResult(null);
      if (s.llmProvider === 'ollama') {
        const models = await window.meetingApi.listOllamaModels(s.ollamaBaseUrl);
        if (active) setOllamaModels(models);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [open]);

  if (!open || !settings) return null;

  const patchSettings = async (patch: Partial<AppSettings>) => {
    const updated = await window.meetingApi.updateSettings(patch);
    setSettings(updated);
    onSettingsChanged?.(updated);
    setSavedNotice('设置已保存');
    setTimeout(() => setSavedNotice(null), 1600);
  };

  const saveKey = async (credKey: string) => {
    const val = (keyDrafts[credKey] ?? '').trim();
    const res = await window.meetingApi.setCredential(credKey, val);
    if (res.ok) {
      setCreds((prev) => (prev ? { ...prev, keys: res.keys } : prev));
      setKeyDrafts((prev) => ({ ...prev, [credKey]: '' }));
      setSavedNotice(val ? '密钥已加密保存' : '密钥已清除');
      setTimeout(() => setSavedNotice(null), 1800);
    }
  };

  const refreshDevices = async () => {
    const [d, p] = await Promise.all([
      window.meetingApi.listAudioDevices(),
      window.meetingApi.getPermissions(),
    ]);
    setDevices(d);
    setPerms(p);
  };

  const refreshOllama = async () => {
    const models = await window.meetingApi.listOllamaModels(settings.ollamaBaseUrl);
    setOllamaModels(models);
  };

  const handleTestLlm = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await window.meetingApi.testLlmConnection();
    setTestResult({ ok: res.ok, message: res.message });
    setTesting(false);
  };

  const renderKeyInput = (credKey: string, label: string, placeholder: string) => {
    const status = creds?.keys?.[credKey];
    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-300 font-medium">{label}</span>
          {status?.configured ? (
            <span className="text-emerald-400">已加密保存 ({status.masked})</span>
          ) : (
            <span className="text-slate-500">未配置</span>
          )}
        </div>
        <div className="flex gap-2">
          <input
            type="password"
            value={keyDrafts[credKey] ?? ''}
            onChange={(e) => setKeyDrafts((prev) => ({ ...prev, [credKey]: e.target.value }))}
            placeholder={status?.configured ? '输入新密钥以覆盖，或留空后点击清除' : placeholder}
            className="flex-1 rounded-lg bg-slate-900 border border-slate-700/80 px-3 py-1.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
          />
          <button
            onClick={() => void saveKey(credKey)}
            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white transition"
          >
            {(keyDrafts[credKey] ?? '').trim() ? '保存' : status?.configured ? '清除' : '保存'}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[86vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <h2 className="text-base font-semibold text-white">应用设置</h2>
            {savedNotice && (
              <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300">
                {savedNotice}
              </span>
            )}
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 px-5 pt-3 border-b border-slate-800 bg-slate-900/60">
          {(
            [
              { id: 'audio', label: '音频设备', icon: Volume2 },
              { id: 'stt', label: '语音转文字', icon: Mic },
              { id: 'llm', label: '会议总结模型', icon: Cpu },
              { id: 'privacy', label: '隐私与加密', icon: ShieldCheck },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition ${
                tab === id
                  ? 'border-indigo-500 text-indigo-300'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 text-sm">
          {tab === 'audio' && (
            <>
              <div className="flex items-center justify-between">
                <div className="text-xs text-slate-400">
                  同时采集本机麦克风（标记为「我」）与系统播放音频（标记为「对方」）。
                </div>
                <button
                  onClick={() => void refreshDevices()}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
                >
                  <RefreshCw className="w-3 h-3" /> 刷新设备
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex items-center justify-between p-3 rounded-xl bg-slate-950/60 border border-slate-800">
                  <span className="text-slate-200">录制麦克风（我）</span>
                  <input
                    type="checkbox"
                    checked={settings.captureMicrophone}
                    onChange={(e) => void patchSettings({ captureMicrophone: e.target.checked })}
                    className="accent-indigo-500 w-4 h-4"
                  />
                </label>
                <label className="flex items-center justify-between p-3 rounded-xl bg-slate-950/60 border border-slate-800">
                  <span className="text-slate-200">录制系统音频（对方）</span>
                  <input
                    type="checkbox"
                    checked={settings.captureSystemAudio}
                    onChange={(e) => void patchSettings({ captureSystemAudio: e.target.checked })}
                    className="accent-indigo-500 w-4 h-4"
                  />
                </label>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">麦克风输入设备</label>
                  <select
                    value={settings.inputDeviceId || ''}
                    onChange={(e) => void patchSettings({ inputDeviceId: e.target.value || null })}
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-slate-100"
                  >
                    <option value="">跟随系统默认麦克风</option>
                    {devices.inputs.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">系统输出设备（捕获远程参会者声音）</label>
                  <select
                    value={settings.outputDeviceId || ''}
                    onChange={(e) => void patchSettings({ outputDeviceId: e.target.value || null })}
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-slate-100"
                  >
                    <option value="">跟随系统默认输出</option>
                    {devices.outputs.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                <label className="flex items-center justify-between p-3 rounded-xl bg-slate-950/60 border border-slate-800">
                  <div>
                    <div className="text-slate-200">扬声器回声过滤（Echo Guard）</div>
                    <div className="text-xs text-slate-400">
                      未戴耳机时自动抑制麦克风拾取到的对方外放回声
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.echoGuardEnabled}
                    onChange={(e) => void patchSettings({ echoGuardEnabled: e.target.checked })}
                    className="accent-indigo-500 w-4 h-4"
                  />
                </label>
              </div>

              {perms && (
                <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 space-y-2 text-xs">
                  <div className="font-medium text-slate-300">macOS 音频权限状态</div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">麦克风权限：{perms.microphone}</span>
                    {perms.microphone !== 'granted' && (
                      <button
                        onClick={async () => {
                          await window.meetingApi.requestMicPermission();
                          await refreshDevices();
                        }}
                        className="px-2.5 py-1 rounded bg-indigo-600 text-white"
                      >
                        请求麦克风权限
                      </button>
                    )}
                  </div>
                  <div className="text-slate-400">
                    系统音频捕获权限：首次点击录制系统音频时 macOS 会弹出「系统音频录制」授权提示。
                  </div>
                </div>
              )}
            </>
          )}

          {tab === 'stt' && (
            <>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">语音识别引擎</label>
                  <select
                    value={settings.sttProvider}
                    onChange={(e) => void patchSettings({ sttProvider: e.target.value as SttProviderType })}
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-slate-100"
                  >
                    <option value="apple-speech">Apple Speech（macOS 本地完全离线，推荐）</option>
                    <option value="openai-whisper">OpenAI Whisper / 自托管 Whisper HTTP</option>
                    <option value="openai-realtime">OpenAI Realtime 实时流式</option>
                    <option value="groq-whisper">Groq Whisper（极速云端）</option>
                    <option value="deepgram">Deepgram Nova-3（流式）</option>
                    <option value="qwen-realtime">阿里云通义千问 Qwen Realtime ASR</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">识别语言</label>
                  <select
                    value={settings.sttLanguage}
                    onChange={(e) => void patchSettings({ sttLanguage: e.target.value })}
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-slate-100"
                  >
                    {LANGUAGE_CHOICES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                {settings.sttProvider === 'apple-speech' && (
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-200 space-y-1">
                    <div className="font-medium">
                      Apple Speech 状态：{appleLocales?.available ? '可用（纯本机离线识别）' : '不可用（需 macOS 26+）'}
                    </div>
                    {appleLocales?.installed?.length ? (
                      <div className="text-emerald-300/80">
                        已安装本地语言包：{appleLocales.installed.join(', ')}
                      </div>
                    ) : null}
                  </div>
                )}

                {settings.sttProvider === 'openai-whisper' && (
                  <div className="space-y-3 p-3.5 rounded-xl bg-slate-950/60 border border-slate-800">
                    {renderKeyInput('openaiSttApiKey', 'OpenAI STT API Key（留空则复用 OpenAI LLM Key 或无鉴权本地服务）', 'sk-...')}
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">
                        自定义 Base URL（可选，例如本地 whisper.cpp / Speaches 地址）
                      </label>
                      <input
                        type="text"
                        value={settings.openaiSttBaseUrl}
                        onChange={(e) => void patchSettings({ openaiSttBaseUrl: e.target.value })}
                        placeholder="留空默认 https://api.openai.com"
                        className="w-full rounded-lg bg-slate-900 border border-slate-700/80 px-3 py-1.5 text-sm text-slate-100"
                      />
                    </div>
                  </div>
                )}

                {settings.sttProvider === 'openai-realtime' && (
                  <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800">
                    {renderKeyInput('openaiSttApiKey', 'OpenAI API Key（留空则复用 LLM 页 OpenAI Key）', 'sk-...')}
                  </div>
                )}

                {settings.sttProvider === 'groq-whisper' && (
                  <div className="space-y-3 p-3.5 rounded-xl bg-slate-950/60 border border-slate-800">
                    {renderKeyInput('groqSttApiKey', 'Groq API Key', 'gsk_...')}
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">模型</label>
                      <input
                        type="text"
                        value={settings.groqSttModel}
                        onChange={(e) => void patchSettings({ groqSttModel: e.target.value })}
                        className="w-full rounded-lg bg-slate-900 border border-slate-700/80 px-3 py-1.5 text-sm text-slate-100"
                      />
                    </div>
                  </div>
                )}

                {settings.sttProvider === 'deepgram' && (
                  <div className="space-y-3 p-3.5 rounded-xl bg-slate-950/60 border border-slate-800">
                    {renderKeyInput('deepgramApiKey', 'Deepgram API Key', 'dg_...')}
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">模型</label>
                      <input
                        type="text"
                        value={settings.deepgramModel}
                        onChange={(e) => void patchSettings({ deepgramModel: e.target.value })}
                        className="w-full rounded-lg bg-slate-900 border border-slate-700/80 px-3 py-1.5 text-sm text-slate-100"
                      />
                    </div>
                  </div>
                )}

                {settings.sttProvider === 'qwen-realtime' && (
                  <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800">
                    {renderKeyInput('qwenAsrApiKey', '阿里云 DashScope API Key', 'sk-...')}
                  </div>
                )}

                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    自定义专有名词词典（每行一个，用于提升转写与总结中的人名/产品名准确率）
                  </label>
                  <textarea
                    rows={3}
                    value={dictDraft}
                    onChange={(e) => setDictDraft(e.target.value)}
                    onBlur={() =>
                      void patchSettings({
                        userDictionary: dictDraft
                          .split('\n')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                    placeholder="例如：&#10;Kubernetes&#10;张三"
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-100"
                  />
                </div>
              </div>
            </>
          )}

          {tab === 'llm' && (
            <>
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">总结模型服务商</label>
                    <select
                      value={settings.llmProvider}
                      onChange={async (e) => {
                        const provider = e.target.value as LlmProviderType;
                        await patchSettings({ llmProvider: provider });
                        if (provider === 'ollama') await refreshOllama();
                      }}
                      className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-slate-100"
                    >
                      <option value="ollama">Ollama（本地完全离线，推荐）</option>
                      <option value="openai">OpenAI 官方 API</option>
                      <option value="openai-compat">OpenAI 兼容（DeepSeek / 自建网关等）</option>
                      <option value="anthropic">Anthropic Claude</option>
                      <option value="gemini">Google Gemini</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1">会议总结输出语言</label>
                    <select
                      value={settings.summaryLanguage}
                      onChange={(e) => void patchSettings({ summaryLanguage: e.target.value })}
                      className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-slate-100"
                    >
                      <option value="auto">跟随会议原语言</option>
                      <option value="zh-CN">简体中文</option>
                      <option value="en">English</option>
                    </select>
                  </div>
                </div>

                {settings.llmProvider === 'ollama' && (
                  <div className="space-y-3 p-3.5 rounded-xl bg-slate-950/60 border border-slate-800">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Ollama 地址</label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={settings.ollamaBaseUrl}
                          onChange={(e) => void patchSettings({ ollamaBaseUrl: e.target.value })}
                          className="flex-1 rounded-lg bg-slate-900 border border-slate-700/80 px-3 py-1.5 text-sm text-slate-100"
                        />
                        <button
                          onClick={() => void refreshOllama()}
                          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
                        >
                          拉取本地模型
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">模型名称</label>
                      {ollamaModels.length > 0 ? (
                        <select
                          value={settings.ollamaModel}
                          onChange={(e) => void patchSettings({ ollamaModel: e.target.value })}
                          className="w-full rounded-lg bg-slate-900 border border-slate-700/80 px-3 py-2 text-sm text-slate-100"
                        >
                          {!ollamaModels.includes(settings.ollamaModel) && (
                            <option value={settings.ollamaModel}>{settings.ollamaModel}</option>
                          )}
                          {ollamaModels.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type="text"
                          value={settings.ollamaModel}
                          onChange={(e) => void patchSettings({ ollamaModel: e.target.value })}
                          placeholder="例如 qwen2.5:7b 或 llama3.1:8b"
                          className="w-full rounded-lg bg-slate-900 border border-slate-700/80 px-3 py-1.5 text-sm text-slate-100"
                        />
                      )}
                    </div>
                  </div>
                )}

                {settings.llmProvider === 'openai' && (
                  <div className="space-y-3 p-3.5 rounded-xl bg-slate-950/60 border border-slate-800">
                    {renderKeyInput('openaiApiKey', 'OpenAI API Key', 'sk-...')}
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">模型</label>
                      <input
                        type="text"
                        value={settings.openaiModel}
                        onChange={(e) => void patchSettings({ openaiModel: e.target.value })}
                        placeholder="gpt-4.1-mini"
                        className="w-full rounded-lg bg-slate-900 border border-slate-700/80 px-3 py-1.5 text-sm text-slate-100"
                      />
                    </div>
                  </div>
                )}

                {settings.llmProvider === 'openai-compat' && (
                  <div className="space-y-3 p-3.5 rounded-xl bg-slate-950/60 border border-slate-800">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Base URL</label>
                      <input
                        type="text"
                        value={settings.openaiCompatBaseUrl}
                        onChange={(e) => void patchSettings({ openaiCompatBaseUrl: e.target.value })}
                        placeholder="https://api.deepseek.com/v1"
                        className="w-full rounded-lg bg-slate-900 border border-slate-700/80 px-3 py-1.5 text-sm text-slate-100"
                      />
                    </div>
                    {renderKeyInput('openaiCompatApiKey', 'API Key（自建无鉴权网关可留空）', 'sk-...')}
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">模型 ID</label>
                      <input
                        type="text"
                        value={settings.openaiCompatModel}
                        onChange={(e) => void patchSettings({ openaiCompatModel: e.target.value })}
                        placeholder="deepseek-chat"
                        className="w-full rounded-lg bg-slate-900 border border-slate-700/80 px-3 py-1.5 text-sm text-slate-100"
                      />
                    </div>
                  </div>
                )}

                {settings.llmProvider === 'anthropic' && (
                  <div className="space-y-3 p-3.5 rounded-xl bg-slate-950/60 border border-slate-800">
                    {renderKeyInput('anthropicApiKey', 'Anthropic API Key', 'sk-ant-...')}
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">模型</label>
                      <input
                        type="text"
                        value={settings.anthropicModel}
                        onChange={(e) => void patchSettings({ anthropicModel: e.target.value })}
                        placeholder="claude-sonnet-4-20250514"
                        className="w-full rounded-lg bg-slate-900 border border-slate-700/80 px-3 py-1.5 text-sm text-slate-100"
                      />
                    </div>
                  </div>
                )}

                {settings.llmProvider === 'gemini' && (
                  <div className="space-y-3 p-3.5 rounded-xl bg-slate-950/60 border border-slate-800">
                    {renderKeyInput('geminiApiKey', 'Google Gemini API Key', 'AIza...')}
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">模型</label>
                      <input
                        type="text"
                        value={settings.geminiModel}
                        onChange={(e) => void patchSettings({ geminiModel: e.target.value })}
                        placeholder="gemini-2.5-flash"
                        className="w-full rounded-lg bg-slate-900 border border-slate-700/80 px-3 py-1.5 text-sm text-slate-100"
                      />
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-3">
                  <button
                    disabled={testing}
                    onClick={() => void handleTestLlm()}
                    className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-xs font-medium text-white"
                  >
                    {testing ? '测试连接中...' : '测试模型连接'}
                  </button>
                  {testResult && (
                    <span
                      className={`flex items-center gap-1.5 text-xs ${
                        testResult.ok ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {testResult.ok ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
                      {testResult.message}
                    </span>
                  )}
                </div>
              </div>
            </>
          )}

          {tab === 'privacy' && (
            <div className="space-y-4 text-xs leading-relaxed text-slate-300">
              <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 space-y-1.5">
                <div className="text-sm font-semibold text-emerald-300">零遥测 · 纯本地优先架构</div>
                <p>1. 本应用不包含任何遥测、埋点、Google Analytics、崩溃上报、许可证服务器或隐身键盘钩子。</p>
                <p>2. 使用 Apple Speech + Ollama 时，所有音频、转录与总结 100% 在本机完成，不产生任何外部网络请求。</p>
                <p>3. 配置云端 API 时，你的密钥与数据仅直连你填写的官方接口，绝不经过任何中转服务器。</p>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800 space-y-1.5">
                <div>
                  <span className="text-slate-400">凭证加密状态：</span>
                  <span className="text-emerald-400 font-medium">
                    {creds?.keyringAvailable ? '系统密钥链加密 (OS safeStorage)' : '本地 AES-256-GCM 加密'}
                  </span>
                </div>
                <div className="break-all">
                  <span className="text-slate-400">本地数据目录：</span>
                  <span className="font-mono text-slate-200">{creds?.userDataPath}</span>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  onClick={async () => {
                    const res = await window.meetingApi.clearAllCredentials();
                    setCreds((prev) => (prev ? { ...prev, keys: res.keys } : prev));
                    setSavedNotice('已清空所有本地加密密钥');
                    setTimeout(() => setSavedNotice(null), 2000);
                  }}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30"
                >
                  <Trash2 className="w-3.5 h-3.5" /> 清空所有已保存的 API Key
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
