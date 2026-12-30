# Repository Instructions

## Project Skills

- Restore the locked project skills when they are missing with `npx --yes skills@1.13.1 install --agent codex --frozen-lockfile`.
- Use `angular-developer` for Angular work, `taiga-ui` for interface work.
- Use `split-angular-component` when extracting an Angular component's inline template and styles into separate files.

## Mijn IJstijden Frontend

- In `src/app`, place route entry points in `pages`, user-facing capabilities in `features`, and reusable presentational elements in `components`.
- Keep skating calculations in `domain/training`, independent of Angular, chart libraries, storage, and HTTP.
- Prefer Taiga primitives, appearance, typography, and theme tokens. Keep ice-blue overrides in `src/styles.scss`; limit local SCSS to component layout and chart dimensions.
- Consult the README restoration checklist before reintroducing a feature.
