# AudioLog Scripts

This directory contains helper scripts for AudioLog.

## install-whisper.sh

This script helps you install whisper.cpp for local speech-to-text transcription.

### Usage:

```bash
./scripts/install-whisper.sh
```

This will:
1. Download whisper.cpp from GitHub
2. Build the whisper binary
3. Provide instructions for installing it to your PATH

### Requirements:
- Git
- Make and C++ compiler (Xcode on macOS, build-essential on Linux)

### After Installation:

Once whisper.cpp is installed, AudioLog will automatically use it for local transcription when you:
1. Press Cmd+L to switch to local mode
2. Start recording - audio will be transcribed locally without internet

### Manual Installation:

If the script doesn't work, you can install manually:

```bash
# Clone the repository
git clone https://github.com/ggerganov/whisper.cpp
cd whisper.cpp

# Build
make

# Copy to a location in your PATH
sudo cp main /usr/local/bin/whisper
```