const http = require('http');
const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// The phone can reach Metro. Port 3000 is often blocked on a Public Wi-Fi profile,
// so dev API calls stay on the Metro port and are forwarded to the local API.
// FAMILYOS_API_PORT is an explicit Metro override for the isolated test API.
// The normal development default stays on port 3000.
const apiPort = Number(process.env.FAMILYOS_API_PORT) || Number(process.env.PORT) || 3000;

config.server ??= {};
config.server.enhanceMiddleware = (metroMiddleware) => {
  return (req, res, next) => {
    const url = req.url ?? '';
    if (!url.startsWith('/api/')) {
      return metroMiddleware(req, res, next);
    }

    const proxyReq = http.request(
      {
        hostname: '127.0.0.1',
        port: apiPort,
        path: url,
        method: req.method,
        headers: {
          ...req.headers,
          host: `127.0.0.1:${apiPort}`,
        },
      },
      (proxyRes) => {
        const headers = { ...proxyRes.headers };
        delete headers.connection;
        delete headers['transfer-encoding'];
        res.writeHead(proxyRes.statusCode ?? 502, headers);
        proxyRes.pipe(res);
      },
    );

    proxyReq.on('error', () => {
      if (res.headersSent) {
        res.end();
        return;
      }
      res.writeHead(502, { 'content-type': 'application/json' });
      res.end(
        JSON.stringify({
          title: 'API unavailable',
          detail: 'Family OS API is not running on this computer.',
        }),
      );
    });

    req.pipe(proxyReq);
  };
};

module.exports = config;
