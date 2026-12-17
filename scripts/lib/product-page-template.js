'use strict';

// Renders a crawlable product page. The Goods API supplies title, description,
// category, prices, manual/video flags and timestamps; everything else here is
// derived from those facts. Optional fields (long_description, seo_title,
// seo_description, features, faq) are used automatically when present, so the
// backend can add richer editorial content without touching this template.

const STRINGS = {
  es: {
    catalog: 'Volver al catálogo',
    home: 'Inicio',
    buy: 'Comprar',
    choose: 'Elige tu licencia',
    terms: 'Ver términos de licencia completos',
    termsShort: 'Licencia',
    privacy: 'Privacidad',
    need: '¿No ves lo que necesitas?',
    request: 'Solicita tu app',
    manual: 'Ver manual',
    included: 'Qué incluye',
    steps: 'Cómo empezar',
    audience: 'Para quién es',
    details: 'Detalles del archivo',
    fit: 'Ideal si…',
    faq: 'Preguntas frecuentes',
    related: 'Productos relacionados',
    updated: 'Actualizado',
    secure: 'Pago seguro y descarga inmediata',
    offline: 'Funciona sin conexión',
    excel: 'Excel 2016 o superior',
    productFallback: 'Aplicación de Excel',
    descriptionFallback: 'Aplicación de Excel lista para usar.',
    personal: 'Personal',
    empresa: 'Empresa',
    reventa: 'Reventa',
    pricingSoon: 'Precio próximamente —',
  },
  en: {
    catalog: 'Back to catalog',
    home: 'Home',
    buy: 'Buy',
    choose: 'Choose your license',
    terms: 'View full license terms',
    termsShort: 'License',
    privacy: 'Privacy',
    need: "Don't see what you need?",
    request: 'Request your app',
    manual: 'View manual',
    included: "What's included",
    steps: 'How to start',
    audience: 'Who it is for',
    details: 'File details',
    fit: 'A good fit if…',
    faq: 'Frequently asked questions',
    related: 'Related products',
    updated: 'Updated',
    secure: 'Secure checkout and immediate download',
    offline: 'Works offline',
    excel: 'Excel 2016 or later',
    productFallback: 'Excel application',
    descriptionFallback: 'Ready-to-use Excel application.',
    personal: 'Personal',
    empresa: 'Business',
    reventa: 'Resale',
    pricingSoon: 'Pricing coming soon —',
  },
};

const SITE_ORIGIN = 'https://excel.gic.mx';
const API_BASE = process.env.GOODS_API_BASE || 'https://api-excel.gic.mx';

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const escapeAttr = escapeHtml;

const resolveAssetUrl = (value) =>
  !value ? '' : /^https?:\/\//i.test(value) ? value : `${API_BASE}${value}`;

const truncate = (value, limit = 155) => {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  if (text.length <= limit) return text;
  const cut = text.slice(0, limit + 1).lastIndexOf(' ');
  return `${text.slice(0, cut > 0 ? cut : limit)}…`;
};

const plainText = (value) => String(value || '').replace(/\s+/g, ' ').trim();

function formatDate(value, locale) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(date);
  } catch (_) {
    return date.toISOString().slice(0, 10);
  }
}

// The CLI writes descriptions as plain text with ALL-CAPS section headings and
// bullet lines. Turn that into real H2/UL markup instead of one <p> blob.
function descriptionBlocks(text) {
  const blocks = [];
  let list = null;
  const flush = () => {
    if (list && list.length) blocks.push({ type: 'ul', items: list });
    list = null;
  };

  for (const rawLine of String(text || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) {
      flush();
      continue;
    }

    const bullet = line.match(/^[•\-*]\s+(.+)$/);
    if (bullet) {
      if (!list) list = [];
      list.push(bullet[1]);
      continue;
    }

    flush();

    const heading =
      line.length <= 90 &&
      line === line.toUpperCase() &&
      /[A-ZÁÉÍÓÚÑ]/.test(line) &&
      line.split(/\s+/).length <= 10;

    blocks.push(heading ? { type: 'h2', text: line } : { type: 'p', text: line });
  }

  flush();
  return blocks;
}

