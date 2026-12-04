// excel.gic.mx (this storefront) and the Goods API are separate origins, so
// this must stay set.
//
// api.excel.gic.mx currently has no TLS certificate (Cloudflare custom domain
// without a cert), so HTTPS requests fail the handshake. The Worker's own
// workers.dev hostname has a valid certificate and serves the same routes.
// Switch back to https://api.excel.gic.mx once its certificate is provisioned.
window.GOODS_API_BASE = window.GOODS_API_BASE || 'https://onepageapps-bridge.dsalazar.workers.dev';

// Reports into the gic.mx GA4 property. Filter by hostname = excel.gic.mx
// (or replace with a dedicated data-stream ID when one exists).
window.GIC_ANALYTICS_ID = window.GIC_ANALYTICS_ID || 'G-BKTE0ZHPNS';
