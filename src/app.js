/**
 * AudioLog - Voice-Dictated Journal Application
 * Main Application JavaScript File
 */

// Import logger
const logger = window.createLogger ? window.createLogger('Renderer') : { 
  log: console.log, 
  info: console.info, 
  warn: console.warn, 
  error: console.error,
  debug: console.debug,
  time: console.time,
  timeEnd: console.timeEnd
};

class AudioLogApp {
  constructor() {
    this.state = {
      recording: false,
      paused: false,
      transcription: '',
      currentEntry: null,
      entries: [],
      recordingTime: 0,
      wordCount: 0
    };

    this.elements = {};
    this.timers = {
      recording: null,
      statusUpdate: null,
      transcription: null
    };

    this.speechRecognition = null;
    this.audioRecorder = null;
    this.currentAudioBlob = null;
    this.commandListener = null; // Always-on voice command listener

    this.init();
  }

  init() {
    this.bindElements();
    this.setupEventListeners();
    this.setupMenuHandlers();
    this.initializeSpeechRecognition();
    this.initializeAudioRecorder();
    this.updateUI();
    this.loadRecentEntries();
    this.updateRecognitionModeIndicator();
    
    // Start background listening for commands
    this.startBackgroundListener();
    
    logger.info('AudioLog initialized');
  }

