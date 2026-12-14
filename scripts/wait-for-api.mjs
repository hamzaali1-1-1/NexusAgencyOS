const healthUrl = 'http://localhost:5000/api/health';
const timeoutMs = 60_000;
const startedAt = Date.now();
let lastError = 'API did not respond';

while (Date.now() - startedAt < timeoutMs) {
  try {
    const response = await fetch(healthUrl, {
      signal: AbortSignal.timeout(1_000),
    });

    if (response.ok) {
      const health = await response.json();
      if (health.success && health.status === 'ok') {
        console.log('API is ready; starting the web client');
        process.exit(0);
      }
    }

    lastError = `Health check returned HTTP ${response.status}`;
  } catch (error) {
    lastError = error.message;
  }

  await new Promise((resolve) => setTimeout(resolve, 500));
}

console.error(`API did not become ready at ${healthUrl}: ${lastError}`);
process.exit(1);
