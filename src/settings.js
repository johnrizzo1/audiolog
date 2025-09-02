/**
 * Settings Management for AudioLog
 * Handles user preferences and API configurations
 */

class SettingsManager {
  constructor() {
    this.logger = window.createLogger ? window.createLogger('Settings') : console;
    this.settings = {
      speechProvider: 'webspeech', // 'webspeech', 'openai-whisper', 'azure', 'google'
      apiKeys: {
        openai: '',
        azure: '',
        google: ''
      },
      language: 'en-US',
      audioQuality: 'medium', // 'low', 'medium', 'high'
      theme: 'light', // 'light', 'dark', 'auto'
      autoSave: true,
      autoSaveInterval: 30 // seconds
    };
    
    this.loadSettings();
  }
  
  loadSettings() {
    try {
      const saved = localStorage.getItem('audiolog-settings');
      if (saved) {
        this.settings = { ...this.settings, ...JSON.parse(saved) };
        this.logger.info('Settings loaded:', this.settings);
      }
    } catch (error) {
      this.logger.error('Failed to load settings:', error);
    }
  }
  
  saveSettings() {
    try {
      localStorage.setItem('audiolog-settings', JSON.stringify(this.settings));
      this.logger.info('Settings saved');
      
      // Emit settings changed event
      window.dispatchEvent(new CustomEvent('settings-changed', { 
        detail: this.settings 
      }));
    } catch (error) {
      this.logger.error('Failed to save settings:', error);
    }
  }
  
  get(key) {
    const keys = key.split('.');
    let value = this.settings;
    
    for (const k of keys) {
      value = value[k];
      if (value === undefined) return undefined;
    }
    
    return value;
  }
  
  set(key, value) {
    const keys = key.split('.');
    let obj = this.settings;
    
    for (let i = 0; i < keys.length - 1; i++) {
      if (!obj[keys[i]]) obj[keys[i]] = {};
      obj = obj[keys[i]];
    }
    
    obj[keys[keys.length - 1]] = value;
    this.saveSettings();
  }
  
  getApiKey(provider) {
    return this.settings.apiKeys[provider] || '';
  }
  
  setApiKey(provider, key) {
    this.settings.apiKeys[provider] = key;
    this.saveSettings();
  }
  
  getSpeechProvider() {
    return this.settings.speechProvider;
  }
  
  setSpeechProvider(provider) {
    this.settings.speechProvider = provider;
    this.saveSettings();
  }
}

// Settings UI Component
class SettingsUI {
  constructor(settingsManager) {
    this.settings = settingsManager;
    this.logger = window.createLogger ? window.createLogger('SettingsUI') : console;
    this.modal = null;
  }
  
  createModal() {
    const modal = document.createElement('div');
    modal.id = 'settings-modal';
    modal.className = 'modal hidden';
    modal.innerHTML = `
      <div class="modal-content">
        <div class="modal-header">
          <h2>Settings</h2>
          <button class="close-btn" id="close-settings">×</button>
        </div>
        <div class="modal-body">
          <div class="settings-section">
            <h3>Speech Recognition</h3>
            <div class="setting-group">
              <label for="speech-provider">Provider</label>
              <select id="speech-provider" class="setting-input">
                <option value="webspeech">Browser (Web Speech API)</option>
                <option value="openai-whisper">OpenAI Whisper (requires API key)</option>
                <option value="azure" disabled>Azure Speech (coming soon)</option>
                <option value="google" disabled>Google Cloud Speech (coming soon)</option>
              </select>
              <p class="setting-description">
                Browser speech recognition requires internet connection. 
                Other providers offer better accuracy and offline support.
              </p>
            </div>
            
            <div id="api-key-section" class="setting-group" style="display: none;">
              <label for="api-key">API Key</label>
              <input type="password" id="api-key" class="setting-input" placeholder="Enter your API key">
              <p class="setting-description">
                <span id="api-key-help">API key for the selected provider</span>
              </p>
            </div>
            
            <div class="setting-group">
              <label for="language">Language</label>
              <select id="language" class="setting-input">
                <option value="en-US">English (US)</option>
                <option value="en-GB">English (UK)</option>
                <option value="es-ES">Spanish</option>
                <option value="fr-FR">French</option>
                <option value="de-DE">German</option>
                <option value="it-IT">Italian</option>
                <option value="pt-BR">Portuguese (Brazil)</option>
                <option value="zh-CN">Chinese (Simplified)</option>
                <option value="ja-JP">Japanese</option>
              </select>
            </div>
          </div>
          
          <div class="settings-section">
            <h3>Audio Recording</h3>
            <div class="setting-group">
              <label for="audio-quality">Audio Quality</label>
              <select id="audio-quality" class="setting-input">
                <option value="low">Low (smaller files)</option>
                <option value="medium">Medium (balanced)</option>
                <option value="high">High (best quality)</option>
              </select>
            </div>
          </div>
          
          <div class="settings-section">
            <h3>Auto-save</h3>
            <div class="setting-group">
              <label>
                <input type="checkbox" id="auto-save" class="setting-checkbox">
                Enable auto-save
              </label>
              <p class="setting-description">
                Automatically save your entries while recording
              </p>
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-secondary" id="cancel-settings">Cancel</button>
          <button class="btn btn-primary" id="save-settings">Save Settings</button>
        </div>
      </div>
    `;
    
    return modal;
  }
  
