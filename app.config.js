module.exports = ({ config }) => {
  const production = process.env.EXPO_PUBLIC_APP_ENV === 'production' || process.env.EAS_BUILD_PROFILE === 'production';
  if (production) {
    const apiUrl = process.env.EXPO_PUBLIC_API_URL ?? '';
    if (!apiUrl.startsWith('https://')) {
      throw new Error('Production builds require EXPO_PUBLIC_API_URL to use HTTPS');
    }
  }

  return {
    ...config,
    ios: {
      ...config.ios,
      bundleIdentifier: 'com.familyos.app',
      infoPlist: {
        ...(config.ios?.infoPlist ?? {}),
        NSAppTransportSecurity: {
          NSAllowsArbitraryLoads: !production,
        },
      },
    },
    android: {
      ...config.android,
      usesCleartextTraffic: !production,
    },
  };
};
