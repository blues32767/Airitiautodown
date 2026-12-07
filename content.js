(() => {
  const hrefNow = (window.location.href || "").toLowerCase();
  const hostNow = (window.location.hostname || "").toLowerCase();
  if (!hrefNow.includes("airitilibrary") && !hostNow.includes("airitilibrary")) {
    return;
  }

  const STORAGE_HIDE_KEY = "airiti_panel_hidden_v1";
  const STORAGE_POS_KEY = "airiti_panel_pos_v1";
  const STORAGE_A11Y_KEY = "airiti_a11y_mode_v1";
  const STORAGE_LARGE_TEXT_KEY = "airiti_large_text_v1";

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
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M12 3v12"></path>
        <path d="m7 10 5 5 5-5"></path>
        <path d="M5 19h14"></path>
        <path d="M8 15H5a2 2 0 0 0-2 2v2a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-2a2 2 0 0 0-2-2h-3" opacity="0.5"></path>
      </svg>
    `;
  }

  function injectStyles() {
    if (document.getElementById("airiti-a11y-style")) return;
    const style = document.createElement("style");
    style.id = "airiti-a11y-style";
    style.textContent = `
      #airiti-downloader-panel *:focus-visible,
      #airiti-mini-download-btn:focus-visible {
        outline: 3px solid #facc15 !important;
        outline-offset: 2px !important;
      }

      #airiti-downloader-panel.airiti-a11y-enabled {
        width: 356px !important;
        background: #0f172a !important;
        color: #f8fafc !important;
        border: 3px solid #facc15 !important;
        box-shadow: 0 14px 32px rgba(0, 0, 0, 0.45) !important;
      }

      #airiti-downloader-panel.airiti-a11y-enabled #airiti-drag-header {
        background: #020617 !important;
        color: #facc15 !important;
        border-bottom: 2px solid #facc15 !important;
      }

      #airiti-downloader-panel.airiti-a11y-enabled #airiti-selected-count,
      #airiti-downloader-panel.airiti-a11y-enabled #airiti-status-text,
      #airiti-downloader-panel.airiti-a11y-enabled .airiti-hint-text,
      #airiti-downloader-panel.airiti-a11y-enabled label {
        color: #f8fafc !important;
      }

      #airiti-downloader-panel.airiti-a11y-enabled .airiti-secondary-btn {
        background: #1e293b !important;
        color: #f8fafc !important;
        border: 2px solid #facc15 !important;
        min-height: 36px !important;
      }

      #airiti-downloader-panel.airiti-a11y-enabled #airiti-start-btn {
        background: #facc15 !important;
        color: #0f172a !important;
        font-weight: 800 !important;
        min-height: 38px !important;
      }

      #airiti-downloader-panel.airiti-a11y-enabled .airiti-sub-box {
        background: #1e293b !important;
        border-color: #475569 !important;
      }

      #airiti-downloader-panel.airiti-large-text {
        font-size: 15px !important;
      }

      #airiti-downloader-panel.airiti-large-text button,
      #airiti-downloader-panel.airiti-large-text label,
      #airiti-downloader-panel.airiti-large-text #airiti-status-text,
      #airiti-downloader-panel.airiti-large-text #airiti-selected-count,
      #airiti-downloader-panel.airiti-large-text .airiti-hint-text {
        font-size: 13.5px !important;
        line-height: 1.55 !important;
      }

      #airiti-mini-download-btn.airiti-a11y-enabled {
        background: #0f172a !important;
        color: #facc15 !important;
        border: 3px solid #facc15 !important;
      }
    `;
    document.head.appendChild(style);
  }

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

  function movePanelBy(panelEl, dx, dy) {
    const rect = panelEl.getBoundingClientRect();
    const maxLeft = Math.max(8, window.innerWidth - panelEl.offsetWidth - 8);
    const maxTop = Math.max(8, window.innerHeight - panelEl.offsetHeight - 8);
    const nextLeft = Math.max(8, Math.min(maxLeft, Math.round(rect.left + dx)));
    const nextTop = Math.max(8, Math.min(maxTop, Math.round(rect.top + dy)));
    applyFixedPos(panelEl, { left: nextLeft, top: nextTop });
    savePanelPos(nextLeft, nextTop);
  }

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

    // 焦點位於面板內時，直接使用方向鍵移動面板並阻止網頁捲動
    window.addEventListener(
      "keydown",
      (e) => {
        if (panelEl.style.display === "none") return;
        const isArrow =
          e.key === "ArrowLeft" ||
          e.key === "ArrowRight" ||
          e.key === "ArrowUp" ||
          e.key === "ArrowDown";
        if (!isArrow) return;

        const activeInsidePanel =
          document.activeElement && panelEl.contains(document.activeElement);
        if (!activeInsidePanel) return;

        e.preventDefault();
        e.stopPropagation();

        const step = e.shiftKey ? 40 : 14;
        if (e.key === "ArrowLeft") movePanelBy(panelEl, -step, 0);
        if (e.key === "ArrowRight") movePanelBy(panelEl, step, 0);
        if (e.key === "ArrowUp") movePanelBy(panelEl, 0, -step);
        if (e.key === "ArrowDown") movePanelBy(panelEl, 0, step);
      },
      true
    );
  }

  function setStatusMessage(msg) {
    const statusEl = document.getElementById("airiti-status-text");
    if (statusEl) {
      statusEl.textContent = msg;
    }
  }

  function createFloatingUI() {
    if (document.getElementById("airiti-downloader-panel") || !document.body) {
      return;
    }

    injectStyles();

    const panel = document.createElement("div");
    panel.id = "airiti-downloader-panel";
    panel.setAttribute("role", "region");
    panel.setAttribute("aria-label", "Airiti 勾選論文批次下載控制台");
    panel.tabIndex = 0;
    panel.style.cssText = `
      position: fixed;
      z-index: 2147483647;
      width: 320px;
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
        <label style="display:flex;align-items:center;gap:5px;cursor:pointer;font-size:12px;user-select:none;white-space:nowrap;">
          <input type="checkbox" id="airiti-hide-toggle" aria-label="隱藏下載面板，改為右下角下載圖示" style="cursor:pointer;" />
          <span>隱藏</span>
        </label>
      </div>
      <div id="airiti-panel-body" style="padding:12px;">
        <div id="airiti-selected-count" role="status" aria-live="polite" style="margin-bottom:8px;color:#0f172a;font-weight:700;">
          已勾選論文：0 篇
        </div>
        <div style="display:flex;gap:8px;margin-bottom:10px;">
          <button id="airiti-refresh-btn" class="airiti-secondary-btn" type="button" style="flex:1;padding:7px 8px;border:1px solid #94a3b8;background:#f8fafc;color:#0f172a;border-radius:6px;cursor:pointer;font-size:12px;white-space:nowrap;">
            重新統計
          </button>
          <button id="airiti-start-btn" type="button" style="flex:1.4;padding:7px 8px;border:none;background:#2563eb;color:#fff;border-radius:6px;cursor:pointer;font-weight:600;font-size:12px;white-space:nowrap;">
            開始下載
          </button>
        </div>
        <div class="airiti-sub-box" style="padding:9px 10px;border:1px solid #e2e8f0;background:#f8fafc;border-radius:6px;margin-bottom:8px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;flex-wrap:wrap;">
            <label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-size:12px;font-weight:600;white-space:nowrap;">
              <input type="checkbox" id="airiti-a11y-toggle" aria-pressed="true" aria-keyshortcuts="Alt+Shift+A" style="cursor:pointer;" />
              <span>無障礙模式（高對比）</span>
            </label>
            <label style="display:flex;align-items:center;gap:4px;cursor:pointer;font-size:12px;white-space:nowrap;">
              <input type="checkbox" id="airiti-large-text-toggle" style="cursor:pointer;" />
              <span>大字體</span>
            </label>
          </div>
          <div class="airiti-hint-text" style="font-size:11.5px;color:#475569;line-height:1.5;margin-bottom:6px;">
            <div>快捷鍵：Alt+Shift+F 跳至面板、Alt+Shift+A 切換無障礙。</div>
            <div>鍵盤操作：面板內按方向鍵移動；Tab 切按鈕、Enter/Space 按下。</div>
          </div>
          <div style="display:flex;justify-content:flex-end;">
            <button id="airiti-reset-pos-btn" class="airiti-secondary-btn" type="button" style="padding:3px 8px;border:1px solid #cbd5e1;background:#ffffff;color:#334155;border-radius:4px;cursor:pointer;font-size:11.5px;white-space:nowrap;">
              重設位置
            </button>
          </div>
        </div>
        <div id="airiti-status-text" role="status" aria-live="polite" style="font-size:12px;color:#475569;line-height:1.5;word-break:break-word;">
          已就緒（預設無障礙模式），按 Alt+Shift+F 跳至面板或勾選論文後下載。
        </div>
      </div>
    `;

    const goTopPos = getPosAboveGoTop(44);
    const miniBtn = document.createElement("button");
    miniBtn.id = "airiti-mini-download-btn";
    miniBtn.type = "button";
    miniBtn.title = "Airiti 批次下載（點擊或按 Enter/Space 展開面板）";
    miniBtn.setAttribute("aria-label", "展開 Airiti 批次下載面板");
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

    const setDefaultPanelPos = () => {
      const pos = getPosAboveGoTop(44);
      applyFixedPos(panel, {
        left: Math.max(8, pos.left - 320),
        top: Math.max(8, pos.top - 160)
      });
    };

    const savedPanelPos = loadSavedPanelPos();
    if (savedPanelPos) {
      applyFixedPos(panel, savedPanelPos);
    } else {
      setDefaultPanelPos();
    }

    const syncMiniBtnPosition = () => {
      applyFixedPos(miniBtn, getPosAboveGoTop(44));
    };

    const hideCheckbox = document.getElementById("airiti-hide-toggle");
    const a11yCheckbox = document.getElementById("airiti-a11y-toggle");
    const largeTextCheckbox = document.getElementById("airiti-large-text-toggle");
    const resetPosBtn = document.getElementById("airiti-reset-pos-btn");
    const dragHeader = document.getElementById("airiti-drag-header");
    const refreshBtn = document.getElementById("airiti-refresh-btn");
    const startBtn = document.getElementById("airiti-start-btn");

    const applyAccessibilityState = (enabled, announce = false) => {
      a11yCheckbox.checked = enabled;
      a11yCheckbox.setAttribute("aria-pressed", String(enabled));
      panel.classList.toggle("airiti-a11y-enabled", enabled);
      miniBtn.classList.toggle("airiti-a11y-enabled", enabled);
      if (announce) {
        setStatusMessage(enabled ? "已開啟無障礙高對比模式。" : "已關閉無障礙高對比模式。");
      }
    };

    const applyLargeTextState = (enabled) => {
      largeTextCheckbox.checked = enabled;
      panel.classList.toggle("airiti-large-text", enabled);
    };

    const applyHideState = (hidden, focusTarget = false) => {
      hideCheckbox.checked = hidden;
      if (hidden) {
        panel.style.display = "none";
        miniBtn.style.display = "flex";
        syncMiniBtnPosition();
        setStatusMessage("面板已收合為右下角下載圖示。");
        if (focusTarget) {
          miniBtn.focus();
        }
      } else {
        miniBtn.style.display = "none";
        panel.style.display = "block";
        setStatusMessage("面板已展開，按 Tab 切換按鈕，面板內按方向鍵移動。");
        if (focusTarget) {
          startBtn.focus();
        }
      }
    };

    enablePanelDragging(panel, dragHeader);

    resetPosBtn.addEventListener("click", () => {
      localStorage.removeItem(STORAGE_POS_KEY);
      setDefaultPanelPos();
      setStatusMessage("已重設浮動面板位置。");
    });

    miniBtn.addEventListener("click", () => {
      localStorage.setItem(STORAGE_HIDE_KEY, "false");
      applyHideState(false, true);
    });

    hideCheckbox.addEventListener("change", () => {
      localStorage.setItem(STORAGE_HIDE_KEY, String(hideCheckbox.checked));
      applyHideState(hideCheckbox.checked, true);
    });

    a11yCheckbox.addEventListener("change", () => {
      localStorage.setItem(STORAGE_A11Y_KEY, String(a11yCheckbox.checked));
      applyAccessibilityState(a11yCheckbox.checked, true);
    });

    largeTextCheckbox.addEventListener("change", () => {
      localStorage.setItem(STORAGE_LARGE_TEXT_KEY, String(largeTextCheckbox.checked));
      applyLargeTextState(largeTextCheckbox.checked);
    });

    document.addEventListener("keydown", (e) => {
      if (e.altKey && e.shiftKey && e.key.toLowerCase() === "a") {
        e.preventDefault();
        const nextState = !a11yCheckbox.checked;
        localStorage.setItem(STORAGE_A11Y_KEY, String(nextState));
        applyAccessibilityState(nextState, true);
      } else if (e.altKey && e.shiftKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        if (hideCheckbox.checked) {
          localStorage.setItem(STORAGE_HIDE_KEY, "false");
          applyHideState(false, false);
        }
        panel.focus();
        setStatusMessage("已將焦點移至批次下載面板，按 Tab 切換按鈕，按方向鍵移動面板。");
      }
    });

    window.addEventListener("resize", () => {
      if (hideCheckbox.checked) {
        syncMiniBtnPosition();
      }
    });

    window.addEventListener(
      "scroll",
      () => {
        if (hideCheckbox.checked) {
          syncMiniBtnPosition();
        }
      },
      { passive: true }
    );

    const savedA11y = localStorage.getItem(STORAGE_A11Y_KEY);
    const initialA11y = savedA11y === null ? true : savedA11y === "true";

    applyAccessibilityState(initialA11y, false);
    applyLargeTextState(localStorage.getItem(STORAGE_LARGE_TEXT_KEY) === "true");
    applyHideState(localStorage.getItem(STORAGE_HIDE_KEY) === "true", false);

    refreshBtn.addEventListener("click", () => {
      updateSelectedCount();
      setStatusMessage("已重新統計勾選論文數量。");
    });
    startBtn.addEventListener("click", runBatchDownload);

    document.addEventListener(
      "change",
      (e) => {
        const target = e.target;
        if (
          !target ||
          target.id === "airiti-hide-toggle" ||
          target.id === "airiti-a11y-toggle" ||
          target.id === "airiti-large-text-toggle"
        ) {
          return;
        }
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

    let volume = "";
    let issue = "";
    let pages = "";

    const afterBookText = bookMatch ? fullText.slice(bookMatch.index + bookMatch[0].length) : fullText;
    const volMatch = afterBookText.match(/(\d+)\s*卷/);
    if (volMatch) {
      volume = volMatch[1];
    }
    const issueMatch = afterBookText.match(/(\d+)\s*期/);
    if (issueMatch) {
      issue = issueMatch[1];
    }
    const pagesMatch = afterBookText.match(/\bPp\.?\s*([0-9]+(?:\s*[-–~—]\s*[0-9]+)?)/i);
    if (pagesMatch) {
      pages = pagesMatch[1].replace(/\s+/g, "");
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
      source: sanitizeFilename(source || "未知期刊來源"),
      volume: sanitizeFilename(volume),
      issue: sanitizeFilename(issue),
      pages: sanitizeFilename(pages)
    };
  }

  function buildTargetFilename(meta) {
    let volIssuePart = "";
    if (meta.volume && meta.issue) {
      volIssuePart = `${meta.volume}(${meta.issue})`;
    } else if (meta.volume) {
      volIssuePart = `${meta.volume}`;
    } else if (meta.issue) {
      volIssuePart = `(${meta.issue})`;
    }

    const journalParts = [meta.source];
    if (volIssuePart) journalParts.push(volIssuePart);
    if (meta.pages) journalParts.push(meta.pages);

    const journalCitation = journalParts.join("，");
    return `${meta.author}(${meta.year})。${meta.title}。${journalCitation}.pdf`;
  }

  function findDownloadTrigger(container) {
    const point = container.querySelector(".downloadPoint.可全文下載");
    if (point) {
      return point.querySelector("a, button") || point;
    }

    const fallbackPoint = container.querySelector(".downloadPoint");
    if (fallbackPoint) {
      const txt = (fallbackPoint.textContent || "").replace(/\s+/g, " ").trim();
      if (txt.includes("全文下載") && !txt.includes("未授權")) {
        return fallbackPoint.querySelector("a, button") || fallbackPoint;
      }
    }

    const nodes = Array.from(container.querySelectorAll("a, button, span, div"));
    for (const el of nodes) {
      const txt = (el.textContent || "").replace(/\s+/g, " ").trim();
      if (txt.includes("全文下載") && !txt.includes("取消") && !txt.includes("未授權")) {
        return el.closest("a, button, .downloadPoint") || el;
      }
    }
    return null;
  }

  async function waitForConfirmButton(timeoutMs = 6000) {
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
    const startBtn = document.getElementById("airiti-start-btn");
    const items = getCheckedArticleContainers();

    if (items.length === 0) {
      setStatusMessage("目前沒有偵測到已勾選的論文。");
      return;
    }

    isRunning = true;
    startBtn.disabled = true;
    startBtn.textContent = "下載中...";

    let successCount = 0;
    let skippedCount = 0;

    for (let i = 0; i < items.length; i++) {
      const container = items[i];
      const meta = extractMetadata(container);
      const filename = buildTargetFilename(meta);
      const trigger = findDownloadTrigger(container);

      setStatusMessage(`處理中第 ${i + 1} 篇，共 ${items.length} 篇：${filename}`);

      if (!trigger) {
        skippedCount++;
        setStatusMessage(`第 ${i + 1} 篇無可下載之全文，已略過。`);
        await sleep(500);
        continue;
      }

      trigger.click();

      const okBtn = await waitForConfirmButton(6000);
      if (!okBtn) {
        skippedCount++;
        setStatusMessage(`第 ${i + 1} 篇未出現確認視窗，已略過。`);
        await sleep(600);
        continue;
      }

      chrome.runtime.sendMessage({
        type: "SET_NEXT_DOWNLOAD_FILENAME",
        filename
      });

      okBtn.click();
      successCount++;

      await sleep(2800);
    }

    setStatusMessage(
      `下載完成：成功觸發 ${successCount} 篇，略過 ${skippedCount} 篇，總計勾選 ${items.length} 篇。`
    );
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