(() => {
  'use strict';
  if (globalThis.TbReviewReader) return;
  const {clean,key} = globalThis.TbReviewCore;
  const norm = t => t.toLowerCase().replace(/[-_]/g,'');
  // Read only structure and displayed text. Attribute *values* such as nicknames and IDs are never copied.
  function labels(el) {
    const names = Array.from(el.classList || []).flatMap(t => {
      const tokens=t.split('--');
      // Component--part--hash: a row component's text and author nodes are not themselves rows.
      if(tokens.length>=3)return tokens[1]==='root'?[t,tokens[0],tokens[1]]:[t,tokens[1]];
      if(t.includes('__'))return [t,t.split('__').at(-1).split('--')[0]];
      return [t,...tokens];
    });
    names.push(el.getAttribute('data-role') || '');
    return names.map(norm);
  }
  const sets = Object.fromEntries(Object.entries({
    row:'commentitem reviewitem rateitem ratingitem evaluationitem rateline kg-rate-ct-review-item tb-r-review j-kg-rate-reviewitem',
    text:'reviewtext reviewcontent ratetext ratecontent tm-rate-content commenttext commentcontent commentitemcontent feedbacktext evaluationcontent tb-r-body tb-tbcr-content tm-rate-fulltxt kg-rate-ct-review-content mainreviewcontent',
    generic:'content text reviewbody commentbody',
    follow:'followup followupcontent followuptext appendcomment appendcontent appendreview appendrate appendcommentcontent appendtext additionalcomment tb-r-append rateappend append',
    date:'date time reviewdate reviewtime commentdate commenttime ratetime ratedate tb-r-date tm-rate-date',
    sku:'sku skuinfo skuname skutext skudesc skudescription skucontent productsku auction-sku-info tb-r-sku tm-rate-sku',
    skip:'author user username userinfo nickname avatar usernick nick userwear name reviewer useravatar user-name user-name-info userinfoheader profile actions toolbar reply replycontent sellerreply sellerresponse merchantreply merchantresponse commentreply like likebutton morebtn translate report'
  }).map(([k,v])=>[k,new Set(v.split(' ').map(norm))]));
  function role(el, name) {return el.hasAttribute('data-review-' + name) || labels(el).some(x => sets[name].has(x));}
  const legacyList='.rate-grid,.rate-list,.tm-rate-list,.tb-r-list,#J_Reviews,#J_RateList';
  function part(el,name){return Array.from(el.classList).some(t=>t==='Comment--'+name || t.startsWith('Comment--'+name+'--'));}
  function isRow(el){
    if(el.hasAttribute('data-review-id') || el.hasAttribute('data-rate-id') || role(el,'row') || part(el,'root')) return true;
    return el.matches('tr,li') && !!el.parentElement?.closest(legacyList) && !!el.querySelector('.tm-rate-fulltxt,.tm-rate-content,.rate-content');
  }
  const interactive = 'button,script,style,template,noscript,img,video,svg,input,textarea,select,[aria-hidden="true"],[hidden]';
  function rendered(el) {
    if (!el?.isConnected) return false;
    if (el.checkVisibility && !el.checkVisibility({checkOpacity:true, checkVisibilityCSS:true})) return false;
    for(let n=el;n;n=n.parentElement) {
      if (n.hidden || n.getAttribute('aria-hidden')==='true') return false;
      if (!el.checkVisibility) {const st=getComputedStyle(n); if(st.display==='none'||st.visibility==='hidden'||st.opacity==='0') return false;}
    }
    return el.getClientRects().length > 0;
  }
  function blocked(el){return el.matches(interactive) || role(el,'skip');}
  function below(el,stop,test) {
    for (let n=el;n && n!==stop;n=n.parentElement) if(test(n)) return true;
    return false;
  }
  function textOf(el, mode='text') {
    if (!el || !rendered(el) || blocked(el)) return '';
    function read(n) {
      if (n.nodeType===3) return n.nodeValue;
      if (n.nodeType!==1 || blocked(n)) return '';
      if (n!==el && (isRow(n) || (!rendered(n) && n.tagName!=='BR') ||
        ['date','sku','follow'].some(f => f!==mode && role(n,f)))) return '';
      if (n.tagName==='BR') return '\n';
      return Array.from(n.childNodes,read).join('') + (n!==el && /^(DIV|P|LI)$/.test(n.tagName) ? '\n' : '');
    }
    return clean(read(el));
  }
  function parts(row) {
    const xs=Array.from(row.querySelectorAll('*')).filter(e=>!below(e,row,n=>isRow(n)||blocked(n)) && rendered(e));
    const bodyElems=xs.filter(e=>!below(e,row,n=>role(n,'follow')||role(n,'sku')||role(n,'date')));
    const primary=bodyElems.find(e=>part(e,'content') || e.classList.contains('tm-rate-fulltxt')) || bodyElems.find(e=>role(e,'text')) || bodyElems.find(e=>role(e,'generic'));
    const extract=(f,elig=xs)=>textOf(elig.find(e=>role(e,f)),f);
    const rawDate=extract('date',bodyElemsForMeta('date'))||textOf(xs.find(e=>e.tagName==='TIME' && !below(e,row,n=>role(n,'follow'))),'date');
    function bodyElemsForMeta(f){return xs.filter(e=>role(e,f) && !below(e,row,n=>role(n,'follow')));}
    const date=rawDate.match(/(?:\d{4}[-/.年]\d{1,2}[-/.月]\d{1,2}日?(?:[ T]\d{1,2}:\d{2}(?::\d{2})?)?|(?:今天|昨天|前天)(?:\s*\d{1,2}:\d{2})?|\d+\s*(?:天|小时|分钟)前)/)?.[0] || '';
    return {text:textOf(primary),date,sku:extract('sku',bodyElemsForMeta('sku')),followUp:extract('follow')};
  }
  function unique(rows){const seen=new Set();return rows.filter(r=>{const k=key(r);if(!r.text || seen.has(k))return false;seen.add(k);return true;});}
  function scan(doc=document) {
    const xs=doc.querySelectorAll('[class],[data-role],[data-review-row],[data-review-id],[data-rate-id],tr,li');
    return unique(Array.from(xs).filter(e=>isRow(e) && rendered(e) && !below(e,doc.documentElement,n=>blocked(n)||role(n,'follow'))).map(parts));
  }
  function prepareManual(doc=document) {
    const s=doc.getSelection();
    if(!s || !s.rangeCount || s.isCollapsed) throw Error('请在网页上用鼠标选中一条评价的正文，再打开扩展。');
    const range=s.getRangeAt(0);
    const el=range.commonAncestorContainer.nodeType===1 ? range.commonAncestorContainer : range.commonAncestorContainer.parentElement;
    if(!el || !rendered(el) || below(el,doc.documentElement,n=>blocked(n)||role(n,'sku')||role(n,'date')||role(n,'follow'))) throw Error('请选择评价正文，避开昵称、规格和追评。');
    const selected=clean(s.toString()); if(!selected) throw Error('选区没有正文。');
    const selectedOnly=()=>({rows:[{text:selected,date:'',sku:'',followUp:''}],single:true});
    const all=textOf(el); if(!all || !all.includes(selected) || el.childElementCount>0 || all.length>Math.max(selected.length*2,selected.length+16)) return selectedOnly();
    const path=[]; let child=el;
    for(let depth=0;depth<7;depth++){
      const row=child.parentElement; if(!row || row===doc.body || row===doc.documentElement) break;
      const group=Array.from(row.children).filter(x=>x.tagName===child.tagName);
      path.unshift({tag:child.tagName,index:group.indexOf(child),classes:[...child.classList]});
      const peers=Array.from(row.parentElement?.children || []).filter(x=>x.tagName===row.tagName &&
        (!row.classList.length || [...row.classList].some(k=>x.classList.contains(k))) && rendered(x));
      if(peers.length>1){
        function locate(p){
          if(below(p,doc.documentElement,n=>blocked(n)||role(n,'follow')))return null;
          let target=p;
          for(const st of path){
            const possible=Array.from(target.children).filter(x=>x.tagName===st.tag);
            const matches=st.classes.length ? possible.filter(x=>st.classes.some(k=>x.classList.contains(k))) : [];
            target=matches.length===1 ? matches[0] : possible[st.index];
            if(!target || (st.classes.length && !st.classes.some(k=>target.classList.contains(k))) || blocked(target)||role(target,'follow')||role(target,'sku')||role(target,'date'))return null;
          }
          return target.childElementCount ? null : target;
        }
        const rows=unique(peers.map(p=>{const target=locate(p);
          return { ...(isRow(p)?parts(p):{date:'',sku:'',followUp:''}),text:textOf(target)};
        }));
        if(rows.length>1) return {rows,single:false};
      }
      if(isRow(row)) break;
      child=row;
    }
    return selectedOnly();
  }
  globalThis.TbReviewReader={scan,prepareManual};
})();
