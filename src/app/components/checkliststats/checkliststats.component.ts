import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { InstructionService } from '@services/index';

@Component({
  selector: 'cad-checkliststats',
  imports: [CommonModule],
  templateUrl: './checkliststats.component.html',
  styleUrl: './checkliststats.component.scss',
})
export class CheckliststatsComponent {
  i = inject(InstructionService);
}
