/**
 * Whisper.cpp Service for AudioLog
 * Handles local speech-to-text transcription using whisper.cpp
 */

const { createLogger } = require('./logger');
const logger = createLogger('WhisperService');
const path = require('path');
const fs = require('fs').promises;
const { exec } = require('child_process');
const { promisify } = require('util');
const execAsync = promisify(exec);

class WhisperService {
  constructor() {
    this.modelPath = null;
    this.modelName = 'ggml-medium.bin'; // Medium model for better accuracy
    this.whisperNode = null;
    this.isInitialized = false;
    this.modelsDir = null;
    this.preferredModelPath = '/Users/jrizzo/Projects/audiolog/ggml-medium.bin'; // Your downloaded model
  }

  async initialize(userDataPath) {
    try {
      logger.info('Initializing Whisper service...');
      
      // Check for preferred model first
      try {
        await fs.access(this.preferredModelPath);
        this.modelPath = this.preferredModelPath;
        logger.info('Using preferred model at:', this.modelPath);
      } catch (e) {
        // Set up models directory
        this.modelsDir = path.join(userDataPath, 'models');
        await fs.mkdir(this.modelsDir, { recursive: true });
        
        // Check if model exists in app directory
        this.modelPath = path.join(this.modelsDir, this.modelName);
        const modelExists = await this.checkModelExists();
        
        if (!modelExists) {
          logger.info('Model not found, downloading...');
          await this.downloadModel();
        }
      }
      
      // For now, we'll use whisper.cpp via command line
      // This is more reliable than native Node modules with Electron
      this.whisperCommand = await this.findWhisperCommand();
      
      if (this.whisperCommand) {
        this.isInitialized = true;
        logger.info('Whisper service initialized with command:', this.whisperCommand);
      } else {
        logger.warn('Whisper command not found. Will provide basic audio recording only.');
        // Still mark as initialized so we can record audio
        this.isInitialized = true;
        this.isAudioOnly = true;
      }
      
      return this.isInitialized;
    } catch (error) {
      logger.error('Failed to initialize Whisper service:', error);
      throw error;
    }
  }

  async checkModelExists() {
    try {
      await fs.access(this.modelPath);
      const stats = await fs.stat(this.modelPath);
      logger.info(`Model found: ${this.modelName} (${stats.size} bytes)`);
      return true;
    } catch (error) {
      return false;
    }
  }

  async downloadModel() {
    const modelUrl = `https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.en.bin`;
    
    logger.info(`Downloading model from ${modelUrl}...`);
    
    try {
      // Use Node.js built-in fetch (Node 18+) or https
      const https = require('https');
      const stream = require('stream');
      const { pipeline } = require('stream/promises');
      
      return new Promise((resolve, reject) => {
        https.get(modelUrl, (response) => {
          if (response.statusCode === 302 || response.statusCode === 301) {
            // Handle redirect
            https.get(response.headers.location, async (redirectResponse) => {
              const fileStream = require('fs').createWriteStream(this.modelPath);
              await pipeline(redirectResponse, fileStream);
              logger.info('Model downloaded successfully');
              resolve();
            }).on('error', reject);
          } else {
            const fileStream = require('fs').createWriteStream(this.modelPath);
            pipeline(response, fileStream)
              .then(() => {
                logger.info('Model downloaded successfully');
                resolve();
              })
              .catch(reject);
          }
        }).on('error', reject);
      });
    } catch (error) {
      logger.error('Failed to download model:', error);
      throw error;
    }
  }

  async findWhisperCommand() {
    // Check for whisper-cli (Nix package name)
    try {
      const { stdout } = await execAsync('which whisper-cli');
      if (stdout.trim()) {
        logger.info('Found whisper-cli in PATH:', stdout.trim());
        return stdout.trim();
      }
    } catch (e) {
      // Not in PATH
    }
    
    // Check for whisper.cpp in common locations
    const possiblePaths = [
      './whisper', // Local directory
      './whisper.cpp/main', // Built from source
      path.join(this.modelsDir, '..', 'whisper', 'main'), // In app data
      '/usr/local/bin/whisper', // System install
      '/opt/homebrew/bin/whisper', // Homebrew on M1 Mac
    ];
    
    for (const whisperPath of possiblePaths) {
      try {
        await fs.access(whisperPath, fs.constants.X_OK);
        logger.info('Found whisper at:', whisperPath);
        return whisperPath;
      } catch (e) {
        // Continue checking
      }
    }
    
    return null;
  }
  
  async downloadWhisperCpp() {
    // For now, we'll just log that manual installation is needed
    logger.warn('Whisper.cpp not found. Please install it manually:');
    logger.warn('1. Clone: git clone https://github.com/ggerganov/whisper.cpp');
    logger.warn('2. Build: cd whisper.cpp && make');
    logger.warn('3. Copy the "main" binary to your PATH or the app directory');
    
    // In a production app, you could download pre-built binaries here
    return false;
  }

