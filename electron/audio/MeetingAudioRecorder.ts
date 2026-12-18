import fs from 'node:fs';
import path from 'node:path';

const SAMPLE_RATE = 16000;
const BYTES_PER_SAMPLE = 2; // 16-bit LE mono
const TICK_MS = 100;
const CHUNK_BYTES = (SAMPLE_RATE * BYTES_PER_SAMPLE * TICK_MS) / 1000; // 3200 bytes

function buildWavHeader(dataBytes: number): Buffer {
  const header = Buffer.alloc(44);
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (SAMPLE_RATE * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;

  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataBytes, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataBytes, 40);
  return header;
}

function pullBytes(queue: Buffer[], maxBytes: number): Buffer {
  if (queue.length === 0 || maxBytes <= 0) return Buffer.alloc(0);
  const out: Buffer[] = [];
  let remaining = maxBytes;
  while (queue.length > 0 && remaining > 0) {
    const head = queue[0];
    if (head.length <= remaining) {
      out.push(queue.shift()!);
      remaining -= head.length;
    } else {
      out.push(head.subarray(0, remaining));
      queue[0] = head.subarray(remaining);
      remaining = 0;
    }
  }
  return out.length === 1 ? out[0] : Buffer.concat(out);
}

export function mixPcm16Mono(a: Buffer, b: Buffer): Buffer {
  const len = Math.max(a.length, b.length) & ~1; // keep even byte length
  if (len === 0) return Buffer.alloc(0);
  if (a.length === 0) return b.subarray(0, len);
  if (b.length === 0) return a.subarray(0, len);
  const out = Buffer.allocUnsafe(len);
  for (let i = 0; i < len; i += 2) {
    const sa = i + 1 < a.length ? a.readInt16LE(i) : 0;
    const sb = i + 1 < b.length ? b.readInt16LE(i) : 0;
    const sum = sa + sb;
    const clamped = sum > 32767 ? 32767 : sum < -32768 ? -32768 : sum;
    out.writeInt16LE(clamped, i);
  }
  return out;
}

/**
 * Pure Node.js local WAV recorder that mixes dual-channel 16kHz mono PCM
 * (microphone + system audio) into a single seekable local WAV file.
 */
export class MeetingAudioRecorder {
  private fd: number | null = null;
  private filePath = '';
  private dataBytes = 0;
  private paused = false;
  private micQueue: Buffer[] = [];
  private sysQueue: Buffer[] = [];
  private flushTimer: ReturnType<typeof setInterval> | null = null;

  public start(filePath: string): void {
    if (this.fd !== null) return;
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    this.filePath = filePath;
    this.dataBytes = 0;
    this.paused = false;
    this.micQueue = [];
    this.sysQueue = [];
    this.fd = fs.openSync(filePath, 'w');
    fs.writeSync(this.fd, buildWavHeader(0));
    this.flushTimer = setInterval(() => this.flushTick(), TICK_MS);
    this.flushTimer.unref?.();
  }

  public push(channel: 'mic' | 'system', pcm: Buffer): void {
    if (this.fd === null || this.paused || !pcm.length) return;
    const copy = Buffer.from(pcm);
    if (channel === 'mic') this.micQueue.push(copy);
    else this.sysQueue.push(copy);
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
  }

  private flushTick(): void {
    if (this.fd === null || this.paused) return;
    if (this.micQueue.length === 0 && this.sysQueue.length === 0) return;

    const micChunk = pullBytes(this.micQueue, CHUNK_BYTES);
    const sysChunk = pullBytes(this.sysQueue, CHUNK_BYTES);
    const mixed = mixPcm16Mono(micChunk, sysChunk);
    if (mixed.length > 0) {
      try {
        fs.writeSync(this.fd, mixed);
        this.dataBytes += mixed.length;
      } catch (err) {
        console.warn('[MeetingAudioRecorder] Write failed:', (err as Error)?.message);
      }
    }
  }

  public stop(): { saved: boolean; filePath: string; bytes: number } {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
      this.flushTimer = null;
    }
    if (this.fd === null) {
      return { saved: false, filePath: '', bytes: 0 };
    }

    // Drain any buffered audio cleanly
    this.paused = false;
    let safety = 0;
    while ((this.micQueue.length > 0 || this.sysQueue.length > 0) && safety < 200) {
      this.flushTick();
      safety++;
    }

    const fd = this.fd;
    this.fd = null;
    const finalPath = this.filePath;
    const totalBytes = this.dataBytes;
    this.micQueue = [];
    this.sysQueue = [];

    try {
      fs.writeSync(fd, buildWavHeader(totalBytes), 0, 44, 0);
      fs.closeSync(fd);
    } catch {
      try {
        fs.closeSync(fd);
      } catch {
        // ignore
      }
    }

    // Remove near-empty files (< 0.5s of audio)
    if (totalBytes < SAMPLE_RATE * BYTES_PER_SAMPLE * 0.5) {
      try {
        fs.rmSync(finalPath, { force: true });
      } catch {
        // ignore
      }
      return { saved: false, filePath: '', bytes: 0 };
    }

    return { saved: true, filePath: finalPath, bytes: totalBytes };
  }
}
