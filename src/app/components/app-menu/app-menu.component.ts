import { Component, inject } from '@angular/core';
import { NgIconComponent } from '@ng-icons/core';
import { UiService } from '@services/index';

@Component({
  selector: 'cad-menu',
  imports: [NgIconComponent],
  templateUrl: './app-menu.component.html',
  styleUrl: './app-menu.component.scss',
})
export class AppMenuComponent {
  ui = inject(UiService);
}
