# Confusius public compatibility contract

This document defines the interfaces that Confusius treats as public for semantic versioning. The application is currently distributed as a private product, not as a JavaScript or Java library. Internal modules, classes, and the Capacitor bridge are implementation details unless explicitly listed here.

## What versions apply

The public API is the set of user exchanged formats and documented cross app behaviors below. A release that breaks compatibility with a documented format or behavior must increment the major version. Backward compatible additions use a minor version; compatible fixes use a patch version.

The app package currently reports `0.1.0`, and the browser extension reports `0.2.0`. While the major version is zero, consumers should expect format and behavior changes between minor releases. These version numbers are separate from the format versions embedded in messages.

## Supported public formats

### Disguise text

Disguise is reversible obfuscation, not encryption. A payload has this form:

```text
<5 character nonce><space><encoded body><space><4 character check>
```

The current alphabet is `abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789$%&+=^`. Spaces, newlines, tabs, and `.,!?` remain readable. Other code points are encoded into the body. The check detects invalid or altered payloads; it is not a cryptographic signature or authentication mechanism.

Disguise payloads currently have no explicit format version. Their decoder is the compatibility authority: changes to the encoding must preserve decoding of payloads already produced by released versions, or introduce a distinguishable versioned form before changing the format. Do not treat the exact disguise output as deterministic: the nonce is random.

### Contact code (`CFSK1`)

The shareable contact code is `CFSK1:` followed by base 62 text. Decoded bytes contain a 65 byte uncompressed P-256 public key (`04 || X || Y`) followed by up to 40 UTF-8 bytes of display name. The contact identifier is the first four bytes of SHA-256 over the public key, shown as eight lowercase hexadecimal characters. The display name is informational and is not part of identity verification.

### Encrypted message envelope (`CFS2`)

An encrypted payload is `CFS2:` followed by base 62 text. Base 62 uses `0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz`; encoding includes a leading sentinel byte `01` to preserve leading zeroes. The decoded bytes are a format-specific header followed by AES-GCM ciphertext and its 16 byte authentication tag. The complete header is authenticated as additional data. Plaintext is UTF-8, prefixed before encryption with a 2 byte big endian byte length and padded to a multiple of 16 bytes. Empty plaintext is invalid; plaintext is limited to 4000 UTF-8 bytes.

Version byte `2` is a Private message:

| Offset | Size | Meaning |
| --- | ---: | --- |
| 0 | 1 | Version `2` |
| 1 | 2 | First two bytes of sender key ID |
| 3 | 2 | First two bytes of recipient key ID |
| 5 | 4 | Seconds since 2024-01-01 00:00:00 UTC, big endian |
| 9 | 8 | Random message ID |

Key derivation uses ECDH P-256, then HKDF-SHA-256 with the header as salt and `confusius-v2|<lowercase full key IDs sorted lexicographically>` as info. The first 32 derived bytes are the AES-256 key and the next 12 bytes are the GCM nonce.

Version byte `3` is a shared Key message:

| Offset | Size | Meaning |
| --- | ---: | --- |
| 0 | 1 | Version `3` |
| 1 | 2 | First two bytes of shared-key ID |
| 3 | 4 | Seconds since 2024-01-01 00:00:00 UTC, big endian |
| 7 | 8 | Random message ID |

The phrase is uppercased and characters outside `A-Z0-9` are removed. It must have at least 16 remaining characters. PBKDF2-HMAC-SHA-256 derives 32 bytes using salt `confusius/phrase/v1` and 200,000 iterations. The full shared-key ID is the first four bytes of SHA-256 over UTF-8 `confusius-kid|` followed by the derived key. HKDF-SHA-256 uses that derived key, the header as salt, and `confusius-v3|<lowercase full shared-key ID>` as info; its first 32 bytes are the AES-256 key and next 12 bytes are the GCM nonce.

The two-byte IDs in headers are routing hints, not full identities; successful GCM authentication is required before plaintext is returned. Unknown version bytes must be rejected without returning plaintext. New envelope formats must use a new version byte and must not redefine versions `2` or `3`.

### Safety number

For two public keys, sort their lowercase hexadecimal encodings lexicographically, concatenate them, hash the resulting bytes with SHA-256, take the first 16 bytes as an unsigned integer, and reduce modulo 10^30. Render as 30 decimal digits, left padded with zeroes and grouped into six blocks of five digits. Both peers compute this from the same pair of public keys.

## Cross app behaviors covered

- The Android app accepts shared text through Android `ACTION_SEND` with MIME type `text/plain` and `Intent.EXTRA_TEXT`.
- The Android app can share a text payload with the system chooser using the same action, MIME type, and extra. It does not deliver messages itself.
- The browser extension supports Disguise and Reveal. It does not implement Private or Key envelopes.
- The Android keyboard previews inserted text, inserts only after user action, and does not send messages. Reveal reads clipboard contents only after explicit user action.

## Explicitly not public APIs

Internal JavaScript globals and modules (`Confusius`, `Confusius.Anywhere`, and files under `www/`), Capacitor plugin method names and JSON shapes, Android Java classes, local storage layouts, and UI markup are not stable third party APIs. They may change without a SemVer major increment unless separately documented as an integration contract.

## Compatibility limitations to resolve

- Disguise has no format marker/version. Before changing its encoding, add version recognition while retaining the current decoder.
- The private and shared-key formats reuse the `CFS2` outer marker and distinguish formats with header version bytes `2` and `3`. Preserve both readers when introducing future versions.
- The browser extension version is maintained separately from the app version; release notes should state which format versions each release can read and write.
