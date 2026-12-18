import test from 'node:test';
import assert from 'node:assert/strict';
import esbuild from 'esbuild';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function loadTsModule(relPath) {
  const outFile = path.join(os.tmpdir(), `mn-test-${path.basename(relPath, '.ts')}-${process.pid}.cjs`);
  await esbuild.build({
    entryPoints: [path.join(root, relPath)],
    outfile: outFile,
    bundle: true,
    platform: 'node',
    target: 'node22',
    format: 'cjs',
    external: ['electron', 'better-sqlite3'],
  });
  const mod = (await import(`file://${outFile}`)).default;
  fs.rmSync(outFile, { force: true });
  return mod;
}

test('MicEchoGuard suppresses Chinese and English speaker bleed', async () => {
  const { MicEchoGuard } = await loadTsModule('electron/audio/echoGuard.ts');
  const guard = new MicEchoGuard();
  const t0 = 1_000_000;

  guard.noteRemote('我们下周三之前需要完成数据库迁移和接口联调', true, t0);
  assert.equal(guard.isEcho('下周三之前需要完成数据库迁移和接口联调', t0 + 1500), true);
  assert.equal(guard.isEcho('好的我来负责测试环境部署', t0 + 2000), false);

  guard.noteRemote('We need to finish the API migration before Friday afternoon', true, t0 + 3000);
  assert.equal(guard.isEcho('need to finish the API migration before Friday', t0 + 4000), true);
  assert.equal(guard.isEcho('Sounds good I will handle the staging rollout', t0 + 4500), false);
});

test('MeetingSummaryPipeline runs V3 normalize -> chunk -> extract -> reduce -> polish -> markdown', async () => {
  const { runMeetingSummaryPipeline, listNoteTemplates } = await loadTsModule(
    'electron/meeting/MeetingSummaryPipeline.ts',
  );

  const templates = listNoteTemplates();
  assert.ok(templates.length >= 5, 'Should expose built-in note templates');

  // Mock deterministic LLM client
  let callCount = 0;
  const mockLlm = {
    getActiveInfo: () => ({ provider: 'ollama', model: 'mock-local' }),
    async generateMeetingSummary(systemPrompt) {
      callCount++;
      if (systemPrompt.includes('MeetingOverview') || systemPrompt.includes('"overview"')) {
        return JSON.stringify({
          title: 'Q4 Release & Database Migration Sync',
          overview:
            'The team reviewed the Q4 release timeline and agreed to freeze schema changes by Wednesday so Alice can run the database migration on staging before Friday deployment.',
        });
      }
      return JSON.stringify({
        brief: 'Reviewed Q4 release timeline and database migration plan.',
        topics: ['Q4 Release', 'Database Migration'],
        decisions: [
          {
            text: 'Freeze database schema changes on Wednesday.',
            owner: 'Alice',
            confidence: 'high',
          },
        ],
        actionItems: [
          {
            text: 'Run database migration on staging environment',
            owner: 'Alice',
            deadline: 'Thursday',
            explicitness: 'explicit',
            confidence: 'high',
          },
        ],
        openQuestions: [
          {
            text: 'Confirm rollback window with operations team',
            status: 'open',
            confidence: 'medium',
          },
        ],
        risks: [
          {
            text: 'Staging environment latency may delay integration tests',
            severity: 'medium',
            confidence: 'medium',
          },
        ],
        modeSpecificFindings: {
          'Release Timeline': [
            { text: 'Schema freeze scheduled for Wednesday before Friday deployment.' },
          ],
        },
        people: [{ name: 'Alice' }],
      });
    },
  };

  const now = Date.now();
  const result = await runMeetingSummaryPipeline({
    meeting: {
      id: 'm-1',
      title: '会议记录 2026-12-14 12:00',
      startedAt: now - 600_000,
      endedAt: now,
      durationMs: 600_000,
      status: 'completed',
      userNotes: 'Focus on Wednesday schema freeze and staging migration.',
      templateId: 'auto',
      createdAt: now - 600_000,
      updatedAt: now,
    },
    segments: [
      {
        id: 1,
        meetingId: 'm-1',
        speaker: 'me',
        speakerLabel: '我',
        text: 'Let us align on the Q4 release timeline and database migration.',
        timestampMs: now - 590_000,
        confidence: 0.95,
      },
      {
        id: 2,
        meetingId: 'm-1',
        speaker: 'other',
        speakerLabel: '对方',
        text: 'Alice will run the database migration on staging by Thursday after we freeze schema changes on Wednesday.',
        timestampMs: now - 560_000,
        confidence: 0.94,
      },
      {
        id: 3,
        meetingId: 'm-1',
        speaker: 'me',
        speakerLabel: '我',
        text: 'We also need to confirm the rollback window with operations and watch staging latency.',
        timestampMs: now - 530_000,
        confidence: 0.92,
      },
    ],
    llmClient: mockLlm,
  });

  assert.ok(callCount >= 1);
  assert.equal(result.summary.schemaVersion, 3);
  assert.ok(result.summary.decisions.length >= 1);
  assert.ok(result.summary.actionItems.length >= 1);
  assert.ok(result.markdown.includes('# '));
  assert.ok(result.markdown.includes('待办事项'));
  assert.ok(result.markdown.includes('Alice'));
});

