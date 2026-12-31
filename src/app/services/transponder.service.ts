import { Injectable, signal } from '@angular/core';

export type Transponder = {
  code: string;
  name: string;
};

@Injectable({ providedIn: 'root' })
export class TransponderService {
  private readonly chips = signal<readonly Transponder[]>(this.readChips());
  private readonly activeCode = signal<string | null>(this.readActiveCode());

  readonly transponders = this.chips.asReadonly();
  readonly active = this.activeCode.asReadonly();

  add(code: string, name: string): string | null {
    const normalized = this.normalizeCode(code);
    if (!this.isValidCode(normalized)) {
      return 'Voer een geldige transpondercode in.';
    }

    if (this.chips().some((chip) => chip.code === normalized)) {
      return 'Deze transponder staat al in het overzicht.';
    }

    const chipName = name.trim() || normalized;
    this.chips.update((chips) => [...chips, { code: normalized, name: chipName }]);
    this.persistChips();

    if (!this.activeCode()) {
      this.select(normalized);
    }

    return null;
  }

  select(code: string): void {
    const normalized = this.normalizeCode(code);
    if (!this.chips().some((chip) => chip.code === normalized)) {
      return;
    }

    this.activeCode.set(normalized);
    this.persistActive(normalized);
  }

  rename(code: string, name: string): void {
    const normalized = this.normalizeCode(code);
    const chipName = name.trim();
    if (!chipName) {
      return;
    }

    this.chips.update((chips) => chips.map((chip) => (chip.code === normalized ? { ...chip, name: chipName } : chip)));
    this.persistChips();
  }

  remove(code: string): void {
    const normalized = this.normalizeCode(code);
    const remaining = this.chips().filter((chip) => chip.code !== normalized);
    this.chips.set(remaining);
    this.persistChips();

    if (this.activeCode() === normalized) {
      const next = remaining[0]?.code ?? null;
      this.activeCode.set(next);
      this.persistActive(next);
    }
  }

  private normalizeCode(code: string): string {
    return code.trim().replace(/\s+/g, '').toUpperCase();
  }

  private storedCode(): string {
    const raw = globalThis.localStorage?.getItem('chipCode')?.trim() ?? '';
    if (!raw.startsWith('"')) return raw;
    const value: unknown = JSON.parse(raw);
    return typeof value === 'string' ? value : '';
  }

  private readChips(): readonly Transponder[] {
    try {
      const raw = globalThis.localStorage?.getItem('cad.chips');
      if (!raw) {
        const legacyCode = this.storedCode();
        if (!legacyCode) {
          return [];
        }
        const code = this.normalizeCode(legacyCode);
        return this.isValidCode(code) ? [{ code, name: code }] : [];
      }

      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return [];
      }

      const seen = new Set<string>();
      return parsed
        .map((entry): Transponder | null => {
          if (typeof entry === 'string') {
            const code = this.normalizeCode(entry);
            return this.isValidCode(code) && !seen.has(code) ? (seen.add(code), { code, name: code }) : null;
          }
          if (!entry || typeof entry !== 'object') {
            return null;
          }

          const record = entry as Record<string, unknown>;
          const codeValue = record['code'] ?? record['chipCode'] ?? record['chip'];
          const nameValue = record['name'] ?? record['label'];
          if (typeof codeValue !== 'string') {
            return null;
          }

          const code = this.normalizeCode(codeValue);
          if (!this.isValidCode(code) || seen.has(code)) {
            return null;
          }

          seen.add(code);
          return {
            code,
            name: typeof nameValue === 'string' && nameValue.trim() ? nameValue.trim() : code,
          };
        })
        .filter((entry): entry is Transponder => entry !== null);
    } catch {
      return [];
    }
  }

  private readActiveCode(): string | null {
    try {
      const stored = this.storedCode();
      if (stored) {
        const code = this.normalizeCode(stored);
        if (this.isValidCode(code) && this.chips().some((chip) => chip.code === code)) {
          return code;
        }
      }

      const fallback = this.chips()[0]?.code ?? null;
      if (fallback) {
        globalThis.localStorage?.setItem('chipCode', fallback);
      }
      return fallback;
    } catch {
      return null;
    }
  }

  private isValidCode(code: string): boolean {
    return /^[A-Z0-9_-]{1,64}$/.test(code);
  }

  private persistChips(): void {
    try {
      globalThis.localStorage?.setItem('cad.chips', JSON.stringify(this.chips()));
    } catch {
      return;
    }
  }

  private persistActive(code: string | null): void {
    try {
      if (code) {
        globalThis.localStorage?.setItem('chipCode', code);
      } else {
        globalThis.localStorage?.removeItem('chipCode');
      }
    } catch {
      return;
    }
  }
}
