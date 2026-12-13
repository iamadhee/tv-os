#!/usr/bin/env node
const [command = 'help', ...args] = process.argv.slice(2);

try {
  switch (command) {
    case 'serve':
      if (args.length && (args.length !== 1 || args[0] !== '--lan'))
        throw new Error('Usage: tv-os serve [--lan]');
      if (args.includes('--lan')) process.env.TV_OS_HOST = '0.0.0.0';
      // The config module reads the environment on first import.
      await import('../server.mjs');
      break;
    case 'desktop':
    case 'open': {
      if (command === 'desktop') process.env.TV_OS_HOST ||= '0.0.0.0';
      const { homeUrl } = await import('../config.mjs');
      if (args.length > 1) throw new Error('Usage: tv-os open [https://example.com]');
      if (command === 'desktop') {
        const running = await fetch(homeUrl + '/api/status').catch(() => null);
        if (!running) {
          await import('../server.mjs');
        }
      }
      const response = await fetch(homeUrl + '/api/launch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(args[0] ? { url: args[0], focus: true } : { home: true, focus: true }),
      }).catch(() => {
        throw new Error(`TV OS is not reachable at ${homeUrl}. Start it with tv-os serve first.`);
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not open TV OS');
      break;
    }
    case 'help':
    case '--help':
    case '-h':
      console.log(
        'tv-os desktop                    Start LAN service and open TV Home\ntv-os serve [--lan]                Start the TV host\ntv-os open [https://example.com]  Open or switch the fullscreen TV window',
      );
      break;
    default:
      throw new Error(`Unknown command "${command}". Run tv-os --help for usage.`);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
