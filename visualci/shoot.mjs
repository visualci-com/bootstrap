// Screenshot each page in visualci/pages. Menu demos are opened first: click the
// toggle, then hover each submenu trigger marked data-open, level by level.
import { chromium } from 'playwright';
import { readdirSync, mkdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, resolve, extname } from 'node:path';
const out = resolve(process.argv[2]); const pages = resolve(import.meta.dirname, 'pages');
mkdirSync(out, { recursive: true });
// Serve the repository over HTTP: the v6 bundle is an ES module, which Chrome
// won't load from file:// URLs.
const root = resolve(import.meta.dirname, '..');
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.map': 'application/json' };
const server = createServer((req, res) => {
  try {
    const body = readFileSync(join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    res.writeHead(200, { 'content-type': types[extname(req.url)] || 'application/octet-stream' }); res.end(body);
  } catch { res.writeHead(404); res.end(); }
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}/visualci/pages/`;
const browser = await chromium.launch();
for (const file of readdirSync(pages).filter((f) => f.endsWith('.html')).sort()) {
  const name = file.replace('.html', '');
  const page = await browser.newPage({ viewport: { width: 1000, height: 400 }, deviceScaleFactor: 1 });
  await page.goto(base + file);
  await page.waitForLoadState('networkidle');
  await page.addStyleTag({ content: '*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important}' });
  await page.evaluate(() => document.fonts.ready);
  const demos = await page.$$('.demo');
  if (demos.length === 0) {
    await page.screenshot({ path: join(out, `${name}.png`), fullPage: true, animations: 'disabled' });
  }
  for (const demo of demos) {
    const id = await demo.getAttribute('id');
    await (await demo.$('[data-bs-toggle="menu"]')).click();
    await page.waitForTimeout(200);
    for (const level of ['1', '2']) {
      const trigger = await demo.$(`.submenu[data-open="${level}"] > .menu-item`);
      if (!trigger) continue;
      // Move the pointer onto the trigger and leave it there: moving away closes the submenu.
      const box = await trigger.boundingBox();
      await page.mouse.move(box.x + 8, box.y + box.height / 2, { steps: 5 });
      await page.waitForTimeout(600);
    }
    await demo.screenshot({ path: join(out, `${name}-${id}.png`), animations: 'disabled' });
    await page.keyboard.press('Escape');
  }
  await page.close();
}
await browser.close();
server.close();