function renderBlocks(blocks) {
  return blocks
    .map((block) => {
      if (block.type === 'h2') {
        return `<h2 class="mt-10 text-2xl font-bold tracking-tight">${escapeHtml(block.text)}</h2>`;
      }
      if (block.type === 'ul') {
        return `<ul class="mt-4 list-disc space-y-2 pl-5 leading-relaxed text-slate-600 dark:text-slate-300">${block.items
          .map((item) => `<li>${escapeHtml(item)}</li>`)
          .join('')}</ul>`;
      }
      return `<p class="mt-4 whitespace-pre-line leading-relaxed text-slate-600 dark:text-slate-300">${escapeHtml(block.text)}</p>`;
    })
    .join('\n');
}

function tierData(product, lang, s) {
  const rows =
    lang === 'en'
      ? [
          ['personal', s.personal, product.price_usd_cents],
          ['empresa', s.empresa, product.price_usd_cents_empresa],
          ['reventa', s.reventa, product.price_usd_cents_reventa],
        ]
      : [
          ['personal', s.personal, product.price_cents],
          ['empresa', s.empresa, product.price_cents_empresa],
          ['reventa', s.reventa, product.price_cents_reventa],
        ];

  const currency = lang === 'en' ? 'USD' : String(product.currency || 'MXN').toUpperCase();
  const locale = lang === 'en' ? 'en-US' : 'es-MX';
  const format = (cents) => {
    const value = Number(cents) / 100;
    try {
      return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(value);
    } catch (_) {
      return `$${value.toFixed(2)} ${currency}`;
    }
  };

  const tiers = rows
    .filter(([, , cents]) => cents != null)
    .map(([key, label, cents]) => ({ key, label, cents: Number(cents), formatted: format(cents) }));

  return { currency, tiers };
}

function buildFaqs(product, lang, hasManual, hasVideo, tiers) {
  const licenseNames = tiers.map((tier) => tier.label).join(', ');
  if (lang === 'en') {
    return [
      {
        q: 'What do I get when I buy?',
        a: `You get the macro-enabled .xlsm workbook${hasManual ? ', the PDF manual' : ''}${hasVideo ? ', and a demo video' : ''}. Your license is ${licenseNames || 'the option you choose'}.`,
      },
      {
        q: 'Do I need internet or a subscription?',
        a: 'No. It is an Excel file that runs on your own computer, offline, with no monthly subscription.',
      },
      {
        q: 'Which version of Excel do I need?',
        a: 'Excel 2016 or later, with macros enabled.',
      },
      {
        q: 'Can I use it with my team or resell it?',
        a: 'License options may include Personal, Business, and Resale. Check the license terms for what each option allows.',
      },
      {
        q: 'How do I know it covers what I need?',
        a: `Review the description, modules, and reports on this page${hasVideo ? ', watch the demo video' : ''}${hasManual ? ', or read the manual' : ''}.`,
      },
    ];
  }

  return [
    {
      q: '¿Qué recibo al comprar?',
      a: `Recibes el archivo .xlsm con macros${hasManual ? ', el manual en PDF' : ''}${hasVideo ? ' y un video demostrativo' : ''}. La licencia es en la modalidad que elijas${licenseNames ? `: ${licenseNames}` : ''}.`,
    },
    {
      q: '¿Necesito internet o una suscripción?',
      a: 'No. Es un archivo de Excel que se abre en tu equipo y funciona sin conexión; no hay mensualidad.',
    },
    {
      q: '¿Qué versión de Excel necesito?',
      a: 'Excel 2016 o superior, con macros habilitadas.',
    },
    {
      q: '¿Puedo usarlo en mi empresa o revenderlo?',
      a: 'Hay modalidades Personal, Empresa y Reventa cuando están disponibles. Revisa los términos de licencia para saber qué permite cada una.',
    },
    {
      q: '¿Cómo sé si incluye lo que necesito?',
      a: `Revisa la descripción, los módulos y los reportes de esta página${hasVideo ? ', mira el video demostrativo' : ''}${hasManual ? ' o consulta el manual' : ''}.`,
    },
  ];
}

function renderFaqs(faqs, s) {
  return `<h2 class="mt-12 text-2xl font-bold tracking-tight">${escapeHtml(s.faq)}</h2>
    <div class="mt-5 divide-y divide-slate-200 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
      ${faqs
        .map(
          (item) => `<div class="p-5">
            <h3 class="font-bold">${escapeHtml(item.q)}</h3>
            <p class="mt-2 leading-relaxed text-slate-600 dark:text-slate-300">${escapeHtml(item.a)}</p>
          </div>`
        )
        .join('')}
    </div>`;
}

