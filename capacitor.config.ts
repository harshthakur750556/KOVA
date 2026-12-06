const config = {
  appId: 'com.xeno.kova',
  appName: 'KOVA',
  webDir: 'public',
  server: {
    url: process.env.APP_URL || 'https://ais-pre-mlerjapitydqdqq2wghhus-78862509317.us-east1.run.app',
    cleartext: false,
  },
  ios: {
    contentInset: 'always',
    backgroundColor: '#050505',
  },
  android: {
    backgroundColor: '#050505',
    allowMixedContent: false,
  },
};

export default config;
