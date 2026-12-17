'use strict';

const fs = require('fs');
const path = require('path');
const { renderProductPage } = require('./lib/product-page-template');

const API_BASE = process.env.GOODS_API_BASE || 'https://api-excel.gic.mx';
const SITE_ORIGIN = 'https://excel.gic.mx';
const root = path.resolve(__dirname, '..');

const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const write = (file, value) => {
  const target = path.join(root, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, value);
};
const esc = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

function argVal(flag, fallback) {
  const index = process.argv.indexOf(flag);
  return index >= 0 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
}

const STRICT = process.argv.includes('--strict') || process.env.SEO_STRICT === '1';
const CATALOG_FILE = argVal('--catalog', '') || process.env.CATALOG_FILE || '';

function replaceLinks(file, items) {
  const source = read(file);
  const start = '<!-- SEO_PRODUCT_LINKS:START -->';
  const end = '<!-- SEO_PRODUCT_LINKS:END -->';
  const a = source.indexOf(start);
  const b = source.indexOf(end);
  if (a < 0 || b < 0 || b < a) throw new Error(`Missing SEO product-link markers in ${file}`);
  const links = items
    .map((item) => `<li><a href="${esc(item.url)}" class="text-sm font-semibold text-primary hover:underline">${esc(item.title)}</a></li>`)
    .join('');
  write(file, `${source.slice(0, a + start.length)}${links}${source.slice(b)}`);
}

