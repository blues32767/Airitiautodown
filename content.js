(() => {
  const hrefNow = (window.location.href || "").toLowerCase();
  const hostNow = (window.location.hostname || "").toLowerCase();
  if (!hrefNow.includes("airitilibrary") && !hostNow.includes("airitilibrary")) {
    return;
  }

  const STORAGE_HIDE_KEY = "airiti_panel_hidden_v1";
  const STORAGE_POS_KEY = "airiti_panel_pos_v1";
  let isRunning = false;
  let countTimer = null;

  function sanitizeFilename(name) {
    return (name || "")
      .replace(/[\\/:*?"<>|]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function getBatchDownloadIconSVG() {
    return `
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M12 3v12"></path>
        <path d="m7 10 5 5 5-5"></path>
        <path d="M5 19h14"></path>
        <path d="M8 15H5a2 2 0 0 0-2 2v2a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-2a2 2 0 0 0-2-2h-3" opacity="0.45"></path>
      </svg>
    `;
  }

  // 計算固定在 .ustyle_goTop 正上方、不重疊且同尺寸的位置
  function getPosAboveGoTop(fallbackSize = 44) {
    const goTopEl = document.querySelector(".ustyle_goTop");
    const sideContainer = document.querySelector(".sideBtnContainer");

    if (goTopEl) {
      const rect = goTopEl.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const size = Math.round(Math.min(rect.width, rect.height));
        const gap = 8;
        const left = Math.round(rect.left + (rect.width - size) / 2);
        const top = Math.max(8, Math.round(rect.top - size - gap));
        return { left, top, size };
      }
    }

    if (sideContainer) {
      const sRect = sideContainer.getBoundingClientRect();
      if (sRect.width > 0) {
        const size = fallbackSize;
        const left = Math.round(sRect.left + (sRect.width - size) / 2);
        const top = Math.max(8, Math.round(sRect.top - size - 8));
        return { left, top, size };
      }
    }

    return {
      left: Math.max(8, window.innerWidth - fallbackSize - 24),
      top: Math.max(8, window.innerHeight - fallbackSize - 120),
      size: fallbackSize
    };
  }

  function applyFixedPos(el, pos) {
    el.style.left = `${pos.left}px`;
    el.style.top = `${pos.top}px`;
    el.style.right = "auto";
    el.style.bottom = "auto";
    if (typeof pos.size === "number") {
      el.style.width = `${pos.size}px`;
      el.style.height = `${pos.size}px`;
    }
  }

  function loadSavedPanelPos() {
    try {
      const raw = localStorage.getItem(STORAGE_POS_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (typeof parsed.left === "number" && typeof parsed.top === "number") {
        return {
          left: Math.max(8, Math.min(window.innerWidth - 120, parsed.left)),
          top: Math.max(8, Math.min(window.innerHeight - 100, parsed.top))
        };
      }
    } catch (_e) {
      // 忽略儲存格式錯誤
    }
    return null;
  }

  function savePanelPos(left, top) {
    try {
      localStorage.setItem(STORAGE_POS_KEY, JSON.stringify({ left, top }));
    } catch (_e) {
      // 忽略儲存限制
    }
  }

  // 僅用於未隱藏的展開面板拖曳
  function enablePanelDragging(panelEl, handleEl) {
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let origLeft = 0;
    let origTop = 0;

    handleEl.addEventListener("mousedown", (e) => {
      if (e.button !== 0) return;
      if (e.target && e.target.closest("input, label, button")) return;

      const rect = panelEl.getBoundingClientRect();
      dragging = true;
      startX = e.clientX;
      startY = e.clientY;
      origLeft = rect.left;
      origTop = rect.top;

      document.body.style.userSelect = "none";
      e.preventDefault();
    });

    window.addEventListener("mousemove", (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      const maxLeft = Math.max(8, window.innerWidth - panelEl.offsetWidth - 8);
      const maxTop = Math.max(8, window.innerHeight - panelEl.offsetHeight - 8);
      const nextLeft = Math.max(8, Math.min(maxLeft, origLeft + dx));
      const nextTop = Math.max(8, Math.min(maxTop, origTop + dy));

      applyFixedPos(panelEl, { left: nextLeft, top: nextTop });
    });

    window.addEventListener("mouseup", () => {
      if (!dragging) return;
      dragging = false;
      document.body.style.userSelect = "";
      const rect = panelEl.getBoundingClientRect();
      savePanelPos(Math.round(rect.left), Math.round(rect.top));
    });
  }

  function createFloatingUI() {
    if (document.getElementById("airiti-downloader-panel") || !document.body) {
      return;
    }

    const panel = document.createElement("div");
    panel.id = "airiti-downloader-panel";
    panel.style.cssText = `
      position: fixed;
      z-index: 2147483647;
      width: 296px;
      background: #ffffff;
      color: #1f2937;
      border: 2px solid #1e3a8a;
      border-radius: 10px;
      box-shadow: 0 12px 28px rgba(0, 0, 0, 0.22);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans TC", sans-serif;
      font-size: 13px;
      overflow: hidden;
    `;

    panel.innerHTML = `
      <div id="airiti-drag-header" style="display:flex;align-items:center;justify-content:space-between;padding:10px 12px;background:#1e3a8a;color:#fff;cursor:move;">
        <strong style="font-size:13px;pointer-events:none;">Airiti 批次下載</strong>
        <label style="display:flex;align-items:center;gap:5px;cursor:pointer;font-size:12px;user-select:none;">
          <input type="checkbox" id="airiti-hide-toggle" style="cursor:pointer;" />
          <span>隱藏</span>
        </label>
      </div>
      <div id="airiti-panel-body" style="padding:12px;">
        <div id="airiti-selected-count" style="margin-bottom:8px;color:#0f172a;font-weight:700;">
          已勾選論文：0 篇
        </div>
        <div style="display:flex;gap:8px;margin-bottom:8px;">
          <button id="airiti-refresh-btn" type="button" style="flex:1;padding:7px 8px;border:1px solid #94a3b8;background:#f8fafc;color:#0f172a;border-radius:6px;cursor:pointer;font-size:12px;">
            重新統計
          </button>
          <button id="airiti-start-btn" type="button" style="flex:1.4;padding:7px 8px;border:none;background:#2563eb;color:#fff;border-radius:6px;cursor:pointer;font-weight:600;font-size:12px;">
            開始下載
          </button>
        </div>
        <div id="airiti-status-text" style="font-size:12px;color:#475569;line-height:1.45;word-break:break-word;">
          已就緒，勾選論文後按開始下載。
        </div>
      </div>
    `;

    const goTopPos = getPosAboveGoTop(44);
    const miniBtn = document.createElement("button");
    miniBtn.id = "airiti-mini-download-btn";
    miniBtn.type = "button";
    miniBtn.title = "Airiti 批次下載（點擊展開面板）";
    miniBtn.setAttribute("aria-label", "Airiti 批次下載");
    miniBtn.style.cssText = `
      position: fixed;
      z-index: 2147483647;
      width: ${goTopPos.size}px;
      height: ${goTopPos.size}px;
      border-radius: 50%;
      border: none;
      background: #1e3a8a;
      color: #ffffff;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
      display: none;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      padding: 0;
    `;
    miniBtn.innerHTML = getBatchDownloadIconSVG();

    document.body.appendChild(panel);
    document.body.appendChild(miniBtn);

    const savedPanelPos = loadSavedPanelPos();
    if (savedPanelPos) {
      applyFixedPos(panel, savedPanelPos);
    } else {
      applyFixedPos(panel, {
        left: Math.max(8, goTopPos.left - 252),
        top: Math.max(8, goTopPos.top - 120)
      });
    }

    const syncMiniBtnPosition = () => {
      applyFixedPos(miniBtn, getPosAboveGoTop(44));
    };

    const hideCheckbox = document.getElementById("airiti-hide-toggle");
    const dragHeader = document.getElementById("airiti-drag-header");
    const refreshBtn = document.getElementById("airiti-refresh-btn");
    const startBtn = document.getElementById("airiti-start-btn");

    const applyHideState = (hidden) => {
      hideCheckbox.checked = hidden;
      if (hidden) {
        panel.style.display = "none";
        miniBtn.style.display = "flex";
        syncMiniBtnPosition();
      } else {
        miniBtn.style.display = "none";
        panel.style.display = "block";
      }
    };

    enablePanelDragging(panel, dragHeader);

    miniBtn.addEventListener("click", () => {
      localStorage.setItem(STORAGE_HIDE_KEY, "false");
      applyHideState(false);
    });

    hideCheckbox.addEventListener("change", () => {
      localStorage.setItem(STORAGE_HIDE_KEY, String(hideCheckbox.checked));
      applyHideState(hideCheckbox.checked);
    });

    window.addEventListener("resize", () => {
      if (hideCheckbox.checked) {
        syncMiniBtnPosition();
      }
    });

    window.addEventListener("scroll", () => {
      if (hideCheckbox.checked) {
        syncMiniBtnPosition();
      }
    }, { passive: true });

    const savedHidden = localStorage.getItem(STORAGE_HIDE_KEY) === "true";
    applyHideState(savedHidden);

    refreshBtn.addEventListener("click", updateSelectedCount);
    startBtn.addEventListener("click", runBatchDownload);

    document.addEventListener(
      "change",
      (e) => {
        const target = e.target;
        if (!target || target.id === "airiti-hide-toggle") return;
        if (target.type === "checkbox" || target.getAttribute("role") === "checkbox") {
          scheduleCountUpdate();
        }
      },
      true
    );

    updateSelectedCount();
  }

  function scheduleCountUpdate() {
    if (countTimer) clearTimeout(countTimer);
    countTimer = setTimeout(() => {
      countTimer = null;
      updateSelectedCount();
    }, 150);
  }

  function isCheckedElement(el) {
    if (!el) return false;
    if (el.type === "checkbox") return Boolean(el.checked);
    if (el.getAttribute && el.getAttribute("aria-checked") === "true") return true;
    return false;
  }

  function findArticleContainer(el) {
    let curr = el.parentElement;
    for (let i = 0; i < 10 && curr && curr !== document.body; i++) {
      const downloadPoints = curr.querySelectorAll(".downloadPoint.可全文下載, .downloadPoint");
      if (downloadPoints.length === 1) {
        return curr;
      }
      if (downloadPoints.length > 1) {
        return null;
      }
      curr = curr.parentElement;
    }
    return null;
  }

  function getCheckedArticleContainers() {
    const boxes = Array.from(document.querySelectorAll('input[type="checkbox"], [role="checkbox"]')).filter(
      (el) => el.id !== "airiti-hide-toggle" && isCheckedElement(el)
    );

    const containers = [];
    const seen = new Set();

    for (const el of boxes) {
      const container = findArticleContainer(el);
      if (container && !seen.has(container)) {
        seen.add(container);
        containers.push(container);
      }
    }
    return containers;
  }

  function updateSelectedCount() {
    const countEl = document.getElementById("airiti-selected-count");
    if (!countEl) return;
    const count = getCheckedArticleContainers().length;
    countEl.textContent = `已勾選論文：${count} 篇`;
  }

  function isNoiseLine(text) {
    return /^(期刊|OpenAccess|全文下載(\s*\(\d+\s*點\))?|未授權|引用|加入書籤|授權文章|Pp\.\s*\d+|doi\s*:|若您是本文的作者.*)$/i.test(
      text
    );
  }

  function parseAuthorsOrdered(rawAuthorText) {
    if (!rawAuthorText) return "";
    const parts = rawAuthorText
      .split(/[；;\n]+/)
      .map((p) => p.replace(/\s+/g, " ").trim())
      .filter((p) => p && !isNoiseLine(p) && !p.includes("《"));

    const ordered = [];
    const seen = new Set();
    for (const part of parts) {
      if (!seen.has(part)) {
        seen.add(part);
        ordered.push(part);
      }
    }
    return ordered.join("、");
  }

  function extractMetadata(container) {
    const clone = container.cloneNode(true);
    clone.querySelectorAll(".downloadPoint, script, style").forEach((n) => n.remove());

    let title = "";
    const links = Array.from(clone.querySelectorAll("a"));
    for (const a of links) {
      const txt = (a.innerText || a.textContent || "").replace(/\s+/g, " ").trim();
      const href = (a.getAttribute("href") || "").toLowerCase();
      if (
        txt.length >= 4 &&
        !isNoiseLine(txt) &&
        !txt.startsWith("《") &&
        (href.includes("article") || href.includes("detail") || a.closest("h1,h2,h3,h4,.title,.article-title"))
      ) {
        title = txt;
        break;
      }
    }

    const lines = (clone.innerText || "")
      .split(/\r?\n/)
      .map((s) => s.replace(/\s+/g, " ").trim())
      .filter((s) => s && !isNoiseLine(s));

    if (!title && lines.length > 0) {
      title = lines[0];
    }

    const fullText = clone.innerText || "";

    let source = "";
    const bookMatch = fullText.match(/《([^》]+)》/);
    if (bookMatch) {
      source = bookMatch[1].replace(/\s+/g, " ").trim();
    }

    let year = "";
    const parenYearMatch = fullText.match(/[\(（]\s*((?:19|20)\d{2})\s*(?:[/年.-]|\)|）)/);
    if (parenYearMatch) {
      year = parenYearMatch[1];
    } else {
      const rocMatch = fullText.match(/\b(10\d|11\d)\s*年/);
      if (rocMatch) {
        year = String(Number(rocMatch[1]) + 1911);
      } else {
        const anyYear = fullText.match(/\b((?:19|20)\d{2})\b/);
        if (anyYear) year = anyYear[1];
      }
    }

    let authorRawSegment = "";
    const titleIdxInText = title ? fullText.indexOf(title) : -1;
    const sourceIdxInText = source ? fullText.indexOf(`《${source}》`) : -1;

    if (titleIdxInText !== -1 && sourceIdxInText > titleIdxInText) {
      authorRawSegment = fullText.slice(titleIdxInText + title.length, sourceIdxInText);
    } else {
      const titleIdx = lines.findIndex((l) => l === title);
      const sourceIdx = source ? lines.findIndex((l) => l.includes(`《${source}》`)) : -1;
      if (titleIdx !== -1 && sourceIdx > titleIdx + 1) {
        authorRawSegment = lines.slice(titleIdx + 1, sourceIdx).join("；");
      } else if (sourceIdx >= 1) {
        authorRawSegment = lines[sourceIdx - 1];
      }
    }

    const author =
      parseAuthorsOrdered(authorRawSegment) ||
      (lines[1] && lines[1] !== title ? parseAuthorsOrdered(lines[1]) : "");

    return {
      author: sanitizeFilename(author || "未知作者"),
      year: sanitizeFilename(year || "未知年份"),
      title: sanitizeFilename(title || "未命名論文"),
      source: sanitizeFilename(source || "未知期刊來源")
    };
  }

  function buildTargetFilename(meta) {
    return `${meta.author}(${meta.year})，${meta.title}，${meta.source}.pdf`;
  }

  function findDownloadTrigger(container) {
    const point = container.querySelector(".downloadPoint.可全文下載, .downloadPoint");
    if (point) {
      return point.querySelector("a, button") || point;
    }

    const nodes = Array.from(container.querySelectorAll("a, button, span, div"));
    for (const el of nodes) {
      const txt = (el.textContent || "").replace(/\s+/g, " ").trim();
      if (txt.includes("全文下載") && !txt.includes("取消")) {
        return el.closest("a, button, .downloadPoint") || el;
      }
    }
    return null;
  }

  async function waitForConfirmButton(timeoutMs = 3500) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const okBtn = document.getElementById("_TextDownloadWindow_ok");
      if (okBtn && okBtn.offsetParent !== null) {
        return okBtn;
      }
      await sleep(120);
    }
    return document.getElementById("_TextDownloadWindow_ok");
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async function runBatchDownload() {
    if (isRunning) return;
    const statusEl = document.getElementById("airiti-status-text");
    const startBtn = document.getElementById("airiti-start-btn");
    const items = getCheckedArticleContainers();

    if (items.length === 0) {
      statusEl.textContent = "目前沒有偵測到已勾選的論文。";
      return;
    }

    isRunning = true;
    startBtn.disabled = true;
    startBtn.textContent = "下載中...";

    let successCount = 0;

    for (let i = 0; i < items.length; i++) {
      const container = items[i];
      const meta = extractMetadata(container);
      const filename = buildTargetFilename(meta);
      const trigger = findDownloadTrigger(container);

      statusEl.textContent = `處理中 (${i + 1}/${items.length})：${filename}`;

      if (!trigger) {
        statusEl.textContent = `第 ${i + 1} 篇找不到「全文下載」，已略過。`;
        await sleep(400);
        continue;
      }

      trigger.click();

      const okBtn = await waitForConfirmButton(3500);
      if (!okBtn) {
        statusEl.textContent = `第 ${i + 1} 篇未出現確認視窗，已略過。`;
        await sleep(500);
        continue;
      }

      chrome.runtime.sendMessage({
        type: "SET_NEXT_DOWNLOAD_FILENAME",
        filename
      });

      okBtn.click();
      successCount++;

      await sleep(2200);
    }

    statusEl.textContent = `完成！已觸發 ${successCount} / ${items.length} 篇下載。`;
    isRunning = false;
    startBtn.disabled = false;
    startBtn.textContent = "開始下載";
  }

  function boot() {
    createFloatingUI();
    updateSelectedCount();

    let retries = 0;
    const poll = setInterval(() => {
      retries++;
      createFloatingUI();
      updateSelectedCount();
      if (retries >= 10) {
        clearInterval(poll);
      }
    }, 1500);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();