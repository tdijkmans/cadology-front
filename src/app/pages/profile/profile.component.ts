import { read } from '../../features/training/training-store';
import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TuiLink, TuiTitle } from '@taiga-ui/core';
import { TransponderManagerFeature } from '../../features/transponder-manager/transponder-manager';

@Component({
  selector: 'cad-profile',
  imports: [RouterLink, TuiLink, TuiTitle, TransponderManagerFeature],
  templateUrl: './profile.component.html',
})
export class ProfileComponent {
  readonly legacyNotes = read<string[]>('notes', []);
}
