// Parse only program data; never insert source HTML into the rendered page.
(() => {
"use strict";
const one = s => String(s ?? "").replace(/\u00a0/g," ").replace(/\s+/g," ").trim();
const norm = s => one(String(s ?? "").replace(/[０-９：]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xfee0)));
const dateRe = /^(?:\d{4}年\s*)?(\d{1,2})月\s*(\d{1,2})日\s*[（(]([月火水木金土日](?:曜(?:日)?)?)[)）]/;
const rangeRe = /(?<!\d)(\d{1,2}):(\d{2})\s*[-－–—〜～−]\s*(\d{1,2}):(\d{2})(?!\d)/;
const numberRe = /^[（(]\s*(\d+)\s*[)）]/;
const chairRe = /(?:座長|司会|Chair)\s*[:：]/i;
const stopRe = /^(?:講演時間\s*$|問合先と今後の予定|Last modified:|ご注意：)/i;
const breakRe = /^(?:昼\s*)?(?:休憩|質疑応答|昼食|Break|Lunch|Discussion)(?:\s|[（(]|$)/i;
const roomHint = /(?:会場|講義室|会議室|教室|研修室|ホール|棟|の間|室|Room|Hall|[A-Z]\d{1,4}[A-Z]?$|^\d{1,4}$)/i;
const timeLabel = n => String(Math.floor(n/60)).padStart(2,"0")+":"+String(n%60).padStart(2,"0");
function range(s) {
  const m=norm(s).match(rangeRe);
  if(!m) return null;
  const [h,a,H,b]=m.slice(1).map(Number);
  const startMin=h*60+a,endMin=H*60+b;
  if(h>23||H>24||a>59||b>59||(H===24&&b!==0)||endMin<=startMin) return null;
  return {raw:m[0],start:timeLabel(startMin),end:timeLabel(endMin),startMin,endMin,index:m.index};
}
function date(s) {
  const m=norm(s).match(dateRe);
  return m ? {raw:m[0],label:Number(m[1])+"月"+Number(m[2])+"日("+m[3][0]+")"} : null;
}
function safePaper(href) {
  const h=String(href||"").trim();
  if(!h) return "";
  try {
    const u=new URL(/^paper\//i.test(h)?"/ken/"+h:h,"https://ken.ieice.org/ken/program/index.php");
    if(u.protocol!=="https:"||u.hostname!=="ken.ieice.org"||u.port||u.username||u.password||
      !/^\/ken\/paper\/[^/]+\/?$/.test(u.pathname)||/preview|download|\.pdf$|pdfDL/i.test(u.pathname+u.search)) return "";
    return u.href;
  } catch {return "";}
}
const linksOf = el => [...el.querySelectorAll("a[href]")].map(a=>safePaper(a.getAttribute("href"))).filter(Boolean);
function rowText(el) {
  // textContent on detached HTML often joins adjacent cells and BR elements without whitespace.
  if(el.cells) return [...el.cells].map(c=>partText(c)).join(" ");
  return partText(el);
}
function partText(el) {
  const clone=el.cloneNode(true);
  clone.querySelectorAll("script,style,template,noscript,iframe,object,embed,form").forEach(e=>e.remove());
  clone.querySelectorAll("br").forEach(e=>e.replaceWith(" "));
  return one(clone.textContent);
}
function textRows(input) {
  return String(input||"").split(/\r?\n/).map(text=>({text:one(text),links:[...(text.match(/https:\/\/[^\s<>"']+/g)||[])].map(safePaper).filter(Boolean)})).filter(r=>r.text);
}
function sourceRows(input) {
  // Template content remains inert: no scripts, images or other remote assets loaded.
  const template=document.createElement("template"); template.innerHTML=input;
  const root=template.content;
  root.querySelectorAll("script,style,noscript,iframe,object,embed,form").forEach(e=>e.remove());
  const rows=[...root.querySelectorAll("tr")].filter(r=>!r.querySelector("tr")).map(r=>({text:rowText(r),links:linksOf(r)})).filter(r=>r.text);
  const blocks=[...root.querySelectorAll("br")]; blocks.forEach(e=>e.replaceWith("\n"));
  root.querySelectorAll("td,th").forEach(e=>e.append(" "));
  root.querySelectorAll("div,p,tr,li,pre,h1,h2,h3,h4").forEach(e=>e.append("\n"));
  return {rows,visibleText:root.textContent||""};
}
function trailingRoom(label) {
  const m=label.match(/[（(]([^()（）]+)[)）]\s*$/);
  // A trailing room may be an arbitrary name, e.g. "さくら". Keep it even without a room keyword.
  return m ? {room:m[1].trim(),title:one(label.slice(0,m.index))} : {room:"",title:label};
}
function shortRoom(room) {
  const m=room.match(/([A-Z]\d{1,4}[A-Z]?)$/i);
  return m?m[1].toUpperCase():room;
}
function venueFrom(rows,visible) {
  for(const r of rows) {
    const m=norm(r.text).match(/^会場名\s*[:：]?\s+(.+)/);
    if(m)return m[1];
  }
  const match=String(visible||"").match(/(?:^|\n)\s*会場名[ \t：:]*(?:\n\s*)?([^\n]+)/);
  return match?one(match[1]):"";
}
function header(s) {
  const d=date(s),t=range(s);
  if(!d||!t)return null;
  const tail=norm(s).slice(d.raw.length).trim();
  const r=range(tail);
  if(!r)return null;
  let before=tail.slice(0,r.index).replace(/^\s*(午前|午後|朝|夕方|夜)\s*/,"");
  const ch=before.match(chairRe);
  const chair=ch?one(before.slice(ch.index+ch[0].length)):"";
  let title=one(ch?before.slice(0,ch.index):before).replace(/\[変更あり\]/g,"").trim();
  if(!title)return null; // event-wide dates are not sessions
  const rr=trailingRoom(title);
  return {date:d.label,title:rr.title||title,chair,roomFull:rr.room,explicitRoom:!!rr.room,
    start:t.start,end:t.end,startMin:t.startMin,endMin:t.endMin,talks:[]};
}
function coalesce(rows) {
  const out=[];
  for(let i=0;i<rows.length;i++) {
    let r={text:norm(rows[i].text),links:[...(rows[i].links||[])]};
    if(!r.text)continue;
    // Session headers or numbered talks can be split across table rows/visible lines.
    if(date(r.text)||numberRe.test(r.text)) {
      while(!range(r.text)&&i+1<rows.length) {
        const n=norm(rows[i+1].text);
        if(date(n)||numberRe.test(n)||stopRe.test(n)||/^(?:日時|会場名|議題)\b/.test(n))break;
        if(r.text.length>1000)break;
        if(date(r.text)&&/^\d{4}年/.test(r.text)&&range(n)&&!chairRe.test(r.text)&&!/[午前午後]/.test(r.text))break;
        r.text+=" "+n;r.links.push(...(rows[++i].links||[]));
      }
      // A multiline talk can contain title/authors on subsequent lines.
      if(numberRe.test(r.text)&&range(r.text)) {
        while(i+1<rows.length) {
          const n=norm(rows[i+1].text);
          if(date(n)||numberRe.test(n)||range(n)||stopRe.test(n)||/^(?:日時|会場名|議題|講演時間|問合先)/.test(n)||r.text.length>4000)break;
          r.text+=" "+n;r.links.push(...(rows[++i].links||[]));
        }
      }
    }
    out.push(r);
  }
  return out;
}
function parseRows(rows,venue){
  const sessions=[],breaks=[],warnings=[];
  let current=null;
  for(const row of coalesce(rows)){
    const s=row.text;
    if(stopRe.test(s)&&current)break;
    const h=header(s);
    if(h){sessions.push(h);current=h;continue;}
    if(!current)continue;
    const t=range(s);if(!t)continue;
    const nm=s.match(numberRe);
    const after=one(s.slice(t.index+t.raw.length)).replace(/^\[変更あり\]\s*/,"");
    if(nm) {
      const type=one(s.slice(nm[0].length,t.index)).replace(/\[変更あり\]/g,"").trim();
      if(t.startMin<current.startMin||t.endMin>current.endMin){warnings.push("発表("+nm[1]+")の時間がセッション範囲外です。原本を確認してください。");continue;}
      const title=after.replace(/\[(?:Preview|変更あり)\]/gi,"").replace(/\s+[A-Z][A-Z0-9-]*\d{4}-\d+\b/g,"").trim();
      current.talks.push({number:nm[1],type,start:t.start,end:t.end,startMin:t.startMin,endMin:t.endMin,title,link:(row.links||[]).map(safePaper).find(Boolean)||""});
    }else if(t.index===0&&breakRe.test(after)){
      // Q&A inside a session belongs to its duration, not a separate competing block.
      if(t.startMin>=current.startMin&&t.endMin<=current.endMin)continue;
      const m=after.match(/[（(]([^()（）]+)[)）]/);
      const explicit=m&&roomHint.test(m[1])?m[1]:"";
      breaks.push({date:current.date,roomFull:explicit||current.roomFull,session:current,
        title:after.startsWith("昼")?"昼休憩":after.match(breakRe)?.[0].trim()||"休憩",
        start:t.start,end:t.end,startMin:t.startMin,endMin:t.endMin});
    }
  }
  // Explicit room keys remain full-length to avoid conflating identical codes in different buildings.
  const hasRooms=sessions.some(s=>s.explicitRoom);
  for(const s of sessions){
    s.roomFull=s.roomFull||(!hasRooms?venue:"")||"会場未指定";
    s.room=s.roomFull;
  }
  for(const b of breaks){
    const matches=sessions.filter(s=>s.date===b.date&&(s.roomFull===b.roomFull||shortRoom(s.roomFull)===b.roomFull));
    b.room=matches.length===1||new Set(matches.map(s=>s.room)).size===1?matches[0].room:(b.roomFull?b.roomFull:b.session.room);
    delete b.session;
  }
  return {sessions,breaks,warnings,globalVenue:venue,rowCount:rows.length};
}
function parse(input){
  const data=typeof input==="object"&&input!==null?input:
    /<\s*(?:html|body|table|tr|td|div|p|br|pre)\b/i.test(input)?sourceRows(input):{rows:[],visibleText:input};
  const rows=data.rows||[], visible=data.visibleText||"";
  const venue=venueFrom(rows,visible);
  const a=parseRows(rows,venue), b=parseRows(textRows(visible),venue);
  const count=x=>x.sessions.reduce((a,s)=>a+s.talks.length,0);
  // Prefer table rows for preserving links, but fall back to visible text if it detects more content.
  let result=b.sessions.length>a.sessions.length||(b.sessions.length===a.sessions.length&&count(b)>count(a))?b:a;
  // A text fallback can recover explicit paper links only from an unambiguous numbered row.
  const linked=coalesce(rows).filter(r=>numberRe.test(r.text)&&range(r.text)&&r.links?.some(safePaper));
  for(const s of result.sessions)for(const t of s.talks)if(!t.link){
    const matches=linked.filter(r=>r.text.match(numberRe)?.[1]===t.number&&range(r.text)?.startMin===t.startMin&&range(r.text)?.endMin===t.endMin);
    if(matches.length===1)t.link=matches[0].links.map(safePaper).find(Boolean)||"";
  }
  if(result===b&&b.sessions.length)result.warnings.push("表示テキストから解析しました。元ページと件数をご確認ください。");
  if(result.sessions.some(s=>!s.talks.length))result.warnings.push("発表一覧を検出できないセッションがあります。");
  if(result.sessions.some(s=>s.room==="会場未指定"))result.warnings.push("会場未指定のセッションがあります。");
  for(const s of result.sessions)if(result.sessions.some(o=>o!==s&&o.date===s.date&&o.room===s.room&&s.startMin<o.endMin&&o.startMin<s.endMin)){
    result.warnings.push("同じ会場の時間が重複しています。会場名・時間を原本で確認してください。");break;
  }
  return result;
}
window.KenParser={parse,safePaper,shortRoom};
})();
