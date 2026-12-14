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
