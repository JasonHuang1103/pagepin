const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { pathToFileURL } = require('node:url')
const { chromium } = require('playwright')
const app = pathToFileURL(__dirname + '/index.html').href

async function test() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  try {
    const page = await browser.newPage({ offline: true, viewport: { width: 1440, height: 960 } })
    await page.goto(app)
    assert.deepEqual(await page.locator('#start button:visible').allInnerTexts(), ['Open website', 'Choose file'])
    const png = await page.evaluate(async () => {
      const ctx = new OffscreenCanvas(800, 500).getContext('2d')
      ctx.fillStyle = 'white'
      ctx.fillRect(0, 0, 800, 500)
      const blob = await ctx.canvas.convertToBlob()
      return [...new Uint8Array(await blob.arrayBuffer())]
    })
    const chooser = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: 'Choose file' }).click()
    await (await chooser).setFiles({
      name: 'sample.png', mimeType: 'image/png', buffer: Buffer.from(png)
    })
    const sheet = page.locator('canvas#sheet')
    await sheet.click({ position: { x: 110, y: 90 } })
    const notes = page.locator('textarea')
    await notes.first().fill('Rename this button')
    const { x, y, width, height } = await sheet.boundingBox()
    await page.mouse.move(x + width * 0.8, y + height * 0.75)
    await page.mouse.down()
    await page.mouse.move(x + width * 0.5, y + height * 0.45, { steps: 5 })
    await page.mouse.up()
    await notes.nth(1).fill('Align these fields')
    assert.equal(await notes.count(), 2)
    await page.locator('input#filename').fill('review')
    const pending = page.waitForEvent('download')
    await page.locator('#save').click()
    const download = await pending
    assert.equal(download.suggestedFilename(), 'review.png')
    const image = readFileSync(await download.path())
    const result = await page.evaluate(async bytes => {
      const bitmap = await createImageBitmap(new Blob([Uint8Array.from(bytes)]))
      const { width, height } = bitmap
      const ctx = new OffscreenCanvas(width, height).getContext('2d')
      ctx.drawImage(bitmap, 0, 0)
      const count = (x, y, w, h, matches) => {
        const data = ctx.getImageData(x, y, w, h).data
        let total = 0
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] >= 128 && matches(data[i], data[i + 1], data[i + 2])) total++
        }
        return total
      }
      const red = (r, g, b) => r > 165 && g < 125 && b < 125
      const pin = count(0, 0, 320, 500, red)
      const box = count(320, 0, width - 320, 500, red)
      const text = count(0, 500, width, Math.max(1, height - 500), (r, g, b) => Math.max(r, g, b) < 130)
      return { width, height, pin, box, text }
    }, [...image])
    assert.ok(result.width >= 800 && result.height > 500, 'Expected room for a legend')
    assert.ok(result.pin > 20 && result.box > 100, 'Expected a red pin and box')
    assert.ok(result.text > 80, 'Expected dark text in the legend')
  } finally {
    await browser.close()
  }
}

