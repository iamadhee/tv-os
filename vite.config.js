import fs from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

function bundledLicenses() {
  return {
    name: 'bundled-licenses',
    generateBundle(_, bundle) {
      const packages = new Set();
      for (const chunk of Object.values(bundle)) {
        for (const file of Object.keys(chunk.modules || {})) {
          const match = file.replaceAll(String.fromCharCode(0), '').match(/^(.*\/node_modules\/(?:@[^/]+\/)?[^/]+)\//);
          if (match) packages.add(match[1]);
        }
      }
      const notices = [...packages].sort().map((dir) => {
        const info = JSON.parse(fs.readFileSync(dir + '/package.json', 'utf8'));
        const license = fs.readdirSync(dir).find((name) => /^licen[sc]e(\..*)?$/i.test(name));
        if (!license) throw new Error('Check license for ' + info.name);
        return info.name + ' ' + info.version + '\n' + fs.readFileSync(dir + '/' + license, 'utf8');
      });
      this.emitFile({ type: 'asset', fileName: 'third-party.txt', source: notices.join('\n\n') });
    },
  };
}

export default defineConfig({
  plugins: [react(), bundledLicenses()],
  server: { host: '127.0.0.1', port: 5173 },
});
