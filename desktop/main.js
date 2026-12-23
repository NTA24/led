import { app, BrowserWindow, screen } from 'electron';
import { startLocalLed } from './local-led.js';

async function createOverlay() {
  const webUrl = process.env.LED_WEB_URL;
  const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  const window = new BrowserWindow({
    ...display.bounds,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    resizable: false,
    fullscreenable: false,
    alwaysOnTop: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  window.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'Escape') {
      event.preventDefault();
      window.close();
    }
  });

  if (webUrl) {
    window.once('ready-to-show', () => window.show());
    await window.loadURL(webUrl);
  } else {
    await startLocalLed(window);
  }
}

app.whenReady().then(createOverlay).catch((error) => {
  console.error('Could not load the LED page:', error.message);
  app.exit(1);
});
app.on('window-all-closed', () => app.quit());
