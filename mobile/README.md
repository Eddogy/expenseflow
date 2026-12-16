# ExpenseFlow – mobilioji programėlė (Android)

React Native + Expo (TypeScript). Tas pats API kaip svetainėje (`/api/v1`), prisijungimas per JWT.
Kodas – `src/`, maršrutai – `src/app/` (Expo Router), tema – `src/theme.tsx`.

## Režimas be serverio

Prisijungimo ekrane – „Išbandyti be serverio“: „Darbuotojas“ (teikia, taiso, trina išlaidas) arba „Vadovė“ (tvirtina, atmeta).
Tada užklausos į serverį nesiunčiamos – į jas atsako `src/demo/demoServer.ts`, o išlaidos laikomos telefone (AsyncStorage,
raktas `EXPENSES`, JSON masyvas). Pirmą kartą įrašomos pavyzdinės išlaidos (`src/demo/demoData.ts`).

## Kasdienis darbas

```powershell
npm ci                 # priklausomybės pagal package-lock.json
npm run typecheck      # tipai
npm run lint           # stilius
npm test               # Jest (be telefono ir be tinklo)
npx expo start --localhost --port 8081
```

Telefonas per USB: `adb reverse tcp:8081 tcp:8081`, Expo Go atidaro `exp://localhost:8081`.
Serverio adresas – `.env` (`EXPO_PUBLIC_API_URL`, žr. `.env.example`). Tai ne paslaptis, bet `.env` į git nededamas.

## Laidos APK surinkimas

Reikia Android SDK ir JDK (Android Studio JDK 25 tinka). Aplankas `android/` generuojamas ir į git nededamas:

```powershell
npx expo prebuild --platform android --no-install
$env:JAVA_HOME = '<JDK aplankas>'
$env:EXPO_PUBLIC_API_URL = 'https://<domenas>'      # laidos versijoje – tik https://
cd android
.\gradlew.bat assembleRelease "-PreactNativeArchitectures=arm64-v8a,x86_64"
```

Rezultatas: `android\app\build\outputs\apk\release\app-release.apk` (~52 MB). Versija – `app.json` (`version`, `android.versionCode`);
kiekvienam naujam APK `versionCode` didinamas.

**Windows ilgų kelių riba (260 simbolių).** Numatytasis Android SDK CMake 3.22.1 turi ninja 1.10, kuris ilgų kelių
nepalaiko (`Filename longer than 260 characters`). Todėl `plugins/withCmakeVersion.js` per `prebuild` nurodo CMake 3.31.6
(ninja 1.12). Jį reikia turėti `%LOCALAPPDATA%\Android\Sdk\cmake\3.31.6` (Android Studio → SDK Manager → SDK Tools → CMake 3.31.6,
arba `cmake-3.31.6-windows.zip` iš dl.google.com/android/repository).

**Čekio atpažinimas (ML Kit, `expo-text-extractor`)** veikia tik savame APK (`npx expo run:android` arba laidos APK) –
Expo Go šio natyvaus modulio neturi, ten forma pildoma ranka.

## Pasirašymo raktas (keystore)

Android įdiegia ir atnaujina tik **pasirašytą** programėlę, o atnaujinimas priimamas tik pasirašytas **tuo pačiu raktu**.

**Dabar:** APK pasirašytas laikinu „debug“ raktu, kurį Android įrankiai sukuria patys (jis viešai žinomas). Tinka bandymui ir
demonstracijai, bet ne ilgalaikiam platinimui.

**Kada reikia savo rakto:** kai programėlė platinama ilgam ir ją reikia atnaujinti ant senos versijos be pašalinimo.
**Praradus raktą atnaujinti nebeįmanoma** – tik pašalinti seną programėlę ir įdiegti naują.

### Kaip sukurti savo raktą

1. Sukurti raktą **už projekto ribų** (jo niekada nedėti į git; `*.keystore` jau ignoruojamas):

   ```powershell
   keytool -genkeypair -v -storetype PKCS12 -keystore $env:USERPROFILE\.android-keys\expenseflow-upload.keystore `
     -alias expenseflow -keyalg RSA -keysize 2048 -validity 10000
   ```

2. **Atsarginė kopija**: raktą ir slaptažodį išsaugoti slaptažodžių tvarkyklėje arba USB (be jų raktas nebeatkuriamas).
3. Slaptažodžius įrašyti **ne projekte**, o `%USERPROFILE%\.gradle\gradle.properties`:
   `EXPENSEFLOW_STORE_FILE`, `EXPENSEFLOW_STORE_PASSWORD`, `EXPENSEFLOW_KEY_ALIAS`, `EXPENSEFLOW_KEY_PASSWORD`.
4. `android/app/build.gradle`: `signingConfigs { release { storeFile file(EXPENSEFLOW_STORE_FILE) … } }` ir
   `buildTypes { release { signingConfig signingConfigs.release } }` (React Native dokumentacija „Signed APK“).
   `android/` generuojamas, todėl po `expo prebuild --clean` šį pakeitimą reikia pakartoti.
5. Patikrinti: `apksigner verify --print-certs app-release.apk` turi rodyti savo sertifikatą, o ne „Android Debug“.
6. Seną APK (pasirašytą debug raktu) telefone reikia pašalinti prieš pirmą kartą įdiegiant naujai pasirašytą.

## Paskelbimas

APK keliamas į serverį ir atiduodamas iš `/downloads/expenseflow.apk` (žr. `deploy/README.md` 8 skyrių). Google Play nenaudojamas
(mokama paskyra, uždaras testavimas, AAB, peržiūra) – tai sąmoningas pasirinkimas.
