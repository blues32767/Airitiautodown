let pendingQueue = [];

function sanitizeFilename(name) {
  return (name || "")
    .replace(/[\\/:*?"<>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanupExpired() {
  const now = Date.now();
  pendingQueue = pendingQueue.filter((item) => now - item.timestamp < 30000);
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  cleanupExpired();

  if (message?.type === "SET_NEXT_DOWNLOAD_FILENAME") {
    const cleanName = sanitizeFilename(message.filename);
    if (cleanName) {
      pendingQueue.push({
        filename: cleanName,
        timestamp: Date.now()
      });
    }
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

chrome.downloads.onDeterminingFilename.addListener((downloadItem, suggest) => {
  cleanupExpired();
  const nextItem = pendingQueue.shift();

  if (nextItem && nextItem.filename) {
    const extMatch = (downloadItem.filename || "").match(/\.[a-zA-Z0-9]+$/);
    const ext = extMatch ? extMatch[0] : ".pdf";
    let finalName = nextItem.filename;
    if (!finalName.toLowerCase().endsWith(ext.toLowerCase())) {
      finalName = finalName.replace(/\.pdf$/i, "") + ext;
    }
    suggest({
      filename: finalName,
      conflictAction: "uniquify"
    });
    return;
  }

  suggest();
});