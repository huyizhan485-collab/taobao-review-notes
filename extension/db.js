(() => {
  let handle;
  function open(){
    if (!handle) handle=new Promise((resolve,reject)=>{
      const req=indexedDB.open('tb-visible-review-v1',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('items');
      req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
    });
    return handle;
  }
  async function update(p,operation,rows=[]){
    const db=await open();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('items',operation==='read'?'readonly':'readwrite');
      let result={rows:[],added:0}; const store=tx.objectStore('items');
      const req=store.get(p.key);
      req.onsuccess=()=>{
        const existing=req.result || [];
        if(operation==='clear'){store.delete(p.key);return;}
        const seen=new Set(existing.map(TbReviewCore.key)),added=[];
        for(const raw of rows){
          const r=Object.fromEntries(TbReviewCore.fields.map(f=>[f,TbReviewCore.clean(raw[f])]));
          const k=TbReviewCore.key(r);if(r.text && !seen.has(k)){added.push(r);seen.add(k);}
        }
        result={rows:existing.concat(added),added:added.length};
        if(operation==='add' && added.length)store.put(result.rows,p.key);
      };
      tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(tx.error || Error('保存中止'));tx.onerror=()=>reject(tx.error);
    });
  }
  globalThis.TbReviewStore={update};
})();
