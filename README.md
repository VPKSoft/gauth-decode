# gauth-decode

A NPM package to decode Google Authenticator export data
[![npm](https://img.shields.io/npm/v/gauth-decode)](https://www.npmjs.com/package/gauth-decode)
[![FOSSA Status](https://app.fossa.com/api/projects/git%2Bgithub.com%2FVPKSoft%2Fgauth-decode.svg?type=shield)](https://app.fossa.com/projects/git%2Bgithub.com%2FVPKSoft%2Fgauth-decode?ref=badge_shield)

## Usage

```typescript
import { decodeMigrationUri } from "gauth-decode";

void decodeMigrationUri(
    "otpauth-migration://offline?data=Ch8KBdFBKZJTEgpUZXN0IFRva2VuGgQyRkFTIAEoATACEAEYASAAKIji6ej7%2F%2F%2F%2F%2FwE%3D",
).then((result) => console.log(result));
```

output:

```javascript
[
    {
        algorithm: "SHA1",
        digits: 6,
        issuer: "2FAS",
        name: "Test Token",
        secret: "2FASTEST",
        secretBase64: "0UEpklM=",
        type: "totp",
    },
];
```

The names and values follow the [Key URI format](https://github.com/google/google-authenticator/wiki/Key-Uri-Format) of `otpauth://` URIs:

| Field          | Value                                                                                                 |
| -------------- | ----------------------------------------------------------------------------------------------------- |
| `type`         | `totp` or `hotp`                                                                                      |
| `name`         | Account name, optionally prefixed by the issuer (the label of the URI)                                |
| `issuer`       | Provider or service, or an empty string                                                               |
| `secret`       | Secret key in Base32, without padding                                                                 |
| `secretBase64` | The same secret key in Base64; not part of the Key URI format                                         |
| `algorithm`    | `SHA1`, `SHA256` or `SHA512`; also `MD5`, which the export data allows but the Key URI format doesn't |
| `digits`       | `6` or `8`                                                                                            |
| `counter`      | HOTP counter as a string; only present when the export data contains it                               |

If the export data doesn't specify a value, `algorithm` is `SHA1`, `digits` is `6` and `type` is `totp`. Decoding fails if the data contains an unknown algorithm, digit count or type.

The export data doesn't contain the TOTP time interval, so the decoded data doesn't have it either. Authenticator apps use 30 seconds by default. If an account uses another interval, set `period` (in seconds) before calling `makeOtpAuthKey`.

To create an `otpauth://` URI from a decoded account, use `makeOtpAuthKey`:

```typescript
import { decodeMigrationUri, makeOtpAuthKey } from "gauth-decode";

const accounts = await decodeMigrationUri(
    "otpauth-migration://offline?data=...",
);
const uris = accounts.map((account) => makeOtpAuthKey(account));
// otpauth://totp/Test%20Token?secret=2FASTEST&issuer=2FAS&algorithm=SHA1&digits=6
```

### Changes from 0.1.1 to 0.2.0

| 0.1.1                                      | 0.2.0                                                  |
| ------------------------------------------ | ------------------------------------------------------ |
| `secretBase32`                             | `secret`, without padding                              |
| `secret` (Base64)                          | `secretBase64`                                         |
| `algorithm: "ALGO_SHA1"`                   | `algorithm: "SHA1"`                                    |
| `digits: 1` or `2`                         | `digits: 6` or `8`                                     |
| `type: "OTP_TOTP"` or `"OTP_HOTP"`         | `type: "totp"` or `"hotp"`                             |
| `makeOtpAuthKey(otpData, useBase32Secret)` | `makeOtpAuthKey(otpData)`; the secret is always Base32 |

The package supports Node.js 22 or later and can be used from both ES modules and CommonJS.

## Development

The tooling follows [npm-ts-template](https://github.com/VPKSoftOrg/npm-ts-template): [tsdown](https://tsdown.dev), [Jest](https://jestjs.io) and [Biome](https://biomejs.dev). Development uses the Node.js version in `.nvmrc`.

- `npm run build` builds the package into `dist`
- `npm test` runs the tests
- `npm run typecheck` checks the types; Jest does not
- `npm run lint` and `npm run lint-fix` check and fix linting and formatting
- `npm run verify` runs every check, including the package exports

Publishing a GitHub release runs `.github/workflows/npm-publish.yml`, which publishes the package with [npm trusted publishing](https://docs.npmjs.com/trusted-publishers). The release tag must match the `version` in `package.json`.

## Sample data

A sample [TOTP](https://en.wikipedia.org/wiki/Time-based_one-time_password) QR code from [2FAS](https://2fas.com/check-token/):

![image](https://github.com/VPKSoft/gauth-decode/assets/40712699/54a05400-0284-46d0-828e-cbd902b12b85)

Contained URI data: `otpauth://totp/Test%20Token?secret=2FASTEST&issuer=2FAS`

The same sample data exported from Google authenticator:

![image](https://github.com/VPKSoft/gauth-decode/assets/40712699/2aa815fc-5578-4c28-abb4-26d1f5b416d1)

Contained URI data: `otpauth-migration://offline?data=Ch8KBdFBKZJTEgpUZXN0IFRva2VuGgQyRkFTIAEoATACEAEYASAAKIji6ej7%2F%2F%2F%2F%2FwE%3D` and this can be decoded using this [package](#gauth-decode).

## Thanks to

- [google-authenticator-exporter](https://github.com/krissrex/google-authenticator-exporter) project to which the entire code is based upon.
- [TypeScript NPM Package Publishing: A Beginner’s Guide](https://pauloe-me.medium.com/typescript-npm-package-publishing-a-beginners-guide-40b95908e69c)

## License

[![FOSSA Status](https://app.fossa.com/api/projects/git%2Bgithub.com%2FVPKSoft%2Fgauth-decode.svg?type=large)](https://app.fossa.com/projects/git%2Bgithub.com%2FVPKSoft%2Fgauth-decode?ref=badge_large)
