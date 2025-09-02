const { contextBridge, ipcRenderer } = require('electron');

// Expose protected methods that allow the renderer process to use
// the ipcRenderer without exposing the entire object
contextBridge.exposeInMainWorld('electronAPI', {
  // App info
  getAppVersion: () => ipcRenderer.invoke('app-version'),
  getAppPath: (name) => ipcRenderer.invoke('get-app-path', name),
  isDev: () => process.argv.includes('--dev'),

  // Menu events
  onMenuNewEntry: (callback) => ipcRenderer.on('menu-new-entry', callback),
  onMenuSaveEntry: (callback) => ipcRenderer.on('menu-save-entry', callback),
  onMenuStartRecording: (callback) => ipcRenderer.on('menu-start-recording', callback),
  onMenuPauseRecording: (callback) => ipcRenderer.on('menu-pause-recording', callback),
  onMenuStopRecording: (callback) => ipcRenderer.on('menu-stop-recording', callback),
  onMenuSearch: (callback) => ipcRenderer.on('menu-search', callback),

  // Remove listeners
  removeAllListeners: (channel) => ipcRenderer.removeAllListeners(channel),

  // Whisper transcription
  whisperTranscribe: (audioBuffer, format) => ipcRenderer.invoke('whisper-transcribe', audioBuffer, format),
  whisperStatus: () => ipcRenderer.invoke('whisper-status'),
  
  // Future IPC methods for file operations, search, etc.
  // saveEntry: (entryData) => ipcRenderer.invoke('save-entry', entryData),
  // loadEntries: () => ipcRenderer.invoke('load-entries'),
  // searchEntries: (query) => ipcRenderer.invoke('search-entries', query),
  // saveAudioFile: (audioBlob, filename) => ipcRenderer.invoke('save-audio-file', audioBlob, filename)
});

// Expose a minimal API for the renderer
contextBridge.exposeInMainWorld('audioLog', {
  // Recording states
  RecordingStates: {
    IDLE: 'idle',
    RECORDING: 'recording',
    PAUSED: 'paused',
    PROCESSING: 'processing',
    ERROR: 'error'
  },

  // Voice commands
  VoiceCommands: {
    PAUSE: 'pause recording',
    RESUME: 'resume recording', 
    END: 'end entry'
  },

  // App metadata
  version: '1.0.0',
  name: 'AudioLog'
});

console.log('AudioLog preload script loaded');