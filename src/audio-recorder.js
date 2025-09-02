/**
 * Audio Recording Service for AudioLog
 * Handles MediaRecorder API for capturing audio
 */

class AudioRecorderService {
  constructor() {
    this.mediaRecorder = null;
    this.audioStream = null;
    this.audioChunks = [];
    this.isRecording = false;
    this.isPaused = false;
    this.recordingStartTime = null;
    this.recordingDuration = 0;
    
    this.logger = window.createLogger ? window.createLogger('AudioRecorder') : console;
    
    // Audio configuration
    this.audioConstraints = {
      audio: {
        channelCount: 1, // Mono audio for smaller file size
        sampleRate: 16000, // 16kHz is sufficient for speech
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      }
    };
    
    // Preferred MIME types in order of preference
    this.mimeTypes = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/ogg;codecs=opus',
      'audio/ogg',
      'audio/mp4',
      'audio/wav'
    ];
  }
  
  /**
   * Get the best supported MIME type
   */
  getSupportedMimeType() {
    if (!MediaRecorder.isTypeSupported) {
      this.logger.warn('MediaRecorder.isTypeSupported not available');
      return 'audio/webm'; // Default fallback
    }
    
    for (const mimeType of this.mimeTypes) {
      if (MediaRecorder.isTypeSupported(mimeType)) {
        this.logger.info(`Selected MIME type: ${mimeType}`);
        return mimeType;
      }
    }
    
    this.logger.warn('No preferred MIME type supported, using default');
    return undefined; // Let browser choose
  }
  
  /**
   * Initialize audio stream and check permissions
   */
  async initialize() {
    try {
      this.logger.info('Requesting microphone access...');
      
      // Request microphone access
      this.audioStream = await navigator.mediaDevices.getUserMedia(this.audioConstraints);
      
      this.logger.info('Microphone access granted');
      
      // Check if MediaRecorder is available
      if (!window.MediaRecorder) {
        throw new Error('MediaRecorder API not supported in this browser');
      }
      
      return true;
    } catch (error) {
      this.logger.error('Failed to initialize audio recorder:', error);
      
      let userMessage = 'Failed to access microphone';
      
      if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
        userMessage = 'Microphone access denied. Please allow microphone access in your browser settings.';
      } else if (error.name === 'NotFoundError') {
        userMessage = 'No microphone found. Please connect a microphone and try again.';
      } else if (error.name === 'NotReadableError') {
        userMessage = 'Microphone is already in use by another application.';
      }
      
      throw new Error(userMessage);
    }
  }
  
  /**
   * Start recording audio
   */
  async start() {
    if (this.isRecording) {
      this.logger.warn('Already recording');
      return;
    }
    
    try {
      // Initialize if not already done
      if (!this.audioStream) {
        await this.initialize();
      }
      
      // Reset state
      this.audioChunks = [];
      this.recordingStartTime = Date.now();
      
      // Create MediaRecorder with the best supported MIME type
      const mimeType = this.getSupportedMimeType();
      const options = mimeType ? { mimeType } : undefined;
      
      this.mediaRecorder = new MediaRecorder(this.audioStream, options);
      
      // Handle data available event
      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          this.audioChunks.push(event.data);
          this.logger.debug(`Audio chunk received: ${event.data.size} bytes`);
        }
      };
      
      // Handle recording stop
      this.mediaRecorder.onstop = () => {
        this.logger.info('MediaRecorder stopped');
        this.recordingDuration = Date.now() - this.recordingStartTime;
      };
      
      // Handle errors
      this.mediaRecorder.onerror = (event) => {
        this.logger.error('MediaRecorder error:', event.error);
      };
      
      // Start recording
      this.mediaRecorder.start(1000); // Collect data every second
      this.isRecording = true;
      this.isPaused = false;
      
      this.logger.info('Audio recording started');
      
    } catch (error) {
      this.logger.error('Failed to start recording:', error);
      throw error;
    }
  }
  
  /**
   * Pause recording
   */
  pause() {
    if (!this.isRecording || this.isPaused) {
      this.logger.warn('Not recording or already paused');
      return;
    }
    
    if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
      this.mediaRecorder.pause();
      this.isPaused = true;
      this.logger.info('Audio recording paused');
    }
  }
  
  /**
   * Resume recording
   */
  resume() {
    if (!this.isRecording || !this.isPaused) {
      this.logger.warn('Not paused');
      return;
    }
    
    if (this.mediaRecorder && this.mediaRecorder.state === 'paused') {
      this.mediaRecorder.resume();
      this.isPaused = false;
      this.logger.info('Audio recording resumed');
    }
  }
  
  /**
   * Stop recording and return audio blob
   */
  async stop() {
    if (!this.isRecording) {
      this.logger.warn('Not recording');
      return null;
    }
    
    return new Promise((resolve) => {
      // Set up handler for when recording stops
      this.mediaRecorder.onstop = () => {
        this.logger.info('Processing audio data...');
        
        // Create blob from chunks
        const mimeType = this.mediaRecorder.mimeType || 'audio/webm';
        const audioBlob = new Blob(this.audioChunks, { type: mimeType });
        
        this.logger.info(`Audio blob created: ${audioBlob.size} bytes, type: ${audioBlob.type}`);
        
        // Calculate duration
        const duration = Date.now() - this.recordingStartTime;
        
        // Reset state
        this.isRecording = false;
        this.isPaused = false;
        this.audioChunks = [];
        
        resolve({
          blob: audioBlob,
          duration: duration,
          mimeType: audioBlob.type,
          size: audioBlob.size
        });
      };
      
      // Stop recording
      if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
        this.mediaRecorder.stop();
      }
    });
  }
  
  /**
   * Release audio resources
   */
  release() {
    if (this.audioStream) {
      this.audioStream.getTracks().forEach(track => {
        track.stop();
        this.logger.debug('Audio track stopped');
      });
      this.audioStream = null;
    }
    
    this.mediaRecorder = null;
    this.audioChunks = [];
    this.isRecording = false;
    this.isPaused = false;
    
    this.logger.info('Audio resources released');
  }
  
  /**
   * Get recording state
   */
  getState() {
    if (!this.mediaRecorder) {
      return 'inactive';
    }
    return this.mediaRecorder.state;
  }
  
  /**
   * Check if MediaRecorder is supported
   */
  static isSupported() {
    return !!(navigator.mediaDevices && 
              navigator.mediaDevices.getUserMedia && 
              window.MediaRecorder);
  }
  
  /**
   * Create audio URL from blob for playback
   */
  static createAudioURL(blob) {
    return URL.createObjectURL(blob);
  }
  
  /**
   * Revoke audio URL to free memory
   */
  static revokeAudioURL(url) {
    URL.revokeObjectURL(url);
  }
}

// Export for use in app.js
window.AudioRecorderService = AudioRecorderService;