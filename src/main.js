const { createLogger } = require('./logger');
const logger = createLogger('Main');

logger.info('Starting AudioLog main process...');

// Global error handlers
process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception:', error);
  // In production, we might want to save this to a log file
  if (process.env.NODE_ENV === 'production') {
    // Graceful shutdown
    app?.quit();
  }
});

process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

let electron, app, BrowserWindow, Menu, ipcMain, dialog;

try {
  electron = require('electron');
  logger.debug('Electron object:', typeof electron, Object.keys(electron || {}));
  
  ({ app, BrowserWindow, Menu, ipcMain, dialog } = electron);
  logger.debug('App object:', typeof app);
  
  if (!app) {
    logger.error('App is undefined! Electron object:', electron);
    process.exit(1);
  }
} catch (error) {
  logger.error('Error requiring electron:', error);
  process.exit(1);
}

const path = require('path');
const fs = require('fs').promises;
const { WhisperService } = require('./whisper-service');

// Keep a global reference of the window object
let mainWindow;
let whisperService;

async function ensureDataDirectories() {
  try {
    const userDataPath = app.getPath('userData');
    const entriesPath = path.join(userDataPath, 'entries');
    
    // Create entries directory if it doesn't exist
    await fs.mkdir(entriesPath, { recursive: true });
    logger.info('Data directories ensured at:', entriesPath);
    
    return entriesPath;
  } catch (error) {
    logger.error('Error creating data directories:', error);
    dialog.showErrorBox('Initialization Error', 
      'Failed to create data directories. Please check permissions.');
    throw error;
  }
}

function createWindow() {
  try {
    // Create the browser window
    mainWindow = new BrowserWindow({
      width: 1200,
      height: 800,
      minWidth: 800,
      minHeight: 600,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        enableRemoteModule: false,
        preload: path.join(__dirname, 'preload.js'),
        // Additional permissions for Web Speech API
        webSecurity: true,
        allowRunningInsecureContent: false,
        experimentalFeatures: true
      },
      titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
      show: false // Don't show until ready
    });

    // Load the main HTML file
    mainWindow.loadFile(path.join(__dirname, 'index.html')).catch((error) => {
      logger.error('Failed to load index.html:', error);
      dialog.showErrorBox('Load Error', 
        'Failed to load the application. Please restart AudioLog.');
    });

    // Show window when ready to prevent visual flash
    mainWindow.once('ready-to-show', () => {
      mainWindow.show();
      
      // Open DevTools in development
      if (process.argv.includes('--dev')) {
        mainWindow.webContents.openDevTools();
      }
    });

    // Handle window closed
    mainWindow.on('closed', () => {
      mainWindow = null;
    });

    // Handle render process crashes
    mainWindow.webContents.on('render-process-gone', (event, details) => {
      logger.error('Render process gone:', details);
      dialog.showErrorBox('Application Error', 
        'The application has crashed. Please restart AudioLog.');
    });
    
    // Set permissions for Web Speech API
    mainWindow.webContents.session.setPermissionRequestHandler((webContents, permission, callback) => {
      const allowedPermissions = ['media', 'mediaKeySystem', 'geolocation', 'notifications'];
      if (allowedPermissions.includes(permission)) {
        callback(true);
      } else {
        callback(false);
      }
    });

    // Set up application menu
    createMenu();
  } catch (error) {
    logger.error('Error creating window:', error);
    dialog.showErrorBox('Window Creation Error', 
      'Failed to create application window. Please restart AudioLog.');
    app.quit();
  }
}

