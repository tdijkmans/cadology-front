import { Component, Input } from '@angular/core';

@Component({
  selector: 'cad-card',
  imports: [],
  templateUrl: './card.component.html',
  styleUrl: './card.component.scss',
})
export class CardComponent {
  @Input() title = '';
  @Input() subtitle = '';
}
