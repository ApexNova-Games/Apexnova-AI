const { app, BrowserWindow, Menu, shell, dialog, session } = require('electron');
const path = require('path');

/**
 * ApexNova AI — Hardened Windows Desktop Wrapper (Electron)
 *
 * Security hardening:
 * - nodeIntegration: false
 * - contextIsolation: true
 * - sandbox: true
 * - Strict HTTPS navigation allowlist (external URLs open in the OS browser)
 * - Origin-scoped permission handler (camera/mic/notifications only for APEXNOVA origins)
 */

const ALLOWED_PERMISSIONS = new Set([
  'media',
  'mediaKeySystem',
  'notifications',
  'fullscreen',
  'clipboard-sanitized-write',
]);

const PRODUCTION_URL = (
  process.env.APEXNOVA_DESKTOP_URL ||
  'https://ais-pre-gbz5pxxxfoln6xgvcwqecq-459748518784.asia-northeast1.run.app'
).replace(/\/+$/, '');

function isAllowedOrigin(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    const prod = new URL(PRODUCTION_URL);
    if (parsed.origin === prod.origin) return true;
    if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') return true;
    // Allow Firebase / Google OAuth sign-in popups only
    if (
      parsed.protocol === 'https:' &&
      (parsed.hostname.endsWith('.firebaseapp.com') ||
        parsed.hostname === 'accounts.google.com')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function createMainWindow() {
  const win = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: 'ApexNova AI',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    backgroundColor: '#060913',
    autoHideMenuBar: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      spellcheck: true,
    },
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedOrigin(url)) {
      return { action: 'allow' };
    }
    if (/^https?:\/\//i.test(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    if (!isAllowedOrigin(url)) {
      event.preventDefault();
      if (/^https?:\/\//i.test(url)) {
        void shell.openExternal(url);
      }
    }
  });

  win.webContents.on('did-fail-load', (_e, code, desc) => {
    dialog.showMessageBox(win, {
      type: 'warning',
      title: 'Connection Issue — ApexNova AI',
      message: 'Could not reach the ApexNova AI server.',
      detail: `URL: ${PRODUCTION_URL}\nReason: ${desc} (code ${code})\n\nCheck your internet connection or set APEXNOVA_DESKTOP_URL to your deployed backend URL.`,
      buttons: ['Retry', 'Close'],
    }).then((res) => {
      if (res.response === 0) win.loadURL(PRODUCTION_URL);
    });
  });

  void win.loadURL(PRODUCTION_URL);
}

app.whenReady().then(() => {
  // Enforce origin-scoped runtime permissions for WebRTC calling, Talk Live, and notifications
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const requestingUrl = details?.requestingUrl || webContents.getURL() || '';
    const allowed = ALLOWED_PERMISSIONS.has(permission) && isAllowedOrigin(requestingUrl);
    callback(allowed);
  });

  session.defaultSession.setPermissionCheckHandler((webContents, permission, requestingOrigin) => {
    const origin = requestingOrigin || (webContents ? webContents.getURL() : '');
    return ALLOWED_PERMISSIONS.has(permission) && isAllowedOrigin(origin);
  });

  const menuTemplate = [
    {
      label: 'ApexNova AI',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { type: 'separator' },
        { role: 'quit' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(menuTemplate));
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
