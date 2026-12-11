// ML Kit teksto atpažinimas (FR-14). Modelis įmontuojamas į APK, nes „plonoji“ versija jį siunčiasi iš
// Google Play paslaugų ir Samsung telefone neveikė. R8 taisyklės būtinos: ML Kit komponentus randa per
// refleksiją, todėl be jų release versija telefone lūžta.
const fs = require('fs');
const path = require('path');
const { withDangerousMod, withProjectBuildGradle } = require('expo/config-plugins');

const MARK = '// expenseflow: ml kit bundled';
const PROGUARD_MARK = '# expenseflow: ml kit';
const PROGUARD_RULES = `
${PROGUARD_MARK} – ML Kit komponentai randami pagal pavadinimą, todėl R8 jų neturi išmesti ar pervadinti
-keep class com.google.mlkit.** { *; }
-keep class com.google.android.gms.internal.mlkit_** { *; }
-keep class com.google.firebase.components.** { *; }
-keep class expo.modules.textextractor.** { *; }
-dontwarn com.google.mlkit.**
`;

function withBundledModel(config) {
  return withProjectBuildGradle(config, (cfg) => {
    if (!cfg.modResults.contents.includes(MARK)) {
      cfg.modResults.contents += `
${MARK}
subprojects { p ->
  // expo-text-extractor gauna įmontuotą modelį: jis priklauso nuo plonosios versijos (sąsaja) ir prideda patį modelį,
  // todėl ML Kit naudoja modelį iš APK, o ne laukia Google Play paslaugų.
  if (p.name == 'expo-text-extractor') {
    p.plugins.withId('com.android.library') {
      p.dependencies.add('implementation', 'com.google.mlkit:text-recognition:16.0.1')
    }
  }
}
`;
    }
    return cfg;
  });
}

function withProguardRules(config) {
  return withDangerousMod(config, [
    'android',
    (cfg) => {
      const file = path.join(cfg.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
      const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
      if (!current.includes(PROGUARD_MARK)) fs.writeFileSync(file, current + PROGUARD_RULES);
      return cfg;
    },
  ]);
}

module.exports = function withMlKitModel(config) {
  return withProguardRules(withBundledModel(config));
};