async function testDirect() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--auto-accept-this-tab-capture'] })
  try {
    const page = await browser.newPage({ offline: true, serviceWorkers: 'block' })
    page.setDefaultTimeout(8000)
    const url = 'https://example.test/review?q=1#section'
    const body = `<body style="height:4000px"><button style="position:fixed" onclick="
      document.body.style.background = this.textContent === 'Tab' ? 'lime' : 'blue'
      this.textContent = this.textContent === 'Tab' ? 'Section 1' : 'Section 2'">Tab</button>`
    const requests = []
    await page.route('**/*', route => {
      const request = route.request().url().split('#')[0]
      if (request === app) return route.continue()
      requests.push(request)
      if (request === url.split('#')[0]) return route.fulfill({ contentType: 'text/html', body })
      return route.abort()
    })
    await page.goto(app)
    await page.evaluate(() => {
      const capture = navigator.mediaDevices.getDisplayMedia.bind(navigator.mediaDevices)
      window.captureRequests = []
      navigator.mediaDevices.getDisplayMedia = options => {
        window.captureRequests.push(options.preferCurrentTab)
        return capture(options)
      }
    })
    for (const invalid of ['javascript:void(0)', 'data:text/plain,test', 'ftp://example.test/', 'https://user:pass@example.test/', '/relative', 'file:///tmp/']) {
      await page.fill('#url', invalid)
      if (await page.isEnabled('#direct')) await page.click('#direct')
      assert.ok(await page.isVisible('#start'))
      assert.ok(!await page.getAttribute('#website', 'src'))
    }
    assert.deepEqual(requests, [])
    await page.fill('#url', url.slice('https://'.length))
    await page.click('#direct')
    const tab = page.frameLocator('#website').locator('button')
    await tab.waitFor()
    assert.deepEqual(requests, [url.split('#')[0]])
    const frame = page.frame({ url })
    assert.ok(frame, 'Expected an HTTPS frame with the original query and fragment')
    await page.locator('#website').hover()
    await page.mouse.wheel(0, 400)
    await frame.waitForFunction(() => scrollY === 400)
    await tab.click()
    assert.equal(await tab.textContent(), 'Section 1')
    assert.deepEqual(await page.evaluate(() => window.captureRequests), [])
    await page.click('#freeze')
    const sheet = page.locator('#sheet')
    const color = () => sheet.evaluate(canvas => {
      const [, green, blue] = canvas.getContext('2d').getImageData(100, 100, 1, 1).data
      return green - blue
    })
    await sheet.click()
    assert.ok(await color() > 150, 'Expected the green first section')
    const area = await page.locator('#website').evaluate(el => el.clientHeight / el.clientWidth)
    const aspect = await sheet.evaluate(canvas => canvas.height / canvas.width)
    assert.ok(Math.abs(aspect - area) < 0.005, 'The image should exclude the PagePin toolbar')
    const preview = page.locator('#preview')
    const track = await preview.evaluateHandle(video => video.srcObject.getVideoTracks()[0])
    const comment = page.locator('textarea:visible')
    await comment.fill('First section')
    await page.click('#resume')
    assert.equal(await tab.textContent(), 'Section 1')
    assert.equal(await frame.evaluate(() => scrollY), 400)
    await page.locator('#website').hover()
    await page.mouse.wheel(0, 200)
    await frame.waitForFunction(() => scrollY === 600)
    await tab.click()
    assert.equal(await tab.textContent(), 'Section 2')
    await page.click('#freeze')
    await sheet.waitFor({ state: 'visible' })
    assert.ok(await color() < -150, 'Expected the blue second section')
    assert.deepEqual(await page.evaluate(() => window.captureRequests), [true])
    assert.ok(await preview.evaluate((video, first) => first === video.srcObject.getVideoTracks()[0], track))
    await sheet.click()
    await comment.fill('Second section')
    await page.selectOption('#views', '1')
    assert.equal(await comment.inputValue(), 'First section')
    await page.click('#stop')
    assert.equal(await track.evaluate(t => t.readyState), 'ended')
    assert.equal(await comment.inputValue(), 'First section')
    await page.selectOption('#views', '2')
    assert.equal(await comment.inputValue(), 'Second section')
  } finally {
    await browser.close()
  }
}

async function testExternal() {
  const title = 'PagePinFixture-' + Date.now()
  const browser = await chromium.launch({
    channel: 'chrome', headless: true, args: ['--auto-select-tab-capture-source-by-title=' + title]
  })
  try {
    const context = await browser.newContext({ offline: true, serviceWorkers: 'block' })
    context.setDefaultTimeout(8000)
    const url = 'https://blocked.example.test/article'
    // Context routing also intercepts the first request of the new tab.
    await context.route('**/*', route => {
      const request = route.request().url()
      if (request === app) return route.continue()
      if (request !== url) return route.abort()
      return route.fulfill({
        contentType: 'text/html', headers: { 'X-Frame-Options': 'DENY' },
        body: `<title>${title}</title><body style="background:magenta">External test page</body>`
      })
    })
    const page = await context.newPage()
    await page.goto(app)
    await page.fill('#url', url)
    await page.click('#direct')
    const external = page.locator('a#external[href]')
    assert.equal(await external.getAttribute('href'), url)
    const opened = context.waitForEvent('page')
    await external.click()
    const target = await opened
    await target.waitForLoadState()
    assert.equal(target.url(), url)
    assert.equal(await target.title(), title)
    await page.bringToFront()
    await page.click('#freeze')
    const sheet = page.locator('#sheet')
    await sheet.waitFor({ state: 'visible' })
    const [r, g, b] = await sheet.evaluate(canvas => [...canvas.getContext('2d').getImageData(100, 100, 1, 1).data])
    assert.ok(r > 200 && g < 50 && b > 200, 'Expected a capture of the external tab')
    await page.click('#stop')
  } finally {
    await browser.close()
  }
}

test().then(testDirect).then(testExternal)
