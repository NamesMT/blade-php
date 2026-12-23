# Change Log

All notable changes to the "blade-php" extension will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.4.0] - 2026-12-24

Final release.

### Deprecated
- This extension is deprecated. Install the official Laravel extension
  (`laravel.vscode-laravel`) instead.

### Changed
- The Blade-only language mode is now called `Blade only` (id `blade-only`). If you
  set `"files.associations": { "*.blade.php": "blade" }` and use this extension
  alone, change `blade` to `blade-only`.

### Fixed
- No longer replaces the Blade grammar of the official Laravel extension, which
  removed HTML and JavaScript highlighting when both were installed.
- Alpine event attributes such as `@click="..."` are highlighted as attributes.
- `@session(...)` arguments are highlighted as PHP.
- Namespaced directives such as `@Vendor::directive(...)` are matched in full.
- `@verbatim` bodies are no longer highlighted as Blade.
- Blade is highlighted inside `<script>`.

## [0.3.2] - 2026-09-18

### Changed
- Remove the contact email address from the README.

## [0.3.1] - 2026-09-18

### Changed
- Remove the recommendation to install the now-deprecated `Blade Color` extension
  from the README.

## [0.3.0] - 2026-09-18

### Added
- Syntax highlighting for Blade components, distinct from plain HTML elements:
  - `<x-component>`, `<x-component />` (self-closing), `</x-component>` closing tags
  - `<x-slot>` / `<x-slot:name>` named slots
  - Namespaced components (`<x-mail::message>`, `<x-forms.input>`)
- Highlighting for additional Blade directives: `@canany`, `@context`, `@elsecanany`,
  `@includeIsolated`, `@endcanany`, `@endcontext`, `@pushOnce`, `@pushIf`,
  `@prependOnce`, `@endPushOnce`, `@endPushIf`, `@endPrependOnce`, `@class`, `@aware`,
  `@js`, `@checked`, `@selected`, `@disabled`, `@style`, `@readonly`, `@required`,
  `@use`, `@vite`, `@session`.

### Changed
- Map embedded `source.php`, `source.css`, and `source.js` scopes to their languages,
  so embedded PHP (inside `{{ }}`, `@php`, directives) gets proper language features.

## [0.2.1] - 2023-02-23

- Fix language configuration file (comment style).

## [0.1.10] - 2021-03-20

- Initial public release.
