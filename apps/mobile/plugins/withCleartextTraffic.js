const { withAndroidManifest } = require('@expo/config-plugins');

/** Enables HTTP cleartext traffic so local/LAN API testing works on Android 9+. */
module.exports = function withCleartextTraffic(config) {
  return withAndroidManifest(config, (mod) => {
    const app = mod.modResults.manifest.application?.[0];
    if (app?.$) {
      app.$['android:usesCleartextTraffic'] = 'true';
    }
    return mod;
  });
};
