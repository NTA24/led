import { app, BrowserWindow, screen } from 'electron';
import { fileURLToPath } from 'node:url';

function createOverlay() {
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

  window.once('ready-to-show', () => window.show());

  window.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'Escape') {
      event.preventDefault();
      window.close();
    }
  });

  const webUrl = process.env.LED_WEB_URL;
  const loading = webUrl
    ? window.loadURL(webUrl)
    : window.loadFile(fileURLToPath(new URL('../dist/index.html', import.meta.url)));

  loading.catch((error) => {
    console.error('Could not load the LED page:', error);
    app.exit(1);
  });
}

app.whenReady().then(createOverlay);
app.on('window-all-closed', () => app.quit());
