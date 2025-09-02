/**
 * Speech Recognition Service for AudioLog
 * Handles Web Speech API integration and voice command detection
 */

class SpeechRecognitionService {
  constructor() {
    this.recognition = null;
    this.isListening = false;
    this.isPaused = false;
    this.finalTranscript = '';
    this.interimTranscript = '';
    this.confidenceScores = [];
    this.voiceCommandHandlers = new Map();
    this.transcriptionCallback = null;
    this.commandCallback = null;
    this.errorCallback = null;
    
    // Voice commands configuration
    this.voiceCommands = {
      PAUSE: ['pause recording', 'pause', 'stop recording temporarily'],
      RESUME: ['resume recording', 'resume', 'continue recording'],
      END: ['end entry', 'finish entry', 'save entry', 'stop and save']
    };
    
    this.logger = window.createLogger ? window.createLogger('SpeechRecognition') : console;
    
    this.init();
  }
  
  init() {
    // Check for Web Speech API support
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    
    if (!SpeechRecognition) {
      this.logger.error('Web Speech API not supported in this browser');
      throw new Error('Speech recognition not supported');
    }
    
    this.recognition = new SpeechRecognition();
    this.setupRecognition();
    this.logger.info('Speech recognition service initialized');
  }
  
  setupRecognition() {
    // Configure recognition settings
    this.recognition.continuous = true;
    this.recognition.interimResults = true;
    this.recognition.maxAlternatives = 1;
    this.recognition.lang = 'en-US'; // TODO: Make this configurable in settings
    
    // Handle recognition results
    this.recognition.onresult = (event) => {
      this.handleResults(event);
    };
    
    // Handle errors
    this.recognition.onerror = (event) => {
      this.handleError(event);
    };
    
    // Handle end of recognition
    this.recognition.onend = () => {
      this.logger.info('Recognition ended');
      if (this.isListening && !this.isPaused) {
        // Restart if we're still supposed to be listening
        this.logger.info('Restarting recognition...');
        try {
          this.recognition.start();
        } catch (e) {
          this.logger.error('Failed to restart recognition:', e);
        }
      }
    };
    
    // Handle start
    this.recognition.onstart = () => {
      this.logger.info('Recognition started');
    };
    
    // Handle speech start
    this.recognition.onspeechstart = () => {
      this.logger.info('Speech detected');
    };
    
    // Handle sound start
    this.recognition.onsoundstart = () => {
      this.logger.info('Sound detected');
    };
    
    // Handle no match
    this.recognition.onnomatch = () => {
      this.logger.warn('No speech match found');
    };
  }
  
  handleResults(event) {
    this.logger.debug('Recognition results received:', {
      resultIndex: event.resultIndex,
      resultsLength: event.results.length
    });
    
    let interimTranscript = '';
    let finalTranscript = '';
    
    // Process results from the last index
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      const transcript = result[0].transcript;
      const confidence = result[0].confidence || 0;
      
      this.logger.debug(`Result ${i}:`, {
        transcript: transcript,
        isFinal: result.isFinal,
        confidence: confidence
      });
      
      if (result.isFinal) {
        finalTranscript += transcript;
        this.confidenceScores.push(confidence);
        
        // Check for voice commands in final results
        this.checkForVoiceCommands(transcript);
      } else {
        interimTranscript += transcript;
      }
    }
    
    // Update transcripts
    if (finalTranscript) {
      this.finalTranscript += finalTranscript;
    }
    this.interimTranscript = interimTranscript;
    
