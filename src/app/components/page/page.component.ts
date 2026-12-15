import { Component, Input } from '@angular/core';

@Component({
  selector: 'cad-page',
  imports: [],
  templateUrl: './page.component.html',
  styleUrl: './page.component.scss',
})
export class PageComponent {
  @Input({ required: true }) isLoading = false;
}