function sitemap(groups) {
  const entry = (group) => {
    const lastmod = group.lastmod ? `<lastmod>${esc(group.lastmod)}</lastmod>` : '';
    const es = `  <url><loc>${esc(group.es)}</loc>${lastmod}<xhtml:link rel="alternate" hreflang="es" href="${esc(group.es)}"/>${group.en ? `<xhtml:link rel="alternate" hreflang="en" href="${esc(group.en)}"/>` : ''}<xhtml:link rel="alternate" hreflang="x-default" href="${esc(group.es)}"/></url>`;
    const en = group.en
      ? `\n  <url><loc>${esc(group.en)}</loc>${lastmod}<xhtml:link rel="alternate" hreflang="es" href="${esc(group.es)}"/><xhtml:link rel="alternate" hreflang="en" href="${esc(group.en)}"/><xhtml:link rel="alternate" hreflang="x-default" href="${esc(group.es)}"/></url>`
      : '';
    return `${es}${en}`;
  };
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${groups
    .map(entry)
    .join('\n')}\n</urlset>\n`;
}

function relatedFor(product, products) {
  return products
    .filter((candidate) => candidate.slug !== product.slug)
    .sort((a, b) => Number(b.category === product.category) - Number(a.category === product.category))
    .slice(0, 3);
}

function relatedPayload(product, products, translations, lang) {
  return relatedFor(product, products).map((candidate) => {
    const translation = translations[candidate.slug];
    const useEnglish = lang === 'en' && translation;
    return {
      title: useEnglish ? translation.title : candidate.title,
      category: useEnglish ? translation.category || candidate.category : candidate.category,
      description: (useEnglish ? translation.description : candidate.description) || '',
      url: useEnglish ? `/en/p/${candidate.slug}/` : `/p/${candidate.slug}/`,
    };
  });
}

function truncateAtWord(value, limit) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  if (text.length <= limit) return text;
  return `${text.slice(0, limit + 1).replace(/\s+\S*$/, '')}…`;
}

function summary(value) {
  const paragraphs = String(value || '')
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  const normal = paragraphs.find((paragraph) => {
    const firstLine = paragraph.split(/\n/)[0].trim();
    return !(firstLine.length <= 90 && firstLine === firstLine.toUpperCase() && /[A-ZÁÉÍÓÚÑ]/.test(firstLine));
  });
  return truncateAtWord(normal || paragraphs[0] || '', 220);
}

function wordCount(html) {
  const text = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z#0-9]+;/gi, ' ');
  return text.split(/\s+/).filter(Boolean).length;
}

function verify(files) {
  const issues = [];
  for (const file of files) {
    const html = read(file);
    const json = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    if (!json) throw new Error(`Missing JSON-LD in ${file}`);
    let schema;
    try {
      schema = JSON.parse(json[1]);
    } catch (error) {
      throw new Error(`Invalid JSON-LD in ${file}: ${error.message}`);
    }
    const types = JSON.stringify(schema);
    const title = (html.match(/<title>([^<]+)<\/title>/) || [])[1] || '';
    const description = (html.match(/<meta name="description" content="([^"]+)">/) || [])[1] || '';
    const h1 = (html.match(/<h1\b/gi) || []).length;
    const h2 = (html.match(/<h2\b/gi) || []).length;
    const words = wordCount(html);
    const canonical = /<link rel="canonical" href="https:\/\/excel\.gic\.mx\//.test(html);

    if (!title) issues.push(`${file}: missing <title>`);
    if (title.length > 70) issues.push(`${file}: title is ${title.length} chars (max 70)`);
    if (!description) issues.push(`${file}: missing meta description`);
    if (description.length < 70 || description.length > 165) issues.push(`${file}: meta description is ${description.length} chars (target 70-165)`);
    if (h1 !== 1) issues.push(`${file}: expected exactly one <h1>, found ${h1}`);
    if (h2 < 3) issues.push(`${file}: expected at least 3 <h2>, found ${h2}`);
    if (words < 350) issues.push(`${file}: only ${words} visible words (target 350+)`);
    if (!canonical) issues.push(`${file}: missing canonical URL`);
    if (!types.includes('"@type":"Product"')) issues.push(`${file}: JSON-LD missing Product`);
    if (!types.includes('"@type":"FAQPage"')) issues.push(`${file}: JSON-LD missing FAQPage`);
    if (!types.includes('"@type":"BreadcrumbList"')) issues.push(`${file}: JSON-LD missing BreadcrumbList`);
    console.log(`[seo] ${file}: ${words} words, title ${title.length} chars, h1 ${h1}, h2 ${h2}`);
  }

  if (issues.length) {
    for (const issue of issues) console.warn(`[seo] ${issue}`);
    if (STRICT) throw new Error(`SEO quality gate failed with ${issues.length} issue(s)`);
  }
}

function llms(products, translations) {
  const lines = [
    '# GIC Excel',
    '',
    '> Excel apps for Mexican businesses: expenses, inventory, HR, operations, and bank reconciliation. Each app is a macro-enabled .xlsm file with a manual and a demo.',
    '',
    '## Products',
    '',
  ];
  for (const product of products) {
    lines.push(`- [${product.title}](https://excel.gic.mx/p/${product.slug}/): ${summary(product.description)}`);
    if (translations[product.slug]) {
      lines.push(`  - [English](https://excel.gic.mx/en/p/${product.slug}/)`);
    }
  }
  lines.push(
    '',
    '## GIC family',
    '',
    '- [GIC Collect](https://gic.mx/): offline ODK/XLSForm data collection for iPhone and iPad.',
    '- [GIC Forms](https://forms.gic.mx/): 84,000+ form templates and guides.',
    '- [GIC Excel apps](https://excel.gic.mx/): this catalog.',
    '- [SQL to Power Query M converter](https://gic.mx/sql-to-power-m/): compile SQL to Power Query M in the browser; no workbook data is uploaded.',
    '',
    '## Contact',
    '',
    '- Email: collect@gic.mx',
    ''
  );
  write('llms.txt', lines.join('\n'));
}

