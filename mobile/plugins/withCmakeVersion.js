// Sets CMake 3.31.6 for the app and all its libraries. The ninja of the default CMake 3.22.1 does not support
// paths longer than 260 characters on Windows, so the build of gesture-handler and reanimated breaks.
// It has to be a plugin, because the android/ folder is generated again each time (expo prebuild).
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
