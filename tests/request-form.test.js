'use strict';

// Run with: node --test tests/request-form.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'app.js'), 'utf8');

for (const page of ['index.html', 'en/index.html']) {
  test(`${page}: the request form sends`, async () => {
    const html = fs.readFileSync(path.join(root, page), 'utf8');
    const form = html.match(/<form[^>]*id="product-request-form"[\s\S]*?<\/form>/)[0];
    const tags = form.match(/<button[^>]*>/g);
    assert.equal(tags.length, 1);
    const typed = /\btype="submit"/.test(tags[0]);
    const untyped = !/\btype=/.test(tags[0]);
    const button = { disabled: false };
    let submit;
    const element = {
      addEventListener: (_, fn) => { submit = fn; },
      reset() {},
      // Answers like a browser would for the page's real button.
      querySelector: (selector) => selector.split(',').some((part) =>
        (part.trim() === 'button[type="submit"]' && typed) || (part.trim() === 'button:not([type])' && untyped)) ? button : null,
    };
    const message = {};
    const sent = [];
    const listeners = [];
    const document = {
      getElementById: (id) => ({ 'product-request-form': element, 'request-message': message })[id] || null,
      addEventListener: (_, fn) => listeners.push(fn),
    };
    const fetch = async (url, options) => { sent.push([url, options.method]); return new Response('{"token":"T-1"}', { status: 200 }); };
    const window = { GOODS_API_BASE: 'https://api.example.test', location: { pathname: '/', search: '' }, console, setTimeout, clearTimeout, fetch };
    vm.runInNewContext(source, { window, document, fetch, URLSearchParams, FormData: class { get() { return 'text'; } } });
    listeners.forEach((fn) => fn());
    await submit({ preventDefault() {} });
    // One request, then its anonymous count.
    assert.deepEqual(sent, [['https://api.example.test/api/goods/requests', 'POST'], ['https://f.gic.mx/e', 'POST']]);
    assert.match(message.textContent, /T-1/);
    assert.equal(button.disabled, false);
  });
}