function renderRelated(related, s, lang) {
  const catalogHref = lang === 'en' ? '/en/' : '/';
  const cards = related.length
    ? related
        .map(
          (item) => `<a href="${escapeAttr(item.url)}" class="group block rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 transition hover:border-primary hover:shadow-lg">
            <span class="text-[11px] font-semibold uppercase tracking-wider text-primary">${escapeHtml(item.category || 'Excel')}</span>
            <h3 class="mt-2 font-bold leading-snug group-hover:text-primary">${escapeHtml(item.title)}</h3>
            ${item.description ? `<p class="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400 line-clamp-2">${escapeHtml(item.description)}</p>` : ''}
          </a>`
        )
        .join('')
    : '';

  return `<h2 class="mt-12 text-2xl font-bold tracking-tight">${escapeHtml(s.related)}</h2>
    <div class="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      ${cards || `<a href="${catalogHref}" class="rounded-2xl border border-slate-200 p-5 font-semibold text-primary dark:border-slate-800">${escapeHtml(s.catalog)}</a>`}
    </div>`;
}

function renderProductPage(product, lang, esUrl, enUrl, hasEn, related = []) {
  const s = STRINGS[lang] || STRINGS.es;
  const url = lang === 'en' ? enUrl : esUrl;
  const title = String(product.title || s.productFallback).trim();
  const description = String(product.long_description || product.description || s.descriptionFallback).trim();
  const category = String(product.category || '').trim();
  const thumbnail = resolveAssetUrl(product.thumbnail_url) || `${SITE_ORIGIN}/assets/gic-logo.png`;
  const video = resolveAssetUrl(product.video_url);
  const manual = product.has_manual && product.manual_url ? resolveAssetUrl(product.manual_url) : '';
  const locale = lang === 'en' ? 'en-US' : 'es-MX';
  const { currency, tiers } = tierData(product, lang, s);
  const prices = tiers.map((tier) => tier.cents / 100);
  const offers =
    prices.length > 1
      ? {
          '@type': 'AggregateOffer',
          priceCurrency: currency,
          lowPrice: String(Math.min(...prices)),
          highPrice: String(Math.max(...prices)),
          offerCount: prices.length,
          availability: 'https://schema.org/InStock',
          url,
        }
      : prices.length
        ? {
            '@type': 'Offer',
            priceCurrency: currency,
            price: String(prices[0]),
            availability: 'https://schema.org/InStock',
            url,
          }
        : null;

  const plainDescription = plainText(description);
  const metaDescription = truncate(
    product.seo_description ||
      (plainDescription.length >= 70
        ? plainDescription
        : `${title}. ${plainDescription} Archivo .xlsm con licencia, listo para usar en Excel.`),
    160
  );
  const titleTag =
    product.seo_title ||
    (title.length + 12 <= 65 ? `${title} | GIC Excel` : title);

  const faqs = buildFaqs(product, lang, Boolean(manual), Boolean(video), tiers);
  const blocks = descriptionBlocks(description);
  const descriptionHtml = blocks.length
    ? renderBlocks(blocks)
    : `<p class="mt-4 leading-relaxed text-slate-600 dark:text-slate-300">${escapeHtml(plainDescription)}</p>`;

  const included = [
    lang === 'en'
      ? 'Macro-enabled .xlsm workbook, ready to open in Excel.'
      : 'Archivo .xlsm con macros, listo para abrir en Excel.',
    manual ? (lang === 'en' ? 'PDF user manual.' : 'Manual de usuario en PDF.') : '',
    video ? (lang === 'en' ? 'Demo video.' : 'Video demostrativo.') : '',
    tiers.length
      ? lang === 'en'
        ? `License: ${tiers.map((tier) => tier.label).join(', ')}.`
        : `Licencia: ${tiers.map((tier) => tier.label).join(', ')}.`
      : '',
    lang === 'en' ? 'Works offline, with no monthly subscription.' : 'Funciona sin conexión y sin mensualidad.',
  ].filter(Boolean);

  const steps = [
    lang === 'en' ? 'Buy and download the file.' : 'Compra y descarga el archivo.',
    lang === 'en' ? 'Open the .xlsm in Excel and enable macros.' : 'Abre el .xlsm en Excel y habilita las macros.',
    lang === 'en' ? 'Enter your data and use the included reports.' : 'Captura tu operación y usa los reportes incluidos.',
    manual ? (lang === 'en' ? 'Use the manual for each module in detail.' : 'Consulta el manual para el detalle de cada módulo.') : '',
  ].filter(Boolean);

  const audience =
    lang === 'en'
      ? `For teams that need a practical Excel workflow for ${category || 'daily operations'}, without adding another monthly system.`
      : `Para PyMEs y equipos que necesitan resolver ${category || 'su operación'} con Excel, sin contratar otro sistema mensual.`;

  const details =
    lang === 'en'
      ? [
          ['Format', '.xlsm workbook with macros'],
          ['Requirements', 'Excel 2016 or later, macros enabled'],
          ['Delivery', 'Immediate download after checkout'],
          ['License', tiers.length ? tiers.map((tier) => tier.label).join(', ') : 'See license terms'],
          ['Manual', manual ? 'Included (PDF)' : 'Not included'],
          ['Demo', video ? 'Included (video)' : 'Not included'],
          ['Connection', 'Works offline'],
          ['Language', hasEn ? 'English and Spanish' : 'English'],
        ]
      : [
          ['Formato', 'Archivo .xlsm con macros'],
          ['Requisitos', 'Excel 2016 o superior, macros habilitadas'],
          ['Entrega', 'Descarga inmediata después del pago'],
          ['Licencia', tiers.length ? tiers.map((tier) => tier.label).join(', ') : 'Consulta los términos'],
          ['Manual', manual ? 'Incluido (PDF)' : 'No incluido'],
          ['Demostración', video ? 'Incluida (video)' : 'No incluida'],
          ['Conexión', 'Funciona sin conexión'],
          ['Idioma', hasEn ? 'Español e inglés' : 'Español'],
        ];

  const fit =
    lang === 'en'
      ? [
          'You already work in Excel and want a clearer process without migrating to another system.',
          'You need data entry and reports in the same workbook.',
          'You prefer a one-time purchase over another monthly subscription.',
          'You want your team to use a tool they already know, without long training.',
        ]
      : [
          'Ya trabajas en Excel y quieres ordenar el proceso sin migrar a otro sistema.',
          'Necesitas capturar y reportar dentro del mismo archivo.',
          'Prefieres comprar una vez en lugar de pagar una suscripción mensual.',
          'Quieres que tu equipo use una herramienta que ya conoce, sin capacitación larga.',
        ];

  const updated = formatDate(product.updated_at || product.created_at, locale);
  const switcher = hasEn
    ? `<a href="${escapeAttr(lang === 'es' ? enUrl : esUrl)}" class="text-sm font-semibold text-primary hover:underline">${lang === 'es' ? 'EN' : 'ES'}</a>`
    : `<span class="text-sm font-semibold text-slate-400">EN</span>`;

  const tierHtml = tiers.length
    ? tiers
        .map(
          (tier) => `<section data-tier="${escapeAttr(tier.key)}" class="rounded-2xl border border-slate-200 dark:border-slate-700 p-4">
            <div class="flex items-center justify-between gap-3">
              <h3 class="font-bold">${escapeHtml(tier.label)}</h3>
              <p class="font-bold text-primary">${escapeHtml(tier.formatted)}</p>
            </div>
            <button type="button" data-buy-product="${escapeAttr(product.id)}" data-tier="${escapeAttr(tier.key)}" class="mt-4 inline-flex rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60">${escapeHtml(s.buy)}</button>
          </section>`
        )
        .join('')
    : lang === 'en'
      ? `<p class="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 text-sm text-slate-600 dark:text-slate-300">${escapeHtml(s.pricingSoon)} <a href="/en/#solicitar" class="font-semibold text-primary hover:underline">${escapeHtml(s.request)}</a></p>`
      : '';

  const relatedItems = Array.isArray(related) ? related : [];
  const breadcrumbLabel = category ? `${category} / ${title}` : title;

  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Product',
        name: title,
        description: truncate(plainDescription, 500),
        image: [thumbnail],
        url,
        category: category || undefined,
        sku: product.sku || product.slug || product.id || undefined,
        brand: { '@type': 'Brand', name: 'GIC' },
        offers: offers || undefined,
        isPartOf: { '@type': 'WebSite', name: 'GIC Excel', url: `${SITE_ORIGIN}/` },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: s.home, item: `${SITE_ORIGIN}${lang === 'en' ? '/en/' : '/'}` },
          { '@type': 'ListItem', position: 2, name: title, item: url },
        ],
      },
      {
        '@type': 'FAQPage',
        mainEntity: faqs.map((item) => ({
          '@type': 'Question',
          name: item.q,
          acceptedAnswer: { '@type': 'Answer', text: item.a },
        })),
      },
    ],
  }).replace(/</g, '\\u003c');

  return `<!doctype html>
<html lang="${lang}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(titleTag)}</title>
<meta name="description" content="${escapeAttr(metaDescription)}">
<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="canonical" href="${escapeAttr(url)}">
<link rel="alternate" hreflang="es" href="${escapeAttr(esUrl)}">${hasEn ? `<link rel="alternate" hreflang="en" href="${escapeAttr(enUrl)}">` : ''}
<link rel="alternate" hreflang="x-default" href="${escapeAttr(esUrl)}">
<meta property="og:type" content="product">
<meta property="og:site_name" content="GIC Excel">
<meta property="og:title" content="${escapeAttr(title)}">
<meta property="og:description" content="${escapeAttr(metaDescription)}">
<meta property="og:image" content="${escapeAttr(thumbnail)}">
<meta property="og:image:alt" content="${escapeAttr(title)}">
<meta property="og:url" content="${escapeAttr(url)}">
<meta property="og:locale" content="${lang === 'en' ? 'en_US' : 'es_MX'}">${hasEn ? `<meta property="og:locale:alternate" content="${lang === 'en' ? 'es_MX' : 'en_US'}">` : ''}
${offers ? `<meta property="product:price:amount" content="${escapeAttr(String(Math.min(...prices)))}"><meta property="product:price:currency" content="${escapeAttr(currency)}">` : ''}
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escapeAttr(title)}">
<meta name="twitter:description" content="${escapeAttr(metaDescription)}">
<meta name="twitter:image" content="${escapeAttr(thumbnail)}">
<link rel="icon" type="image/png" href="/assets/gic-logo.png">
<script>if(localStorage.getItem('gic-theme')==='dark'||(!localStorage.getItem('gic-theme')&&window.matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.classList.add('dark')}</script>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Public+Sans:wght@400;500;600;700;800&family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200" rel="stylesheet">
<script src="https://cdn.tailwindcss.com"></script><script>tailwind.config={darkMode:'class',theme:{extend:{colors:{primary:'#1e3a5f'},fontFamily:{sans:['Public Sans','sans-serif']}}}}</script>
<style>.material-symbols-outlined{vertical-align:middle;line-height:1}</style>
<script type="application/ld+json">${jsonLd}</script>
</head><body class="min-h-screen bg-slate-50 dark:bg-slate-950 font-sans text-slate-900 dark:text-slate-100">
<header class="border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95"><div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between"><div class="flex items-center gap-3"><img src="/assets/gic-logo.png" alt="GIC" class="h-8 w-8 object-contain"><a href="${lang === 'en' ? '/en/' : '/'}" class="font-bold text-lg">Apps <span class="text-primary">para Negocio</span></a></div><div class="flex gap-4">${switcher}<a href="${lang === 'en' ? '/en/' : '/'}" class="text-sm font-semibold text-primary">${escapeHtml(s.catalog)}</a></div></div></header>
<main id="product-page" class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
<nav aria-label="Breadcrumb" class="text-sm text-slate-500 dark:text-slate-400"><a href="${lang === 'en' ? '/en/' : '/'}" class="font-semibold text-primary hover:underline">${escapeHtml(s.home)}</a><span class="px-2">/</span><span aria-current="page">${escapeHtml(breadcrumbLabel)}</span></nav>
<div class="mt-5 grid gap-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(18rem,.85fr)]">
<section>
<div class="aspect-video overflow-hidden rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">${video ? `<video controls preload="metadata" poster="${escapeAttr(thumbnail)}" class="h-full w-full object-contain" src="${escapeAttr(video)}"></video>` : `<img src="${escapeAttr(thumbnail)}" alt="${escapeAttr(title)}" class="h-full w-full object-cover">`}</div>
<div class="mt-6 flex flex-wrap gap-2">${category ? `<span class="rounded-full bg-blue-100 px-2.5 py-1 text-[11px] font-semibold text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">${escapeHtml(category)}</span>` : ''}${manual ? `<a href="${escapeAttr(manual)}" target="_blank" rel="noopener" class="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">${escapeHtml(s.manual)}</a>` : ''}</div>
<h1 class="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">${escapeHtml(title)}</h1>
${product.subtitle ? `<p class="mt-2 text-lg font-medium text-slate-500 dark:text-slate-400">${escapeHtml(product.subtitle)}</p>` : ''}
${updated ? `<p class="mt-2 text-xs font-semibold uppercase tracking-wider text-slate-400">${escapeHtml(s.updated)}: ${escapeHtml(updated)}</p>` : ''}
${descriptionHtml}
<h2 class="mt-12 text-2xl font-bold tracking-tight">${escapeHtml(s.included)}</h2>
<ul class="mt-4 list-disc space-y-2 pl-5 leading-relaxed text-slate-600 dark:text-slate-300">${included.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>
<h2 class="mt-12 text-2xl font-bold tracking-tight">${escapeHtml(s.steps)}</h2>
<ol class="mt-4 list-decimal space-y-2 pl-5 leading-relaxed text-slate-600 dark:text-slate-300">${steps.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ol>
<h2 class="mt-12 text-2xl font-bold tracking-tight">${escapeHtml(s.audience)}</h2>
<p class="mt-4 leading-relaxed text-slate-600 dark:text-slate-300">${escapeHtml(audience)}</p>
<h2 class="mt-12 text-2xl font-bold tracking-tight">${escapeHtml(s.details)}</h2>
<dl class="mt-4 grid gap-3 sm:grid-cols-2">${details
    .map(
      ([label, value]) => `<div class="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><dt class="text-[11px] font-semibold uppercase tracking-wider text-slate-400">${escapeHtml(label)}</dt><dd class="mt-1 font-semibold">${escapeHtml(value)}</dd></div>`
    )
    .join('')}</dl>
