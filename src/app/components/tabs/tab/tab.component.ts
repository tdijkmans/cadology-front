import { CommonModule } from '@angular/common';
import { Component, Input, inject } from '@angular/core';
import { UiService } from '@services/index';

@Component({
  selector: 'cad-tab',
  imports: [CommonModule],
  templateUrl: './tab.component.html',
  styleUrl: './tab.component.scss',
})
export class TabComponent {
  t = inject(UiService);

  @Input({ required: true }) tabId = '';
  @Input({ required: true }) groupId = '';
}
