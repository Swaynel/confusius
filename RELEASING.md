# Android release builds

Release APKs use the release signing key and are named from the app version,
for example `Confusius-v1.0.0.apk`.

Before building, set these environment variables to the release signing
credentials:

- `CONFUSIUS_UPLOAD_STORE_FILE`: path to the upload keystore
- `CONFUSIUS_UPLOAD_STORE_PASSWORD`: keystore password
- `CONFUSIUS_UPLOAD_KEY_ALIAS`: key alias
- `CONFUSIUS_UPLOAD_KEY_PASSWORD`: key password

Keep the keystore and passwords outside the repository. The release build
fails if any value is missing or the keystore file cannot be found.

The original v1.0.0 APK was distributed as a debug build. The release APK is
signed with the upload key below, so it cannot update that debug installation
in place. Users must uninstall the debug build before installing the release
APK; uninstalling may remove local notes and messaging keys. Future releases
must use this same key so users can install updates over the release build.

Run `npm run apk:release`. The APK is written to
`android/app/build/outputs/apk/release/Confusius-v1.0.0.apk`.

## v1.0.0 release artifact

- File: `Confusius-v1.0.0.apk`
- SHA-256: `92540a1c57255e75e1a7a0e0f123905176e2d6bad4bf6cc826068e7eaeaee251`
- Signing certificate SHA-256: `85:04:3D:C1:14:C2:C0:FD:67:40:DA:4C:B5:47:FE:52:C0:C4:36:D1:EE:C8:CC:4B:A7:4E:FB:ED:24:A9:96:D7`

The APK was verified with `apksigner verify --print-certs`; its signing
certificate matched the configured keystore. The repository's `SHA256SUMS`
file contains the artifact checksum. For each new build, update that file and
the download and fingerprint details in `README.md` after verifying the APK.

Upload both files to the existing GitHub release, then remove the old debug
APK asset:

```sh
gh release upload v1.0.0 android/app/build/outputs/apk/release/Confusius-v1.0.0.apk SHA256SUMS --clobber
gh release delete-asset v1.0.0 app-debug.apk --yes
```