test('generateStructured retries with full transcript when attempt 1 fails instead of sending empty repair prompt', async () => {
  const { generateStructured } = await loadTsModule('electron/meeting/generateStructured.ts');
  const seenUserContents = [];
  let attempt = 0;

  const mockLlm = {
    async generateMeetingSummary(_sys, user) {
      attempt++;
      seenUserContents.push(user);
      if (attempt === 1) {
        throw new Error('模型请求超时 (120s)');
      }
      return JSON.stringify({ ok: true, value: 'recovered-with-transcript' });
    },
  };

  const res = await generateStructured({
    schemaName: 'TestSchema',
    jsonShapeHint: '{ "ok": true, "value": "" }',
    systemPrompt: 'Extract structured data.',
    userContent: '[0s] You: 本周我们确定下周三上线新版本。',
    llmHelper: mockLlm,
    validate: (raw) =>
      raw && raw.ok === true
        ? { ok: true, data: raw, errors: [], repaired: false }
        : { ok: false, errors: ['invalid'], repaired: false },
  });

  assert.equal(res.ok, true);
  assert.equal(attempt, 2);
  assert.equal(seenUserContents[1], '[0s] You: 本周我们确定下周三上线新版本。');
  assert.equal(seenUserContents[1].includes('(empty)'), false);
});

test('generateStructured fails fast and surfaces root cause on HTTP 401 auth errors', async () => {
  const { generateStructured } = await loadTsModule('electron/meeting/generateStructured.ts');
  let attempt = 0;

  const res = await generateStructured({
    schemaName: 'TestSchema',
    jsonShapeHint: '{ "ok": true }',
    systemPrompt: 'Extract.',
    userContent: '[0s] You: Hello world.',
    llmHelper: {
      async generateMeetingSummary() {
        attempt++;
        throw new Error('OpenAI 兼容接口失败 (HTTP 401): invalid api key');
      },
    },
    validate: () => ({ ok: false, errors: ['invalid'], repaired: false }),
  });

  assert.equal(res.ok, false);
  assert.equal(attempt, 1);
  assert.match(res.errors[0], /HTTP 401/);
});