  async transcribe(audioPath, options = {}) {
    if (!this.isInitialized) {
      throw new Error('Whisper service not initialized');
    }

    const {
      language = 'en',
      translate = false,
      timestamps = true,
      maxLen = 0
    } = options;

    try {
      logger.info(`Transcribing ${audioPath}...`);
      const startTime = Date.now();

      let result;
      
      if (this.isAudioOnly) {
        // No whisper binary, return placeholder
        logger.warn('Whisper binary not available, returning audio info only');
        const stats = await fs.stat(audioPath);
        result = {
          text: `[Audio recorded - ${(stats.size / 1024).toFixed(1)}KB - Install whisper.cpp for transcription]`,
          segments: []
        };
      } else {
        // Use whisper.cpp CLI
        result = await this.transcribeWithCLI(audioPath, options);
      }

      const duration = Date.now() - startTime;
      logger.info(`Transcription completed in ${duration}ms`);

      return {
        text: result.text || result,
        segments: result.segments || [],
        duration: duration,
        language: language
      };
    } catch (error) {
      logger.error('Transcription failed:', error);
      throw error;
    }
  }

  async transcribeWithCLI(audioPath, options) {
    const { language = 'en' } = options;
    
    if (!this.whisperCommand) {
      throw new Error('Whisper command not available');
    }
    
    // Build command with optimizations for real-time processing
    // Using -t 4 for multi-threading
    const command = `"${this.whisperCommand}" -m "${this.modelPath}" -l ${language} -f "${audioPath}" --no-timestamps -t 4`;
    
    try {
      logger.debug('Running whisper command:', command);
      const { stdout, stderr } = await execAsync(command);
      
      if (stderr && !stderr.includes('whisper_init')) {
        logger.warn('Whisper stderr:', stderr);
      }
      
      // Extract text from stdout
      // Whisper output might include processing info, extract just the transcription
      let text = stdout.trim();
      
      // Remove common whisper output prefixes/processing info
      const lines = text.split('\n');
      const transcriptionLines = lines.filter(line => {
        // Filter out processing lines
        const trimmedLine = line.trim();
        return trimmedLine.length > 0 &&
               !trimmedLine.startsWith('whisper_') && 
               !trimmedLine.includes('system_info') && 
               !trimmedLine.includes('main:') &&
               !trimmedLine.includes('model:') &&
               !trimmedLine.includes('processing:') &&
               !trimmedLine.includes('samples') &&
               !trimmedLine.includes('threads') &&
               !trimmedLine.includes('offset') &&
               !trimmedLine.match(/^\[[\d:]+\]/) && // Remove timestamp prefixes like [00:00:00]
               !trimmedLine.match(/^\d+\s+-->/); // Remove subtitle timestamps
      });
      
      text = transcriptionLines.join(' ').trim();
      
      logger.debug('Whisper stdout:', stdout);
      logger.debug('Extracted text:', text);
      
      return {
        text: text,
        segments: []
      };
    } catch (error) {
      logger.error('CLI transcription failed:', error);
      throw error;
    }
  }

  async transcribeBuffer(audioBuffer, format = 'webm') {
    // Save buffer to temporary file
    const tempDir = require('os').tmpdir();
    const tempPath = path.join(tempDir, `audiolog-${Date.now()}.${format}`);
    
    try {
      await fs.writeFile(tempPath, audioBuffer);
      
      // Convert to WAV if needed (whisper works best with WAV)
      const wavPath = tempPath.replace(/\.[^.]+$/, '.wav');
      await this.convertToWav(tempPath, wavPath);
      
      // Transcribe
      const result = await this.transcribe(wavPath);
      
      // Clean up
      await fs.unlink(tempPath).catch(() => {});
      await fs.unlink(wavPath).catch(() => {});
      
      return result;
    } catch (error) {
      logger.error('Failed to transcribe buffer:', error);
      throw error;
    }
  }

  async convertToWav(inputPath, outputPath) {
    const command = `ffmpeg -i "${inputPath}" -ar 16000 -ac 1 -c:a pcm_s16le "${outputPath}" -y -loglevel error`;
    
    try {
      const { stderr } = await execAsync(command);
      if (stderr) {
        logger.warn('FFmpeg conversion warning:', stderr);
      }
      logger.debug('Converted audio to WAV format');
    } catch (error) {
      logger.error('Failed to convert audio:', error);
      throw error;
    }
  }

  getModelInfo() {
    const modelType = this.modelName.includes('medium') ? 'medium' : 'tiny';
    const modelSize = modelType === 'medium' ? '1.5 GB' : '39 MB';
    
    return {
      name: this.modelName,
      path: this.modelPath,
      size: modelSize,
      language: 'Multilingual',
      type: modelType,
      audioOnly: this.isAudioOnly || false,
      whisperCommand: this.whisperCommand || null
    };
  }
}

module.exports = { WhisperService };