    // Notify callback with combined transcript
    if (this.transcriptionCallback) {
      this.transcriptionCallback({
        final: this.finalTranscript,
        interim: this.interimTranscript,
        combined: this.finalTranscript + this.interimTranscript,
        confidence: this.getAverageConfidence()
      });
    }
  }
  
  checkForVoiceCommands(transcript) {
    const lowerTranscript = transcript.toLowerCase().trim();
    
    // Check each command type
    for (const [commandType, phrases] of Object.entries(this.voiceCommands)) {
      for (const phrase of phrases) {
        if (lowerTranscript.includes(phrase)) {
          this.logger.info(`Voice command detected: ${commandType} - "${phrase}"`);
          
          // Remove the command from the transcript
          const cleanedTranscript = this.removeCommandFromTranscript(transcript, phrase);
          this.finalTranscript = this.finalTranscript.replace(transcript, cleanedTranscript);
          
          // Execute command callback
          if (this.commandCallback) {
            this.commandCallback(commandType, phrase);
          }
          
          // Stop checking once we find a command
          return;
        }
      }
    }
  }
  
  removeCommandFromTranscript(transcript, command) {
    // Remove the command phrase from the transcript
    const regex = new RegExp(command, 'gi');
    return transcript.replace(regex, '').replace(/\s+/g, ' ').trim();
  }
  
  handleError(event) {
    this.logger.error('Speech recognition error:', event.error);
    
    let userMessage = 'Speech recognition error';
    let shouldRestart = true;
    this.networkErrorCount = (this.networkErrorCount || 0) + 1;
    
    switch (event.error) {
      case 'no-speech':
        userMessage = 'No speech detected. Please speak clearly.';
        this.networkErrorCount = 0; // Reset on non-network errors
        break;
      case 'audio-capture':
        userMessage = 'No microphone found. Please check your audio input.';
        shouldRestart = false;
        this.networkErrorCount = 0;
        break;
      case 'not-allowed':
        userMessage = 'Microphone access denied. Please allow microphone access.';
        shouldRestart = false;
        this.networkErrorCount = 0;
        break;
      case 'network':
        userMessage = 'Speech recognition requires internet connection. The Web Speech API needs to connect to Google servers.';
        // Stop trying after 3 network errors
        if (this.networkErrorCount > 3) {
          shouldRestart = false;
          userMessage += ' Please check your internet connection and firewall settings.';
        }
        break;
      case 'aborted':
        userMessage = 'Recognition aborted.';
        this.networkErrorCount = 0;
        break;
      default:
        userMessage = `Recognition error: ${event.error}`;
        this.networkErrorCount = 0;
    }
    
    if (this.errorCallback) {
      this.errorCallback({
        error: event.error,
        message: userMessage,
        fatal: !shouldRestart
      });
    }
    
    // Attempt to restart if not fatal and not too many network errors
    if (shouldRestart && this.isListening && !this.isPaused && this.networkErrorCount <= 3) {
      setTimeout(() => {
        this.logger.info('Attempting to restart recognition after error...');
        try {
          this.recognition.start();
        } catch (e) {
          this.logger.error('Failed to restart recognition:', e);
        }
      }, 2000); // Increased delay for network errors
    } else if (this.networkErrorCount > 3) {
      this.logger.error('Too many network errors, stopping recognition');
      this.isListening = false;
      if (this.errorCallback) {
        this.errorCallback({
          error: 'network-persistent',
          message: 'Unable to connect to speech recognition service. Please ensure you have internet access and try again.',
          fatal: true
        });
      }
    }
  }
  
  start(callbacks = {}) {
    if (this.isListening) {
      this.logger.warn('Recognition already started');
      return;
    }
    
    // Set callbacks
    this.transcriptionCallback = callbacks.onTranscription || null;
    this.commandCallback = callbacks.onCommand || null;
    this.errorCallback = callbacks.onError || null;
    
    // Reset state
    this.finalTranscript = '';
    this.interimTranscript = '';
    this.confidenceScores = [];
    this.isListening = true;
    this.isPaused = false;
    
    try {
      this.recognition.start();
      this.logger.info('Started speech recognition');
    } catch (error) {
      this.logger.error('Failed to start recognition:', error);
      this.isListening = false;
      throw error;
    }
  }
  
  pause() {
    if (!this.isListening || this.isPaused) {
      this.logger.warn('Recognition not active or already paused');
      return;
    }
    
    this.isPaused = true;
    this.recognition.stop();
    this.logger.info('Paused speech recognition');
  }
  
  resume() {
    if (!this.isListening || !this.isPaused) {
      this.logger.warn('Recognition not paused');
      return;
    }
    
    this.isPaused = false;
    try {
      this.recognition.start();
      this.logger.info('Resumed speech recognition');
    } catch (error) {
      this.logger.error('Failed to resume recognition:', error);
      throw error;
    }
  }
  
  stop() {
    if (!this.isListening) {
      this.logger.warn('Recognition not active');
      return;
    }
    
    this.isListening = false;
    this.isPaused = false;
    this.recognition.stop();
    this.logger.info('Stopped speech recognition');
    
    // Return final transcript
    return {
      transcript: this.finalTranscript,
      confidence: this.getAverageConfidence()
    };
  }
  
  getAverageConfidence() {
    if (this.confidenceScores.length === 0) return 0;
    const sum = this.confidenceScores.reduce((a, b) => a + b, 0);
    return sum / this.confidenceScores.length;
  }
  
  // Configuration methods
  setLanguage(lang) {
    this.recognition.lang = lang;
    this.logger.info(`Set recognition language to: ${lang}`);
  }
  
  addVoiceCommand(commandType, phrases) {
    if (!this.voiceCommands[commandType]) {
      this.voiceCommands[commandType] = [];
    }
    this.voiceCommands[commandType].push(...phrases);
    this.logger.info(`Added voice commands for ${commandType}:`, phrases);
  }
  
  isSupported() {
    return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  }
}

// Export for use in app.js
window.SpeechRecognitionService = SpeechRecognitionService;