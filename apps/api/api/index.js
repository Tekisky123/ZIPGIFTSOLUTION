let cachedApp = null;

export default async function handler(req, res) {
  try {
    if (!cachedApp) {
      const { createApp } = await import('../dist/app.js');
      cachedApp = createApp();
    }

    await new Promise((resolve, reject) => {
      res.once('finish', resolve);
      res.once('close', resolve);
      res.once('error', reject);
      cachedApp(req, res);
    });
  } catch (err) {
    console.error('VERCEL_API_BOOTSTRAP_ERROR:', err);
    if (!res.headersSent) {
      const message = err instanceof Error ? err.message : String(err);
      const code = err && typeof err === 'object' && 'code' in err ? err.code : 'BOOTSTRAP_ERROR';
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          success: false,
          error: {
            code,
            message,
          },
        })
      );
    }
  }
}
