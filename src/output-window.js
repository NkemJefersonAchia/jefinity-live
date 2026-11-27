'use strict';
// Draws the projection page in a hidden 1920x1080 window for NDI and the web stream,
// so vMix gets a picture whether or not a projector is connected.
// "send" gets BGRA pixels, "jpeg" is asked for only when somebody is watching.
const W = 1920, H = 1080;

function create({ BrowserWindow, page, preload, sendNdi, sendJpeg, onLoad }) {
  let latest = null, fresh = false, lastNdi = 0, lastJpeg = 0, pixels = null, frames = 0;
  const win = new BrowserWindow({
    show: false, width: W, height: H, useContentSize: true, frame: false, enableLargerThanScreen: true, backgroundColor: '#000000',
    webPreferences: { offscreen: true, nodeIntegration: false, contextIsolation: true, preload, backgroundThrottling: false },
  });
  win.webContents.setAudioMuted(true);           // sound comes from the projector window
  win.webContents.setFrameRate(30);
  win.webContents.on('paint', (_, __, image) => { latest = image; fresh = true; });
  win.webContents.on('did-finish-load', () => onLoad(win));
  win.loadFile(page);

  function picture() {
    const { width, height } = latest.getSize();
    return width === W && height === H ? latest : latest.resize({ width: W, height: H, quality: 'good' });
  }
  const timer = setInterval(() => {
    if (!latest || latest.isEmpty()) return;
    const now = Date.now(), changed = fresh; fresh = false;
    let image = null;
    try {
      // A still picture is repeated so that receivers joining late, or after a dropout, get it.
      if (sendNdi && (changed || now - lastNdi >= 200)) {
        if (changed || !pixels) { image = picture(); pixels = Buffer.from(image.toBitmap({ scaleFactor: 1 })); }
        sendNdi(pixels, W, H); lastNdi = now; frames++;
      }
      if (changed || now - lastJpeg >= 1000) { sendJpeg(() => (image || picture()).toJPEG(90)); lastJpeg = now; }
    } catch (e) { console.warn('[Output] Frame failed:', e.message); }
  }, 33);
  return {
    window: win,
    frames: () => frames,
    snapshot: () => latest && !latest.isEmpty() ? picture().toJPEG(90) : null,
    stop() { clearInterval(timer); if (!win.isDestroyed()) win.destroy(); },
  };
}
module.exports = { create, W, H };
