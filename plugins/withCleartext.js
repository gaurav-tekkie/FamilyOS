const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

function productionBuild() {
  return process.env.EXPO_PUBLIC_APP_ENV === 'production' || process.env.EAS_BUILD_PROFILE === 'production';
}

/** Allow HTTP only outside production builds, so local development can reach the LAN API. */
function withCleartext(config) {
  const allowCleartext = !productionBuild();
  config = withAndroidManifest(config, (config) => {
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(config.modResults);
    application.$['android:usesCleartextTraffic'] = allowCleartext ? 'true' : 'false';
    application.$['android:networkSecurityConfig'] = '@xml/network_security_config';
    return config;
  });

  return withDangerousMod(config, [
    'android',
    (config) => {
      const xmlDir = path.join(config.modRequest.platformProjectRoot, 'app/src/main/res/xml');
      fs.mkdirSync(xmlDir, { recursive: true });
      const xml = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="${allowCleartext ? 'true' : 'false'}" />
</network-security-config>
`;
      fs.writeFileSync(path.join(xmlDir, 'network_security_config.xml'), xml);
      return config;
    },
  ]);
}

module.exports = withCleartext;
