import { chromium } from 'playwright-core';
import { writeFileSync } from 'node:fs';
import { browserExecutable } from '../config.mjs';
const browser = await chromium.launch({ executablePath: browserExecutable });
try {
  for (const tv of [true, false]) {
    const art = tv
      ? `<rect x="36" y="58" width="184" height="128" rx="29" fill="url(#rim)"/>
<rect x="49" y="71" width="158" height="102" rx="18" fill="#101f3a"/>
<path d="M109 97 Q109 89 116 93 L160 117 Q168 122 160 127 L116 151 Q109 155 109 147Z" fill="url(#rim)"/>
<rect x="88" y="199" width="80" height="12" rx="6" fill="#daeaff"/>`
      : `<circle cx="128" cy="128" r="91" fill="url(#rim)"/>
<circle cx="128" cy="128" r="78" fill="#101f3a"/>
<circle cx="128" cy="128" r="33" fill="url(#rim)"/>
${[0, 90, 180, 270].map((angle) => '<path transform="rotate(' + angle + ' 128 128)" d="M118 74 L128 65 L138 74" fill="none" stroke="#f3fbff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>').join('\n')}`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">
<defs>
<linearGradient id="sky" x1="0" y1="0" x2=".8" y2="1">
<stop stop-color="#4264ae"/><stop offset=".56" stop-color="#182b52"/><stop offset="1" stop-color="#0a1228"/>
</linearGradient>
<linearGradient id="rim" x1=".15" y1="0" x2=".9" y2="1">
<stop stop-color="#f6fcff"/><stop offset=".52" stop-color="#9ce8ff"/><stop offset="1" stop-color="#9d9fff"/>
</linearGradient>
</defs>
<rect width="256" height="256" rx="57" fill="url(#sky)"/>
${art}
</svg>`;
    const name = tv ? 'tv-os' : 'tv-remote';
    writeFileSync('public/' + name + '-icon.svg', svg);
    const page = await browser.newPage();
    for (const size of [192, 512]) {
      await page.setViewportSize({ width: size, height: size });
      const content = tv || size === 192 ? svg : svg.replace('rx="57"', 'rx="0"');
      await page.setContent('<body style="margin:0">' + content + '</body>');
      await page.screenshot({
        path: 'public/' + (tv ? 'tv-os-' : 'icon-') + size + '.png',
        omitBackground: true,
      });
    }
    await page.close();
  }
} finally {
  await browser.close();
}
