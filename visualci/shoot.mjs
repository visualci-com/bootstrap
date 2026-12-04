/* eslint-disable no-await-in-loop -- Pages and menus are opened one after another in one browser. */

// Fork only: screenshot each page in visualci/pages for VisualCI. Menu demos
// are opened first: click the toggle, then move the pointer onto each submenu
// trigger marked data-open, level by level, and leave it there.

import { mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { createServer } from 'node:http'
import path from 'node:path'
import process from 'node:process'
import { chromium } from 'playwright'

const out = path.resolve(process.argv[2])
const root = path.resolve(import.meta.dirname, '..')
const pages = path.join(root, 'visualci', 'pages')
const types = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.map': 'application/json'
}

mkdirSync(out, { recursive: true })

// Serve the repository over HTTP: the v6 bundle is an ES module, which
// Chrome won't load from file:// URLs.
const server = createServer((request, response) => {
  const { pathname } = new URL(request.url, 'http://localhost')
  try {
    const body = readFileSync(path.join(root, decodeURIComponent(pathname)))
    response.writeHead(200, { 'content-type': types[path.extname(pathname)] || 'application/octet-stream' })
    response.end(body)
  } catch {
    response.writeHead(404)
    response.end()
  }
}).listen(0, '127.0.0.1')

await new Promise(resolve => {
  server.once('listening', resolve)
})

const base = `http://127.0.0.1:${server.address().port}/visualci/pages/`
const browser = await chromium.launch()

const openMenu = async (page, demo) => {
  const toggle = await demo.$('[data-bs-toggle="menu"]')
  await toggle.click()
  await page.waitForTimeout(200)

  for (const level of ['1', '2']) {
    const trigger = await demo.$(`.submenu[data-open="${level}"] > .menu-item`)
    if (!trigger) {
      continue
    }

    // Moving the pointer away closes the submenu, so it stays on the trigger.
    const box = await trigger.boundingBox()
    await page.mouse.move(box.x + 8, box.y + (box.height / 2), { steps: 5 })
    await page.waitForTimeout(600)
  }
}

for (const file of readdirSync(pages).filter(name => name.endsWith('.html')).sort()) {
  const name = file.replace('.html', '')
  const page = await browser.newPage({ viewport: { width: 1000, height: 400 }, deviceScaleFactor: 1 })
  await page.goto(base + file)
  await page.waitForLoadState('networkidle')
  await page.addStyleTag({
    content: '*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important}'
  })

  const demos = await page.$$('.demo')
  if (demos.length === 0) {
    await page.screenshot({ path: path.join(out, `${name}.png`), fullPage: true, animations: 'disabled' })
  }

  for (const demo of demos) {
    const id = await demo.getAttribute('id')
    await openMenu(page, demo)
    await demo.screenshot({ path: path.join(out, `${name}-${id}.png`), animations: 'disabled' })
    await page.keyboard.press('Escape')
  }

  await page.close()
}

await browser.close()
server.close()
