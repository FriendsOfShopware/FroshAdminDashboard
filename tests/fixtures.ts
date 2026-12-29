import { test as base, expect } from '@shopware-ag/acceptance-test-suite';
import { CDPServer } from '@lightpanda/browser';
import { chromium, type Browser } from 'playwright-core';

/**
 * Playwright Test fixtures that drive Lightpanda over CDP instead of launching
 * Chromium. The Shopware acceptance suite builds AdminPage from the worker
 * `browser` fixture, so overriding that fixture is enough for every spec.
 *
 * Lightpanda's CDP endpoint is not Playwright's own protocol, so the runner
 * cannot use `connectOptions`. Each worker starts a local `lightpanda serve`
 * and attaches with `chromium.connectOverCDP`.
 */
type LightpandaWorkerFixtures = {
    lightpandaServer: CDPServer;
    browser: Browser;
};

export const test = base.extend<{}, LightpandaWorkerFixtures>({
    lightpandaServer: [
        async ({}, use) => {
            const server = await CDPServer.launch({
                host: '127.0.0.1',
                // Shopware admin visibility checks need stylesheet rules.
                loadResources: ['stylesheet'],
                // Default 1 MiB CDP frames drop the session on large admin bundles.
                args: ['--cdp-max-message-size', '33554432'],
            });

            await use(server);
            await server.close();
        },
        { scope: 'worker' },
    ],

    browser: [
        async ({ lightpandaServer }, use) => {
            const browser = await chromium.connectOverCDP(lightpandaServer.wsEndpoint);
            await use(browser);
            await browser.close();
        },
        { scope: 'worker' },
    ],
});

export { expect };