<h2 class="mt-12 text-2xl font-bold tracking-tight">${escapeHtml(s.fit)}</h2>
<ul class="mt-4 list-disc space-y-2 pl-5 leading-relaxed text-slate-600 dark:text-slate-300">${fit.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>
${renderFaqs(faqs, s)}
${renderRelated(relatedItems, s, lang)}
</section>
<aside>
<h2 class="text-xl font-bold">${escapeHtml(s.choose)}</h2>
<div class="mt-4 space-y-3">${tierHtml}</div>
<a href="${lang === 'en' ? '/en/licencia.html' : '/licencia.html'}" class="mt-4 inline-block text-sm font-semibold text-primary hover:underline">${escapeHtml(s.terms)}</a>
<ul class="mt-6 space-y-2 text-sm text-slate-500 dark:text-slate-400"><li>✓ ${escapeHtml(s.secure)}</li><li>✓ ${escapeHtml(s.offline)}</li><li>✓ ${escapeHtml(s.excel)}</li></ul>
<div class="mt-10 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white p-5 dark:bg-slate-900"><h2 class="font-bold">${escapeHtml(s.need)}</h2><a href="${lang === 'en' ? '/en/#solicitar' : '/#solicitar'}" class="mt-2 inline-block text-sm font-semibold text-primary">${escapeHtml(s.request)}</a></div>
</aside></div>
<p id="product-page-error" role="alert" class="hidden mt-6"></p>
</main>
<footer class="mt-16 border-t border-slate-200 dark:border-slate-800 bg-slate-900 text-slate-400"><div class="max-w-7xl mx-auto px-4 py-8 text-sm"><p class="font-semibold text-white">GIC · Apps de Excel para tu negocio</p><nav class="mt-3 flex flex-wrap gap-x-5 gap-y-2"><a class="hover:text-white" href="https://gic.mx/">GIC Collect</a><a class="hover:text-white" href="https://forms.gic.mx/">GIC Forms</a><a class="hover:text-white" href="https://excel.gic.mx/">Apps de Excel</a><a class="hover:text-white" href="https://apps.apple.com/us/app/gic-collect/id1485932698">App Store</a><a class="hover:text-white" href="${lang === 'en' ? '/en/licencia.html' : '/licencia.html'}">${escapeHtml(s.termsShort)}</a><a class="hover:text-white" href="https://gic.mx/Privacy-Policy.html">${escapeHtml(s.privacy)}</a></nav>${lang === 'en' ? '<p class="mt-4">Free tool: <a class="font-semibold text-white hover:underline" href="https://gic.mx/sql-to-power-m/">SQL to Power Query M converter</a> — convert SQL to Power Query M in your browser, no file upload.</p>' : '<p class="mt-4">Herramienta gratuita: <a class="font-semibold text-white hover:underline" href="https://gic.mx/sql-to-power-m/">SQL to Power Query M converter</a> — convierte SQL a Power Query M en tu navegador, sin subir tu archivo.</p>'}</div></footer>
<script src="/config.js"></script><script src="/app.js"></script>
</body></html>`;
}

module.exports = { renderProductPage };