function notFound() {
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Página no encontrada | GIC Excel</title><meta name="robots" content="noindex"><link rel="icon" type="image/png" href="/assets/gic-logo.png">
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f8fafc;color:#0f172a;font:16px/1.6 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}.card{max-width:560px;padding:40px;text-align:center}h1{margin:0 0 12px;font-size:2rem}p{color:#475569}a{color:#1e3a5f;font-weight:700}</style>
</head><body><main class="card"><h1>Página no encontrada</h1><p>La página que buscas no existe o cambió de lugar.</p><p><a href="/">Volver al catálogo</a> · <a href="https://gic.mx/">GIC Collect</a> · <a href="https://forms.gic.mx/">GIC Forms</a> · <a href="https://gic.mx/sql-to-power-m/">SQL to Power Query M converter</a></p></main></body></html>`;
}

async function main() {
  let payload;
  if (CATALOG_FILE) {
    payload = JSON.parse(fs.readFileSync(path.resolve(CATALOG_FILE), 'utf8'));
  } else {
    let response;
    try {
      response = await fetch(`${API_BASE}/api/goods/catalog`);
    } catch (error) {
      throw new Error(
        `Catalog request failed (${error.message}). If DNS for ${API_BASE} has not propagated on this machine, ` +
          'save the catalog JSON and run with --catalog <file> (see README).'
      );
    }
    if (!response.ok) throw new Error(`Catalog request failed: ${response.status}`);
    payload = await response.json();
  }

  const products = Array.isArray(payload.products) ? payload.products.filter((product) => product.published !== false) : [];
  const translations = JSON.parse(read('i18n/products.en.json'));
  const skipped = [];
  const files = [];
  let esCount = 0;
  let enCount = 0;

  for (const product of products) {
    const translation = translations[product.slug];
    const esUrl = `${SITE_ORIGIN}/p/${encodeURIComponent(product.slug)}/`;
    const enUrl = `${SITE_ORIGIN}/en/p/${encodeURIComponent(product.slug)}/`;
    const hasEn = Boolean(translation);
    if (!hasEn) {
      console.warn(`Missing English translation for ${product.slug}; skipping EN page.`);
      skipped.push(product.slug);
    }

    write(
      `p/${product.slug}/index.html`,
      renderProductPage(product, 'es', esUrl, enUrl, hasEn, relatedPayload(product, products, translations, 'es'))
    );
    files.push(`p/${product.slug}/index.html`);
    esCount += 1;

    if (hasEn) {
      const englishProduct = { ...product, ...translation };
      write(
        `en/p/${product.slug}/index.html`,
        renderProductPage(englishProduct, 'en', esUrl, enUrl, true, relatedPayload(product, products, translations, 'en'))
      );
      files.push(`en/p/${product.slug}/index.html`);
      enCount += 1;
    }
  }

  replaceLinks(
    'index.html',
    products.map((product) => ({ title: product.title, url: `/p/${encodeURIComponent(product.slug)}/` }))
  );
  replaceLinks(
    'en/index.html',
    products.map((product) => ({
      title: translations[product.slug]?.title || product.title,
      url: translations[product.slug] ? `/en/p/${encodeURIComponent(product.slug)}/` : `/p/${encodeURIComponent(product.slug)}/`,
    }))
  );

  const groups = [
    { es: `${SITE_ORIGIN}/`, en: `${SITE_ORIGIN}/en/` },
    ...products.map((product) => ({
      es: `${SITE_ORIGIN}/p/${encodeURIComponent(product.slug)}/`,
      en: translations[product.slug] ? `${SITE_ORIGIN}/en/p/${encodeURIComponent(product.slug)}/` : '',
      lastmod: String(product.updated_at || product.created_at || '').slice(0, 10),
    })),
    { es: `${SITE_ORIGIN}/conciliacion-bancaria/`, en: `${SITE_ORIGIN}/en/conciliacion-bancaria/` },
    { es: `${SITE_ORIGIN}/licencia.html`, en: `${SITE_ORIGIN}/en/licencia.html` },
  ];

  write('robots.txt', 'User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /product.html\n\nSitemap: https://excel.gic.mx/sitemap.xml\n');
  write('sitemap.xml', sitemap(groups));
  write('404.html', notFound());
  llms(products, translations);
  verify(files);

  console.log(`ES pages written: ${esCount}`);
  console.log(`EN pages written: ${enCount}`);
  console.log(`Skipped for missing translation: ${skipped.length ? skipped.join(', ') : 'none'}`);
  console.log(`Total sitemap URL count: ${groups.reduce((count, group) => count + 1 + (group.en ? 1 : 0), 0)}`);
}

main().catch((error) => {
  console.error(`Generation failed: ${error.message}`);
  process.exit(1);
});