test('ChunkSummaryGenerator rejects missing-transcript refusal shell and pipeline surfaces error', async () => {
  const { runMeetingSummaryPipeline } = await loadTsModule('electron/meeting/MeetingSummaryPipeline.ts');
  const now = Date.now();

  const mockLlm = {
    getActiveInfo: () => ({ provider: 'openai-compat', model: 'mock-model' }),
    async generateMeetingSummary() {
      return JSON.stringify({
        chunkIndex: 0,
        timeRange: { startMs: 0, endMs: 420000 },
        brief: '未提供该时间段的会议原文，无法确认讨论内容或决策。',
        topics: [],
        decisions: [],
        actionItems: [],
        openQuestions: [],
        risks: [],
        deadlines: [],
        people: [],
        importantQuotes: [],
        modeSpecificFindings: {},
      });
    },
  };

  await assert.rejects(
    () =>
      runMeetingSummaryPipeline({
        meeting: {
          id: 'm-refusal',
          title: '会议记录 2026-12-15 15:50',
          startedAt: now - 420_000,
          endedAt: now,
          durationMs: 420_000,
          status: 'completed',
          templateId: 'team-weekly',
          userNotes: '',
          createdAt: now,
          updatedAt: now,
        },
        segments: [
          {
            id: 1,
            meetingId: 'm-refusal',
            speaker: 'me',
            speakerLabel: '我',
            text: '这周我们需要推进接口联调并安排压测。',
            timestampMs: now - 410_000,
            confidence: 0.95,
          },
        ],
        llmClient: mockLlm,
      }),
    /未提供会议原文|未返回有效的结构化总结/,
  );
});

test('extractOpenAICompatContent supports both string and content-part arrays', async () => {
  const { extractOpenAICompatContent } = await loadTsModule('electron/llm/responseUtils.ts');

  assert.deepEqual(
    extractOpenAICompatContent({
      choices: [{ finish_reason: 'stop', message: { content: '  {"ok":true}  ' } }],
    }),
    { content: '{"ok":true}', finishReason: 'stop' },
  );

  assert.deepEqual(
    extractOpenAICompatContent({
      choices: [
        {
          finish_reason: 'stop',
          message: {
            content: [
              { type: 'text', text: '{"ok":' },
              { type: 'text', text: 'true}' },
            ],
          },
        },
      ],
    }),
    { content: '{"ok":\ntrue}', finishReason: 'stop' },
  );

  assert.deepEqual(
    extractOpenAICompatContent({
      choices: [{ finish_reason: 'length', message: { content: '' } }],
    }),
    { content: '', finishReason: 'length' },
  );
});

test('deriveFallbackMeetingTitle produces concise title when overview polish omits title', async () => {
  const { deriveFallbackMeetingTitle } = await loadTsModule('electron/meeting/MeetingSummaryPipeline.ts');

  assert.equal(
    deriveFallbackMeetingTitle(
      { topics: ['Q4 发布排期', '数据库迁移'], sections: [], overview: '', tldr: [] },
      [],
      'zh-CN',
    ),
    'Q4 发布排期与数据库迁移',
  );
  assert.equal(
    deriveFallbackMeetingTitle(
      { topics: [], sections: [], overview: '团队确认了下周三完成接口联调并安排压测。', tldr: [] },
      [],
      'zh-CN',
    ),
    '团队确认了下周三完成接口联调并安排压测',
  );
});

