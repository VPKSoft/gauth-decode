# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

`gauth-decode` is an npm library that decodes Google Authenticator export URIs (`otpauth-migration://offline?data=...`) into account objects.

The tooling is modelled on [npm-ts-template](https://github.com/VPKSoftOrg/npm-ts-template); check it first when updating config or workflows.

## Commands

- `npm run verify`: lint, typecheck, build, test and export checks; run this before finishing a change
- `npm run build`: tsdown; emits CJS (`.cjs`), ESM (`.mjs`) and type declarations to `dist/`
- `npm run lint` / `npm run lint-fix`: Biome lint and format
- `npm run typecheck`: type checks `src/` and `tests/` (separate tsconfigs). Jest runs through swc and does not type check
- `npm test`: Jest; tests import from `../src`, so no build is needed
- Single test file: `npx jest tests/decodeUriData.test.ts`
- Single test by name: `npx jest -t "<name>"`
- `npm run check-exports`: attw and publint on the packed package. They do not execute it, so load `dist/` in Node after changing imports

CI (`test_build.yml`) runs on pull requests and on pushes to `main`, testing Node.js 22, 24 and 26. Publishing a GitHub release runs `npm-publish.yml`, which uses npm trusted publishing (no token) and requires the release tag to match the `package.json` version.

## Architecture

Decoding pipeline, across `src/index.ts` (public API) and `src/AuthExporter.ts` (implementation):

1. `decodeMigrationUri` extracts the `data` query parameter. `URLSearchParams` already percent-decodes it, so `decodeMigrationUriData` and `decode` expect plain base64, not URI-encoded input.
2. `decode` turns the base64 into bytes and decodes them with protobufjs, using a `.proto` schema embedded as a string in `AuthExporter.ts` and parsed at runtime. There is no codegen step.
3. Each account keeps `secret` as base64 and gains `secretBase32` from the encode-only `EdBase32.ts`; base32 is the form most TOTP apps expect.

`makeOtpAuthKey` goes the other way, building an `otpauth://totp/` URI from a decoded account.

Things to know:

- `Buffer` comes from the `buffer` npm package, not from Node's built-in module. Import it as `"buffer/index.js"`: `"buffer/"` breaks the ESM build in Node.
- The schema fields are marked `optional` on purpose. Without it, protobufjs 8 drops fields explicitly set to their default, such as an empty issuer.
- `digits` is the raw value from the payload, not the code length: the README sample decodes to `digits: 1`.
- The schema only names SHA1 in its `Algorithm` enum. Known enum values are output as strings, unknown ones (such as other algorithms) as numbers.
- `makeOtpAuthKey` always emits `totp`, and does not URL-encode its values or include algorithm and digits.
- The source is adapted from third-party projects; keep the attribution and license headers in `AuthExporter.ts` and `EdBase32.ts`.

## Conventions

- Line endings are LF, enforced by `.gitattributes` and Biome.
- Default exports are only allowed in config files.
- Keep the `@types/node` major version at the oldest Node.js version in `engines.node`.
- `allowScripts` in `package.json` controls which dependency install scripts run; `overrides` force newer `glob` and `minimatch` versions for Jest.
