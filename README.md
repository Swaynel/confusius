# Confusius

A private writing and messaging environment. Write freely. Reveal selectively.

**Status: early pre-release (Android).** The source code is closed. This repository holds downloads, documentation and the issue tracker.

## Download

Download [app-debug.apk](https://github.com/Swaynel/confusius/releases/download/v1.0.0/app-debug.apk).

## Verify before you install

1. Compare the file with `SHA256SUMS` (`sha256sum -c SHA256SUMS`).
2. Check the signing certificate: `apksigner verify --print-certs app-debug.apk`. It must match this fingerprint, which never changes between releases:

   `SHA-256: (paste your certificate fingerprint here)`

If the fingerprint differs, do not install it.

## Install

1. Open the APK. Android asks you to allow installs from your browser or file manager, once.
2. To use the keyboard: Settings > System > Keyboard > On-screen keyboard > Manage, then switch on **Confusius Anywhere**. Android shows a warning that any keyboard can see what you type. That is standard for every keyboard. Confusius never sends anything off your phone.
3. Updates are manual: download the new APK and install over the old one. [Obtainium](https://github.com/ImranR98/Obtainium) can watch this repository for you.

## What it does, honestly

- **Disguise** hides text from a glance. It is **not secret**: anyone with Confusius can reveal it.
- **Private** and **Key** messages are encrypted with standard methods (ECDH P-256, AES-256-GCM, PBKDF2). There is no forward secrecy yet, and someone with your unlocked phone can use the keyboard to send as you.
- Confusius adds no servers, accounts or analytics. Each release lists the permissions it asks for; this should not include internet access.
- Known limits: few devices tested, no iOS version, no group messaging.

## Report a problem

Open an issue here. For a security problem, do not post details publicly: contact (add your email or security contact here).

## Licence

Free to use under the terms in `LICENSE.txt`. This is not an open source licence.
