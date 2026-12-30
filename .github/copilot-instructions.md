# Copilot Instructions for cadology-front (Mijn IJstijden)

## Instruction Precedence

When instructions conflict, follow this order:

1. [`AGENTS.md`](../AGENTS.md)
2. [`README.md`](../README.md) (including restoration checklist)
3. This file

## Project Overview

This repository contains the **Mijn IJstijden** frontend and related backend/support code.

- **Frontend**: Angular 22 standalone app in [`src/`](../src)
- **UI layer**: Taiga UI (`@taiga-ui/*`)
- **Domain logic**: skating/training calculations in [`src/app/domain/training/`](../src/app/domain/training)
- **Backend helper project**: TypeScript/Node code in [`backend/`](../backend)
- **Serverless/functions code**: [`functions/`](../functions)
- **Shared package**: [`shared/`](../shared)

## Tech Stack

- Angular 22
- TypeScript 6
- Taiga UI 5
- RxJS 7
- SCSS
- ESLint + angular-eslint
- Vitest-based Angular unit tests (`ng test`)

## Repository Structure and Boundaries

In [`src/app/`](../src/app):

- Put route entry points in [`pages/`](../src/app/pages)
- Put user-facing capabilities in [`features/`](../src/app/features)
- Put reusable presentational elements in [`components/`](../src/app/components)

Important boundary:

- Keep all skating calculations in [`domain/training/`](../src/app/domain/training), independent of Angular, chart libraries, storage, and HTTP.

## Coding Conventions

### General

- Use TypeScript throughout.
- Follow existing Angular standalone patterns.
- Keep changes surgical and focused.
- Keep user-facing copy in Dutch unless the feature explicitly requires another language.
- Do not broaden scope with drive-by refactors, dependency churn, or style rewrites unless required by the task.

### Angular

- Prefer standalone components and explicit `imports`.
- Match existing naming and folder conventions.
- Keep logic in `.ts`, markup in `.html`, layout styling in `.scss`.

### Angular Resource + Typing Conventions

- Prefer `httpResource` for reactive data fetching when components bind directly to request state.
- Keep reusable `httpResource` factories in services (for example [`LeaderboardService`](../src/app/services/leaderboard.service.ts)) and pass reactive inputs (`() => page` or `() => query`).
- In templates, prefer direct resource state (`isLoading()`, `error()`, `value()`) over custom `{status: ...}` wrappers unless a transform is clearly needed.
- Visibility defaults:
  - `private` for internal implementation details
  - `protected readonly` for fields and methods used from templates
  - avoid `public` unless intentionally exposing API surface
- Typing defaults:
  - use `type` for unions, mapped/utility types, aliases, API/domain object contracts (request/response shapes), and local composition
- Use `import type` for type-only imports and avoid `any`.

### UI / Styling

- Prefer Taiga UI primitives/components over custom HTML/CSS implementations when they fit the use case.
- Use semantic native elements when that is the simpler and correct choice.
- Keep theme/token overrides in [`src/styles.scss`](../src/styles.scss).
- Limit local SCSS to component layout and sizing concerns.

### Taiga UI Anti-Hallucination Workflow

Before implementing or changing UI:

1. Identify the intended Taiga component/directive first.
2. Verify exact API/imports in live Taiga docs (project skill/MCP flow), not memory.
3. Do not invent selectors, inputs, outputs, or package paths.
4. Prefer existing patterns in this repo only after confirming current Taiga API compatibility.

## Build, Test, and Lint Commands

Run from repository root [`cadology-front/`](..).

### Frontend

```bash
npm ci
npm run start:dev
npm run build
npm run test -- --watch=false
npm run lint
```

### Domain-only tests (fast, no Angular runtime)

```bash
npx --no-install vitest run --globals src/app/domain/training
```

### Backend helper project

Run from [`backend/`](../backend):

```bash
npm ci
npm run check
npm run test
npm run build
```

## API and Data Notes

- Weekly standings use `GET /standings` via [`LeaderboardService`](../src/app/services/leaderboard.service.ts) with `rinkId`, `period`, `metric`, and `page`.
- Preserve API-provided rank semantics (including shared positions on equal scores).

## Testing Expectations

- For behavior changes, add/update focused tests in existing spec files.
- Prefer targeted test runs first, then broader verification as needed.
- Validate loading, error, empty, and success states for feature flows.

### Validation Ladder (use smallest command first)

1. Run targeted test(s) related to changed behavior, e.g.:
   - `npm run test -- --watch=false --include src/app/features/weekly-standings/weekly-standings.spec.ts`
2. Run broader checks as needed:
   - `npm run test -- --watch=false`
   - `npm run lint`
3. Run `npm run build` before finishing code changes.

## Copilot Workflow Guidance

1. Read surrounding files before editing.
2. Reuse existing patterns/helpers before adding new abstractions.
3. Keep dependent call sites consistent with your change.
4. Run relevant validation commands before finishing.
5. Update directly related documentation when behavior or architecture changes.

## Preserve Existing Behavior Unless Requested

- Keep weekly standings rank semantics from the API (including shared positions on equal score).
- Keep weekly standings pagination behavior aligned with backend paging unless explicitly changed.
- Keep `/klassement` redirect behavior to `/weekklassement` intact unless explicitly changed.

## Skills and Documentation

- Restore project skills when missing:

```bash
npx --yes skills@1.13.1 install --agent codex --frozen-lockfile
```

- Use `angular-developer` for Angular work.
- Use `taiga-ui` for UI work.
- Use `split-angular-component` when splitting inline template/styles into files.

For feature restoration scope and priorities, consult the checklist in [`README.md`](../README.md).
