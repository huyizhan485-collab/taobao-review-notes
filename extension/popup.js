(() => {
  const $=id=>document.getElementById(id);
  let p,tabId,total=0,busy=false,pending=[];
  const status=s=>{$('status').textContent=s;};
  function refresh(){
    for(const id of ['scan','manual'])$(id).disabled=!p || busy;
    for(const id of ['csv','json','clear'])$(id).disabled=!p || !total || busy;
    for(const id of ['save','yes'])$(id).disabled=busy;
    $('count').textContent='本机已存 '+total+' 条';
  }
  function closePreview(){pending=[];$('choices').replaceChildren();$('preview').hidden=true;}
  async function run(fn){if(busy)return;busy=true;refresh();try{await fn();}catch(e){status('未完成：'+(e.message||String(e)));}finally{busy=false;refresh();}}
  const current=async()=>{const [t]=await chrome.tabs.query({active:true,currentWindow:true});return t;};
  async function readPage(mode){
    const t=await current(),candidate=TbReviewCore.product(t?.url);
    if(t?.id!==tabId || candidate?.key!==p.key)throw Error('商品页面已切换，请关闭并重新打开扩展。');
    const [gate]=await chrome.scripting.executeScript({target:{tabId},func:(url)=>location.href===url,args:[t.url]});
    if(!gate?.result || !gate.documentId)throw Error('页面已切换或浏览器版本过低，请重新打开扩展。');
    const target={tabId,documentIds:[gate.documentId]};
    await chrome.scripting.executeScript({target,files:['core.js','reader.js']});
    const [reply]=await chrome.scripting.executeScript({target,func:(key,mode)=>{
      if(globalThis.TbReviewCore.product(location.href)?.key!==key)return {error:'页面商品已变化，请重新打开扩展。'};
      try{return mode==='scan'?{rows:globalThis.TbReviewReader.scan()}:globalThis.TbReviewReader.prepareManual();}
      catch(e){return {error:e.message || '读取网页失败'};}
    },args:[p.key,mode]});
    if(!reply?.result || reply.result.error)throw Error(reply?.result?.error || '网页未返回结果。');
    return reply.result;
  }
  async function add(rows){
    if(!rows.length){status('没有待保存的评价。');return;}
    const result=await TbReviewStore.update(p,'add',rows);
    total=result.rows.length;status('本次 '+rows.length+' 条；新增 '+result.added+' 条，已存重复 '+(rows.length-result.added)+' 条。');
  }
  $('scan').onclick=()=>run(async()=>{closePreview();const {rows}=await readPage('scan');if(!rows.length){status('识别到 0 条。请展开评价并滚动至正文；若仍为 0，请选中一条评价正文并使用选区定位。');return;}await add(rows);});
  $('manual').onclick=()=>run(async()=>{
    closePreview();const {rows,single}=await readPage('manual');pending=rows;
    for(const [i,row] of rows.entries()){
      const label=document.createElement('label'),box=document.createElement('input');
      box.type='checkbox';box.checked=true;box.value=String(i);
      label.append(box,document.createTextNode(row.text));$('choices').append(label);
    }
    $('preview').hidden=false;status(single?'仅能确认选区本身，请核对后保存。':'根据选区找到 '+rows.length+' 条候选，请逐条核对。');
  });
  $('save').onclick=()=>run(async()=>{const rows=[...$('choices').querySelectorAll('input:checked')].map(box=>pending[Number(box.value)]);await add(rows);closePreview();});
  $('cancel').onclick=()=>{closePreview();status('已取消，未保存候选。');};
  for(const fmt of ['csv','json'])$(fmt).onclick=()=>run(async()=>{
    const {rows}=await TbReviewStore.update(p,'read');if(!rows.length){total=0;status('没有可导出的评价。');return;}
    const data=fmt==='csv'?TbReviewCore.csv(p,rows):JSON.stringify({product:{id:p.id,site:p.site,url:p.url},reviews:rows},null,2);
    const blob=new Blob([data],{type:(fmt==='csv'?'text/csv':'application/json')+';charset=utf-8'});
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=p.site+'评价_'+p.id+'.'+fmt;
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);status('已发起 '+rows.length+' 条评价的 '+fmt.toUpperCase()+' 下载。');
  });
  $('clear').onclick=()=>{$('confirm').hidden=false;};
  $('no').onclick=()=>{$('confirm').hidden=true;};
  $('yes').onclick=()=>run(async()=>{await TbReviewStore.update(p,'clear');closePreview();total=0;$('confirm').hidden=true;status('已清除此商品的本机记录。');});
  run(async()=>{const t=await current();p=TbReviewCore.product(t?.url);tabId=t?.id;
    if(!p){$('item').textContent='当前不是支持的商品详情页';status('请打开淘宝或天猫含商品 id 的电脑端详情页。');return;}
    $('item').textContent=p.site+' · 商品 '+p.id;total=(await TbReviewStore.update(p,'read')).rows.length;
    status('可以开始采集。');
  });
})();
