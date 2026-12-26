(() => {
  "use strict";
  const $=id=>document.getElementById(id);
  let targetTabId=null, busy=false;
  const setStatus=s=>{$("urlStatus").textContent=s;};
  const validate=value=>{
    let u;try{u=new URL(value.trim());}catch{throw Error("URLの形式が正しくありません。");}
    if(u.protocol!=="https:"||u.hostname!=="ken.ieice.org"||u.port||u.username||u.password||!u.pathname.startsWith("/ken/program/"))
      throw Error("https://ken.ieice.org/ken/program/ 以下のURLを指定してください。");
    u.hash="";return u.href;
  };
  const waitForLoad=id=>new Promise((resolve,reject)=>{
    let done=false;
    const finish=err=>{if(done)return;done=true;clearTimeout(timer);chrome.tabs.onUpdated.removeListener(listener);chrome.tabs.onRemoved.removeListener(removed);err?reject(err):resolve();};
    const listener=(tabId,change)=>{if(tabId===id&&change.status==="complete")finish();};
    const removed=tabId=>{if(tabId===id)finish(Error("公式ページのタブが閉じられました。"));};
    const timer=setTimeout(()=>finish(Error("読み込みが完了しませんでした。公式ページの状態を確認してください。")),30000);
    chrome.tabs.onUpdated.addListener(listener);chrome.tabs.onRemoved.addListener(removed);
    chrome.tabs.get(id).then(t=>{if(t.status==="complete"&&!t.pendingUrl&&t.url&&t.url!=="about:blank")finish();}).catch(finish);
  });
  async function readPage(){
    if(targetTabId===null)throw Error("先にURLを入力してください。");
    const tab=await chrome.tabs.get(targetTabId);
    if(!tab.url)throw Error("公式ページを確認してください。認証やページ読み込みの完了後に再読込できます。");
    validate(tab.url);
    const [{result:data}]=await chrome.scripting.executeScript({
      target:{tabId:targetTabId},
      func:()=>{
        if(location.origin!=="https://ken.ieice.org"||!location.pathname.startsWith("/ken/program/"))return null;
        const title=document.title||"";
        const visible=document.body?.innerText||"";
        const candidate=/\d{1,2}月\s*\d{1,2}日\s*[（(][月火水木金土日]/;
        const challenge=/just a moment|access denied|verify you are human|captcha|attention required/i.test(title)||
          (!candidate.test(visible)&&/checking your browser|verify you are human|captcha|アクセスが制限/.test(visible.slice(0,1800)));
        if(challenge)return {challenge:true,title};
        // Only program-related rows and text are transferred to the extension tab.
        // No cookies, form values, full DOM, credentials, or scripts are read.
        const rows=[];
        let started=false;
        for(const tr of document.querySelectorAll("tr")){
          if(tr.querySelector("tr"))continue;
          const text=[...tr.cells].map(c=>c.innerText).join(" ").trim();
          if(!text)continue;
          if(/^会場名\s/.test(text)){rows.push({text,links:[]});continue;}
          if(candidate.test(text)&&!/^日時\s/.test(text))started=true;
          if(!started)continue;
          if(/^(?:講演時間\s*$|問合先と今後の予定|Last modified:)/i.test(text))break;
          const links=[...tr.querySelectorAll("a[href]")].map(a=>a.href).filter(h=>h.startsWith("https://ken.ieice.org/ken/paper/"));
          rows.push({text,links});
        }
        const lines=visible.split(/\r?\n/);
        const first=lines.findIndex(l=>candidate.test(l)&&!/^(?:日時|\s*\d{4}年)/.test(l.trim()));
        const end=lines.findIndex((l,i)=>i>first&&/^(?:講演時間\s*$|問合先と今後の予定|Last modified:)/i.test(l.trim()));
        const venueIndex=lines.findIndex(l=>/^会場名(?:\s|$)/.test(l.trim()));
        const venue=venueIndex>=0?(lines[venueIndex].trim()==="会場名"?"会場名 "+(lines[venueIndex+1]||""):lines[venueIndex]):"";
        const visibleText=venue+"\n"+(first>=0?lines.slice(first,end>=0?end:undefined).join("\n"):"");
        return {title,rows,visibleText};
      }
    });
    if(data?.challenge)throw Error("公式ページで認証が必要です。「公式ページを表示」で通常の認証を行い、戻って再読込してください。");
    if(!data)throw Error("対象ページを読み取れませんでした。");
    const result=window.KenApp.render(data);
    if(!result.sessions.length){
      setStatus("セッションを検出できませんでした。公式ページの表示を確認してください。取得したプログラム候補行："+data.rows.length+"。");
      return;
    }
    setStatus("読み込み完了。公式ページの件数と照合してください。");
  }
  async function run(task){
    if(busy)return;
    busy=true;$("loadUrl").disabled=true;$("retryRead").disabled=true;
    try{await task();}catch(e){setStatus("読み込み不可："+e.message);}
    finally{busy=false;$("loadUrl").disabled=false;$("retryRead").disabled=false;}
  }
  $("loadUrl").addEventListener("click",()=>run(async()=>{
    const url=validate($("ieiceUrl").value);
    window.KenApp.clear();
    setStatus("公式ページをChromeで開いています…");
    const tab=await chrome.tabs.create({url,active:false});
    targetTabId=tab.id;
    await waitForLoad(tab.id);await readPage();
  }));
  $("retryRead").addEventListener("click",()=>run(async()=>{
    setStatus("表示済みの公式ページを読み取っています…");
    await readPage();
  }));
  $("openTarget").addEventListener("click",async()=>{
    try{
      if(targetTabId!==null){await chrome.tabs.update(targetTabId,{active:true});}
      else{const t=await chrome.tabs.create({url:validate($("ieiceUrl").value),active:true});targetTabId=t.id;}
    }catch(e){setStatus(e.message);}
  });
  $("ieiceUrl").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();$("loadUrl").click();}});
})();
