/**
 * Whisper-based Speech Recognition for AudioLog
 * Uses Transformers.js to run Whisper locally in the browser
 */

class WhisperRecognitionService {
  constructor() {
    this.logger = window.createLogger ? window.createLogger('WhisperRecognition') : console;
    this.pipeline = null;
    this.isInitialized = false;
    this.isProcessing = false;
    this.modelName = 'Xenova/whisper-tiny.en'; // Smallest English model for fast performance
    this.audioContext = null;
    this.audioWorklet = null;
    this.transcriptionCallback = null;
    this.audioProcessor = null;
    
    // Audio buffer for collecting chunks
    this.audioBuffer = [];
    this.bufferDuration = 5; // Process audio every 5 seconds
    this.sampleRate = 16000; // Whisper expects 16kHz audio
  }
  
  async initialize() {
    try {
      this.logger.info('Initializing Whisper recognition service...');
      
      // Dynamically load Transformers.js
      if (!window.pipeline) {
        this.logger.info('Loading Transformers.js...');
        const script = document.createElement('script');
        script.type = 'module';
        script.textContent = `
          import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@xenova/transformers@2.6.0';
          
          // Configure Transformers.js
          env.allowLocalModels = false;
          env.useBrowserCache = true;
          
          window.pipeline = pipeline;
          window.transformersEnv = env;
        `;
        document.head.appendChild(script);
        
        // Wait for script to load
        await new Promise((resolve) => {
          const checkInterval = setInterval(() => {
            if (window.pipeline) {
              clearInterval(checkInterval);
              resolve();
            }
          }, 100);
        });
      }
      
      // Initialize the pipeline
      this.logger.info('Loading Whisper model...');
      this.pipeline = await window.pipeline(
        'automatic-speech-recognition',
        this.modelName,
        {
          quantized: true, // Use quantized model for better performance
        }
      );
      
      this.isInitialized = true;
      this.logger.info('Whisper recognition service initialized successfully');
      
      // Initialize audio context
      this.audioContext = new AudioContext({ sampleRate: this.sampleRate });
      
      return true;
    } catch (error) {
      this.logger.error('Failed to initialize Whisper:', error);
      throw error;
    }
  }
  
  async start(callbacks = {}) {
    if (!this.isInitialized) {
      await this.initialize();
    }
    
    this.transcriptionCallback = callbacks.onTranscription || null;
    this.audioBuffer = [];
    
    this.logger.info('Starting Whisper recognition...');
    
    // Set up audio processing
    this.setupAudioProcessing();
  }
  
  setupAudioProcessing() {
    // Get audio stream
    navigator.mediaDevices.getUserMedia({ 
      audio: {
        sampleRate: this.sampleRate,
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true
      } 
    })
    .then(stream => {
      const source = this.audioContext.createMediaStreamSource(stream);
      this.audioProcessor = this.audioContext.createScriptProcessor(4096, 1, 1);
      
      this.audioProcessor.onaudioprocess = (e) => {
        if (!this.isProcessing) {
          const inputData = e.inputBuffer.getChannelData(0);
          this.audioBuffer.push(...inputData);
          
          // Process buffer when we have enough audio
          const bufferSeconds = this.audioBuffer.length / this.sampleRate;
          if (bufferSeconds >= this.bufferDuration) {
            this.processAudioBuffer();
          }
        }
      };
      
      source.connect(this.audioProcessor);
      this.audioProcessor.connect(this.audioContext.destination);
      
      this.logger.info('Audio processing started');
    })
    .catch(error => {
      this.logger.error('Failed to setup audio processing:', error);
    });
  }
  
  async processAudioBuffer() {
    if (this.isProcessing || this.audioBuffer.length === 0) return;
    
    this.isProcessing = true;
    
    try {
      // Convert audio buffer to the format Whisper expects
      const audioData = new Float32Array(this.audioBuffer);
      
      // Clear buffer for next chunk
      this.audioBuffer = [];
      
      // Run inference
      this.logger.debug('Processing audio chunk...');
      const startTime = performance.now();
      
      const output = await this.pipeline(audioData, {
        // Whisper options
        return_timestamps: true,
        chunk_length_s: 30,
        stride_length_s: 5,
      });
      
      const endTime = performance.now();
      this.logger.debug(`Transcription completed in ${endTime - startTime}ms`);
      
      // Send transcription result
      if (this.transcriptionCallback && output.text) {
        this.transcriptionCallback({
          text: output.text,
          chunks: output.chunks || [],
          isPartial: false
        });
      }
    } catch (error) {
      this.logger.error('Error processing audio:', error);
    } finally {
      this.isProcessing = false;
    }
  }
  
  pause() {
    if (this.audioProcessor) {
      this.audioProcessor.disconnect();
      this.logger.info('Paused Whisper recognition');
    }
  }
  
  resume() {
    if (this.audioProcessor && this.audioContext) {
      this.setupAudioProcessing();
      this.logger.info('Resumed Whisper recognition');
    }
  }
  
