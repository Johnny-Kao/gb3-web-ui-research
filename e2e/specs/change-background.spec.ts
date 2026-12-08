import {Locator} from '@playwright/test';
import {test, expect, describeA11y} from '../fixtures';

test.describe('Map operation', () => {
  test('changes base map when selecting', async ({page, openUrlWithCoordinates, useHar, captureConsole}) => {
    async function assertBackgroundImage(locator: Locator, url: string) {
      const backgroundImage = await locator.evaluate((el) => {
        return globalThis.getComputedStyle(el).getPropertyValue('background-image');
      });

      expect(backgroundImage).toBe(url);
    }

    await useHar();
    captureConsole();

    const capabilities: string[] = [];
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (url.hostname === 'maps.zh.ch' && /\/wms\/ARE.*Background/i.test(url.pathname) &&
          [...url.searchParams.entries()].some(([key, value]) => key.toLowerCase() === 'request' && value.toLowerCase() === 'getcapabilities')) {
        capabilities.push(url.pathname.split('/').pop()!);
      }
    });
    const started = performance.now();
    await openUrlWithCoordinates('2685889', '1250981');
    await page.waitForLoadState('networkidle');
    const startup = await page.evaluate(() => {
      const entries = (performance.getEntriesByType('resource') as PerformanceResourceTiming[])
        .filter(entry => new URL(entry.name).origin === location.origin);
      const code = entries.filter(entry => /\.(?:m?js|css)$/.test(new URL(entry.name).pathname));
      return {
        codeRequests: code.length,
        decodedBytes: code.reduce((sum, entry) => sum + entry.decodedBodySize, 0),
        encodedBytes: code.reduce((sum, entry) => sum + entry.encodedBodySize, 0),
        transferBytes: code.reduce((sum, entry) => sum + entry.transferSize, 0),
        compressedResponses: code.filter(entry => entry.encodedBodySize > 0 && entry.encodedBodySize < entry.decodedBodySize).length,
        totalLocalTransfer: entries.reduce((sum, entry) => sum + entry.transferSize, 0),
        largestCode: code.map(entry => ({
          path: new URL(entry.name).pathname,
          decoded: entry.decodedBodySize,
          encoded: entry.encodedBodySize,
        })).sort((a, b) => b.decoded - a.decoded).slice(0, 15),
      };
    });
    console.log('GB3_NGINX_STARTUP ' + JSON.stringify(startup));
    const initialCapabilities = capabilities.length;
    console.log('GB3_BASEMAP_METRIC ' + JSON.stringify({phase: 'initial', count: initialCapabilities, elapsedMs: performance.now() - started, services: capabilities}));
    const expectedInitial = Number(process.env['GB3_EXPECT_INITIAL_CAPABILITIES'] ?? '1');
    expect(initialCapabilities).toBe(expectedInitial);

    const baseMapSelector = page.locator('basemap-selector button');
    await expect(baseMapSelector).toBeVisible();
    await assertBackgroundImage(baseMapSelector, 'url("http://localhost:4200/assets/images/basemaps/arelkbackgroundzh.webp")');

    await baseMapSelector.click();

    const historicMap = page.locator('button', {hasText: 'Historische Karte J. Wild (~1850)'});
    await expect(historicMap).toBeVisible();

    await historicMap.click();

    await assertBackgroundImage(baseMapSelector, 'url("http://localhost:4200/assets/images/basemaps/arewildbackgroundzh.webp")');
    await page.waitForLoadState('networkidle');
    expect(capabilities.filter((id) => id === 'AREWildBackgroundZH')).toHaveLength(1);
    expect(capabilities.length).toBe(expectedInitial === 1 ? 2 : expectedInitial);

    await baseMapSelector.click();
    const originalMap = page.locator('basemap-selection-list button').filter({
      has: page.locator('img[src*="arelkbackgroundzh.webp"]'),
    });
    await originalMap.click();
    await assertBackgroundImage(baseMapSelector, 'url("http://localhost:4200/assets/images/basemaps/arelkbackgroundzh.webp")');
    await page.waitForLoadState('networkidle');
    expect(capabilities.filter((id) => id === 'ARElkBackgroundZH')).toHaveLength(1);
    expect(capabilities.length).toBe(expectedInitial === 1 ? 2 : expectedInitial);
    console.log('GB3_BASEMAP_METRIC ' + JSON.stringify({phase: 'revisit', count: capabilities.length, services: capabilities}));
  });

  describeA11y(() => {
    test('has no detectable accessibility violations with the basemap selector expanded', async ({
      page,
      openUrlWithCoordinates,
      useHar,
      captureConsole,
      checkA11y,
    }) => {
      await useHar();
      captureConsole();

      await openUrlWithCoordinates('2685889', '1250981');
      await page.locator('basemap-selector button').click();
      await expect(page.locator('button', {hasText: 'Historische Karte J. Wild (~1850)'})).toBeVisible();

      await checkA11y();
    });
  });
});
