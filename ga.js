// Shared matrix GA4 event tracker (deduplicated from all HTML pages)
(function () {
  if (typeof window === 'undefined' || window.__matrixGaBound) return;
  window.__matrixGaBound = true;
  const siteSlug = location.pathname.split('/').filter(Boolean)[0] || 'root';
  const SHARE_RE = /download|share|copy|png|export|certificate|challenge|导出|下载|分享|复制|证书/;
  const FIELD_RE = /^(INPUT|SELECT|TEXTAREA)$/;
  let lastToolTs = 0;

  function sendEvt(name, params) {
    try {
      if (typeof window.gtag === 'function') window.gtag('event', name, Object.assign({ site_slug: siteSlug }, params));
    } catch (_) {}
  }

  function trackTool(label) {
    const now = Date.now();
    if (now - lastToolTs > 4000) {
      lastToolTs = now;
      sendEvt('tool_use', { action_label: label.slice(0, 60) });
    }
  }

  document.addEventListener('click', (e) => {
    const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (a) {
      const href = a.getAttribute('href') || '';
      if (a.hasAttribute('data-matrix-link') || (href.includes('acfun233333-boop.github.io/') && !href.includes('/' + siteSlug + '/'))) {
        const m = href.match(/github\.io\/([^/?#]+)/);
        sendEvt('matrix_cross_click', { target_site: m ? m[1] : href, link_text: (a.textContent || '').trim().slice(0, 60) });
      }
      return;
    }
    const btn = e.target && e.target.closest ? e.target.closest('button, [role="button"]') : null;
    if (!btn) return;
    const raw = (btn.id || btn.textContent || '').trim();
    const label = ((btn.id || '') + ' ' + (btn.textContent || '')).toLowerCase();
    if (SHARE_RE.test(label)) sendEvt('share_or_download', { action_label: raw.slice(0, 60) });
    else trackTool(raw);
  }, { passive: true });

  document.addEventListener('change', (e) => {
    const el = e.target;
    if (el && FIELD_RE.test(el.tagName)) trackTool(el.id || el.name || el.tagName);
  }, { passive: true });
})();