function createMenu() {
  const template = [
    {
      label: 'File',
      submenu: [
        {
          label: 'New Entry',
          accelerator: 'CmdOrCtrl+N',
          click: () => {
            mainWindow.webContents.send('menu-new-entry');
          }
        },
        {
          label: 'Save Entry',
          accelerator: 'CmdOrCtrl+S',
          click: () => {
            mainWindow.webContents.send('menu-save-entry');
          }
        },
        { type: 'separator' },
        {
          label: process.platform === 'darwin' ? 'Quit AudioLog' : 'Exit',
          accelerator: process.platform === 'darwin' ? 'Cmd+Q' : 'Ctrl+Q',
          click: () => {
            app.quit();
          }
        }
      ]
    },
    {
      label: 'Recording',
      submenu: [
        {
          label: 'Start Recording',
          accelerator: 'Space',
          click: () => {
            mainWindow.webContents.send('menu-start-recording');
          }
        },
        {
          label: 'Pause Recording',
          accelerator: 'CmdOrCtrl+Space',
          click: () => {
            mainWindow.webContents.send('menu-pause-recording');
          }
        },
        {
          label: 'Stop Recording',
          accelerator: 'Escape',
          click: () => {
            mainWindow.webContents.send('menu-stop-recording');
          }
        }
      ]
    },
    {
      label: 'View',
      submenu: [
        {
          label: 'Search Entries',
          accelerator: 'CmdOrCtrl+F',
          click: () => {
            mainWindow.webContents.send('menu-search');
          }
        },
        { type: 'separator' },
        { role: 'reload' },
        { role: 'forcereload' },
        { role: 'toggledevtools' },
        { type: 'separator' },
        { role: 'resetzoom' },
        { role: 'zoomin' },
        { role: 'zoomout' },
        { type: 'separator' },
        { role: 'togglefullscreen' }
      ]
    }
  ];

  // macOS specific menu adjustments
  if (process.platform === 'darwin') {
    template.unshift({
      label: app.getName(),
      submenu: [
        { role: 'about' },
        { type: 'separator' },
        { role: 'services', submenu: [] },
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideothers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit' }
      ]
    });
  }

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

// App event listeners
app.whenReady().then(async () => {
  try {
    // Check microphone permissions on macOS
    if (process.platform === 'darwin') {
      const { systemPreferences } = electron;
      const microphoneStatus = systemPreferences.getMediaAccessStatus('microphone');
      logger.info('Microphone access status:', microphoneStatus);
      
      if (microphoneStatus === 'not-determined') {
        const granted = await systemPreferences.askForMediaAccess('microphone');
        logger.info('Microphone access granted:', granted);
      } else if (microphoneStatus === 'denied') {
        logger.warn('Microphone access denied');
        dialog.showMessageBox({
          type: 'warning',
          title: 'Microphone Access Required',
          message: 'AudioLog requires microphone access to function properly. Please grant access in System Preferences > Security & Privacy > Privacy > Microphone.',
          buttons: ['OK']
        });
      }
    }
    
    // Ensure data directories exist
    await ensureDataDirectories();
    
    // Initialize Whisper service
    try {
      whisperService = new WhisperService();
      await whisperService.initialize(app.getPath('userData'));
      logger.info('Whisper service initialized');
    } catch (error) {
      logger.error('Failed to initialize Whisper service:', error);
      // Continue anyway - transcription will be unavailable
    }
    
    // Create the main window
    createWindow();
  } catch (error) {
    logger.error('Failed to initialize app:', error);
    app.quit();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

// Security: Prevent new window creation
app.on('web-contents-created', (event, contents) => {
  contents.on('new-window', (navigationEvent) => {
    navigationEvent.preventDefault();
  });
});

// IPC handlers for future use
ipcMain.handle('app-version', () => {
  return app.getVersion();
});

ipcMain.handle('get-app-path', (event, name) => {
  return app.getPath(name);
});

ipcMain.handle('get-entries-path', async () => {
  try {
    const entriesPath = path.join(app.getPath('userData'), 'entries');
    await fs.mkdir(entriesPath, { recursive: true });
    return entriesPath;
  } catch (error) {
    logger.error('Error getting entries path:', error);
    throw error;
  }
});

// Whisper transcription handlers
ipcMain.handle('whisper-transcribe', async (event, audioBuffer, format) => {
  try {
    if (!whisperService || !whisperService.isInitialized) {
      throw new Error('Whisper service not available');
    }
    
    const result = await whisperService.transcribeBuffer(audioBuffer, format);
    return result;
  } catch (error) {
    logger.error('Transcription error:', error);
    throw error;
  }
});

ipcMain.handle('whisper-status', async () => {
  return {
    initialized: whisperService && whisperService.isInitialized,
    modelInfo: whisperService ? whisperService.getModelInfo() : null
  };
});