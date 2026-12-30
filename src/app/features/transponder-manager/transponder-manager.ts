import { Component, inject, signal } from '@angular/core';
import { TuiButton, TuiNotification, TuiTitle } from '@taiga-ui/core';
import { TransponderService } from '../../services/transponder.service';

@Component({
  selector: 'cad-transponder-manager',
  imports: [TuiButton, TuiNotification, TuiTitle],
  templateUrl: './transponder-manager.html',
  styleUrl: './transponder-manager.scss',
})
export class TransponderManagerFeature {
  protected readonly service = inject(TransponderService);
  protected readonly code = signal('');
  protected readonly name = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly editingCode = signal<string | null>(null);
  protected readonly editingName = signal('');

  protected setCode(event: Event): void {
    this.code.set((event.target as HTMLInputElement).value);
  }

  protected setName(event: Event): void {
    this.name.set((event.target as HTMLInputElement).value);
  }

  protected add(): void {
    const error = this.service.add(this.code(), this.name());
    this.error.set(error);
    if (!error) {
      this.code.set('');
      this.name.set('');
    }
  }

  protected select(code: string): void {
    this.service.select(code);
  }

  protected remove(code: string): void {
    this.service.remove(code);
  }

  protected beginRename(chipCode: string, chipName: string): void {
    this.editingCode.set(chipCode);
    this.editingName.set(chipName);
  }

  protected setEditingName(event: Event): void {
    this.editingName.set((event.target as HTMLInputElement).value);
  }

  protected saveName(): void {
    const chipCode = this.editingCode();
    if (chipCode) {
      this.service.rename(chipCode, this.editingName());
    }
    this.editingCode.set(null);
  }
}
