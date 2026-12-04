// excel.gic.mx (this storefront) and the Goods API are separate origins, so
// this must stay set.
//
// api-excel.gic.mx is a one-label subdomain of gic.mx, covered by Cloudflare's
// Universal SSL certificate. The older api.excel.gic.mx is two labels down and
// has no certificate, so it must not be used.
window.GOODS_API_BASE = window.GOODS_API_BASE || 'https://api-excel.gic.mx';

// Reports into the gic.mx GA4 property. Filter by hostname = excel.gic.mx
// (or replace with a dedicated data-stream ID when one exists).
window.GIC_ANALYTICS_ID = window.GIC_ANALYTICS_ID || 'G-BKTE0ZHPNS';
