let pendingFilename = null;
let pendingTimestamp = 0;

function sanitizeFilename(name) {
  return (name || "")
    .replace(/[\\/:*?"<>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "SET_NEXT_DOWNLOAD_FILENAME") {
    pendingFilename = sanitizeFilename(message.filename);
    pendingTimestamp = Date.now();
    sendResponse({ ok: true });
    return true;
  }

  if (message?.type === "DOWNLOAD_URL" && message.url) {
    const cleanName = sanitizeFilename(message.filename);
    chrome.downloads.download(
      {
        url: message.url,
        filename: cleanName || undefined,
        conflictAction: "uniquify",
        saveAs: false
      },
      () => {
        sendResponse({ ok: !chrome.runtime.lastError });
      }
    );
    return true;
  }
});

// 針對由網頁按鈕點擊觸發的下載，套用對應的命名格式
chrome.downloads.onDeterminingFilename.addListener((downloadItem, suggest) => {
  const isFresh = Date.now() - pendingTimestamp < 15000;
  if (pendingFilename && isFresh) {
    const extMatch = (downloadItem.filename || "").match(/\.[a-zA-Z0-9]+$/);
    const ext = extMatch ? extMatch[0] : ".pdf";
    let finalName = pendingFilename;
    if (!finalName.toLowerCase().endsWith(ext.toLowerCase())) {
      finalName = finalName.replace(/\.pdf$/i, "") + ext;
    }
    suggest({
      filename: finalName,
      conflictAction: "uniquify"
    });
    pendingFilename = null;
    return;
  }
  suggest();
});