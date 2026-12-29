# CadologyFront

A clean, responsive frontend for tracking ice skating training sessions and leaderboards. Built with Angular 22, Taiga UI, and TypeScript.

## Quick Start

**Node.js requirement**: Node.js 24.15 or newer (24.x line)

```bash
npm ci          # Install locked dependencies
npm run build   # Build for production
npm test        # Run tests (watch=false for CI)
npm run lint    # Check code quality
npx prettier --write .  # Format code
```

## Development

```bash
npm run start:dev    # Start dev server on http://localhost:4200
npm run watch        # Watch mode for development
npm run lint --fix   # Auto-fix lint issues
```

## Project Structure

```
src/
├── app/
│   ├── pages/           # Page components (dashboard, leaderboard, etc.)
│   ├── features/        # Feature modules (for future use)
│   ├── services/        # Data services and API communication
│   ├── domain/          # Business logic (training calculations, statistics)
│   ├── app.component.ts # Root component with Taiga UI root
│   ├── app.config.ts    # Angular configuration and providers
│   └── app.routes.ts    # Route definitions
├── environments/        # Environment configurations
├── styles.scss         # Global styles and CSS custom properties
└── dashboard.scss      # Layout-specific styles
```

## Architecture

- **Framework**: Angular 22 with standalone components
- **UI Library**: Taiga UI 5.39.0 with ice-blue theme
- **Styling**: SCSS with CSS custom properties
- **Build Tool**: Angular CLI with esbuild
- **Testing**: Vitest + jsdom
- **Linting**: ESLint + Prettier

## Features

### Current

- **Dashboard**: Welcome page with navigation
- **Weekly Leaderboard**: Haarlem standings for current week
- **Responsive Design**: Optimized for mobile and desktop
- **API Integration**: Connects to existing backend standings endpoint

### Path Aliases

TypeScript paths are configured for cleaner imports:

- `@pages/*` → `src/app/pages/*`
- `@services/*` → `src/app/services/*`
- `@features/*` → `src/app/features/*`
- `@environment/*` → `src/environments/*`

## Deployment

The application builds to `dist/cadology-front/` and is deployed via the existing pipeline.

**Build Output**: ~123 KB (gzipped) for production bundles

## Theme & Styling

The application uses an ice-blue theme with the following color system:

- **Primary**: `#0ea5e9` (ice blue)
- **Secondary**: `#64748b` (slate)
- **Background**: White with subtle off-white accents
- **Text**: Dark slate for primary, medium slate for secondary

Customize theme in `src/styles.scss` using CSS custom properties.

## Testing

```bash
npm test -- --watch=false   # Run all tests once
npm test                      # Run in watch mode
npm run lint                  # Check code quality
```

Domain tests for training calculations are also available:

```bash
node --test functions/cadology.test.mjs
```

## API Integration

The frontend communicates with the backend API for:

- Leaderboard standings
- Training statistics
- User profiles

Base URL: `environment.apiUrl` (set in `src/environments/environment.ts`)

**Endpoints used**:

- `GET /standings?location=<location>&period=<period>&date=<date>`

## Roadmap

See [ROADMAP.md](./ROADMAP.md) for planned features, archived functionality, and development guidelines.

## Resources

- [Taiga UI Documentation](https://taiga-ui.io)
- [Angular 22 Guide](https://angular.dev)
- [TypeScript Handbook](https://www.typescriptlang.org/docs/)