  initializeSpeechRecognition() {
    try {
      // Check for local storage preference (default to local mode)
      const storedPreference = localStorage.getItem('audiolog-use-local-stt');
      const useLocalMode = storedPreference === null ? true : storedPreference === 'true';
      
      // Set default if not already set
      if (storedPreference === null) {
        localStorage.setItem('audiolog-use-local-stt', 'true');
      }
      
      if (useLocalMode || !navigator.onLine) {
        // Use local speech recognition
        logger.info('Using local speech recognition mode');
        
        if (!window.LocalSpeechRecognitionService) {
          logger.error('LocalSpeechRecognitionService not loaded');
          this.showNotification('Local speech recognition service not available', 'error');
          return;
        }
        
        this.speechRecognition = new LocalSpeechRecognitionService();
        this.showNotification('Using local speech processing (no transcription yet)', 'info');
      } else {
        // Try Web Speech API first
        if (!window.SpeechRecognitionService) {
          logger.error('SpeechRecognitionService not loaded');
          this.showNotification('Speech recognition service not available', 'error');
          return;
        }

        // Check browser support directly
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRecognition) {
          logger.error('Browser does not support Web Speech API, falling back to local mode');
          this.speechRecognition = new LocalSpeechRecognitionService();
          this.showNotification('Using local speech processing mode', 'info');
        } else {
          this.speechRecognition = new SpeechRecognitionService();
        }
      }
      
      if (!this.speechRecognition.isSupported()) {
        logger.warn('Speech recognition not supported in this browser');
        this.showNotification('Speech recognition not supported in your browser', 'warning');
        return;
      }

      logger.info('Speech recognition initialized successfully');
      
      // Check Whisper status if in local mode
      if (this.speechRecognition instanceof LocalSpeechRecognitionService) {
        this.checkWhisperStatus();
      }
      
      // Test microphone permissions
      navigator.mediaDevices.getUserMedia({ audio: true })
        .then(stream => {
          logger.info('Microphone access granted');
          stream.getTracks().forEach(track => track.stop());
        })
        .catch(err => {
          logger.error('Microphone access denied:', err);
          this.showNotification('Microphone access required. Please allow microphone permissions.', 'error');
        });
        
    } catch (error) {
      logger.error('Failed to initialize speech recognition:', error);
      this.showNotification('Failed to initialize speech recognition', 'error');
    }
  }

  initializeAudioRecorder() {
    try {
      if (!window.AudioRecorderService) {
        logger.error('AudioRecorderService not loaded');
        this.showNotification('Audio recording service not available', 'error');
        return;
      }

      if (!AudioRecorderService.isSupported()) {
        logger.warn('Audio recording not supported in this browser');
        this.showNotification('Audio recording not supported in your browser', 'warning');
        return;
      }

      this.audioRecorder = new AudioRecorderService();
      logger.info('Audio recorder initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize audio recorder:', error);
      this.showNotification('Failed to initialize audio recording', 'error');
    }
  }

  bindElements() {
    // Recording controls
    this.elements.recordBtn = document.getElementById('record-btn');
    this.elements.pauseBtn = document.getElementById('pause-btn');
    this.elements.stopBtn = document.getElementById('stop-btn');
    this.elements.secondaryControls = document.getElementById('secondary-controls');

    // Status display
    this.elements.recordingStatus = document.getElementById('recording-status');
    this.elements.statusEmoji = document.getElementById('status-emoji');
    this.elements.statusText = document.getElementById('status-text');
    this.elements.statusSubtitle = document.getElementById('status-subtitle');

    // Transcription
    this.elements.transcriptionContainer = document.getElementById('transcription-container');
    this.elements.transcriptionText = document.getElementById('transcription-text');
    this.elements.wordCount = document.getElementById('word-count');
    this.elements.recordingTime = document.getElementById('recording-time');
    this.elements.confidenceIndicator = document.getElementById('confidence-indicator');

    // Voice commands help
    this.elements.voiceCommands = document.getElementById('voice-commands');

    // Sidebar
    this.elements.recentEntries = document.getElementById('recent-entries');
    this.elements.newEntryBtn = document.getElementById('new-entry-btn');
    this.elements.browseEntriesBtn = document.getElementById('browse-entries-btn');

    // Header controls
    this.elements.searchBtn = document.getElementById('search-btn');
    this.elements.settingsBtn = document.getElementById('settings-btn');

    // Search modal
    this.elements.searchModal = document.getElementById('search-modal');
    this.elements.closeSearch = document.getElementById('close-search');
    this.elements.searchInput = document.getElementById('search-input');
    this.elements.searchResults = document.getElementById('search-results');

    // Status bar
    this.elements.appVersion = document.getElementById('app-version');
    this.elements.connectionStatus = document.getElementById('connection-status');
    this.elements.storageInfo = document.getElementById('storage-info');
  }

  setupEventListeners() {
    // Recording controls
    this.elements.recordBtn.addEventListener('click', () => this.toggleRecording());
    this.elements.pauseBtn.addEventListener('click', () => this.pauseRecording());
    this.elements.stopBtn.addEventListener('click', () => this.stopRecording());

    // Sidebar actions
    this.elements.newEntryBtn.addEventListener('click', () => this.startNewEntry());
    this.elements.browseEntriesBtn.addEventListener('click', () => this.browseEntries());

    // Header controls
    this.elements.searchBtn.addEventListener('click', () => this.openSearchModal());
    this.elements.settingsBtn.addEventListener('click', () => this.openSettings());

    // Search modal
    this.elements.closeSearch.addEventListener('click', () => this.closeSearchModal());
    this.elements.searchInput.addEventListener('input', (e) => this.performSearch(e.target.value));

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => this.handleKeyboard(e));
    
    // Add test key combination (Ctrl/Cmd + T)
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 't') {
        e.preventDefault();
        this.testSpeechRecognition();
      }
    });

    // Modal backdrop clicks
    this.elements.searchModal.addEventListener('click', (e) => {
      if (e.target === this.elements.searchModal) {
        this.closeSearchModal();
      }
    });
  }

  setupMenuHandlers() {
    // Menu event handlers from Electron
    if (window.electronAPI) {
      window.electronAPI.onMenuNewEntry(() => this.startNewEntry());
      window.electronAPI.onMenuSaveEntry(() => this.saveCurrentEntry());
      window.electronAPI.onMenuStartRecording(() => this.startRecording());
      window.electronAPI.onMenuPauseRecording(() => this.pauseRecording());
      window.electronAPI.onMenuStopRecording(() => this.stopRecording());
      window.electronAPI.onMenuSearch(() => this.openSearchModal());
    }
  }

  // Recording Management
  toggleRecording() {
    if (this.state.recording) {
      if (this.state.paused) {
        this.resumeRecording();
      } else {
        this.pauseRecording();
      }
    } else {
      this.startRecording();
    }
  }

  startRecording() {
    logger.info('Starting recording...');
    
    // Check if speech recognition is available
    if (!this.speechRecognition) {
      this.showNotification('Speech recognition not available', 'error');
      return;
    }
    
    this.state.recording = true;
    this.state.paused = false;
    this.state.transcription = '';
    this.state.recordingTime = 0;
    this.state.wordCount = 0;

    // Start recording timer
    this.timers.recording = setInterval(() => {
      this.state.recordingTime++;
      this.updateRecordingTime();
    }, 1000);

    // Start audio recording
    if (this.audioRecorder) {
      this.audioRecorder.start().catch(error => {
        logger.error('Failed to start audio recording:', error);
        this.showNotification('Audio recording failed: ' + error.message, 'warning');
      });
    }
    
    // Stop background listener and start recording with callbacks
    if (this.speechRecognition) {
      this.speechRecognition.stop();
      
      // Start with recording callbacks
      setTimeout(() => {
        this.speechRecognition.start({
          onTranscription: (data) => {
            if (this.state.recording && !this.state.paused) {
              this.handleTranscription(data);
            }
          },
          onCommand: (command, phrase) => {
            this.handleVoiceCommand(command, phrase);
          },
          onError: (error) => {
            this.handleRecognitionError(error);
          }
        }).then(() => {
          logger.info('Speech recognition started for recording');
        }).catch(error => {
          logger.error('Failed to start speech recognition:', error);
        });
      }, 100);
    }

    this.updateUI();
    this.showNotification('Recording started', 'success');
  }

  pauseRecording() {
    if (!this.state.recording) return;

    logger.info('Pausing recording...');
    
    this.state.paused = true;
    
    if (this.timers.recording) {
      clearInterval(this.timers.recording);
      this.timers.recording = null;
    }

    // Pause speech recognition
    if (this.speechRecognition) {
      this.speechRecognition.pause();
    }

    // Pause audio recording
    if (this.audioRecorder) {
      this.audioRecorder.pause();
    }

    this.updateUI();
    this.showNotification('Recording paused', 'warning');
  }

  resumeRecording() {
    if (!this.state.recording || !this.state.paused) return;

    logger.info('Resuming recording...');
    
    this.state.paused = false;

    // Restart recording timer
    this.timers.recording = setInterval(() => {
      this.state.recordingTime++;
      this.updateRecordingTime();
    }, 1000);

    // Resume speech recognition
    if (this.speechRecognition) {
      try {
        this.speechRecognition.resume();
      } catch (error) {
        logger.error('Failed to resume recording:', error);
        this.showNotification('Failed to resume recording', 'error');
      }
    }

    // Resume audio recording
    if (this.audioRecorder) {
      this.audioRecorder.resume();
    }

    this.updateUI();
    this.showNotification('Recording resumed', 'success');
  }

  stopRecording() {
    if (!this.state.recording) return;

    logger.info('Stopping recording...');
    
    this.state.recording = false;
    this.state.paused = false;

    if (this.timers.recording) {
      clearInterval(this.timers.recording);
      this.timers.recording = null;
    }

    // Stop audio recording
    if (this.audioRecorder && this.audioRecorder.getState() !== 'inactive') {
      this.audioRecorder.stop().then(audioData => {
        if (audioData && audioData.blob) {
          this.currentAudioBlob = audioData.blob;
          logger.info('Audio recording saved:', {
            duration: audioData.duration,
            size: audioData.size,
            type: audioData.mimeType,
            blobSize: audioData.blob.size
          });
          
          // Save entry after audio is ready
          this.saveCurrentEntry();
        } else {
          logger.warn('No audio data received from recorder');
          this.saveCurrentEntry();
        }
      }).catch(error => {
        logger.error('Failed to stop audio recording:', error);
        // Save entry even if audio fails
        this.saveCurrentEntry();
      });
    } else {
      // No audio recorder or not recording, just save the transcription
      logger.info('No active audio recording to stop');
      this.saveCurrentEntry();
    }

    // Restart background listener
    this.startBackgroundListener();

    this.updateUI();
    this.showNotification('Recording stopped', 'info');
  }

  // Entry Management
  startNewEntry() {
    logger.info('Starting new entry...');
    
    if (this.state.recording) {
      this.stopRecording();
    }

    this.state.currentEntry = {
      id: Date.now(),
      title: '',
      content: '',
      audioFile: null,
      createdAt: new Date(),
      wordCount: 0,
      duration: 0
    };

    this.state.transcription = '';
    this.state.wordCount = 0;
    this.state.recordingTime = 0;

    this.updateUI();
    this.showNotification('New entry started', 'info');
  }

  saveCurrentEntry() {
    if (!this.state.currentEntry && !this.state.transcription) {
      this.showNotification('No entry to save', 'warning');
      return;
    }

    logger.info('Saving entry...');

    // Create or update entry
    if (!this.state.currentEntry) {
      this.state.currentEntry = {
        id: Date.now(),
        title: this.generateEntryTitle(),
        content: this.state.transcription,
        audioFile: null,
        audioBlob: this.currentAudioBlob, // Store blob temporarily
        createdAt: new Date(),
        wordCount: this.state.wordCount,
        duration: this.state.recordingTime
      };
    } else {
      this.state.currentEntry.content = this.state.transcription;
      this.state.currentEntry.wordCount = this.state.wordCount;
      this.state.currentEntry.duration = this.state.recordingTime;
      this.state.currentEntry.audioBlob = this.currentAudioBlob;
    }

    // TODO: Actual file saving in Phase 3
    this.state.entries.unshift(this.state.currentEntry);
    this.updateRecentEntries();
    
    this.showNotification('Entry saved successfully', 'success');
    
    // Reset state
    this.state.currentEntry = null;
    this.state.transcription = '';
    this.currentAudioBlob = null;
    this.updateUI();
  }

  generateEntryTitle() {
    const now = new Date();
    const timeStr = now.toLocaleTimeString('en-US', { 
      hour: 'numeric', 
      minute: '2-digit',
      hour12: true 
    });
    
    const words = this.state.transcription.split(' ').slice(0, 5).join(' ');
    return words || `Entry ${timeStr}`;
  }

  // UI Updates
  updateUI() {
    this.updateRecordingStatus();
    this.updateRecordingControls();
    this.updateTranscription();
    this.updateVoiceCommandsHelp();
  }

  updateRecordingStatus() {
    const status = this.elements.recordingStatus;
    const emoji = this.elements.statusEmoji;
    const text = this.elements.statusText;
    const subtitle = this.elements.statusSubtitle;

    // Remove all status classes
    status.classList.remove('idle', 'recording', 'paused', 'processing');

    if (this.state.recording) {
      if (this.state.paused) {
        status.classList.add('paused');
        emoji.textContent = '⏸️';
        text.textContent = 'Recording Paused';
        subtitle.textContent = 'Say "resume recording" or click Resume to continue';
      } else {
        status.classList.add('recording');
        emoji.textContent = '🔴';
        text.textContent = 'Recording...';
        subtitle.textContent = 'Speak naturally. Use voice commands to control recording.';
      }
    } else {
      status.classList.add('idle');
      emoji.textContent = '🎤';
      text.textContent = 'Ready to Record';
      subtitle.textContent = 'Click the record button or press Space to start';
    }
  }

  updateRecordingControls() {
    const recordBtn = this.elements.recordBtn;
    const recordIcon = recordBtn.querySelector('.record-icon');
    const recordText = recordBtn.querySelector('.record-text');
    const secondaryControls = this.elements.secondaryControls;

    // Remove all classes
    recordBtn.classList.remove('recording', 'paused');

    if (this.state.recording) {
      if (this.state.paused) {
        recordBtn.classList.add('paused');
        recordIcon.textContent = '▶️';
        recordText.textContent = 'Resume Recording';
      } else {
        recordBtn.classList.add('recording');
        recordIcon.textContent = '🟢';
        recordText.textContent = 'Recording...';
      }
      secondaryControls.classList.remove('hidden');
    } else {
      recordIcon.textContent = '🔴';
      recordText.textContent = 'Start Recording';
      secondaryControls.classList.add('hidden');
    }
  }

  updateTranscription() {
    const container = this.elements.transcriptionContainer;
    const text = this.elements.transcriptionText;

    if (this.state.recording || this.state.transcription) {
      container.classList.remove('hidden');
      text.textContent = this.state.transcription || 'Start speaking...';
      
      // Update stats
      this.elements.wordCount.textContent = `${this.state.wordCount} words`;
      this.updateConfidenceIndicator();
    } else {
      container.classList.add('hidden');
    }
  }

  updateVoiceCommandsHelp() {
    const help = this.elements.voiceCommands;
    
    if (this.state.recording) {
      help.classList.remove('hidden');
    } else {
      help.classList.add('hidden');
    }
  }

  updateRecordingTime() {
    const minutes = Math.floor(this.state.recordingTime / 60);
    const seconds = this.state.recordingTime % 60;
    const timeStr = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    this.elements.recordingTime.textContent = timeStr;
  }

  updateConfidenceIndicator(confidence = 0) {
    const indicator = this.elements.confidenceIndicator;
    
    indicator.classList.remove('high', 'medium', 'low');
    if (confidence > 0.8) {
      indicator.classList.add('high');
    } else if (confidence > 0.6) {
      indicator.classList.add('medium');
    } else {
      indicator.classList.add('low');
    }
  }

  // Recent Entries Management
  loadRecentEntries() {
    // TODO: Load from file system in Phase 3
    this.updateRecentEntries();
  }

  updateRecentEntries() {
    const container = this.elements.recentEntries;
    
    if (this.state.entries.length === 0) {
      container.innerHTML = `
        <div class="entry-item placeholder">
          <div class="entry-date">No entries yet</div>
          <div class="entry-preview">Start recording your first journal entry!</div>
        </div>
      `;
      return;
    }

    container.innerHTML = this.state.entries.slice(0, 5).map(entry => `
      <div class="entry-item" data-entry-id="${entry.id}">
        <div class="entry-date">${this.formatDate(entry.createdAt)}</div>
        <div class="entry-preview">${this.truncateText(entry.content || entry.title, 60)}</div>
      </div>
    `).join('');

    // Add click handlers
    container.querySelectorAll('.entry-item:not(.placeholder)').forEach(item => {
      item.addEventListener('click', (e) => {
        const entryId = parseInt(e.currentTarget.dataset.entryId);
        this.openEntry(entryId);
      });
    });
  }

  // Search Functionality
  openSearchModal() {
    this.elements.searchModal.classList.remove('hidden');
    this.elements.searchInput.focus();
  }

  closeSearchModal() {
    this.elements.searchModal.classList.add('hidden');
    this.elements.searchInput.value = '';
    this.elements.searchResults.innerHTML = '';
  }

  performSearch(query) {
    if (!query.trim()) {
      this.elements.searchResults.innerHTML = '';
      return;
    }

    // TODO: Implement semantic search with Qdrant in Phase 4
    // For now, simple text search
    const results = this.state.entries.filter(entry => 
      entry.title.toLowerCase().includes(query.toLowerCase()) ||
      entry.content.toLowerCase().includes(query.toLowerCase())
    );

    this.elements.searchResults.innerHTML = results.length > 0 
      ? results.map(entry => `
          <div class="entry-item" data-entry-id="${entry.id}">
            <div class="entry-date">${this.formatDate(entry.createdAt)}</div>
            <div class="entry-preview">${this.highlightSearchTerm(entry.content || entry.title, query)}</div>
          </div>
        `).join('')
      : '<div class="entry-item placeholder"><div class="entry-preview">No matching entries found</div></div>';

    // Add click handlers to results
    this.elements.searchResults.querySelectorAll('.entry-item:not(.placeholder)').forEach(item => {
      item.addEventListener('click', (e) => {
        const entryId = parseInt(e.currentTarget.dataset.entryId);
        this.openEntry(entryId);
        this.closeSearchModal();
      });
    });
  }

  // Event Handlers
  handleKeyboard(e) {
    // Space bar to toggle recording (if not in input field)
    if (e.code === 'Space' && !['INPUT', 'TEXTAREA'].includes(e.target.tagName)) {
      e.preventDefault();
      this.toggleRecording();
    }
    
    // Escape to stop recording or close modal
    if (e.code === 'Escape') {
      if (this.state.recording) {
        this.stopRecording();
      } else if (!this.elements.searchModal.classList.contains('hidden')) {
        this.closeSearchModal();
      }
    }

    // Ctrl/Cmd + N for new entry
    if ((e.ctrlKey || e.metaKey) && e.key === 'n') {
      e.preventDefault();
      this.startNewEntry();
    }

    // Ctrl/Cmd + S to save
    if ((e.ctrlKey || e.metaKey) && e.key === 's') {
      e.preventDefault();
      this.saveCurrentEntry();
    }

    // Ctrl/Cmd + F for search
    if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
      e.preventDefault();
      this.openSearchModal();
    }
    
    // Ctrl/Cmd + L to toggle local mode
    if ((e.ctrlKey || e.metaKey) && e.key === 'l') {
      e.preventDefault();
      this.toggleLocalMode();
    }
  }

  openEntry(entryId) {
    const entry = this.state.entries.find(e => e.id === entryId);
    if (entry) {
      logger.info('Opening entry:', entry);
      
      // Create a modal to view the entry
      this.showEntryModal(entry);
    }
  }
  
  showEntryModal(entry) {
    // Remove existing modal if any
    const existingModal = document.getElementById('entry-modal');
    if (existingModal) {
      existingModal.remove();
    }
    
    // Create modal HTML
    const modal = document.createElement('div');
    modal.id = 'entry-modal';
    modal.className = 'modal';
    modal.innerHTML = `
      <div class="modal-content">
        <div class="modal-header">
          <h3>${this.truncateText(entry.title, 50)}</h3>
          <button class="close-btn" id="close-entry-modal">&times;</button>
        </div>
        <div class="modal-body">
          <div class="entry-metadata">
            <span class="entry-date">${this.formatDate(entry.createdAt)}</span>
            <span class="entry-stats">${entry.wordCount} words • ${this.formatDuration(entry.duration)}</span>
          </div>
          <div class="entry-content">
            ${entry.content || '<em>No transcription available</em>'}
          </div>
          ${entry.audioBlob ? `
            <div class="entry-audio">
              <h4>Audio Recording</h4>
              <audio controls id="entry-audio-player">
                Your browser does not support the audio element.
              </audio>
            </div>
          ` : ''}
        </div>
      </div>
    `;
    
    document.body.appendChild(modal);
    
    // Add event listeners
    document.getElementById('close-entry-modal').addEventListener('click', () => {
      modal.remove();
    });
    
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        modal.remove();
      }
    });
    
    // Handle audio playback if available
    if (entry.audioBlob) {
      logger.info('Entry has audio blob:', {
        size: entry.audioBlob.size,
        type: entry.audioBlob.type
      });
      
      const audioPlayer = document.getElementById('entry-audio-player');
      if (audioPlayer) {
        try {
          // Create blob URL
          const audioUrl = URL.createObjectURL(entry.audioBlob);
          
          // Set the source
          audioPlayer.src = audioUrl;
          
          logger.info('Created audio URL:', audioUrl);
          
          // Add load event handler
          audioPlayer.onloadedmetadata = () => {
            logger.info('Audio metadata loaded:', {
              duration: audioPlayer.duration,
              readyState: audioPlayer.readyState
            });
          };
          
          audioPlayer.oncanplaythrough = () => {
            logger.info('Audio can play through');
          };
          
          // Add error handling for audio playback
          audioPlayer.onerror = (e) => {
            logger.error('Audio playback error:', {
              error: e,
              readyState: audioPlayer.readyState,
              networkState: audioPlayer.networkState,
              errorCode: audioPlayer.error?.code,
              errorMessage: audioPlayer.error?.message
            });
            this.showNotification('Failed to load audio. The format may not be supported.', 'error');
          };
          
          audioPlayer.onloadeddata = () => {
            logger.info('Audio loaded successfully');
          };
          
          // Load the audio
          audioPlayer.load();
          
          // Clean up blob URL when modal is closed
          const cleanup = () => {
            URL.revokeObjectURL(audioUrl);
            modal.removeEventListener('DOMNodeRemoved', cleanup);
          };
          modal.addEventListener('DOMNodeRemoved', cleanup);
        } catch (error) {
          logger.error('Failed to set up audio playback:', error);
          this.showNotification('Failed to set up audio playback', 'error');
        }
      } else {
        logger.error('Audio player element not found');
      }
    } else {
      logger.warn('Entry has no audio blob');
    }
    
    // Handle escape key
    const escapeHandler = (e) => {
      if (e.key === 'Escape') {
        modal.remove();
        document.removeEventListener('keydown', escapeHandler);
      }
    };
    document.addEventListener('keydown', escapeHandler);
  }
  
  formatDuration(seconds) {
    if (!seconds) return '0:00';
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${minutes}:${secs.toString().padStart(2, '0')}`;
  }

  browseEntries() {
    logger.info('Browse entries clicked');
    // TODO: Implement entries browser interface
    this.showNotification('Entry browser coming in Phase 3', 'info');
  }

  openSettings() {
    logger.info('Settings clicked');
    // TODO: Implement settings interface
    this.showNotification('Settings coming in Phase 6', 'info');
  }

  // Speech Recognition Handlers
  handleTranscription(data) {
    // Update transcription state
    this.state.transcription = data.combined;
    this.state.wordCount = data.combined.split(' ').filter(word => word.length > 0).length;
    
    // Update UI
    this.updateTranscription();
    
    // Update confidence indicator
    this.updateConfidenceIndicator(data.confidence);
    
    logger.debug('Transcription update:', {
      final: data.final.length,
      interim: data.interim.length,
      wordCount: this.state.wordCount,
      confidence: data.confidence
    });
  }

  handleVoiceCommand(command, phrase) {
    logger.info(`Voice command received: ${command} - "${phrase}"`);
    logger.info(`Current state: recording=${this.state.recording}, paused=${this.state.paused}`);
    
    switch (command) {
      case 'START':
        if (!this.state.recording) {
          logger.info('Executing START command - starting recording');
          this.startRecording();
        } else {
          logger.info('Already recording, ignoring START command');
        }
        break;
      case 'PAUSE':
        if (this.state.recording && !this.state.paused) {
          logger.info('Executing PAUSE command');
          this.pauseRecording();
        } else {
          logger.info('Not recording or already paused, ignoring PAUSE command');
        }
        break;
      case 'RESUME':
        if (this.state.recording && this.state.paused) {
          logger.info('Executing RESUME command');
          this.resumeRecording();
        } else {
          logger.info('Not paused, ignoring RESUME command');
        }
        break;
      case 'END':
        logger.info(`END command received. Recording state: ${this.state.recording}`);
        if (this.state.recording) {
          logger.info('Executing END command - stopping recording');
          this.stopRecording();
        } else {
          logger.info('Not recording, ignoring END command');
        }
        break;
      default:
        logger.warn('Unknown voice command:', command);
    }
  }

  handleRecognitionError(error) {
    logger.error('Recognition error:', error);
    
    if (error.fatal) {
      // Fatal error - stop recording
      this.stopRecording();
    }
    
    this.showNotification(error.message, 'error');
  }

  // Utility Methods
  formatDate(date) {
    const now = new Date();
    const diff = now - date;
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    
    if (days === 0) {
      return date.toLocaleTimeString('en-US', { 
        hour: 'numeric', 
        minute: '2-digit',
        hour12: true 
      });
    } else if (days === 1) {
      return 'Yesterday';
    } else if (days < 7) {
      return date.toLocaleDateString('en-US', { weekday: 'long' });
    } else {
      return date.toLocaleDateString('en-US', { 
        month: 'short', 
        day: 'numeric' 
      });
    }
  }

  truncateText(text, maxLength) {
    if (text.length <= maxLength) return text;
    return text.substring(0, maxLength) + '...';
  }

  highlightSearchTerm(text, term) {
    if (!term) return text;
    const regex = new RegExp(`(${term})`, 'gi');
    return text.replace(regex, '<strong>$1</strong>');
  }

  showNotification(message, type = 'info') {
    logger.log(`[${type.toUpperCase()}] ${message}`);
    
    // Update status bar
    this.elements.storageInfo.textContent = message;
    
    // Clear after 3 seconds
    setTimeout(() => {
      this.elements.storageInfo.textContent = 'Ready';
    }, 3000);
  }

  async checkWhisperStatus() {
    if (window.electronAPI && window.electronAPI.whisperStatus) {
      try {
        const status = await window.electronAPI.whisperStatus();
        if (status.initialized) {
          logger.info('Whisper is available:', status.modelInfo);
          this.showNotification('Local transcription ready (Whisper tiny model)', 'success');
        } else {
          logger.warn('Whisper not initialized');
          this.showNotification('Local mode active but Whisper not available - downloading model...', 'warning');
        }
      } catch (error) {
        logger.error('Failed to check Whisper status:', error);
      }
    }
  }

  toggleLocalMode() {
    const currentMode = localStorage.getItem('audiolog-use-local-stt') === 'true';
    const newMode = !currentMode;
    
    localStorage.setItem('audiolog-use-local-stt', newMode.toString());
    
    logger.info(`Switching to ${newMode ? 'local' : 'online'} speech recognition mode`);
    this.showNotification(`Switched to ${newMode ? 'local' : 'online'} speech recognition mode. Restart recording to apply.`, 'info');
    
    // Stop current recording if active
    if (this.state.recording) {
      this.stopRecording();
    }
    
    // Reinitialize speech recognition
    this.speechRecognition = null;
    this.initializeSpeechRecognition();
    
    // Update mode indicator
    this.updateRecognitionModeIndicator();
  }
  
  updateRecognitionModeIndicator() {
    const isLocalMode = localStorage.getItem('audiolog-use-local-stt') === 'true';
    const modeElement = document.getElementById('recognition-mode');
    if (modeElement) {
      modeElement.textContent = isLocalMode ? 'Local Mode' : 'Online Mode';
      modeElement.title = isLocalMode ? 'Using local Whisper transcription' : 'Using Web Speech API';
    }
  }
  
  startBackgroundListener() {
    logger.info('Starting background voice command listener...');
    
    if (this.speechRecognition && !this.state.recording) {
      // Stop any existing listening first
      this.speechRecognition.stop();
      
      // Start the speech recognition in background mode
      setTimeout(() => {
        this.speechRecognition.start({
          onTranscription: (data) => {
            // Only process transcriptions when recording
            if (this.state.recording && !this.state.paused) {
              this.handleTranscription(data);
            }
          },
          onCommand: (command, phrase) => {
            logger.info('Background listener detected command:', command, phrase);
            this.handleVoiceCommand(command, phrase);
          },
          onError: (error) => {
            logger.error('Background listener error:', error);
            if (!error.fatal && !this.state.recording) {
              // Restart background listener if it fails
              setTimeout(() => this.startBackgroundListener(), 1000);
            }
          }
        }).then(() => {
          logger.info('Background listener started successfully');
        }).catch(error => {
          logger.error('Failed to start background listener:', error);
        });
      }, 100);
    }
  }

  // Test speech recognition directly
  testSpeechRecognition() {
    logger.info('Testing speech recognition...');
    this.showNotification('Testing speech recognition... Check console for details', 'info');
    
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      logger.error('No SpeechRecognition API available');
      this.showNotification('Speech Recognition API not available', 'error');
      return;
    }
    
    const testRecognition = new SpeechRecognition();
    testRecognition.continuous = false;
    testRecognition.interimResults = true;
    testRecognition.lang = 'en-US';
    
    testRecognition.onstart = () => {
      logger.info('Test recognition started - speak now!');
      this.showNotification('Test started - speak now!', 'success');
    };
    
    testRecognition.onresult = (event) => {
      logger.info('Test result:', event.results[0][0].transcript);
      this.showNotification(`Heard: "${event.results[0][0].transcript}"`, 'success');
    };
    
    testRecognition.onerror = (event) => {
      logger.error('Test error:', event.error);
      this.showNotification(`Test error: ${event.error}`, 'error');
    };
    
    testRecognition.onend = () => {
      logger.info('Test recognition ended');
    };
    
    try {
      testRecognition.start();
    } catch (e) {
      logger.error('Failed to start test:', e);
      this.showNotification('Failed to start test', 'error');
    }
  }

}

// Initialize app when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  window.audioLogApp = new AudioLogApp();
});

// Handle app version display
if (window.electronAPI) {
  window.electronAPI.getAppVersion().then(version => {
    document.getElementById('app-version').textContent = `AudioLog v${version}`;
  });
}