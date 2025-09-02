/**
 * Local Speech Recognition Service for AudioLog
 * Processes audio locally without requiring internet connection
 */

class LocalSpeechRecognitionService {
  constructor() {
    this.logger = window.createLogger ? window.createLogger('LocalSpeechRecognition') : console;
    this.isListening = false;
    this.isPaused = false;
    this.audioContext = null;
    this.mediaRecorder = null;
    this.audioChunks = [];
    this.transcriptionCallback = null;
    this.commandCallback = null;
    this.errorCallback = null;
    
    // Voice commands configuration - order matters! More specific phrases first
    this.voiceCommands = {
      START: ['start recording', 'start request', 'begin recording', 'start record', 'record now', 'start', 'record'],
      PAUSE: ['pause recording', 'pause', 'hold on', 'wait', 'pause it'],
      RESUME: ['resume recording', 'resume', 'continue', 'keep going', 'continue recording', 'go on'],
      END: ['stop recording', 'end recording', 'finish recording', 'end entry', 'finish entry', 'save entry', 'stop', 'done', 'finish', 'end']
    };
    
    // Configuration
    this.chunkDuration = 2000; // Process audio every 2 seconds for better accuracy
    this.sampleRate = 16000; // 16kHz for speech
    
    // Transcription accumulator
    this.fullTranscript = '';
    this.currentChunkStart = 0;
    
    // Voice activity detection
    this.audioProcessor = null;
    this.silenceThreshold = 0.005; // Lowered for better speech detection
    this.speechDetected = false;
    this.silenceTimer = null;
    this.minSpeechDuration = 500; // Minimum ms of speech before processing
  }
  
  async initialize() {
    try {
      this.logger.info('Initializing local speech recognition...');
      this.logger.info('Local speech recognition initialized');
      return true;
    } catch (error) {
      this.logger.error('Failed to initialize:', error);
      throw error;
    }
  }
  
  async start(callbacks = {}) {
    if (this.isListening) {
      this.logger.warn('Already listening - stopping first');
      this.stop();
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    
    this.transcriptionCallback = callbacks.onTranscription || null;
    this.commandCallback = callbacks.onCommand || null;
    this.errorCallback = callbacks.onError || null;
    
    this.logger.info('Callbacks registered:', {
      hasTranscription: !!this.transcriptionCallback,
      hasCommand: !!this.commandCallback,
      hasError: !!this.errorCallback
    });
    
    this.fullTranscript = '';
    this.audioChunks = [];
    this.isListening = true;
    this.isPaused = false;
    
    try {
      // Create audio context if not already created
      if (!this.audioContext) {
        this.audioContext = new (window.AudioContext || window.webkitAudioContext)({
          sampleRate: this.sampleRate
        });
      }
      
      // Get microphone access with adjusted sensitivity
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate: this.sampleRate,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          // Additional constraints to reduce sensitivity
          sampleSize: 16,
          latency: 0.05,
          // Some browsers support these advanced constraints
          googEchoCancellation: true,
          googAutoGainControl: true,
          googNoiseSuppression: true,
          googHighpassFilter: true,
          googTypingNoiseDetection: true
        }
      });
      
