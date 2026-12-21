# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

`gauth-decode` is an npm library that decodes Google Authenticator export URIs (`otpauth-migration://offline?data=...`) into account objects.

## Commands

- `npm run build`: tsup; emits CJS, ESM and type declarations to `dist/`
- `npm run lint` / `npm run lint-fix`: Biome lint, format and check
- `npm test`: Jest via ts-jest; tests import from `../src`, so no build is needed
- Single test file: `npx jest tests/decodeUriData.test.ts`
- Single test by name: `npx jest -t "<name>"` (the existing tests in both files share the same name)

CI (`test_build.yml`) runs build, lint and test on every push except Markdown-only ones. Creating a GitHub release runs `npm-publish.yml`, which publishes to npm.

## Architecture

Decoding pipeline, across `src/index.ts` (public API) and `src/AuthExporter.ts` (implementation):

1. `decodeMigrationUri` extracts the `data` query parameter. `URLSearchParams` already percent-decodes it, so `decodeMigrationUriData` and `decode` expect plain base64, not URI-encoded input.
2. `decode` turns the base64 into bytes and decodes them with protobufjs, using a `.proto` schema embedded as a string in `AuthExporter.ts` and parsed at runtime. There is no codegen step.
3. Each account keeps `secret` as base64 and gains `secretBase32` from the encode-only `EdBase32.ts`; base32 is the form most TOTP apps expect.

`makeOtpAuthKey` goes the other way, building an `otpauth://totp/` URI from a decoded account.

Things to know:

- `Buffer` comes from the `buffer` npm package (`"buffer/"`, with the trailing slash), not from Node's built-in module.
- `digits` is the raw value from the payload, not the code length: the README sample decodes to `digits: 1`.
- The schema only names SHA1 in its `Algorithm` enum. Enums are output as strings.
- `makeOtpAuthKey` always emits `totp`, and does not URL-encode its values or include algorithm and digits.
- The source is adapted from third-party projects; keep the attribution and license headers in `AuthExporter.ts` and `EdBase32.ts`.

## Lint conventions

- Files in `src/` must be named in PascalCase. `index.ts` is exempted by a `biome-ignore` comment.
- Biome requires LF line endings in `src/` and in `biome.json`. There is no `.gitattributes`, so a CRLF checkout fails `npm run lint` on every file.
- Biome only covers `src/`; tests and root config files are not linted.