test('MeetingDatabase.saveSummary auto-updates default title but preserves user-edited title', async () => {
  const { MeetingDatabase } = await loadTsModule('electron/db/MeetingDatabase.ts');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mn-db-test-'));
  try {
    const db = new MeetingDatabase();
    db.init(tmpDir);

    const m1 = db.createMeeting(undefined, 'team-weekly');
    assert.match(m1.title, /^会议记录 \d{4}-\d{2}-\d{2}/);
    db.saveSummary({
      meetingId: m1.id,
      templateId: 'team-weekly',
      title: 'Q4 发布排期与数据库迁移',
      overview: '团队同步了发布排期与数据库迁移计划。',
      markdown: '# Q4 发布排期与数据库迁移\n',
      summaryJson: '{}',
      model: 'mock',
      provider: 'ollama',
    });
    assert.equal(db.getMeeting(m1.id)?.title, 'Q4 发布排期与数据库迁移');

    const m2 = db.createMeeting(undefined, 'auto');
    db.updateMeeting(m2.id, { title: '手动修改的客户评审会' });
    db.saveSummary({
      meetingId: m2.id,
      templateId: 'auto',
      title: 'AI 生成的另一个标题',
      overview: '概要',
      markdown: '# 概要\n',
      summaryJson: '{}',
      model: 'mock',
      provider: 'ollama',
    });
    assert.equal(db.getMeeting(m2.id)?.title, '手动修改的客户评审会');

    db.close();
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('macOS native audio helper and Apple Speech helper execute cleanly', { skip: process.platform !== 'darwin' }, () => {
  const audioBin = path.join(root, 'resources', 'macos-audio', 'meeting-notes-audio');
  assert.ok(fs.existsSync(audioBin), 'meeting-notes-audio binary should exist');
  const devJson = JSON.parse(execFileSync(audioBin, ['--list-devices'], { encoding: 'utf8' }));
  assert.ok(Array.isArray(devJson.inputs));
  assert.ok(Array.isArray(devJson.outputs));

  const asrBin = path.join(root, 'resources', 'apple-speech', 'meeting-notes-asr');
  assert.ok(fs.existsSync(asrBin), 'meeting-notes-asr binary should exist');
  const asrOut = execFileSync(asrBin, ['--locales'], { encoding: 'utf8' });
  const parsed = JSON.parse(asrOut.trim().split('\n')[0]);
  assert.equal(parsed.type, 'locales');
  assert.equal(parsed.available, true);
});

test('estimateTokenCount accurately accounts for CJK vs Latin text', async () => {
  const { estimateTokenCount } = await loadTsModule('electron/meeting/TranscriptChunker.ts');
  const zhText = '今天我们重点讨论基于AI的数据标准建设规划以及信贷风控试点落地路径。';
  const enText = 'Today we discussed the data standards rollout plan.';
  assert.ok(estimateTokenCount(zhText) >= 25, 'Chinese text should not be undercounted by chars/4');
  assert.ok(estimateTokenCount(enText) >= 10 && estimateTokenCount(enText) <= 20);
});

test('MeetingSummaryPipeline fast single-pass skips redundant second polish call and populates suggestedQuestions', async () => {
  const { runMeetingSummaryPipeline } = await loadTsModule('electron/meeting/MeetingSummaryPipeline.ts');
  let callCount = 0;

  const mockLlm = {
    getActiveInfo: () => ({ provider: 'openai-compat', model: 'deepseek-chat' }),
    async generateMeetingSummary() {
      callCount++;
      return JSON.stringify({
        title: '基于AI的数据标准建设规划',
        overview: '本次会议明确了基于AI推进数据标准建设的实施路径，优先选取信贷风控业务领域进行试点跑通，并厘清了数据标准、语义层与数据血缘三者关系。',
        suggestedQuestions: [
          '试点选哪个业务领域？',
          'AI能承担多少工作？',
          '三者关系怎么厘清？',
        ],
        brief: '明确数据标准AI建设实施路径与信贷风控试点方案。',
        topics: ['数据标准建设', 'AI自动化试点', '语义层与血缘'],
        decisions: [
          { text: '优先选取信贷/风控领域作为首批试点跑通。', confidence: 'high' },
        ],
        actionItems: [
          { text: '整理现有数据标准方法论框架并输出试点方案', owner: '数据治理组', explicitness: 'explicit', confidence: 'high' },
        ],
        openQuestions: [
          { text: '语义层与数据血缘的边界划分标准', status: 'open' },
        ],
        risks: [],
        people: [],
        modeSpecificFindings: {
          '数据标准建设总体策略': [
            { text: '参照成熟数据标准方法论框架，结合AI自动化能力推进落地。', evidence: [{ speakerName: 'Me', timestampMs: 30000 }] },
          ],
        },
      });
    },
  };

  const now = Date.now();
  // Create a medium Chinese transcript (~5000 chars) that previously would have been chunked + polished serially
  const segments = Array.from({ length: 40 }, (_, i) => ({
    id: i + 1,
    meetingId: 'm-fast',
    speaker: i % 2 === 0 ? 'me' : 'other',
    speakerLabel: i % 2 === 0 ? '我' : '对方',
    text: `第${i + 1}段讨论：我们要结合AI能力提升数据标准建设效率，优先在信贷风控领域试点，同时厘清数据标准、语义层与数据血缘之间的关系。`,
    timestampMs: now - (40 - i) * 15_000,
    confidence: 0.95,
  }));

  const result = await runMeetingSummaryPipeline({
    meeting: {
      id: 'm-fast',
      title: '会议记录 2026-12-18 14:00',
      startedAt: now - 600_000,
      endedAt: now,
      durationMs: 600_000,
      status: 'completed',
      userNotes: '',
      templateId: 'auto',
      createdAt: now - 600_000,
      updatedAt: now,
    },
    segments,
    llmClient: mockLlm,
  });

  assert.equal(callCount, 1, 'Cloud single-pass should complete in exactly 1 LLM call (skipping redundant polishOverview)');
  assert.equal(result.title, '基于AI的数据标准建设规划');
  assert.equal(result.summary.generation.strategy, 'long_context');
  assert.ok(Array.isArray(result.summary.suggestedQuestions) && result.summary.suggestedQuestions.length >= 3);
  assert.equal(result.summary.suggestedQuestions[0], '试点选哪个业务领域？');
});

test('MeetingDatabase persists Q&A chat history and summary action item updates', async () => {
  const { MeetingDatabase } = await loadTsModule('electron/db/MeetingDatabase.ts');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mn-qa-db-test-'));
  try {
    const db = new MeetingDatabase();
    db.init(tmpDir);

    const meeting = db.createMeeting('AI 问答测试会议', 'auto');
    const uMsg = db.appendChatMessage({
      meetingId: meeting.id,
      role: 'user',
      content: '试点选哪个业务领域？',
      actionType: 'chat',
      model: 'deepseek-chat',
      provider: 'openai-compat',
    });
    const aMsg = db.appendChatMessage({
      meetingId: meeting.id,
      role: 'assistant',
      content: '会议决定优先选择信贷和风控领域作为首批试点 [02:15]。',
      actionType: 'chat',
      model: 'deepseek-chat',
      provider: 'openai-compat',
    });

    const history = db.getChatMessages(meeting.id);
    assert.equal(history.length, 2);
    assert.equal(history[0].id, uMsg.id);
    assert.equal(history[1].id, aMsg.id);
    assert.equal(history[1].actionType, 'chat');

    const saved = db.saveSummary({
      meetingId: meeting.id,
      templateId: 'auto',
      title: meeting.title,
      overview: '概览',
      markdown: '# 测试',
      summaryJson: JSON.stringify({ actionItems: [{ text: '写方案', status: 'open' }] }),
      model: 'mock',
      provider: 'ollama',
    });
    const updated = db.updateSummaryJson(
      saved.id,
      JSON.stringify({ actionItems: [{ text: '写方案', status: 'done' }] }),
      '# 测试\n- [x] 写方案\n',
    );
    assert.ok(updated && JSON.parse(updated.summaryJson).actionItems[0].status === 'done');

    db.clearChatMessages(meeting.id);
    assert.equal(db.getChatMessages(meeting.id).length, 0);
    db.close();
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('MeetingDatabase supports batch speaker renaming and full summary edits', async () => {
  const { MeetingDatabase } = await loadTsModule('electron/db/MeetingDatabase.ts');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mn-phase3-db-test-'));
  try {
    const db = new MeetingDatabase();
    db.init(tmpDir);

    const meeting = db.createMeeting('发言人改名测试', 'auto');
    const now = Date.now();
    db.appendSegment({ meetingId: meeting.id, speaker: 'other', speakerLabel: '对方', text: '大家好', timestampMs: now });
    db.appendSegment({ meetingId: meeting.id, speaker: 'me', speakerLabel: '我', text: '开始吧', timestampMs: now + 1000 });
    db.appendSegment({ meetingId: meeting.id, speaker: 'other', speakerLabel: '对方', text: '先看方案', timestampMs: now + 2000 });

    const count = db.renameSpeakerLabel(meeting.id, '对方', '产品负责人');
    assert.equal(count, 2);

    const segs = db.getSegments(meeting.id);
    assert.equal(segs[0].speakerLabel, '产品负责人');
    assert.equal(segs[1].speakerLabel, '我');
    assert.equal(segs[2].speakerLabel, '产品负责人');

    const saved = db.saveSummary({
      meetingId: meeting.id,
      templateId: 'auto',
      title: meeting.title,
      overview: '原始总览',
      markdown: '# 原始',
      summaryJson: JSON.stringify({ overview: '原始总览', sections: [] }),
      model: 'mock',
      provider: 'ollama',
    });

    const edited = db.updateSummaryJson(
      saved.id,
      JSON.stringify({ overview: '修改后的总览', sections: [] }),
      '# 修改后\n',
      '修改后的总览',
    );
    assert.equal(edited?.overview, '修改后的总览');
    assert.equal(edited?.markdown, '# 修改后\n');
    db.close();
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('groupTranscriptSegments merges chopped same-speaker fragments and preserves speaker switches', async () => {
  const { groupTranscriptSegments, joinTranscriptFragments } = await loadTsModule(
    'src/utils/transcriptGrouping.ts',
  );

  assert.equal(joinTranscriptFragments('我们下周三之前', '完成接口联调。'), '我们下周三之前完成接口联调。');
  assert.equal(joinTranscriptFragments('We should ship', 'before Friday.'), 'We should ship before Friday.');

  const t0 = 1_000_000;
  const segs = [
    { id: 1, meetingId: 'm1', speaker: 'other', speakerLabel: '张总', text: '我们这个季度', timestampMs: t0, confidence: 0.9 },
    { id: 2, meetingId: 'm1', speaker: 'other', speakerLabel: '张总', text: '重点推进AI数据标准。', timestampMs: t0 + 4000, confidence: 0.9 },
    { id: 3, meetingId: 'm1', speaker: 'me', speakerLabel: '我', text: '收到，下周先出试点方案。', timestampMs: t0 + 8000, confidence: 0.95 },
    { id: 4, meetingId: 'm1', speaker: 'me', speakerLabel: '我', text: '顺便拉风控团队一起评审。', timestampMs: t0 + 40_000, confidence: 0.95 },
  ];

  const merged = groupTranscriptSegments(segs, { mode: 'merged' });
  assert.equal(merged.length, 3);
  assert.deepEqual(merged[0].segmentIds, [1, 2]);
  assert.equal(merged[0].text, '我们这个季度重点推进AI数据标准。');
  assert.deepEqual(merged[1].segmentIds, [3]);
  assert.deepEqual(merged[2].segmentIds, [4]);

  const raw = groupTranscriptSegments(segs, { mode: 'raw' });
  assert.equal(raw.length, 4);
});

test('MeetingDatabase updates/collapses edited transcript segments and refreshes FTS5 index', async () => {
  const { MeetingDatabase } = await loadTsModule('electron/db/MeetingDatabase.ts');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mn-seg-edit-test-'));
  try {
    const db = new MeetingDatabase();
    db.init(tmpDir);

    const meeting = db.createMeeting('转写纠错测试', 'auto');
    const now = Date.now();
    const s1 = db.appendSegment({ meetingId: meeting.id, speaker: 'other', speakerLabel: '对方', text: '我们用旧算法', timestampMs: now });
    const s2 = db.appendSegment({ meetingId: meeting.id, speaker: 'other', speakerLabel: '对方', text: '做测试', timestampMs: now + 3000 });
    const s3 = db.appendSegment({ meetingId: meeting.id, speaker: 'me', speakerLabel: '我', text: '误识别噪声', timestampMs: now + 6000 });

    const updated = db.updateTranscriptSegments(meeting.id, [s1.id, s2.id], '我们用新向量检索算法做压测');
    assert.ok(updated);
    assert.equal(updated.text, '我们用新向量检索算法做压测');

    const afterEdit = db.getSegments(meeting.id);
    assert.equal(afterEdit.length, 2);
    assert.equal(afterEdit[0].text, '我们用新向量检索算法做压测');

    const hits = db.listMeetings('向量检索');
    assert.equal(hits.length, 1);
    assert.equal(hits[0].id, meeting.id);

    const deleted = db.deleteTranscriptSegments(meeting.id, [s3.id]);
    assert.equal(deleted, 1);
    assert.equal(db.getSegments(meeting.id).length, 1);

    db.close();
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('MeetingAudioRecorder mixes dual-channel PCM into a valid seekable 16kHz WAV file', async () => {
  const { MeetingAudioRecorder, mixPcm16Mono } = await loadTsModule('electron/audio/MeetingAudioRecorder.ts');

  const a = Buffer.alloc(4);
  a.writeInt16LE(25000, 0);
  a.writeInt16LE(-25000, 2);
  const b = Buffer.alloc(4);
  b.writeInt16LE(20000, 0);
  b.writeInt16LE(-20000, 2);
  const mixed = mixPcm16Mono(a, b);
  assert.equal(mixed.readInt16LE(0), 32767, 'Should soft-clip positive overflow');
  assert.equal(mixed.readInt16LE(2), -32768, 'Should soft-clip negative overflow');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mn-wav-test-'));
  try {
    const outPath = path.join(tmpDir, 'test-meeting.wav');
    const recorder = new MeetingAudioRecorder();
    recorder.start(outPath);
    // Push 1 second of audio (16000 samples * 2 bytes = 32000 bytes)
    const pcm1s = Buffer.alloc(32000);
    pcm1s.writeInt16LE(1200, 0);
    recorder.push('mic', pcm1s);
    recorder.push('system', pcm1s);
    const res = recorder.stop();

    assert.equal(res.saved, true);
    assert.equal(res.bytes, 32000);
    const fileBuf = fs.readFileSync(outPath);
    assert.equal(fileBuf.toString('ascii', 0, 4), 'RIFF');
    assert.equal(fileBuf.toString('ascii', 8, 12), 'WAVE');
    assert.equal(fileBuf.readUInt32LE(40), 32000);
    assert.equal(fileBuf.length, 44 + 32000);
    assert.equal(fileBuf.readInt16LE(44), 2400);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('MeetingDatabase.findRelatedMeetings retrieves relevant past meetings and persists audioPath', async () => {
  const { MeetingDatabase } = await loadTsModule('electron/db/MeetingDatabase.ts');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mn-history-db-test-'));
  try {
    const db = new MeetingDatabase();
    db.init(tmpDir);

    const oldMeeting = db.createMeeting('12-10 数据标准方法论评审', 'auto');
    db.saveSummary({
      meetingId: oldMeeting.id,
      templateId: 'auto',
      title: '12-10 数据标准方法论评审',
      overview: '决定优先梳理信贷业务指标口径，并引入语义层对齐数据血缘。',
      markdown: '# 数据标准方法论评审\n决定优先梳理信贷业务指标口径。',
      summaryJson: '{}',
      model: 'mock',
      provider: 'ollama',
    });

    const unrelated = db.createMeeting('周五团建晚餐安排', 'auto');
    db.appendSegment({
      meetingId: unrelated.id,
      speaker: 'me',
      speakerLabel: '我',
      text: '大家投票选火锅还是日料',
      timestampMs: Date.now(),
    });

    const current = db.createMeeting('12-18 数据标准AI试点推进会', 'auto');
    db.setMeetingAudioPath(current.id, `${current.id}.wav`);
    assert.equal(db.getMeeting(current.id)?.audioPath, `${current.id}.wav`);

    const related = db.findRelatedMeetings(current.id, '上次关于数据标准和信贷口径是怎么定的？', 2);
    assert.ok(related.length >= 1);
    assert.equal(related[0].id, oldMeeting.id, 'Most relevant historical meeting should rank first');
    assert.ok(related[0].summaryExcerpt.includes('信贷业务'));

    db.close();
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
