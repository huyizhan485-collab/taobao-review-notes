(() => {
  'use strict';
  function product(raw) {
    let u; try { u = new URL(raw); } catch { return null; }
    if (u.protocol !== 'https:' || u.port || u.username || u.password || u.pathname !== '/item.htm') return null;
    const sites = {'item.taobao.com': '淘宝', 'detail.tmall.com':'天猫', 'detail.tmall.hk':'天猫国际'};
    const site = Object.hasOwn(sites,u.hostname) ? sites[u.hostname] : null;
    const id = u.searchParams.get('id');
    if (!site || !/^\d{1,30}$/.test(id || '') || u.searchParams.getAll('id').length !== 1) return null;
    return {key:u.hostname + '/' + id, id, site, url:u.origin + u.pathname + '?id=' + id};
  }
  const clean = x => String(x ?? '').replace(/\r\n?/g,'\n').trim();
  const key = r => JSON.stringify(['text','date','sku','followUp'].map(f => clean(r[f]).replace(/\s+/gu,' ')));
  const fields = ['text','date','sku','followUp'];
  const titles = ['评价正文','评价日期','SKU/规格','追评'];
  function csvCell(value) {
    let s = String(value ?? '');
    if (/^[\s\u0000-\u001f\u007f\u200b-\u200f\ufeff]*[=+\-@＝＋－＠]/u.test(s) || /^[\t\r\n]/u.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g,'""') + '"';
  }
  function csv(p, rows) {
    return '\ufeff' + [['商品ID','来源',...titles], ...rows.map(r => [p.id,p.url,...fields.map(f => r[f])])].map(a=>a.map(csvCell).join(',')).join('\r\n') + '\r\n';
  }
  globalThis.TbReviewCore = {product, clean, key, fields, csv};
})();
