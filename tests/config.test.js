import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { readJson } from './helpers/harness.js';

const requests = readJson('config/requests.json');
const manifest = readJson('manifest.json');
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? walk(`${dir}/${entry.name}`) : [`${dir}/${entry.name}`]));

describe('configuration', () => {
  it('declares both products and every request', () => {
    expect(Object.keys(manifest.modules)).toEqual(['common', 'support_ticket', 'service_ticket']);
    expect(Object.keys(manifest.modules.common.requests)).toEqual(Object.keys(requests));
  });

  it('calls only the account it runs in, and writes only the business hours', () => {
    Object.entries(requests).forEach(([name, { schema }]) => {
      expect([schema.method, schema.protocol]).toEqual([['fdSaveCalendar', 'fsSaveHours'].includes(name) ? 'PUT' : 'GET', 'https']);
      const product = /^fd|Freshdesk$/.test(name) ? 'freshdesk' : 'freshservice';
      expect(schema.host).toBe(name.startsWith('install') ? `<%= context.subdomain %>.${product}.com` : `<%= current_host.endpoint_urls.${product} %>`);
      expect(schema.headers.Authorization).toContain(`${product}_api_key`);
      expect(name.length).toBeLessThanOrEqual(30);
    });
  });

  it('translates every text, with the same blanks to fill', () => {
    const english = readJson('app/locales/en.json');
    const blanks = (text) => (text.match(/\{\w+\}/g) || []).sort();
    ['pt-BR', 'es'].forEach((locale) => {
      const other = readJson(`app/locales/${locale}.json`);
      expect(Object.keys(other)).toEqual(Object.keys(english));
      Object.keys(english).forEach((key) => expect(blanks(other[key]), `${locale} ${key}`).toEqual(blanks(english[key])));
    });
  });

  it('has a text for every key the page and scripts use', () => {
    const english = readJson('app/locales/en.json');
    const used = walk('app').filter((file) => /\.(html|js)$/.test(file)).flatMap((file) => {
      const text = readFileSync(file, 'utf8');
      return Array.from(text.matchAll(/data-i18n="([\w.]+)"|[( ]'((?:pick|stats|hint|day|said|list|kind|note|files|csv|dates|hours|swap|teams|import)\.\w+)'/g), (match) => match[1] || match[2]);
    });
    expect(used.length).toBeGreaterThan(40);
    expect(used.filter((key) => !(key in english))).toEqual([]);
  });

  it('assigns no text to a name that looks like a credential', () => {
    const pattern = /\b\w*(?:key|token|secret|password|auth)\w*['"]?\s*[:=]\s*(['"`])[^'"`]+\1/i;
    const files = ['app/scripts', 'config/assets', 'tests'].flatMap(walk).filter((file) => file.endsWith('.js'));
    const hits = files.flatMap((file) => readFileSync(file, 'utf8').split('\n').filter((line) => pattern.test(line)).map((line) => `${file}: ${line.trim()}`));
    expect(hits).toEqual([]);
  });
});

describe('install page', () => {
  const MASK = '*'.repeat(24);
  afterEach(() => { vi.unstubAllGlobals(); });

  async function page({ urls, typed = '', answer = async () => ({}) }) {
    const set = { freshservice_api_key: {}, freshdesk_api_key: {} };
    const invoke = vi.fn(answer);
    const get = vi.fn(async () => {
      if (!urls) throw new Error('no host');
      return { currentHost: { endpoint_urls: urls } };
    });
    const values = { typed };
    vi.stubGlobal('app', { initialized: async () => ({ data: { get }, request: { invokeTemplate: invoke } }) });
    vi.stubGlobal('utils', { get: () => values.typed, set: (field, options) => { set[field] = Object.assign(set[field] || {}, options); } });
    vi.resetModules();
    const script = (await import('../config/assets/iparams.js')).default;
    await script.onFormLoad();
    return { script, set, invoke, values };
  }
  const urls = { freshservice: 'https://acme.freshservice.com' };

  it('hides the Freshservice key in Freshdesk', async () => {
    expect((await page({ urls: { freshdesk: 'https://acme.freshdesk.com' } })).set.freshservice_api_key.visible).toBe(false);
  });

  it('shows and checks the Freshdesk key in Freshdesk', async () => {
    const { script, set, invoke } = await page({ urls: { freshdesk: 'https://acme.freshdesk.com' }, typed: MASK, answer: async () => { throw { status: 403 }; } });
    expect(set.freshdesk_api_key.visible).toBeUndefined();
    expect(set.freshdesk_api_key.hint).toContain('acme.freshdesk.com refused this API key');
    expect(await script.freshdeskKeyChange()).toContain('profile settings of an admin');
    expect(invoke.mock.calls.every((call) => call[0] === 'installCheckFreshdesk')).toBe(true);
  });

  it('accepts an empty key without asking the account', async () => {
    const { script, invoke } = await page({ urls });
    expect(await script.freshserviceKeyChange()).toBe('');
    expect(invoke).not.toHaveBeenCalled();
  });

  it('checks the key against this account only', async () => {
    const { script, set, invoke, values } = await page({ urls });
    values.typed = MASK;
    expect(await script.freshserviceKeyChange()).toBe('');
    expect(set.freshservice_api_key.hint).toContain('Key accepted');
    expect(invoke.mock.calls[0]).toEqual(['installCheckKey', { context: { subdomain: 'acme', freshservice_api_key: MASK } }]);
  });

  it('refuses a wrong key and takes "accepted" back', async () => {
    const refuse = vi.fn().mockResolvedValueOnce({}).mockRejectedValue({ status: 403 });
    const { script, set } = await page({ urls, typed: MASK, answer: refuse });
    expect(set.freshservice_api_key.hint).toContain('Key accepted');
    expect(await script.freshserviceKeyChange()).toContain('acme.freshservice.com refused this API key');
    expect(set.freshservice_api_key.hint).toBe(script.PRODUCTS.freshservice.hint);
  });

  it('says whether the key could also change the holidays in Freshservice', async () => {
    const open = await page({ urls, typed: MASK });
    expect(open.set.freshservice_api_key.hint).toContain('reaches the page where they are changed');
    const answer = async (template) => {
      if (template === 'installCheckUpdate') throw { status };
      return {};
    };
    let status = 406;
    expect((await page({ urls, typed: MASK, answer })).set.freshservice_api_key.hint).toContain('also reaches');
    status = 401;
    const closed = await page({ urls, typed: MASK, answer });
    expect(await closed.script.freshserviceKeyChange()).toBe('');     // the comparison still works
    expect(closed.set.freshservice_api_key.hint).toContain('(401), so updating will not work');
  });

  it('reports a saved key that stopped working', async () => {
    expect((await page({ urls, typed: MASK, answer: async () => { throw { status: 401 }; } })).set.freshservice_api_key.hint).toContain('refused this API key');
  });

  it('does not block the install when the account cannot answer', async () => {
    const { script, set } = await page({ urls, typed: MASK, answer: async () => { throw { status: 503 }; } });
    expect(await script.freshserviceKeyChange()).toBe('');
    expect(set.freshservice_api_key.hint).toContain('answered 503');
    expect((await page({ urls: null })).set.freshservice_api_key.hint).toContain('no host');
  });

  it('ignores the answer to a key that was replaced', async () => {
    const waiting = [];
    const { script, set, values } = await page({ urls, answer: (template) => (template === 'installCheckUpdate' ? Promise.resolve({}) : new Promise((resolve, reject) => { waiting.push({ resolve, reject }); })) });
    values.typed = MASK;
    const first = script.freshserviceKeyChange();
    const second = script.freshserviceKeyChange();
    await vi.waitFor(() => expect(waiting).toHaveLength(2));
    waiting[1].resolve({});
    expect(await second).toBe('');
    waiting[0].reject({ status: 403 });
    expect(await first).toBe('');
    expect(set.freshservice_api_key.hint).toContain('Key accepted');
  });
});
