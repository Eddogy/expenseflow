// Nustato CMake 3.31.6 programėlei ir visoms bibliotekoms. Numatytojo CMake 3.22.1 ninja Windows'e nepalaiko
// ilgesnių nei 260 simbolių kelių, todėl gesture-handler ir reanimated surinkimas nutrūksta.
// Įskiepis reikalingas, nes android/ aplankas sugeneruojamas iš naujo (expo prebuild).
const { withAppBuildGradle, withProjectBuildGradle } = require('expo/config-plugins');

const VERSION = '3.31.6';
const MARK = '// expenseflow: cmake version';

function withAppCmake(config) {
  return withAppBuildGradle(config, (cfg) => {
    if (!cfg.modResults.contents.includes(MARK)) {
      cfg.modResults.contents += `\n${MARK}\nandroid { externalNativeBuild { cmake { version "${VERSION}" } } }\n`;
    }
    return cfg;
  });
}

function withLibrariesCmake(config) {
  return withProjectBuildGradle(config, (cfg) => {
    if (!cfg.modResults.contents.includes(MARK)) {
      cfg.modResults.contents += `
${MARK}
subprojects { p ->
  p.plugins.withId('com.android.library') {
    p.android.externalNativeBuild.cmake.version = "${VERSION}"
  }
}
`;
    }
    return cfg;
  });
}

module.exports = function withCmakeVersion(config) {
  return withLibrariesCmake(withAppCmake(config));
};
