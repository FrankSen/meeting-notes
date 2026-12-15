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
