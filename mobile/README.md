# ExpenseFlow for the phone (Android)

React Native + Expo (TypeScript). It talks to the same API as the website (`/api/v1`) and signs in with JWT tokens.
The code is in `src/`: screens in `src/app/` (Expo Router), the look in `src/theme.tsx`, texts in `src/i18n/`.

Everybody can do their work here. What a person sees under *Your work* depends on their rights:

- **Everyone**: photograph a receipt (the phone reads it and fills in the form), submit an expense or per diems for a trip, answer
  the manager's question, correct a rejected expense, search, and see when the money comes back.
- **Manager**: look at the document, approve, ask or reject, approve everything without remarks at once, and see what the team spent.
- **Accountant**: choose whom to pay, confirm the order in the bank, send an expense back, and see the month as one receipt.
- **Administrator**: add people, invite them, give rights, and read the audit log.

What needs a big screen stays on the website: files for accounting, importing people from Excel, vendors, projects and the data of
the company.

## Without a connection

- The last loaded expenses are kept in a file, so the app opens with them and says how old they are (`src/offline/savedData.ts`).
- A new expense with its photo waits on the phone and is sent when the connection is back (`src/offline/outbox.ts`).
  If the server had saved it but the answer got lost, the app finds it by the "already registered" reply, so nothing is sent twice.
- Signing out deletes both. If something is not sent yet, the app asks first.

## Every day

```powershell
npm ci                 # packages exactly as in package-lock.json
npm run typecheck      # types
npm run lint           # style
npm test               # Jest: no phone and no network needed
npx expo start --localhost --port 8081
```

A phone connected by USB: `adb reverse tcp:8081 tcp:8081`.

## Which server it talks to

Every company has its own server, so at the first start the app asks for its address, checks that ExpenseFlow is really there, and
remembers it. One APK is therefore enough for everybody. On the internet the app uses only `https://`. A server in the same office
or home may do without it (`http://192.168.1.20:8080`), and then the sign-in screen says that the connection is not encrypted.

Whoever has no company presses *Try it with a made-up company*. The app then opens `phone.html` of the demonstration in a page nobody sees
(`src/demo/DemoServer.tsx`), the C# server starts there, and every request goes to it instead of the network (`src/api/reach.ts`).
The visitor chooses which of five people to be. The test bank works in the phone too: its pages are shown in `phone-bank.html`
(`src/demo/DemoBank.tsx`). To try a version of the demonstration that is not published yet, set `EXPO_PUBLIC_DEMONSTRATION` to its address.

To skip the question, build the address into the app: `EXPO_PUBLIC_API_URL` in `.env` (see `.env.example`) or in the environment.
It is not a secret, but `.env` stays out of git.

Reading a receipt (ML Kit, `expo-text-extractor`) is native code, so it works only in our own build
(`npx expo run:android` or the APK). In Expo Go the form is filled in by hand.

## Building the APK

You need the Android SDK and a JDK (the one inside Android Studio is fine). The `android/` folder is generated and is not in git:

```powershell
npx expo prebuild --platform android --no-install
$env:JAVA_HOME = '<folder of the JDK>'
$env:EXPO_PUBLIC_API_URL = ''      # empty: the app asks for the address; or 'https://<your server>'
cd android
.\gradlew.bat assembleRelease "-PreactNativeArchitectures=arm64-v8a,x86_64"
```

The result is `android\app\build\outputs\apk\release\app-release.apk`. The version is in `app.json`; raise
`android.versionCode` for every new APK, or the phone refuses the update.

**Long paths on Windows.** The default CMake 3.22.1 of the Android SDK has ninja 1.10, which fails with
`Filename longer than 260 characters`. `plugins/withCmakeVersion.js` therefore asks for CMake 3.31.6 (ninja 1.12). Install it in
Android Studio: SDK Manager → SDK Tools → CMake 3.31.6.

## The signing key

Android updates an app only if the new version is signed with **the same key**. The APK is now signed with the temporary debug
key that the Android tools make. That is fine for trying the app, but not for giving it to a company.

For your own key:

1. Make it **outside the project**, so that it can never get into git:

   ```powershell
   keytool -genkeypair -v -storetype PKCS12 -keystore $env:USERPROFILE\.android-keys\expenseflow-upload.keystore `
     -alias expenseflow -keyalg RSA -keysize 2048 -validity 10000
   ```

2. Keep a copy of the key and its password in a password manager. **If the key is lost, the app cannot be updated any more**,
   only removed and installed again.
3. Put the passwords in `%USERPROFILE%\.gradle\gradle.properties`, not in the project: `EXPENSEFLOW_STORE_FILE`,
   `EXPENSEFLOW_STORE_PASSWORD`, `EXPENSEFLOW_KEY_ALIAS`, `EXPENSEFLOW_KEY_PASSWORD`.
4. In `android/app/build.gradle` add `signingConfigs { release { storeFile file(EXPENSEFLOW_STORE_FILE) … } }` and
   `buildTypes { release { signingConfig signingConfigs.release } }`. The folder is generated, so repeat this after
   `expo prebuild --clean`.
5. Check: `apksigner verify --print-certs app-release.apk` must show your certificate, not "Android Debug".

## Giving the app to people

The APK is copied to the server and downloaded from `/downloads/expenseflow.apk` (see `deploy/README.md`). It is not on
Google Play: that needs a paid account and a closed test, which a company of 20–50 people does not need.