  show() {
    if (!this.modal) {
      this.modal = this.createModal();
      document.body.appendChild(this.modal);
      this.attachEventListeners();
    }
    
    // Load current settings into UI
    this.loadCurrentSettings();
    
    // Show modal
    this.modal.classList.remove('hidden');
  }
  
  hide() {
    if (this.modal) {
      this.modal.classList.add('hidden');
    }
  }
  
  loadCurrentSettings() {
    // Speech provider
    const providerSelect = document.getElementById('speech-provider');
    providerSelect.value = this.settings.get('speechProvider');
    
    // API key
    this.updateApiKeySection();
    
    // Language
    const languageSelect = document.getElementById('language');
    languageSelect.value = this.settings.get('language');
    
    // Audio quality
    const qualitySelect = document.getElementById('audio-quality');
    qualitySelect.value = this.settings.get('audioQuality');
    
    // Auto-save
    const autoSaveCheckbox = document.getElementById('auto-save');
    autoSaveCheckbox.checked = this.settings.get('autoSave');
  }
  
  updateApiKeySection() {
    const provider = document.getElementById('speech-provider').value;
    const apiKeySection = document.getElementById('api-key-section');
    const apiKeyInput = document.getElementById('api-key');
    const apiKeyHelp = document.getElementById('api-key-help');
    
    if (provider === 'webspeech') {
      apiKeySection.style.display = 'none';
    } else {
      apiKeySection.style.display = 'block';
      apiKeyInput.value = this.settings.getApiKey(provider);
      
      switch (provider) {
        case 'openai-whisper':
          apiKeyHelp.innerHTML = 'Get your API key from <a href="https://platform.openai.com/api-keys" target="_blank">OpenAI Platform</a>';
          break;
        case 'azure':
          apiKeyHelp.textContent = 'Azure Speech Services API key';
          break;
        case 'google':
          apiKeyHelp.textContent = 'Google Cloud Speech-to-Text API key';
          break;
      }
    }
  }
  
  attachEventListeners() {
    // Close button
    document.getElementById('close-settings').addEventListener('click', () => {
      this.hide();
    });
    
    // Cancel button
    document.getElementById('cancel-settings').addEventListener('click', () => {
      this.hide();
    });
    
    // Save button
    document.getElementById('save-settings').addEventListener('click', () => {
      this.saveSettings();
    });
    
    // Provider change
    document.getElementById('speech-provider').addEventListener('change', () => {
      this.updateApiKeySection();
    });
    
    // Click outside to close
    this.modal.addEventListener('click', (e) => {
      if (e.target === this.modal) {
        this.hide();
      }
    });
  }
  
  saveSettings() {
    try {
      // Speech provider
      const provider = document.getElementById('speech-provider').value;
      this.settings.set('speechProvider', provider);
      
      // API key
      if (provider !== 'webspeech') {
        const apiKey = document.getElementById('api-key').value;
        this.settings.setApiKey(provider, apiKey);
      }
      
      // Language
      const language = document.getElementById('language').value;
      this.settings.set('language', language);
      
      // Audio quality
      const quality = document.getElementById('audio-quality').value;
      this.settings.set('audioQuality', quality);
      
      // Auto-save
      const autoSave = document.getElementById('auto-save').checked;
      this.settings.set('autoSave', autoSave);
      
      this.logger.info('Settings saved successfully');
      this.hide();
      
      // Show success message
      if (window.audioLogApp) {
        window.audioLogApp.showNotification('Settings saved successfully', 'success');
      }
    } catch (error) {
      this.logger.error('Failed to save settings:', error);
      if (window.audioLogApp) {
        window.audioLogApp.showNotification('Failed to save settings', 'error');
      }
    }
  }
}

// Export for use
window.SettingsManager = SettingsManager;
window.SettingsUI = SettingsUI;