# Movixa

Movixa web and Android app (`com.movixa.app`).

## Web & Capacitor Commands

```bash
npm install
npm run dev          # Start web dev server
npm run build        # Build production web bundle into dist/
npm run cap:sync     # Build web bundle and sync assets into android/
npm run cap:android  # Open the Android project in Android Studio
```

## Automated Android Builds (GitHub Actions)

Repository: `jamirmovixa09o-blip/Movixa-app`

Pushing to `main` (or running the workflow manually via **Actions -> Build Android (APK & AAB) -> Run workflow**) automatically builds and uploads both artifacts under the run's **Artifacts** section:

- `movixa-apk` — installable Android APK
- `movixa-aab` — Android App Bundle (`.aab`)

### Optional Release Signing Secrets

If no signing secrets are configured, the workflow automatically falls back to building debug APK and AAB artifacts so builds still succeed.

To produce signed release builds for Google Play or distribution, add all four secrets under **GitHub Repository Settings -> Secrets and variables -> Actions**:

| Secret Name | Description |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | Base64-encoded contents of your `.jks` / `.keystore` file (`base64 -w 0 release.keystore`). |
| `ANDROID_KEYSTORE_PASSWORD` | Password for the keystore file. |
| `ANDROID_KEY_ALIAS` | Alias name of the signing key inside the keystore. |
| `ANDROID_KEY_PASSWORD` | Password for the signing key alias. |