  stop() {
    if (this.audioProcessor) {
      this.audioProcessor.disconnect();
      this.audioProcessor = null;
    }
    
    // Process any remaining audio
    if (this.audioBuffer.length > 0) {
      this.processAudioBuffer();
    }
    
    this.audioBuffer = [];
    this.logger.info('Stopped Whisper recognition');
  }
  
  isSupported() {
    // Check for required browser features
    return !!(
      window.AudioContext &&
      navigator.mediaDevices &&
      navigator.mediaDevices.getUserMedia &&
      typeof WebAssembly !== 'undefined'
    );
  }
}

// Alternative: Use a simpler Web Worker approach for better performance
class WhisperWorkerService {
  constructor() {
    this.logger = window.createLogger ? window.createLogger('WhisperWorker') : console;
    this.worker = null;
    this.isRecording = false;
    this.mediaRecorder = null;
    this.audioChunks = [];
    this.transcriptionCallback = null;
    this.commandCallback = null;
    
    // Voice commands configuration
    this.voiceCommands = {
      PAUSE: ['pause recording', 'pause'],
      RESUME: ['resume recording', 'resume'],
      END: ['end entry', 'finish entry', 'save entry']
    };
  }
  
  async initialize() {
    this.logger.info('Initializing Whisper Worker service...');
    
    // For now, we'll use a simpler approach with periodic audio processing
    // In a production app, you'd want to use a Web Worker for better performance
    
    return true;
  }
  
  async start(callbacks = {}) {
    this.transcriptionCallback = callbacks.onTranscription || null;
    this.commandCallback = callbacks.onCommand || null;
    this.audioChunks = [];
    
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      
      this.mediaRecorder = new MediaRecorder(stream, {
        mimeType: 'audio/webm;codecs=opus'
      });
      
      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          this.audioChunks.push(event.data);
        }
      };
      
      this.mediaRecorder.onstop = async () => {
        if (this.audioChunks.length > 0) {
          const audioBlob = new Blob(this.audioChunks, { type: 'audio/webm' });
          await this.processAudioBlob(audioBlob);
          this.audioChunks = [];
        }
      };
      
      // Start recording in chunks
      this.isRecording = true;
      this.startChunkRecording();
      
      this.logger.info('Started Whisper Worker recording');
    } catch (error) {
      this.logger.error('Failed to start recording:', error);
      throw error;
    }
  }
  
  startChunkRecording() {
    if (!this.isRecording || !this.mediaRecorder) return;
    
    this.mediaRecorder.start();
    
    // Stop and process every 5 seconds
    setTimeout(() => {
      if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
        this.mediaRecorder.stop();
        
        // Restart for next chunk
        if (this.isRecording) {
          setTimeout(() => this.startChunkRecording(), 100);
        }
      }
    }, 5000);
  }
  
  async processAudioBlob(blob) {
    // For now, we'll just log that we would process the audio
    // In a real implementation, this would send the audio to a Whisper model
    this.logger.info('Would process audio blob:', blob.size, 'bytes');
    
    // Simulate transcription for testing
    if (this.transcriptionCallback) {
      this.transcriptionCallback({
        final: 'This would be transcribed text from Whisper',
        interim: '',
        combined: 'This would be transcribed text from Whisper',
        confidence: 0.95
      });
    }
  }
  
  pause() {
    if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
      this.mediaRecorder.pause();
      this.logger.info('Paused recording');
    }
  }
  
  resume() {
    if (this.mediaRecorder && this.mediaRecorder.state === 'paused') {
      this.mediaRecorder.resume();
      this.logger.info('Resumed recording');
    }
  }
  
  stop() {
    this.isRecording = false;
    
    if (this.mediaRecorder) {
      if (this.mediaRecorder.state !== 'inactive') {
        this.mediaRecorder.stop();
      }
      
      // Stop all tracks
      this.mediaRecorder.stream.getTracks().forEach(track => track.stop());
      this.mediaRecorder = null;
    }
    
    this.logger.info('Stopped recording');
    
    return {
      transcript: 'Whisper transcription would appear here',
      confidence: 0.95
    };
  }
  
  checkForVoiceCommands(transcript) {
    const lowerTranscript = transcript.toLowerCase().trim();
    
    for (const [commandType, phrases] of Object.entries(this.voiceCommands)) {
      for (const phrase of phrases) {
        if (lowerTranscript.includes(phrase)) {
          this.logger.info(`Voice command detected: ${commandType}`);
          if (this.commandCallback) {
            this.commandCallback(commandType, phrase);
          }
          return commandType;
        }
      }
    }
    
    return null;
  }
  
  isSupported() {
    return !!(
      navigator.mediaDevices &&
      navigator.mediaDevices.getUserMedia &&
      window.MediaRecorder
    );
  }
}

// Export for use
window.WhisperRecognitionService = WhisperRecognitionService;
window.WhisperWorkerService = WhisperWorkerService;