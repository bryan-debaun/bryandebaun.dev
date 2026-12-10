import { afterEach, describe, expect, it, vi } from 'vitest';

// No mocks: createApi() builds the real published client, and these tests read the
// configuration back off its Axios instance. The wire rules themselves (base-URL
// normalisation, which credential goes in which header) are owned and tested by
// @bryandebaun/mcp-client; what this file pins is that the site feeds them the
// right values from its environment.

const ENV_KEYS = [
    'MCP_API_KEY',
    'MCP_BASE_URL',
    'MCP_USER_AGENT',
    'DEBUG_MCP',
] as const;

async function build(userToken?: string) {
    vi.resetModules();
    const { createApi } = await import('@/lib/mcp');
    const api = createApi(userToken);
    const { baseURL, headers } = api.instance.defaults;
    return {
        api,
        baseURL,
        headers: headers as unknown as Record<string, unknown>,
    };
}

describe('createApi', () => {
    afterEach(() => {
        for (const key of ENV_KEYS) delete process.env[key];
    });

    it('defaults to the production server', async () => {
        const { baseURL } = await build();
        expect(baseURL).toBe('https://bad-mcp.onrender.com');
    });

    it('tolerates a trailing /api or slash in MCP_BASE_URL', async () => {
        process.env.MCP_BASE_URL = 'https://bad-mcp.onrender.com/api/';
        const { baseURL } = await build();
        expect(baseURL).toBe('https://bad-mcp.onrender.com');
    });

    it('sends the gateway key as the bearer for server-to-server reads', async () => {
        process.env.MCP_API_KEY = 'super-secret';
        const { headers } = await build();
        expect(headers.Authorization).toBe('Bearer super-secret');
        expect(headers['X-Mcp-Api-Key']).toBeUndefined();
    });

    it('sends no Authorization when there is no key and no user', async () => {
        const { headers } = await build();
        expect(headers.Authorization).toBeUndefined();
    });

    it('puts the user JWT in Authorization and moves the key to X-Mcp-Api-Key (admin writes)', async () => {
        process.env.MCP_API_KEY = 'super-secret';
        const { headers } = await build('user-jwt');
        expect(headers.Authorization).toBe('Bearer user-jwt');
        expect(headers['X-Mcp-Api-Key']).toBe('super-secret');
    });

    it('identifies itself with a User-Agent, overridable by MCP_USER_AGENT', async () => {
        expect((await build()).headers['User-Agent']).toBe('bryandebaun.dev');
        process.env.MCP_USER_AGENT = 'preview-bot';
        expect((await build()).headers['User-Agent']).toBe('preview-bot');
    });

    it('adds the debug correlation header only when asked to', async () => {
        process.env.DEBUG_MCP = '0';
        expect((await build()).headers['X-Debug-MCP']).toBeUndefined();
        process.env.DEBUG_MCP = '1';
        expect((await build()).headers['X-Debug-MCP']).toBe('1');
    });
});
