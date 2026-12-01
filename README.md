# Confusius

A private writing and messaging environment. Write freely. Reveal selectively.

**Status: early pre-release (Android).** The source code is closed. This repository holds downloads, documentation and the issue tracker.

## Download

Download [Confusius-v1.0.0.apk](https://github.com/Swaynel/confusius/releases/download/v1.0.0/Confusius-v1.0.0.apk).

## Verify before you install

1. Download [`SHA256SUMS`](https://github.com/Swaynel/confusius/releases/download/v1.0.0/SHA256SUMS) and compare the APK (`sha256sum -c SHA256SUMS`).
2. Check the signing certificate: `apksigner verify --print-certs Confusius-v1.0.0.apk`. It must match this fingerprint, which never changes between releases:

   `SHA-256: 85:04:3D:C1:14:C2:C0:FD:67:40:DA:4C:B5:47:FE:52:C0:C4:36:D1:EE:C8:CC:4B:A7:4E:FB:ED:24:A9:96:D7`

If the fingerprint differs, do not install it.

## Install

1. Open the APK. Android asks you to allow installs from your browser or file manager, once.
2. To use the keyboard: Settings > System > Keyboard > On-screen keyboard > Manage, then switch on **Confusius Anywhere**. Android shows a warning that any keyboard can see what you type. That is standard for every keyboard. Confusius never sends anything off your phone.
3. Updates are manual. The first release-signed APK cannot install over the previously distributed debug-signed v1.0.0 APK. Uninstalling the debug build may remove locally stored notes and messaging keys; preserve anything important first. Future release-signed updates can install over earlier release-signed versions. [Obtainium](https://github.com/ImranR98/Obtainium) can watch this repository for you.

## What it does, honestly

- **Disguise** hides text from a glance. It is **not secret**: anyone with Confusius can reveal it.
- **Private** and **Key** messages are encrypted with standard methods (ECDH P-256, AES-256-GCM, PBKDF2). There is no forward secrecy yet, and someone with your unlocked phone can use the keyboard to send as you.
- Confusius adds no servers, accounts or analytics. Each release lists the permissions it asks for; this should not include internet access.
- Known limits: few devices tested, no iOS version, no group messaging.

## Report a problem

Open an issue here. For a security problem, do not post details publicly: contact (add your email or security contact here).

## Licence

Free to use under the terms in `LICENSE.txt`. This is not an open source licence.
