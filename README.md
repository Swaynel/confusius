# Confusius + Confusius Anywhere

## Update an existing build
1. Replace `www/` with the files in this package (engine.js, anywhere.js, messaging.js, app.js, index.html, styles.css).
2. Android: copy every file in `android/app/src/main/java/com/confusius/app/` (replaces MainActivity.java) and `res/xml/method.xml`.
   **Delete `SharedTextPlugin.java`** (replaced by ConfusiusNative.java).
3. Merge `AndroidManifest.additions.xml` (share filter, keyboard service) and set `minSdkVersion = 23` in `android/variables.gradle`.
4. `npx cap sync android`, then `npm run apk`.
5. Enable the keyboard: Settings > System > Keyboard > On-screen keyboard > Manage > Confusius Anywhere.
6. Browser: load `extension/` unpacked in Chrome/Edge (disguise and reveal only).

## Modes
- **Disguise**: reversible, keeps the shape of your text, not secret. Anyone with Confusius can reveal it (app, keyboard, extension).
- **Private**: encrypted for one contact (ECDH P-256, HKDF-SHA256, AES-256-GCM). Keys live in the Android Keystore.
- **Key**: encrypted with a generated shared key (PBKDF2-SHA256, AES-256-GCM). Anyone holding the key can read it.
- Keyboard: all three modes plus **Reveal** (reads the clipboard only when you tap Read). No Enter key, nothing is sent automatically.

## Notes
- A message id seen before is flagged ("Seen before"), not blocked.
- Received messages are kept only inside the encrypted vault (7 days by default). Drafts are never stored.
- Message settings > Keyboard keys turns off keyboard access to your keys.
- Not built: iOS keyboard, QR pairing, group chats, forward secrecy.
# confusius
