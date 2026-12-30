---
name: split-angular-component
description: Split an Angular component with inline template and styles into consistently named TS, HTML, and SCSS files while preserving behavior, accessibility, and project conventions.
---

# Split Angular Component

Use this workflow for an Angular component in this repository when its inline template or styles should be extracted.

## Before editing

1. Inspect the component, its consumers, its tests, and adjacent component files.
2. Confirm the component's existing base filename and selector before renaming or moving anything.
3. Keep the TypeScript file and class in their existing role-specific location; do not expand the refactor beyond the requested split.
4. Preserve the repository's modern Angular style, including standalone components, signal-based inputs, native control flow, and relative external file paths.

## File layout

Keep all files in the component's existing directory and use one shared kebab-case base name:

```text
component-name.ts
component-name.html
component-name.scss
```

Do not introduce `.component` into a suffixless component filename.

Update the component metadata to:

```ts
@Component({
  templateUrl: './component-name.html',
  styleUrl: './component-name.scss',
})
```

Use `styleUrl` for a single stylesheet.

## Extract without changing behavior

1. Move the complete inline template text into the HTML file.
2. Move the complete inline stylesheet text into the SCSS file.
3. Preserve bindings, control flow, pipes, tracking expressions, ARIA attributes, selectors, and whitespace-sensitive text.
4. Keep imports in the TypeScript file only for values still used by the component or its external template.
5. Do not modernize, reformat, rename, or redesign unrelated code as part of the extraction.
6. Do not move styles into global `src/styles.scss`; component-local styles stay in the component SCSS file.
7. Do not use `CommonModule`, `ngClass`, or `ngStyle`; retain only the exact directives and pipes required by the template.

## Accessibility

Preserve every existing semantic element and accessibility attribute. When the extraction reveals an accessibility defect that is directly related to the template, fix it narrowly and verify WCAG AA requirements, including labels, heading order, keyboard behavior, focus visibility, and color contrast.

## Verification

1. Review the diff to confirm it contains only the requested file split plus directly related corrections.
2. Validate that `templateUrl` and `styleUrl` use paths relative to the TypeScript file and match the actual filenames.
3. Run the narrowest relevant tests.
4. Run the Angular build through the configured `build` target and resolve all errors.
5. Report any runtime-only behavior or accessibility checks that could not be exercised.
