import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TuiButton, TuiTitle } from '@taiga-ui/core';

@Component({
  selector: 'cad-dashboard',
  standalone: true,
  imports: [RouterLink, TuiButton, TuiTitle],
  template: `
    <div class="cad-layout">
      <div class="cad-header">
        <h1 tuiTitle>🏃 Cadology</h1>
      </div>
      <div class="cad-content">
        <div class="dashboard-card">
          <h2>Welkom bij Cadology</h2>
          <p>
            Een schone basis voor het volgen van trainingen en klassementen.
          </p>
          <button
            tuiButton
            appearance="primary"
            size="l"
            [routerLink]="['/weekklassement']"
          >
            Naar weekklassement
          </button>
        </div>
      </div>
    </div>
  `,
  styles: `
    .cad-layout {
      display: flex;
      flex-direction: column;
      height: 100vh;
    }

    .cad-header {
      padding: 1rem;
      border-bottom: 1px solid var(--tui-border-normal);
      background-color: var(--tui-background-primary);
    }

    .cad-header h1 {
      margin: 0;
      color: var(--tui-primary);
    }

    .cad-content {
      flex: 1;
      overflow-y: auto;
      padding: 1.5rem;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .dashboard-card {
      text-align: center;
      padding: 2rem;
      background-color: var(--tui-background-primary);
      border: 1px solid var(--tui-border-normal);
      border-radius: 8px;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
      max-width: 400px;
    }

    .dashboard-card h2 {
      margin-top: 0;
      color: var(--tui-primary);
    }

    .dashboard-card p {
      color: var(--tui-text-secondary);
      margin-bottom: 1.5rem;
    }

    @media (max-width: 768px) {
      .cad-content {
        padding: 1rem;
      }

      .dashboard-card {
        padding: 1.5rem;
        max-width: 100%;
      }
    }
  `,
})
export class DashboardComponent {}
