'use strict';

// Run with: node --test tests/counter.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const API = 'https://api.example.test';
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status });
const checkoutOk = async () => reply({ url: 'https://pay.example.test/secret-session' });

function element(extra = {}) {
  const listeners = {};
  return {
    listeners,
    dataset: {},
    textContent: '',
    classList: { add() {}, remove() {} },
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    contains: () => true,
    emit(type, event = {}) { return Promise.all((listeners[type] || []).map((fn) => fn({ preventDefault() {}, ...event }))); },
    ...extra,
  };
}

function load({ pathname = '/', search = '', beacon = 'ok', storage = new Map(), api = checkoutOk, ids = {} } = {}) {
  const log = []; // beacons and redirects, in order
  const documentListeners = {};
  const navigator = {};
  const record = (url, body) => { assert.equal(url, 'https://f.gic.mx/e'); log.push(JSON.parse(body)); };
  if (beacon === 'ok') navigator.sendBeacon = (url, blob) => { record(url, blob.parts.join('')); return true; };
  if (beacon === 'throws') navigator.sendBeacon = () => { throw new Error('blocked'); };
  const window = {
    navigator,
    console: { warn() {}, error() {} },
    Blob: class { constructor(parts) { this.parts = parts; } },
    GOODS_API_BASE: API,
    setTimeout,
    clearTimeout,
    location: { pathname, search, set href(value) { log.push({ redirect: value }); } },
    localStorage: { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
    fetch: async (url, options) => {
      if (url !== 'https://f.gic.mx/e') return api(url, options);
      record(url, options.body);
      throw new Error('offline');
    },
  };
  const document = {
    getElementById: (id) => ids[id] || null,
    addEventListener(type, fn) { (documentListeners[type] ||= []).push(fn); },
  };
  vm.runInNewContext(source, { window, document, URLSearchParams, FormData: class { get() { return 'private text ana@example.org'; } } });
  documentListeners.DOMContentLoaded.forEach((fn) => fn());
  return {
    log,
    storage,
    events: () => log.filter((entry) => entry.event).map((entry) => entry.event),
    click(button) {
      (documentListeners.click || []).forEach((fn) => fn({ target: button }));
    },
  };
}

function buyButton(cardHref) {
  const link = { getAttribute: () => cardHref };
  const button = {
    disabled: false,
    dataset: { buyProduct: 'product-id-123' },
    closest(selector) {
      if (selector === '[data-buy-product]') return button;
      if (selector === 'article' && cardHref) return { querySelector: () => link };
      return null;
    },
  };
  return button;
}

async function buy(options) {
  const scope = element();
  const error = element();
  const pageUnderTest = load({
    pathname: '/en/p/inventarios-llantera/',
    ...options,
    ids: { 'product-page': scope, 'product-page-error': error },
  });
  const button = buyButton();
  pageUnderTest.click(button);
  await scope.emit('click', { target: button });
  return { ...pageUnderTest, button, error };
}

test('a purchase counts view, click and opened checkout before redirecting', async () => {
  const { log, events } = await buy();
  assert.deepEqual(events(), ['product_view:llantera', 'buy_click:llantera', 'checkout_opened']);
  assert.deepEqual(log.at(-1), { redirect: 'https://pay.example.test/secret-session' });
  for (const entry of log.slice(0, -1)) {
    assert.deepEqual(Object.keys(entry), ['site', 'event']);
    assert.equal(entry.site, 'excel');
  }
});

test('every published product page has a short key, and unlisted pages send the bare name', () => {
  for (const slug of fs.readdirSync(path.join(root, 'p'))) {
    const [event] = load({ pathname: `/p/${slug}/` }).events();
    assert.match(event, /^product_view:[a-z]+$/, slug);
  }
  assert.deepEqual(load({ pathname: '/p/something-new/' }).events(), ['product_view']);
  assert.deepEqual(load({ pathname: '/' }).events(), []);
});

test('catalog and product.html buy buttons take the key from the card or the query', () => {
  const catalog = load();
  catalog.click(buyButton('p/gimnasio-escuela-danza/'));
  assert.deepEqual(catalog.events(), ['buy_click:gimnasio']);
  const detail = load({ pathname: '/product.html', search: '?slug=rotacion-de-personal' });
  detail.click(buyButton());
  assert.deepEqual(detail.events(), ['buy_click:rotacion']);
});

test('a failed checkout counts checkout_error and still shows the error', async () => {
  for (const api of [
    async () => reply({ error: 'card system down' }, 500),
    async () => reply({}),
    async () => { throw new Error('network'); },
  ]) {
    const { events, button, error, log } = await buy({ api });
    assert.equal(events().at(-1), 'checkout_error');
    assert.ok(error.textContent);
    assert.equal(button.disabled, false);
    assert.ok(log.every((entry) => !entry.redirect));
  }
});

test('a missing or throwing sendBeacon never stops a purchase', async () => {
  for (const beacon of ['missing', 'throws']) {
    const { log, events } = await buy({ beacon });
    assert.deepEqual(log.at(-1), { redirect: 'https://pay.example.test/secret-session' }, beacon);
    assert.deepEqual(events(), ['product_view:llantera', 'buy_click:llantera', 'checkout_opened'], beacon);
  }
});

test('purchase_return counts once per session and never sends the session id', async () => {
  const storage = new Map();
  const visit = async (session) => {
    const download = element();
    const ids = { 'success-state': element(), 'support-session': element(), 'download-link': download };
    const page = load({ pathname: '/success.html', search: `?session_id=${session}`, storage, ids, api: async () => reply({ token: 'private-token' }) });
    await new Promise(setImmediate);
    await download.emit('click');
    assert.ok(!JSON.stringify(page.log.filter((entry) => entry.event)).match(/cs_|private/));
    assert.equal(download.href, `${API}/api/goods/download/private-token`);
    return page.events();
  };
  assert.deepEqual(await visit('cs_one'), ['purchase_return', 'download_click']);
  assert.deepEqual(await visit('cs_one'), ['download_click']);
  assert.deepEqual(await visit('cs_two'), ['purchase_return', 'download_click']);
});

test('request_sent counts only accepted requests and carries no form text', async () => {
  for (const [status, expected] of [[200, ['request_sent']], [500, []]]) {
    const button = element();
    const form = element({ querySelector: () => button, reset() {} });
    const message = element();
    const page = load({ api: async () => reply({ token: 't' }, status), ids: { 'product-request-form': form, 'request-message': message } });
    await form.emit('submit');
    assert.deepEqual(page.events(), expected);
    assert.ok(!JSON.stringify(page.log).includes('example.org'));
    assert.ok(message.textContent);
  }
});

test('QA visits are not counted', async () => {
  for (const options of [{ search: '?qa=1' }, { search: '?src=qa' }, { storage: new Map([['gic-analytics-qa', '1']]) }]) {
    const { events } = await buy(options);
    assert.deepEqual(events(), []);
  }
});

test('the reconciliation pages load the counter for their own request form', () => {
  for (const file of ['conciliacion-bancaria/index.html', 'en/conciliacion-bancaria/index.html']) {
    const html = fs.readFileSync(path.join(root, file), 'utf8');
    assert.ok(html.indexOf('src="/app.js"') > 0 && html.indexOf('src="/app.js"') < html.indexOf("count('request_sent')"), file);
  }
});