      // Set up MediaRecorder for chunked processing
      const mimeType = this.getSupportedMimeType();
      this.mediaRecorder = new MediaRecorder(stream, {
        mimeType: mimeType,
        audioBitsPerSecond: 128000
      });
      
      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          this.audioChunks.push(event.data);
        }
      };
      
      this.mediaRecorder.onstop = () => {
        this.processAudioChunks();
      };
      
      // Note: Removed voice activity detection as it was too complex
      // Whisper will handle silence detection
      
      // Start recording in chunks
      this.startChunkRecording();
      
      this.logger.info('Started local speech recognition');
      
      // Notify that we're recording
      if (this.transcriptionCallback) {
        this.transcriptionCallback({
          final: this.fullTranscript,
          interim: 'Listening...',
          combined: this.fullTranscript,
          confidence: 1.0
        });
      }
    } catch (error) {
      this.logger.error('Failed to start:', error);
      this.isListening = false;
      
      if (this.errorCallback) {
        this.errorCallback({
          error: 'start-failed',
          message: 'Failed to start local speech recognition: ' + error.message,
          fatal: true
        });
      }
      
      throw error;
    }
  }
  
  startChunkRecording() {
    if (!this.isListening || !this.mediaRecorder) return;
    
    this.currentChunkStart = Date.now();
    this.audioChunks = [];
    
    try {
      if (this.mediaRecorder.state === 'inactive') {
        this.mediaRecorder.start();
      }
      
      // Stop after chunk duration
      setTimeout(() => {
        if (this.mediaRecorder && 
            this.mediaRecorder.state === 'recording') {
          this.mediaRecorder.stop();
          
          // Start next chunk immediately for continuous recording
          if (this.isListening) {
            // Process immediately and start next chunk
            this.startChunkRecording();
          }
        }
      }, this.chunkDuration);
    } catch (error) {
      this.logger.error('Failed to start chunk recording:', error);
    }
  }
  
  
  async processAudioChunks() {
    if (this.audioChunks.length === 0) return;
    
    const audioBlob = new Blob(this.audioChunks, { type: 'audio/webm' });
    this.audioChunks = [];
    
    // Calculate chunk info
    const chunkDuration = (Date.now() - this.currentChunkStart) / 1000;
    const timestamp = new Date(this.currentChunkStart).toLocaleTimeString();
    
    // Log current speech detection state
    this.logger.debug(`Processing chunk - speech detected: ${this.speechDetected}, transcript length: ${this.fullTranscript.length}`);
    
    // Try to use Whisper for transcription
    if (window.electronAPI && window.electronAPI.whisperTranscribe) {
      await this.transcribeWithWhisper(audioBlob, chunkDuration, timestamp);
    } else {
      // Fallback to simulation
      this.simulateLocalTranscription(audioBlob, chunkDuration, timestamp);
    }
  }
  
  async transcribeWithWhisper(audioBlob, duration, timestamp) {
    try {
      this.logger.info('Sending audio to Whisper for transcription...');
      
      // Convert blob to array buffer
      const arrayBuffer = await audioBlob.arrayBuffer();
      const uint8Array = new Uint8Array(arrayBuffer);
      
      // Send to main process for transcription
      const result = await window.electronAPI.whisperTranscribe(uint8Array, 'webm');
      
      this.logger.info('Whisper result:', JSON.stringify(result));
      
      if (result && result.text && typeof result.text === 'string' && result.text.trim()) {
        const transcribedText = result.text.trim();
        
        // Always check for voice commands first, regardless of paused state
        this.logger.debug(`Checking transcribed text for commands: "${transcribedText}"`);
        this.checkForVoiceCommands(transcribedText);
        
        // Only add to transcript if not paused AND we're actually recording
        if (!this.isPaused && this.isListening) {
          this.fullTranscript = (this.fullTranscript + ' ' + transcribedText).trim();
          
          if (this.transcriptionCallback) {
            this.transcriptionCallback({
              final: this.fullTranscript,
              interim: '',
              combined: this.fullTranscript,
              confidence: 0.95,
              chunk: {
                text: transcribedText,
                timestamp: timestamp,
                duration: duration,
                audioSize: audioBlob.size,
                processingTime: result.duration
              }
            });
          }
          
          this.logger.info(`Whisper transcription completed: "${result.text}"`);
        } else {
          this.logger.info(`Voice detected while paused or in background: "${result.text}" (checking for commands only)`);
        }
      } else if (result && !result.text) {
        // No text returned - likely silence or no speech detected
        this.logger.debug('No speech detected in chunk (empty result)');
      } else {
        // Unexpected result format
        this.logger.warn('Unexpected Whisper result format:', result);
      }
    } catch (error) {
      this.logger.error('Whisper transcription failed:', error);
      // Don't fallback to simulation - just log the error
      if (this.errorCallback) {
        this.errorCallback({
          error: 'transcription-failed',
          message: 'Failed to transcribe audio: ' + error.message,
          fatal: false
        });
      }
    }
  }
  
  checkForVoiceCommands(text) {
    const lowerText = text.toLowerCase().trim();
    
    this.logger.debug(`Checking for voice commands in: "${lowerText}"`);
    
    // First, check for exact matches or phrases that end with the command
    for (const [commandType, phrases] of Object.entries(this.voiceCommands)) {
      // Sort phrases by length (longest first) to check more specific phrases before general ones
      const sortedPhrases = [...phrases].sort((a, b) => b.length - a.length);
      
      for (const phrase of sortedPhrases) {
        // Check if the text contains the phrase
        // For single words like "stop", "pause", etc., we need exact word boundaries
        // For phrases, we can be more flexible
        let regex;
        if (phrase.split(' ').length === 1) {
          // Single word - require word boundaries
          regex = new RegExp(`\\b${phrase}\\b`, 'i');
        } else {
          // Multi-word phrase - check if it's contained
          regex = new RegExp(`\\b${phrase}\\b|${phrase}$`, 'i');
        }
        
        // Debug logging for stop command specifically
        if (commandType === 'END' || phrase.includes('stop')) {
          this.logger.debug(`Testing END/stop command: phrase="${phrase}", text="${lowerText}", regex test=${regex.test(lowerText)}`);
        }
        
        if (regex.test(lowerText)) {
          this.logger.info(`Voice command detected: ${commandType} - "${phrase}" in "${text}"`);
          
          // For debugging: log the current recording state
          this.logger.info(`Current isPaused state: ${this.isPaused}`);
          
          if (this.commandCallback) {
            this.logger.info(`Executing command callback for ${commandType}`);
            try {
              // Execute callback immediately
              this.commandCallback(commandType, phrase);
              this.logger.info(`Command callback executed successfully`);
            } catch (error) {
              this.logger.error(`Error executing command callback:`, error);
            }
          } else {
            this.logger.warn(`No command callback registered!`);
          }
          
          // Don't remove command from transcript when paused
          // This ensures commands are processed but not added to the recording
          if (!this.isPaused) {
            const cleanedText = text.replace(new RegExp(phrase, 'gi'), '').trim();
            if (cleanedText !== text) {
              // Update the transcript without the command
              this.fullTranscript = this.fullTranscript.replace(text, cleanedText);
            }
          }
          
          return;
        }
      }
    }
    
    this.logger.debug(`No voice command found in: "${lowerText}"`);
  }
  
  simulateLocalTranscription(audioBlob, duration, timestamp) {
    // This is a placeholder for actual local transcription
    // In a real implementation, you would:
    // 1. Convert the audio to the correct format
    // 2. Run it through a local speech recognition model
    // 3. Return the actual transcription
    
    const placeholder = `[Audio chunk ${timestamp} - ${duration.toFixed(1)}s]`;
    
    this.fullTranscript += (this.fullTranscript ? ' ' : '') + placeholder;
    
    if (this.transcriptionCallback) {
      this.transcriptionCallback({
        final: this.fullTranscript,
        interim: '',
        combined: this.fullTranscript,
        confidence: 0.95,
        chunk: {
          text: placeholder,
          timestamp: timestamp,
          duration: duration,
          audioSize: audioBlob.size
        }
      });
    }
    
    this.logger.info(`Processed audio chunk: ${duration.toFixed(1)}s, ${audioBlob.size} bytes`);
  }
  
  getSupportedMimeType() {
    const types = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/ogg;codecs=opus',
      'audio/ogg'
    ];
    
    for (const type of types) {
      if (MediaRecorder.isTypeSupported(type)) {
        return type;
      }
    }
    
    return undefined;
  }
  
  pause() {
    if (!this.isListening || this.isPaused) return;
    
    this.isPaused = true;
    // Don't stop the media recorder - keep listening for commands
    
    this.logger.info('Paused transcription (still listening for commands)');
  }
  
  resume() {
    if (!this.isListening || !this.isPaused) return;
    
    this.isPaused = false;
    
    this.logger.info('Resumed transcription');
  }
  
  stop() {
    if (!this.isListening) return;
    
    this.isListening = false;
    this.isPaused = false;
    
    if (this.mediaRecorder) {
      if (this.mediaRecorder.state !== 'inactive') {
        this.mediaRecorder.stop();
      }
      
      // Stop all tracks
      this.mediaRecorder.stream.getTracks().forEach(track => track.stop());
      this.mediaRecorder = null;
    }
    
    this.logger.info('Stopped local speech recognition');
    
    return {
      transcript: this.fullTranscript,
      confidence: 0.95
    };
  }
  
  isSupported() {
    return !!(
      navigator.mediaDevices &&
      navigator.mediaDevices.getUserMedia &&
      window.MediaRecorder &&
      window.AudioContext
    );
  }
}

// Export for use
window.LocalSpeechRecognitionService = LocalSpeechRecognitionService;