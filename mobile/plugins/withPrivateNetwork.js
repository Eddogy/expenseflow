// Lets the release version talk to a server in the same office or home without https (Android forbids it by default).
// Which addresses may do so is decided in src/api/serverAddress.ts: on the internet the app uses only https.
const { withAndroidManifest, AndroidConfig } = require('expo/config-plugins');

module.exports = function withPrivateNetwork(config) {
  return withAndroidManifest(config, (cfg) => {
    AndroidConfig.Manifest.getMainApplicationOrThrow(cfg.modResults).$['android:usesCleartextTraffic'] = 'true';
    return cfg;
  });
};
