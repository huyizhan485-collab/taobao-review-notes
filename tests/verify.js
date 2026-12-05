(async()=>{
  const area=document.querySelector('#fixture'),out=document.querySelector('#result');
  const reader=TbReviewReader,core=TbReviewCore,db=TbReviewStore,pass=[];
  const ok=(name, condition)=>{if(!condition) throw Error(name);pass.push(name);};
  const sample=core.product('https://item.taobao.com/item.htm?id=123&source=discard');
  const other=core.product('https://item.taobao.com/item.htm?id=124');
  const row=(body,date='',sku='')=>'<article class="Comment--commentItem--abc"><em class="reviewer">虚构昵称</em><p class="rate-content">'+body+'</p><span class="date">'+date+'</span><span class="sku">'+sku+'</span></article>';
  try {
    ok('product allowlist and canonical URL',sample.key==='item.taobao.com/123' && sample.url.endsWith('?id=123') && !core.product('https://constructor/item.htm?id=123') && !core.product('https://item.taobao.com.invalid/item.htm?id=123') && !core.product('https://detail.tmall.com/item.htm?id=1&id=2') && !core.product('https://www.taobao.com/item.htm?id=123'));
    await db.update(sample,'clear');await db.update(other,'clear');
    area.innerHTML='<section data-review-row><div class="content"><strong>甲</strong>很好<span class="nickname">不应读取</span><i hidden>隐藏</i></div><time>2026-01-02</time><span class="sku">蓝色</span><div class="appendContent">用过再评</div><aside class="sellerReply">'+row('商家误匹配')+'</aside></section><div data-review-row>'+row('乙一般')+'</div><div hidden>'+row('不应采集')+'</div><div style="opacity:0">'+row('不应采集')+'</div>'+row('乙一般');
    let seen=reader.scan();
    ok('two visible records, hidden and nested excluded, duplicate collapsed',seen.length===2 && seen[0].text==='甲很好' && seen[1].text==='乙一般');
    ok('date, SKU, follow-up, exclusions and blanks',seen[0].date==='2026-01-02' && seen[0].sku==='蓝色' && seen[0].followUp==='用过再评' && seen[1].sku==='' && seen[1].date==='' && !JSON.stringify(seen).includes('昵称'));
    await db.update(sample,'add',seen);
    area.innerHTML=row('乙一般')+row('丙不错');seen=reader.scan();
    const merge=await db.update(sample,'add',seen);
    ok('cross-page dedup and persisted reread',merge.added===1 && (await db.update(sample,'read')).rows.length===3);
    await db.update(other,'add',seen.slice(0,1));await db.update(other,'clear');
    ok('per-product isolation and clear',!(await db.update(other,'read')).rows.length && (await db.update(sample,'read')).rows.length===3);
    area.innerHTML='<p>展开评价后再试</p><div class="reviewItem" hidden></div>';
    ok('empty page',reader.scan().length===0);
    area.innerHTML='<div class="Comment--root--3_CJ07v"><div class="Comment--user--z">虚构昵称</div><div class="Comment--content--22pGCmW">构造哈希一</div></div><div class="Comment--root--different"><div class="Comment--content--fresh">构造哈希二</div></div><div class="Comment--content--loose">无行正文</div>';
    ok('historical Comment component, changed hash and unmatched loose content',reader.scan().map(r=>r.text).join('|')==='构造哈希一|构造哈希二');
    area.innerHTML='<div class="ReviewItem--root--new"><span class="ReviewItem--user--new">虚构昵称</span><span class="ReviewItem--content--new">同组件内的正文</span></div>';
    ok('row component and text component roles are distinct',reader.scan().map(r=>r.text).join('|')==='同组件内的正文');
    area.innerHTML='<table class="rate-grid"><tbody><tr><td><div class="tm-rate-content"><p class="tm-rate-fulltxt">旧版天猫</p><span>其他信息</span></div></td></tr></tbody></table><ul class="rate-list"><li><div class="rate-content">旧版淘宝</div></li></ul><article><p class="tm-rate-content">不在评价列表</p></article>';
    ok('historical list-scoped Tmall and Taobao content',reader.scan().map(r=>r.text).join('|')==='旧版天猫|旧版淘宝');
    area.innerHTML='<ul><li class="newrow"><b>某昵称</b><p class="unfamiliar">构造一</p><button>回复</button></li><li class="newrow"><b>另一昵称</b><p class="unfamiliar">构造二</p><button>回复</button></li></ul>';
    function select(el){const range=document.createRange();range.selectNodeContents(el.firstChild);const sel=getSelection();sel.removeAllRanges();sel.addRange(range);}
    select(area.querySelector('p'));
    const manual=reader.prepareManual();ok('manual matching across new DOM structure',!manual.single && JSON.stringify(manual.rows.map(r=>r.text))==='["构造一","构造二"]');
    area.innerHTML='<p>仅构造一条</p>';select(area.querySelector('p'));
    const one=reader.prepareManual();ok('singleton exact selection mode',one.single && one.rows[0].text==='仅构造一条');
    const csv=core.csv(sample,[{text:'  =1+1',date:'',sku:'"a,b"',followUp:'line1\nline2'},{text:'＠oops',date:'',sku:'',followUp:''}]);
    ok('CSV BOM, formula mitigation, quotes, embedded line break and CRLF',csv.charCodeAt(0)===0xfeff && csv.includes('"\'  =1+1"') && csv.includes('"""a,b"""') && csv.includes('"line1\nline2"') && csv.includes('"\'＠oops"') && csv.includes('\r\n'));
    await db.update(sample,'clear');out.textContent='PASS '+pass.length+': '+pass.join(' | ');
  }catch(e){out.textContent='FAIL after '+pass.length+': '+e.message;console.error(e);}
})();
