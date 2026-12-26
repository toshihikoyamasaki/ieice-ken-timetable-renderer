
(() => {
  "use strict";

  const CONFIG = { slotMinutes: 1, rowHeightPx: 2.1 };

  const $ = (id) => document.getElementById(id);
  const sourceEl = $("source");
  const statusEl = $("status");
  const outputEl = $("output");
  let lastParsedProgram = null;

  const escapeHtml = (s) => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const minToTime = min => String(Math.floor(min/60)).padStart(2,"0")+":"+String(min%60).padStart(2,"0");

  const maxParallel = (sessions) => {
    const points = [];
    for (const s of sessions) { points.push({t:s.startMin,d:1}); points.push({t:s.endMin,d:-1}); }
    points.sort((a,b) => a.t - b.t || a.d - b.d);
    let cur = 0, max = 0;
    for (const p of points) { cur += p.d; max = Math.max(max, cur); }
    return max;
  };

  const roomSort = (a, b) => {
    const ma = a.match(/^([A-Z])(\d+)$/i), mb = b.match(/^([A-Z])(\d+)$/i);
    if (ma && mb) {
      const la = ma[1].toUpperCase(), lb = mb[1].toUpperCase();
      if (la !== lb) return la.localeCompare(lb);
      return Number(ma[2]) - Number(mb[2]);
    }
    return a.localeCompare(b, "ja");
  };


  const createPdfExportHtml = (sessions, breaks, dates, globalVenue) => {
    return `<section class="pdf-export" aria-label="PDF出力用プログラム">${dates.map((date) => {
      const daySessions = sessions
        .filter((s) => s.date === date)
        .sort((a, b) => a.startMin - b.startMin || roomSort(a.room, b.room));
      const rooms = [...new Set(daySessions.map((s) => s.room))].sort(roomSort);
      const roomFullByShort = Object.create(null);
      for (const s of daySessions) roomFullByShort[s.room] = s.roomFull;
      const minTime = Math.floor(Math.min(...daySessions.map((s) => s.startMin)) / 30) * 30;
      const maxTime = Math.ceil(Math.max(...daySessions.map((s) => s.endMin)) / 30) * 30;
      const slot = CONFIG.slotMinutes;
      const rowsCount = Math.ceil((maxTime - minTime) / slot);
      const gridCols = `18mm repeat(${rooms.length}, minmax(0, 1fr))`;
      const gridRows = `8mm repeat(${rowsCount}, minmax(0, 1fr))`;
      const roomHeaders = rooms.map((room, idx) => `<div class="pdf-room-head" style="grid-column:${idx+2}; grid-row:1;">${escapeHtml(room)}${roomFullByShort[room] && roomFullByShort[room] !== room ? `<br><span>${escapeHtml(roomFullByShort[room])}</span>` : ""}</div>`).join("");
      const timeLabels = [];
      for (let t = minTime; t < maxTime; t += 30) {
        const row = Math.floor((t - minTime) / slot) + 2;
        const span = Math.max(1, Math.floor(30 / slot));
        timeLabels.push(`<div class="pdf-time-cell" style="grid-column:1; grid-row:${row} / span ${span};">${escapeHtml(minToTime(t))}</div>`);
      }
      const bgCells = rooms.map((_, roomIdx) => Array.from({ length: Math.ceil(rowsCount/30) }, (_, rowIdx) => `<div class="pdf-bg-cell" style="grid-column:${roomIdx+2}; grid-row:${rowIdx*30+2} / span ${Math.min(30,rowsCount-rowIdx*30)};"></div>`).join("")).join("");
      const sessionCards = daySessions.map((s) => {
        const col = rooms.indexOf(s.room) + 2;
        const rowStart = Math.floor((s.startMin - minTime) / slot) + 2;
        const rowSpan = Math.max(1, Math.ceil((s.endMin - s.startMin) / slot));
        const talkLines = s.talks.slice(0, 4).map((t) => `<div class="pdf-session-talk">${escapeHtml(t.start)}-${escapeHtml(t.end)} ${t.number ? `(${escapeHtml(t.number)}) ` : ""}${escapeHtml(t.title || "")}</div>`).join("");
        const more = s.talks.length > 4 ? `<div class="pdf-session-talk">…ほか ${s.talks.length - 4} 件</div>` : "";
        return `<article class="pdf-session" style="grid-column:${col}; grid-row:${rowStart} / span ${rowSpan};"><div class="pdf-session-time">${escapeHtml(s.start)}-${escapeHtml(s.end)}</div><div class="pdf-session-title">${escapeHtml(s.title)}</div>${s.chair ? `<div class="pdf-session-chair">座長: ${escapeHtml(s.chair)}</div>` : ""}${talkLines}${more}</article>`;
      }).join("");
      const dayBreaks = breaks.filter((b) => (!b.date || b.date === date) && b.startMin >= minTime && b.endMin <= maxTime);
      const breakCards = dayBreaks.map((b) => {
        const targetRooms = rooms.includes(b.room) ? [b.room] : [];
        const rowStart = Math.floor((b.startMin - minTime) / slot) + 2;
        const rowSpan = Math.max(1, Math.ceil((b.endMin - b.startMin) / slot));
        return targetRooms.map((room) => `<div class="pdf-break" style="grid-column:${rooms.indexOf(room)+2}; grid-row:${rowStart} / span ${rowSpan};">${escapeHtml(b.start)}-${escapeHtml(b.end)} ${escapeHtml(b.title)}</div>`).join("");
      }).join("");
      return `<section class="pdf-day"><div class="pdf-title-row"><h1>${escapeHtml(date)} プログラム</h1><div class="pdf-meta">${rooms.length} 部屋 / ${daySessions.length} セッション / ${daySessions.reduce((a,s)=>a+s.talks.length,0)} 発表<br>${escapeHtml(minToTime(minTime))}-${escapeHtml(minToTime(maxTime))}${globalVenue ? `<br>${escapeHtml(globalVenue)}` : ""}</div></div><div class="pdf-grid" style="grid-template-columns:${gridCols}; grid-template-rows:${gridRows};"><div class="pdf-time-head" style="grid-column:1; grid-row:1;">時刻</div>${roomHeaders}${timeLabels.join("")}${bgCells}${breakCards}${sessionCards}</div><p class="pdf-export-note">Timetable Viewer for IEICE KEN（非公式）で生成。1日分を1ページに収めるため、長い発表タイトルは省略表示される場合があります。</p></section>`;
    }).join("")}</section>`;
  };

  const renderTimetable = ({ sessions, breaks, globalVenue, rowCount, warnings=[] }) => {
    outputEl.innerHTML = "";
    if (!sessions.length) {
      statusEl.innerHTML = `<span class="error">セッションを検出できませんでした。</span>\nHTML(simple) または TEXT の本文全体を貼り付けてください。読み取った行数: ${rowCount}`;
      return;
    }

    sessions.forEach((s, i) => {
      s.uid = `session-${i + 1}`;
    });

    const dates = [...new Set(sessions.map((s) => s.date))];
    const summaryHtml = dates.map((date) => {
      const daySessions = sessions.filter((s) => s.date === date);
      const rooms = [...new Set(daySessions.map((s) => s.room))].sort(roomSort);
      const minStart = Math.min(...daySessions.map((s) => s.startMin));
      const maxEnd = Math.max(...daySessions.map((s) => s.endMin));
      return `<div class="summary-card">${escapeHtml(date)}<strong>${maxParallel(daySessions)} 並列</strong>${rooms.length} 部屋: ${rooms.map(escapeHtml).join(", ")}<br>${daySessions.length} セッション / ${escapeHtml(minToTime(minStart))}-${escapeHtml(minToTime(maxEnd))}</div>`;
    }).join("");

    const tabsHtml = dates.map((date, i) => `<button class="tab" type="button" data-date="${escapeHtml(date)}" aria-selected="${i === 0 ? "true" : "false"}">${escapeHtml(date)}</button>`).join("");

    const dayHtml = dates.map((date, dateIndex) => {
      const daySessions = sessions.filter((s) => s.date === date).sort((a,b) => a.startMin - b.startMin || roomSort(a.room, b.room));
      const rooms = [...new Set(daySessions.map((s) => s.room))].sort(roomSort);
      const roomFullByShort = Object.create(null);
      for (const s of daySessions) roomFullByShort[s.room] = s.roomFull;
      const minTime = Math.floor(Math.min(...daySessions.map((s) => s.startMin)) / 30) * 30;
      const maxTime = Math.ceil(Math.max(...daySessions.map((s) => s.endMin)) / 30) * 30;
      const rowsCount = Math.ceil((maxTime - minTime) / CONFIG.slotMinutes);
      const gridCols = `86px repeat(${rooms.length}, minmax(245px, 1fr))`;
      const gridRows = `52px repeat(${rowsCount}, ${CONFIG.rowHeightPx}px)`;
      const roomHeaders = rooms.map((room, idx) => `<div class="room-head" style="grid-column:${idx+2}; grid-row:1;">${escapeHtml(KenParser.shortRoom(room))}${KenParser.shortRoom(room)!==room?`<span class="room-sub">${escapeHtml(room)}</span>`:""}</div>`).join("");
      const timeLabels = [];
      for (let t = minTime; t < maxTime; t += 30) {
        const row = Math.floor((t - minTime) / CONFIG.slotMinutes) + 2;
        const span = Math.max(1, Math.floor(30 / CONFIG.slotMinutes));
        timeLabels.push(`<div class="time-label" style="grid-column:1; grid-row:${row} / span ${span};">${escapeHtml(minToTime(t))}</div>`);
      }
      const bgCells = rooms.map((_, roomIdx) => Array.from({length:Math.ceil(rowsCount/30)}, (_, rowIdx) => `<div class="bg-cell" style="grid-column:${roomIdx+2}; grid-row:${rowIdx*30+2} / span ${Math.min(30,rowsCount-rowIdx*30)};"></div>`).join("")).join("");
      const sessionCards = daySessions.map((s, sessionIndex) => {
        const col = rooms.indexOf(s.room) + 2;
        const rowStart = Math.floor((s.startMin - minTime) / CONFIG.slotMinutes) + 2;
        const rowSpan = Math.max(1, Math.ceil((s.endMin - s.startMin) / CONFIG.slotMinutes));
        const talksHtml = s.talks.length ? `<div class="session-hint">${s.talks.length}件の発表：マウスを重ねて表示 / クリックで論文リストへ</div><div class="talks">${s.talks.map((t) => { const titleHtml = t.link ? `<a class="talk-link" href="${escapeHtml(t.link)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t.title)}</a>` : escapeHtml(t.title); return `<div class="talk"><div><span class="talk-time">${escapeHtml(t.start)}-${escapeHtml(t.end)}</span>${t.type ? `<span class="talk-type">${escapeHtml(t.type)}</span>` : ""}${t.number ? `<span>(${escapeHtml(t.number)})</span>` : ""}${t.link ? `<span class="paper-link-note">論文ページ↗</span>` : ""}</div><div>${titleHtml}</div></div>`; }).join("")}</div>` : `<div class="session-hint">発表情報なし</div>`;
        return `<article class="session" id="card-${escapeHtml(s.uid)}" data-session-id="${escapeHtml(`${date}-${sessionIndex}`)}" data-paper-target="paper-${escapeHtml(s.uid)}" role="button" tabindex="0" style="grid-column:${col}; grid-row:${rowStart} / span ${rowSpan};" title="${escapeHtml(`${s.start}-${s.end} ${s.title} / ${s.talks.length}件の発表。クリックで下部の論文リストへ移動`)}"><div class="session-time">${escapeHtml(s.start)}-${escapeHtml(s.end)}</div><div class="session-title">${escapeHtml(s.title)}</div>${s.chair ? `<div class="chair">座長: ${escapeHtml(s.chair)}</div>` : ""}${talksHtml}</article>`;
      }).join("");
      const dayBreaks = breaks.filter((b) => (!b.date || b.date === date) && b.startMin >= minTime && b.endMin <= maxTime);
      const breakCards = dayBreaks.map((b) => {
        const targetRooms = rooms.includes(b.room) ? [b.room] : [];
        const rowStart = Math.floor((b.startMin - minTime) / CONFIG.slotMinutes) + 2;
        const rowSpan = Math.max(1, Math.ceil((b.endMin - b.startMin) / CONFIG.slotMinutes));
        return targetRooms.map((room) => `<div class="break" style="grid-column:${rooms.indexOf(room)+2}; grid-row:${rowStart} / span ${rowSpan};">${escapeHtml(b.start)}-${escapeHtml(b.end)} ${escapeHtml(b.title)}</div>`).join("");
      }).join("");
      return `<div class="day ${dateIndex === 0 ? "active" : ""}" data-date="${escapeHtml(date)}"><div class="scroll"><div class="grid" style="grid-template-columns:${gridCols}; grid-template-rows:${gridRows};"><div class="time-head" style="grid-column:1; grid-row:1;">時刻</div>${roomHeaders}${timeLabels.join("")}${bgCells}${breakCards}${sessionCards}</div></div></div>`;
    }).join("");

    const paperListHtml = `
      <section class="paper-list" aria-label="セッション別論文リスト">
        <h2>セッション別 論文リスト</h2>
        <p class="paper-meta">上のタイムテーブルのセッション枠をクリックすると、対応するセッションの論文リストへ移動します。HTMLから /ken/paper/... の論文詳細ページを検出できた論文は、項目クリックでIEICEの当該論文ページを新しいタブで開きます。</p>
        ${dates.map((date) => {
          const daySessions = sessions
            .filter((s) => s.date === date)
            .sort((a,b) => a.startMin - b.startMin || roomSort(a.room, b.room));
          return `
            <section class="paper-date">
              <h3>${escapeHtml(date)}</h3>
              ${daySessions.map((s) => `
                <article class="paper-session" id="paper-${escapeHtml(s.uid)}">
                  <div class="paper-session-head">
                    <span class="paper-session-time">${escapeHtml(s.start)}-${escapeHtml(s.end)}</span>
                    <span class="paper-session-room">${escapeHtml(s.room)}${s.roomFull && s.roomFull !== s.room ? ` / ${escapeHtml(s.roomFull)}` : ""}</span>
                    <span class="paper-session-title">${escapeHtml(s.title)}</span>
                  </div>
                  ${s.chair ? `<div class="paper-session-chair">座長: ${escapeHtml(s.chair)}</div>` : ""}
                  <div class="paper-items">
                    ${s.talks.length ? s.talks.map((t) => {
                      const inner = `<div><span class="paper-time">${escapeHtml(t.start)}-${escapeHtml(t.end)}</span>${t.type ? `<span class="paper-type">${escapeHtml(t.type)}</span>` : ""}${t.number ? `<div>(${escapeHtml(t.number)})</div>` : ""}${t.link ? `<div class="paper-link-note">論文ページ↗</div>` : `<div class="paper-no-link">リンク未検出</div>`}</div><div class="paper-title">${escapeHtml(t.title || "タイトル未検出")}</div>`;
                      return t.link
                        ? `<a class="paper-item" href="${escapeHtml(t.link)}" target="_blank" rel="noopener noreferrer">${inner}</a>`
                        : `<div class="paper-item">${inner}</div>`;
                    }).join("") : `<div class="paper-item"><div class="paper-time">—</div><div class="paper-title">発表情報を検出できませんでした。</div></div>`}
                  </div>
                  <a class="paper-back" href="#card-${escapeHtml(s.uid)}">↑ タイムテーブル上のセッションへ戻る</a>
                </article>
              `).join("")}
            </section>
          `;
        }).join("")}
      </section>
    `;

    const pdfExportHtml = createPdfExportHtml(sessions, breaks, dates, globalVenue);
    statusEl.textContent = `検出結果: ${sessions.length} セッション、${sessions.reduce((a,s)=>a+s.talks.length,0)} 発表、リンク検出 ${sessions.reduce((a,s)=>a+s.talks.filter(t=>t.link).length,0)} 件、${breaks.length} 休憩。読み取った行数: ${rowCount}` + (warnings.length?"\n注意："+[...new Set(warnings)].join(" / "):"");
    outputEl.innerHTML = `<div class="summary">${summaryHtml}</div><div class="tabs">${tabsHtml}</div><div class="toolbar"><button type="button" data-action="open-all">表示中の日付の発表を開く</button><button type="button" data-action="close-all">全発表を閉じる</button><button type="button" data-action="print-pdf">PDF出力（1日1ページ）</button></div>${dayHtml}${paperListHtml}${pdfExportHtml}<details class="raw-debug"><summary>検出したセッション一覧</summary><pre>${escapeHtml(JSON.stringify(sessions.map(s => ({date:s.date, room:s.room, roomFull:s.roomFull, start:s.start, end:s.end, title:s.title, talks:s.talks.length, links:s.talks.filter(t=>t.link).length})), null, 2))}</pre></details>`;

    outputEl.querySelectorAll(".tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        const date = btn.dataset.date;
        outputEl.querySelectorAll(".tab").forEach((b) => b.setAttribute("aria-selected", String(b === btn)));
        outputEl.querySelectorAll(".day").forEach((day) => day.classList.toggle("active", day.dataset.date === date));
      });
    });
    outputEl.querySelectorAll(".paper-back").forEach(link=>link.addEventListener("click",e=>{
      e.preventDefault();
      const target=document.getElementById(link.getAttribute("href").slice(1));
      const day=target?.closest(".day");
      if(!day)return;
      [...outputEl.querySelectorAll(".tab")].find(btn=>btn.dataset.date===day.dataset.date)?.click();
      target.scrollIntoView({behavior:"smooth",block:"center"});target.focus({preventScroll:true});
    }));
    const jumpToPaper = (card) => {
      const targetId = card.dataset.paperTarget;
      const target = targetId ? document.getElementById(targetId) : null;
      if (!target) return;
      target.scrollIntoView({ behavior: "smooth", block: "start" });
      outputEl.querySelectorAll(".paper-session.flash").forEach((el) => el.classList.remove("flash"));
      target.classList.add("flash");
      window.setTimeout(() => target.classList.remove("flash"), 1600);
    };
    outputEl.querySelectorAll(".session").forEach((card) => {
      card.addEventListener("click", (e) => { if(e.target.closest("a"))return; e.stopPropagation(); jumpToPaper(card); });
      card.addEventListener("keydown", (e) => {
        if (e.target===card && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); jumpToPaper(card); }
      });
    });
    outputEl.querySelector('[data-action="open-all"]')?.addEventListener("click", () => outputEl.querySelectorAll(".day.active .session").forEach((card) => card.classList.add("open")));
    outputEl.querySelector('[data-action="close-all"]')?.addEventListener("click", () => outputEl.querySelectorAll(".session.open").forEach((card) => card.classList.remove("open")));
    outputEl.querySelector('[data-action="print-pdf"]')?.addEventListener("click", () => {
      window.print();
    });
  };

  function clear(){
    sourceEl.value=""; lastParsedProgram=null; outputEl.replaceChildren();
    statusEl.textContent="URLを入力するか、サンプルを表示してください。";
  }
  function render(input){
    lastParsedProgram=KenParser.parse(input);
    renderTimetable(lastParsedProgram);return lastParsedProgram;
  }
  window.KenApp={render,clear};
  $("renderBtn").addEventListener("click",()=>{
    const input=sourceEl.value.trim();
    if(!input){clear();return;}
    try{render(input);}catch(e){statusEl.textContent="解析エラー："+e.message;outputEl.replaceChildren();}
  });
  $("clearBtn").addEventListener("click",clear);
  $("clearResult").addEventListener("click",clear);
  $("sampleBtn").addEventListener("click",()=>{
    window.KenApp.clear();
    render(window.KenSample);
    $("urlStatus").textContent="サンプル表示中（架空のプログラム）";
  });
  document.addEventListener("click",e=>{
    if(!outputEl.contains(e.target))outputEl.querySelectorAll(".session.open").forEach(c=>c.classList.remove("open"));
  });
})();
