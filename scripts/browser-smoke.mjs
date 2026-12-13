import { chromium } from '@playwright/test'
import fs from 'node:fs/promises'

const baseURL = process.env.VYORA_BASE_URL || 'http://127.0.0.1:5173'
const browser = await chromium.launch({ headless: true })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const pageErrors = []
await page.addInitScript(() => {
  window.__vyoraModes = []
  window.__vyoraSuggestionEngines = []
  const originalFetch = window.fetch.bind(window)
  window.fetch = (input, init) => {
    const raw = typeof input === 'string' ? input : input?.url || ''
    if (raw.includes('/api/suggest')) {
      const requestUrl = new URL(raw, window.location.href)
      const engine = requestUrl.searchParams.get('engine') || ''
      window.__vyoraSuggestionEngines.push(engine)
      return Promise.resolve(new Response(JSON.stringify({
        engine,
        suggestions: [`${engine} suggestion result`],
      }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    }
    return originalFetch(input, init)
  }
  window.VyoraBridge = {
    setBrowserDisplayMode(mode) {
      window.__vyoraModes.push(mode)
    },
  }
})
page.on('pageerror', (error) => pageErrors.push(error.message))

try {
  await page.goto(baseURL, { waitUntil: 'domcontentloaded', timeout: 30000 })
  await page.waitForTimeout(1200)

  // Exercise the newly integrated entertainment hubs against the local catalogue.
  await page.locator('.topnav .topnav-btn').nth(1).click()
  const movieCards = page.locator('.movie-card')
  await movieCards.first().waitFor({ state: 'visible', timeout: 15000 })
  const initialMovieCount = await movieCards.count()
  if (initialMovieCount < 48 || initialMovieCount > 2000) {
    throw new Error('Movies hub should render the merged movie catalogues (48–2000 cards), found ' + initialMovieCount)
  }
  const movieSearch = page.locator('.moviebox-search-input').first()
  const movieboxCards = page.locator('.movie-card').filter({ has: page.locator('.movie-card-sub') })
  await movieSearch.fill('Dune: Part Two')
  const duneCard = movieboxCards.filter({ hasText: 'Dune: Part Two' })
  await duneCard.first().waitFor({ state: 'visible', timeout: 5000 })
  if (await duneCard.count() !== 1) throw new Error('MovieBox search should return one Dune: Part Two result')
  const duneMeta = await duneCard.first().locator('.movie-card-sub').textContent()
  if (!duneMeta?.includes('2h 46m')) {
    throw new Error('Dune: Part Two duration should render as 2h 46m; got: ' + duneMeta)
  }
  await page.route('https://vidlink.pro/**', (route) => route.fulfill({
    status: 200,
    contentType: 'text/html',
    body: '<!doctype html><html><body><main id="vyora-embed-smoke">Embedded player loaded</main></body></html>',
  }))
  await duneCard.first().click()
  const embedFrame = page.locator('iframe.provider-owned-frame')
  await embedFrame.waitFor({ state: 'visible', timeout: 10000 })
  await page.frameLocator('iframe.provider-owned-frame').locator('#vyora-embed-smoke')
    .waitFor({ state: 'visible', timeout: 5000 })
  await page.locator('.provider-handoff').waitFor({ state: 'visible', timeout: 5000 })
  if (await page.locator('.provider-handoff video').count()) throw new Error('VYORA must not mount its own video element')
  await page.locator('.provider-handoff-toolbar .btn-ghost').click()
  await page.locator('.player-overlay').waitFor({ state: 'hidden', timeout: 5000 })
  await movieSearch.fill('')

  await page.locator('.topnav .topnav-btn').nth(2).click()
  const seriesCards = page.locator('.series-card')
  await seriesCards.first().waitFor({ state: 'visible', timeout: 10000 })
  const initialSeriesCount = await seriesCards.count()
  if (initialSeriesCount < 23 || initialSeriesCount > 2000) {
    throw new Error('Series hub should render the merged series catalogues (23–2000 cards), found ' + initialSeriesCount)
  }
  const seriesSearch = page.locator('.moviebox-search-input').first()
  await seriesSearch.fill('House of the Dragon')
  if (await seriesCards.count() !== 1) {
    throw new Error('Series search should return exactly House of the Dragon')
  }
  await seriesSearch.fill('')

  await page.locator('.topnav .topnav-btn').nth(3).click()
  const songCards = page.locator('.channel-card')
  await songCards.first().waitFor({ state: 'visible', timeout: 10000 })
  if (await songCards.count() !== 240) {
    throw new Error('Songs hub should initially render 240 channels, found ' + await songCards.count())
  }
  await page.locator('.load-more').click()
  if (await songCards.count() !== 480) {
    throw new Error('Songs Load More should render 480 channels, found ' + await songCards.count())
  }
  const songsSearch = page.locator('.moviebox-search-input').first()
  await songsSearch.fill('24/7 Lo-Fi Chill Beats Radio')
  if (await songCards.count() !== 1) {
    throw new Error('Songs search should return exactly the Lo-Fi Chill Beats channel')
  }
  await songsSearch.fill('')
  await page.locator('.topnav .topnav-btn').nth(0).click()

  // Phone-first navigation: portrait viewport, persistent bottom navigation,
  // touch-sized controls, and a working Movies route without horizontal page overflow.
  await page.setViewportSize({ width: 390, height: 844 })
  const phoneNavWrapper = page.locator('.mobile-bottom-nav')
  const phoneNav = phoneNavWrapper.locator('.topnav')
  await phoneNav.getByRole('button', { name: 'Home', exact: true }).click()
  const phoneNavStyle = await phoneNavWrapper.evaluate((wrapper) => {
    const nav = wrapper.querySelector('.topnav')
    const buttons = Array.from(nav.querySelectorAll('.topnav-btn'))
    const rect = wrapper.getBoundingClientRect()
    const navStyle = getComputedStyle(nav)
    return {
      wrapperPosition: getComputedStyle(wrapper).position,
      bottomGap: Math.abs(window.innerHeight - rect.bottom),
      width: rect.width,
      overflowX: navStyle.overflowX,
      buttonCount: buttons.length,
      buttonsWidth: buttons.reduce((sum, button) => sum + button.getBoundingClientRect().width, 0),
      smallestButtonHeight: Math.min(...buttons.map(button => button.getBoundingClientRect().height)),
    }
  })
  if (phoneNavStyle.wrapperPosition !== 'fixed' || phoneNavStyle.bottomGap > 2 ||
      phoneNavStyle.width < 380 || phoneNavStyle.buttonCount < 8 ||
      !['auto', 'scroll'].includes(phoneNavStyle.overflowX) ||
      phoneNavStyle.buttonsWidth <= phoneNavStyle.width ||
      phoneNavStyle.smallestButtonHeight < 44) {
    throw new Error('Portrait phone bottom navigation is not fixed/touch-scrollable: ' + JSON.stringify(phoneNavStyle))
  }
  const phoneOverflow = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }))
  if (phoneOverflow.content > phoneOverflow.viewport + 2) {
    throw new Error('Phone home screen overflows horizontally: ' + JSON.stringify(phoneOverflow))
  }
  await page.getByRole('button', { name: 'Movies', exact: true }).click()
  await page.locator('.movie-card').first().waitFor({ state: 'visible', timeout: 10000 })
  const phoneMovieLayout = await page.locator('.movie-card').first().evaluate((element) => {
    const rect = element.getBoundingClientRect()
    return { left: rect.left, right: rect.right, width: rect.width, viewport: window.innerWidth }
  })
  if (phoneMovieLayout.width <= 0 || phoneMovieLayout.left < -2 ||
      phoneMovieLayout.right > phoneMovieLayout.viewport + 2) {
    throw new Error('Movie card does not fit portrait phone viewport: ' + JSON.stringify(phoneMovieLayout))
  }
  await movieSearch.fill('Dune: Part Two')
  await duneCard.first().waitFor({ state: 'visible', timeout: 5000 })
  await duneCard.first().click()
  await page.locator('.player-overlay').waitFor({ state: 'visible', timeout: 10000 })
  const phonePlayerLayout = await page.locator('.player-overlay').evaluate((element) => {
    const rect = element.getBoundingClientRect()
    return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom,
      width: rect.width, height: rect.height, viewportWidth: innerWidth, viewportHeight: innerHeight }
  })
  if (phonePlayerLayout.left < -2 || phonePlayerLayout.top < -2 ||
      phonePlayerLayout.right > phonePlayerLayout.viewportWidth + 2 ||
      phonePlayerLayout.bottom > phonePlayerLayout.viewportHeight + 2) {
    throw new Error('Phone player overlay exceeds the viewport: ' + JSON.stringify(phonePlayerLayout))
  }
  if (await page.locator('.provider-handoff video').count()) throw new Error('Phone provider handoff must not mount a VYORA video element')
  await page.locator('.provider-handoff-toolbar .btn-ghost').click()
  await page.locator('.player-overlay').waitFor({ state: 'hidden', timeout: 5000 })
  await movieSearch.fill('')
  // Exercise every primary phone route and assert the page never creates
  // horizontal viewport overflow at a narrow Android portrait width.
  const phoneRoutes = [
    { index: 2, label: 'Series' }, { index: 3, label: 'Songs' },
    { index: 4, label: 'Global' }, { index: 5, label: 'Favorites' },
    { index: 6, label: 'Browser' }, { index: 7, label: 'Apps' },
    { index: 8, label: 'AllSiteHub' }, { index: 9, label: 'Downloads' },
    { index: 0, label: 'Home' },
  ]
  for (const route of phoneRoutes) {
    const { label, index } = route
    const routeButton = phoneNav.locator('.topnav-btn').nth(index)
    await routeButton.scrollIntoViewIfNeeded()
    await routeButton.click()
    await routeButton.waitFor({ state: 'visible', timeout: 3000 })
    await page.waitForTimeout(120)
    if (!(await routeButton.evaluate((element) => element.classList.contains('active')))) {
      throw new Error(label + ' phone navigation did not activate the expected route')
    }
    const routeLayout = await page.evaluate(() => {
      const rect = (selector) => {
        const element = document.querySelector(selector)
        if (!element) return null
        const r = element.getBoundingClientRect()
        return { left:r.left, top:r.top, right:r.right, bottom:r.bottom, width:r.width, height:r.height }
      }
      return { viewportWidth:document.documentElement.clientWidth, viewportHeight:innerHeight,
        documentWidth:document.documentElement.scrollWidth, bodyWidth:document.body.scrollWidth,
        app:rect('.app'), topbar:rect('.topbar'), main:rect('.main'),
        bottomNav:rect('.mobile-bottom-nav'), mainClientHeight:document.querySelector('.main')?.clientHeight || 0 }
    })
    const badRect = (r,w,h) => !r || r.left < -2 || r.top < -2 || r.right > w+2 ||
      r.bottom > h+2 || r.width <= 0 || r.height <= 0
    if (routeLayout.documentWidth > routeLayout.viewportWidth+2 ||
        routeLayout.bodyWidth > routeLayout.viewportWidth+2 ||
        badRect(routeLayout.app,routeLayout.viewportWidth,routeLayout.viewportHeight) ||
        badRect(routeLayout.topbar,routeLayout.viewportWidth,routeLayout.viewportHeight) ||
        badRect(routeLayout.main,routeLayout.viewportWidth,routeLayout.viewportHeight) ||
        badRect(routeLayout.bottomNav,routeLayout.viewportWidth,routeLayout.viewportHeight) ||
        routeLayout.mainClientHeight < 100) {
      throw new Error(label + ' phone route escapes visible screen: ' + JSON.stringify(routeLayout))
    }
  }
  // Stress-test compact, tall and landscape Android-like viewports on every primary route.
  for (const viewport of [
    { width:320, height:640 }, { width:360, height:740 },
    { width:393, height:852 }, { width:412, height:915 },
    { width:720, height:1280 }, { width:800, height:360 },
  ]) {
    await page.setViewportSize(viewport)
    await page.waitForTimeout(80)
    const screen = await page.evaluate(() => {
      const selectors = ['.app','.topbar','.main','.mobile-bottom-nav']
      const boxes = Object.fromEntries(selectors.map(selector => {
        const el = document.querySelector(selector)
        if (!el) return [selector,null]
        const r = el.getBoundingClientRect()
        return [selector,{left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height}]
      }))
      return {width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth,
        bodyWidth:document.body.scrollWidth,boxes}
    })
    const outside = Object.entries(screen.boxes).filter(([selector,r]) => !r ||
      r.left < -2 || r.top < -2 || r.right > screen.width+2 || r.bottom > screen.height+2 ||
      r.width <= 0 || r.height <= 0)
    if (screen.scrollWidth > screen.width+2 || screen.bodyWidth > screen.width+2 || outside.length) {
      throw new Error('Phone viewport containment failed at '+viewport.width+'x'+viewport.height+
        ': '+JSON.stringify({screen,outside}))
    }
  }
  await page.setViewportSize({width:390,height:844})

  // Settings and search overlays must remain usable inside the phone viewport.
  await page.getByRole('button', { name: 'System Settings' }).click()
  await page.locator('.settings-overlay').waitFor({ state: 'visible', timeout: 5000 })
  const settingsLayout = await page.locator('.settings-overlay').evaluate((el) => {
    const r = el.getBoundingClientRect()
    return { width: r.width, right: r.right, viewport: innerWidth, height: r.height, viewportHeight: innerHeight }
  })
  if (settingsLayout.width > settingsLayout.viewport + 2 || settingsLayout.right > settingsLayout.viewport + 2) {
    throw new Error('Phone settings overlay exceeds viewport: ' + JSON.stringify(settingsLayout))
  }
  await page.locator('.cinema-settings-close').click()
  await page.locator('.settings-overlay').waitFor({ state: 'hidden', timeout: 5000 })

  await fs.mkdir('artifacts/browser-smoke', { recursive: true })
  await page.screenshot({ path: 'artifacts/browser-smoke/android-phone-portrait.png', fullPage: true })
  await page.setViewportSize({ width: 1440, height: 900 })

  // Verify the built-in AllSiteHub catalogue, category filters, and search.
  const hubNav = page.getByRole('button', { name: 'AllSiteHub', exact: true })
  await hubNav.waitFor({ state: 'visible', timeout: 10000 })
  await hubNav.click()
  const hub = page.locator('.allsitehub-section')
  await hub.waitFor({ state: 'visible', timeout: 10000 })

  // The same synthetic key path used by the Android TV bridge must move focus
  // spatially between category chips, not merely scroll the page.
  const allCategoryTab = hub.getByRole('tab').filter({ hasText: 'All (64)' })
  await allCategoryTab.focus()
  await page.keyboard.press('ArrowRight')
  const focusedCategory = await page.evaluate(() => document.activeElement?.textContent || '')
  if (!focusedCategory.includes('Movies & Shows')) {
    throw new Error('Android TV D-pad navigation did not focus the next AllSiteHub category; focused: ' + focusedCategory)
  }

  const expectedCategories = [['Movies & Shows', 21], ['Anime', 22], ['Manga', 7], ['Live TV & Sports', 10], ['Games', 1], ['Cartoons', 1], ['All in One', 2]]
  const totalSites = await hub.locator('.app-card').count()
  if (totalSites !== 64) throw new Error('Expected 64 AllSiteHub sites, found ' + totalSites)
  const configuredUrls = await hub.locator('.app-card').evaluateAll((cards) =>
    cards.map((card) => ({
      url: card.getAttribute('data-site-url') || '',
      domain: card.getAttribute('data-site-domain') || '',
    }))
  )
  const uniqueUrls = new Set(configuredUrls.map((site) => site.url))
  if (uniqueUrls.size !== 64 || configuredUrls.some((site) => {
    try {
      const parsed = new URL(site.url)
      return parsed.protocol !== 'https:' || !site.domain || parsed.hostname !== site.domain &&
        !parsed.hostname.endsWith('.' + site.domain)
    } catch {
      return true
    }
  })) {
    throw new Error('AllSiteHub must contain 64 unique, valid HTTPS site URLs matching their domains')
  }
  for (const [name, count] of expectedCategories) {
    await hub.getByRole('tab').filter({ hasText: name + ' (' + count + ')' }).click()
    const actual = await hub.locator('.app-card').count()
    if (actual !== count) throw new Error('AllSiteHub category ' + name + ': expected ' + count + ', found ' + actual)
  }
  await hub.getByRole('tab').filter({ hasText: 'All (64)' }).click()

  const hubSearch = hub.getByRole('textbox', { name: 'Search AllSiteHub sites' })
  await hubSearch.fill('gojolive')
  const searchMatches = await hub.locator('.app-card').count()
  const gojoCard = hub.getByRole('group', { name: 'GojoLive website card' })
  if (searchMatches !== 1 || !(await gojoCard.isVisible())) {
    throw new Error('AllSiteHub search should return only GojoLive; found ' + searchMatches)
  }
  await hubSearch.fill('')
  await fs.mkdir('artifacts/browser-smoke', { recursive: true })
  await page.screenshot({ path: 'artifacts/browser-smoke/allsitehub.png', fullPage: true })

  // Check the directory at common TV and portrait-phone viewport sizes.
  for (const viewport of [{ width: 1280, height: 720 }, { width: 720, height: 1280 }]) {
    await page.setViewportSize(viewport)
    await hub.waitFor({ state: 'visible' })
    const dimensions = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      content: document.documentElement.scrollWidth,
    }))
    if (dimensions.content > dimensions.viewport + 2) {
      throw new Error('AllSiteHub overflows horizontally at ' + viewport.width + 'x' + viewport.height +
        ' (' + dimensions.content + 'px content / ' + dimensions.viewport + 'px viewport)')
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 })

  // Sorting should reorder the catalogue without changing its size.
  const sortButton = hub.getByRole('button', { name: /A–Z/ })
  const firstAZ = await hub.locator('.app-card-title').first().textContent()
  await sortButton.click()
  await hub.getByRole('button', { name: /Z–A/ }).waitFor({ state: 'visible', timeout: 3000 })
  const firstZA = await hub.locator('.app-card-title').first().textContent()
  if (!firstAZ || !firstZA || firstAZ === firstZA) {
    throw new Error('AllSiteHub A–Z / Z–A sort did not reorder the catalogue')
  }

  // Verify the Open action routes a selected site into VYORA Browser.
  // Fulfil a controlled external page: verify the browser iframe really
  // renders site HTML without making this CI test depend on provider uptime.
  await page.route('https://gojolive.site/**', (route) => route.fulfill({
    status: 200,
    contentType: 'text/html',
    body: '<!doctype html><html><head><title>GojoLive smoke</title></head><body><main id="vyora-site-smoke">External page rendered</main></body></html>',
  }))
  await hub.locator('.app-card').filter({ hasText: 'GojoLive' }).getByRole('button', { name: 'Open' }).click()
  const browserRegion = page.getByRole('region', { name: 'Chromium Web Browser' })
  await browserRegion.waitFor({ state: 'visible', timeout: 10000 })
  const openedUrl = await page.locator('.chromium-omnibox-input').inputValue()
  if (openedUrl !== 'https://gojolive.site/') {
    throw new Error('AllSiteHub Open should load GojoLive in VYORA Browser; got ' + openedUrl)
  }
  await page.frameLocator('iframe.chromium-iframe').locator('#vyora-site-smoke')
    .waitFor({ state: 'visible', timeout: 5000 })

  // A top-level window must not be able to spoof the iframe's privileged bridge.
  await page.evaluate(() => window.postMessage({
    type: 'VYORA_NAVIGATE',
    url: 'https://attacker.invalid/forged-navigation',
  }, '*'))
  await page.waitForTimeout(100)
  const urlAfterForgedMessage = await page.locator('.chromium-omnibox-input').inputValue()
  if (urlAfterForgedMessage !== openedUrl) {
    throw new Error('A non-iframe message changed the browser address')
  }
  const directFrameSandbox = await page.locator('iframe.chromium-iframe').getAttribute('sandbox')
  if (!directFrameSandbox?.includes('allow-same-origin')) {
    throw new Error('Direct external pages lost their normal same-origin sandbox capability')
  }

  if (!(await browserRegion.isVisible().catch(() => false))) {
    const openBrowser = page.getByRole('button', { name: /open browser|browser/i }).first()
    if (!(await openBrowser.count())) {
      throw new Error('Could not find the Open Browser control on the VYORA home screen')
    }
    await openBrowser.click()
  }

  await browserRegion.waitFor({ state: 'visible', timeout: 15000 })
  await page.locator('button[title*="Responsive View"], button[title*="Desktop 1080p View"]').first().waitFor({ state: 'visible', timeout: 10000 })

  // Verify autocomplete uses the active search provider, not Google's list
  // under every engine. The API is stubbed so CI never depends on third parties.
  const engineTrigger = page.locator('.chromium-engine-trigger')
  const omnibox = page.locator('.chromium-omnibox-input')
  for (const engine of ['bing', 'duckduckgo']) {
    await engineTrigger.click()
    await page.locator('.chromium-engine-menu button.chromium-engine-option').filter({ hasText: engine === 'bing' ? 'Bing' : 'DuckDuckGo' }).first().evaluate((element) => element.click())
    await page.locator('.chromium-engine-menu').waitFor({ state: 'hidden', timeout: 3000 })
    const selectedEngine = await page.locator('.chromium-engine-trigger-name').textContent()
    if (!selectedEngine?.toLowerCase().includes(engine === 'bing' ? 'bing' : 'duckduckgo')) {
      throw new Error(`Expected ${engine} to be selected, got: ${selectedEngine}`)
    }
    await omnibox.fill('vyora browser')
    await page.waitForTimeout(350)
    const observedEngines = await page.evaluate(() => window.__vyoraSuggestionEngines || [])
    if (!observedEngines.includes(engine)) {
      throw new Error(`${engine} autocomplete request did not include the selected provider`)
    }
    await page.locator('.chromium-suggestions').getByText(`${engine} suggestion result`).waitFor({ state: 'visible', timeout: 5000 })
  }

  // Bookmark JSON backup and restore must work without a backend.
  const exportPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  const exported = await exportPromise
  if (exported.suggestedFilename() !== 'vyora-bookmarks.json') {
    throw new Error('Bookmark export did not create the expected JSON file')
  }
  await page.locator('input[aria-label="Import bookmarks file"]').setInputFiles({
    name: 'vyora-smoke-bookmarks.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({
      version: 1,
      bookmarks: [{ title: 'Smoke Bookmark', url: 'https://example.com/', color: '#123456' }],
    })),
  })
  await page.locator('.chromium-bookmarks-bar').getByText('Smoke Bookmark').waitFor({ state: 'visible', timeout: 5000 })

  // Closing the only tab must create and activate a fresh New Tab instead
  // of leaving the browser with an activeTabId that no longer exists.
  await page.getByRole('button', { name: 'Close Tab' }).click()
  await page.locator('.chromium-tab-title').getByText('New Tab').waitFor({ state: 'visible', timeout: 5000 })
  await page.keyboard.press('Control+Shift+T')
  await page.waitForFunction(() => document.querySelectorAll('.chromium-tab').length === 2, null, { timeout: 5000 })

  await fs.mkdir('artifacts/browser-smoke', { recursive: true })
  await page.screenshot({ path: 'artifacts/browser-smoke/browser-before.png', fullPage: true })

  const modeButton = page.locator('button[title*="Responsive View"], button[title*="Desktop 1080p View"]').first()
  await modeButton.click()
  await page.locator('button[title*="Desktop 1080p View: ON"]').waitFor({ state: 'visible', timeout: 5000 })

  const nativeModes = await page.evaluate(() => window.__vyoraModes || [])
  if (!nativeModes.includes('desktop')) {
    throw new Error('Desktop mode did not reach the native WebView bridge')
  }

  await page.screenshot({ path: 'artifacts/browser-smoke/browser-desktop-mode.png', fullPage: true })



  if (pageErrors.length) throw new Error('Browser page errors: ' + pageErrors.join(' | '))
  console.log('VYORA browser smoke test passed; native mode calls:', nativeModes.join(', '))
} catch (error) {
  await fs.mkdir('artifacts/browser-smoke', { recursive: true })
  await page.screenshot({ path: 'artifacts/browser-smoke/browser-failure.png', fullPage: true }).catch(() => {})
  throw error
} finally {
  await browser.close()
}
