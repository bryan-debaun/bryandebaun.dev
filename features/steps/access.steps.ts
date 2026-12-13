import { expect } from '@playwright/test';
import { createBdd } from 'playwright-bdd';
import { missingEnvKeys } from '../../tests/integration/fixtures/env';
import { open, send, test } from './fixtures';

const { BeforeAll, When, Then } = createBdd(test);

// Same gate as the specs: without the integration secrets (a fork, a fresh
// clone) the features skip rather than fail.
BeforeAll(async () => {
    const missing = missingEnvKeys();
    test.skip(missing.length > 0, `Missing integration env: ${missing.join(', ')}`);
});

// One step per caller rather than a {caller} parameter: playwright-bdd decides
// which fixtures a step needs from the names it destructures, so a step that
// picked its context at runtime would log in all three every time.

When(
    'an anonymous caller sends {word} {word}',
    async ({ anonRequest, exchange }, method: string, path: string) => {
        exchange.response = await send(anonRequest, method, path);
    },
);

When(
    'an anonymous caller sends {word} {word} with the header {word} set to {string}',
    async ({ anonRequest, exchange }, method: string, path: string, name: string, value: string) => {
        exchange.response = await send(anonRequest, method, path, { [name]: value });
    },
);

When(
    'a signed-in non-admin sends {word} {word}',
    async ({ userRequest, exchange }, method: string, path: string) => {
        exchange.response = await send(userRequest, method, path);
    },
);

When('an admin sends {word} {word}', async ({ adminRequest, exchange }, method: string, path: string) => {
    exchange.response = await send(adminRequest, method, path);
});

When('an anonymous caller opens {word}', async ({ anonRequest, exchange }, path: string) => {
    exchange.response = await open(anonRequest, path);
});

When('a signed-in non-admin opens {word}', async ({ userRequest, exchange }, path: string) => {
    exchange.response = await open(userRequest, path);
});

When('an admin opens {word}', async ({ adminRequest, exchange }, path: string) => {
    exchange.response = await open(adminRequest, path);
});

Then('the response status is {int}', async ({ exchange }, status: number) => {
    expect(exchange.response, 'a request was sent').toBeDefined();
    expect(exchange.response?.status()).toBe(status);
});

Then('the guard lets the request through', async ({ exchange }) => {
    expect(exchange.response, 'a request was sent').toBeDefined();
    expect([401, 403], 'requireAdmin refused an admin').not.toContain(exchange.response?.status());
});

Then('they are redirected to {word}', async ({ exchange }, target: string) => {
    const response = exchange.response;
    expect(response, 'a request was sent').toBeDefined();
    expect([302, 303, 307, 308], 'a redirect status').toContain(response?.status());
    const location = response?.headers().location ?? '';
    expect(new URL(location, response?.url()).pathname).toBe(target);
});

Then(
    'they are redirected to {word} to come back to {word}',
    async ({ exchange }, target: string, origin: string) => {
        const response = exchange.response;
        expect(response, 'a request was sent').toBeDefined();
        expect([302, 303, 307, 308], 'a redirect status').toContain(response?.status());
        const location = new URL(response?.headers().location ?? '', response?.url());
        expect(location.pathname).toBe(target);
        expect(location.searchParams.get('next')).toBe(origin);
    },
);

Then('the caller is reported as an admin', async ({ exchange }) => {
    const body = await exchange.response?.json();
    expect(body?.user?.isAdmin).toBe(true);
});

Then('the caller is not reported as an admin', async ({ exchange }) => {
    const body = await exchange.response?.json();
    expect(body?.user?.isAdmin).toBe(false);
});
