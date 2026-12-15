import { app, safeStorage } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export type CredentialKey =
  | 'openaiApiKey'
  | 'anthropicApiKey'
  | 'geminiApiKey'
  | 'openaiCompatApiKey'
  | 'deepgramApiKey'
  | 'groqSttApiKey'
  | 'qwenAsrApiKey'
  | 'openaiSttApiKey'
  | 'customSttApiKey';

export type StoredCredentials = Partial<Record<CredentialKey, string>>;

export type CredentialStatusMap = Record<CredentialKey, { configured: boolean; masked: string }>;

const ALL_KEYS: readonly CredentialKey[] = [
  'openaiApiKey',
  'anthropicApiKey',
  'geminiApiKey',
  'openaiCompatApiKey',
  'deepgramApiKey',
  'groqSttApiKey',
  'qwenAsrApiKey',
  'openaiSttApiKey',
  'customSttApiKey',
];

const FALLBACK_MAGIC = Buffer.from('MNK1', 'ascii');

/**
 * Local-only encrypted credential store.
 *
 * - Primary storage: Electron `safeStorage` (macOS Keychain / Windows DPAPI).
 * - Fallback storage (only if OS keyring is unavailable, e.g. Linux without libsecret):
 *   AES-256-GCM with a per-install 32-byte random salt (0600).
 * - Never logs raw keys, never returns raw keys to the renderer, never transmits keys
 *   anywhere except the specific provider configured by the user.
 */
export class CredentialsStore {
  private static instance: CredentialsStore | null = null;
  private cache: StoredCredentials = {};
  private loaded = false;

  public static getInstance(): CredentialsStore {
    if (!CredentialsStore.instance) {
      CredentialsStore.instance = new CredentialsStore();
    }
    return CredentialsStore.instance;
  }

  private get dir(): string {
    return app.getPath('userData');
  }

  private get encPath(): string {
    return path.join(this.dir, 'credentials.enc');
  }

  private get fallbackPath(): string {
    return path.join(this.dir, 'credentials.fallback.enc');
  }

  private get saltPath(): string {
    return path.join(this.dir, 'credentials.salt');
  }

  public init(): void {
    if (this.loaded) return;
    this.loaded = true;
    this.load();
  }

  public isOsKeyringAvailable(): boolean {
    try {
      return safeStorage.isEncryptionAvailable();
    } catch {
      return false;
    }
  }

  public get(key: CredentialKey): string | undefined {
    this.init();
    const val = this.cache[key];
    return val && val.trim() ? val.trim() : undefined;
  }

  public set(key: CredentialKey, value: string): boolean {
    this.init();
    const trimmed = String(value ?? '').trim();
    if (trimmed) {
      this.cache[key] = trimmed;
    } else {
      delete this.cache[key];
    }
    return this.save();
  }

  public getStatus(): CredentialStatusMap {
    this.init();
    const out = {} as CredentialStatusMap;
    for (const key of ALL_KEYS) {
      const val = this.cache[key]?.trim() || '';
      out[key] = {
        configured: val.length > 0,
        masked: val.length > 8 ? `••••${val.slice(-4)}` : val.length > 0 ? '••••' : '',
      };
    }
    return out;
  }

  public clearAll(): void {
    for (const key of ALL_KEYS) {
      if (typeof this.cache[key] === 'string') this.cache[key] = '';
    }
    this.cache = {};
    for (const p of [this.encPath, this.fallbackPath, this.saltPath]) {
      try {
        if (fs.existsSync(p)) fs.unlinkSync(p);
      } catch {
        /* best effort */
      }
    }
  }

  private getOrCreateFallbackKey(): Buffer {
    let salt: Buffer;
    if (fs.existsSync(this.saltPath)) {
      salt = fs.readFileSync(this.saltPath);
      if (salt.length !== 32) {
        salt = crypto.randomBytes(32);
        fs.writeFileSync(this.saltPath, salt, { mode: 0o600 });
      }
    } else {
      salt = crypto.randomBytes(32);
      fs.writeFileSync(this.saltPath, salt, { mode: 0o600 });
    }
    return crypto.scryptSync('meeting-notes-local-fallback-v1', salt, 32);
  }

  private encryptFallback(plain: string): Buffer {
    const key = this.getOrCreateFallbackKey();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const ct = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return Buffer.concat([FALLBACK_MAGIC, iv, tag, ct]);
  }

  private decryptFallback(buf: Buffer): string {
    if (buf.length < 4 + 12 + 16 || !buf.subarray(0, 4).equals(FALLBACK_MAGIC)) {
      throw new Error('Invalid fallback credential blob');
    }
    const key = this.getOrCreateFallbackKey();
    const iv = buf.subarray(4, 16);
    const tag = buf.subarray(16, 32);
    const ct = buf.subarray(32);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
  }

  private load(): void {
    try {
      if (fs.existsSync(this.encPath) && this.isOsKeyringAvailable()) {
        const raw = safeStorage.decryptString(fs.readFileSync(this.encPath));
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          this.cache = parsed;
          return;
        }
      }
    } catch (err) {
      console.warn('[CredentialsStore] Failed to decrypt OS keyring store:', (err as Error)?.message);
    }

    try {
      if (fs.existsSync(this.fallbackPath)) {
        const raw = this.decryptFallback(fs.readFileSync(this.fallbackPath));
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          this.cache = parsed;
        }
      }
    } catch (err) {
      console.warn('[CredentialsStore] Failed to decrypt fallback store:', (err as Error)?.message);
    }
  }

  private save(): boolean {
    const serialized = JSON.stringify(this.cache);
    fs.mkdirSync(this.dir, { recursive: true });

    if (this.isOsKeyringAvailable()) {
      try {
        const encrypted = safeStorage.encryptString(serialized);
        const tmp = `${this.encPath}.tmp`;
        fs.writeFileSync(tmp, encrypted, { mode: 0o600 });
        fs.renameSync(tmp, this.encPath);
        if (fs.existsSync(this.fallbackPath)) {
          try { fs.unlinkSync(this.fallbackPath); } catch { /* ignore */ }
        }
        return true;
      } catch (err) {
        console.warn('[CredentialsStore] OS keyring write failed, falling back:', (err as Error)?.message);
      }
    }

    try {
      const blob = this.encryptFallback(serialized);
      const tmp = `${this.fallbackPath}.tmp`;
      fs.writeFileSync(tmp, blob, { mode: 0o600 });
      fs.renameSync(tmp, this.fallbackPath);
      return true;
    } catch (err) {
      console.error('[CredentialsStore] Save failed:', (err as Error)?.message);
      return false;
    }
  }
}
