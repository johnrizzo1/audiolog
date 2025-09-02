#!/bin/bash

# Install script for whisper.cpp
# This script downloads and builds whisper.cpp for use with AudioLog

echo "AudioLog - Whisper.cpp Installation Script"
echo "========================================="
echo ""

# Check if git is installed
if ! command -v git &> /dev/null; then
    echo "Error: git is not installed. Please install git first."
    exit 1
fi

# Check if make is installed
if ! command -v make &> /dev/null; then
    echo "Error: make is not installed. Please install build tools first."
    echo "On macOS: xcode-select --install"
    echo "On Ubuntu/Debian: sudo apt-get install build-essential"
    exit 1
fi

# Create a directory for whisper
INSTALL_DIR="$HOME/.audiolog/whisper"
mkdir -p "$INSTALL_DIR"
cd "$INSTALL_DIR"

# Clone whisper.cpp if not already present
if [ ! -d "whisper.cpp" ]; then
    echo "Cloning whisper.cpp..."
    git clone https://github.com/ggerganov/whisper.cpp.git
    cd whisper.cpp
else
    echo "Updating whisper.cpp..."
    cd whisper.cpp
    git pull
fi

# Build whisper
echo "Building whisper.cpp..."
make clean
make

# Check if build was successful
if [ -f "main" ]; then
    echo ""
    echo "✅ Whisper.cpp built successfully!"
    echo ""
    echo "The whisper binary is located at:"
    echo "  $INSTALL_DIR/whisper.cpp/main"
    echo ""
    echo "To use it with AudioLog, you can either:"
    echo "1. Copy it to your PATH:"
    echo "   sudo cp main /usr/local/bin/whisper"
    echo ""
    echo "2. Or create a symlink:"
    echo "   sudo ln -s $INSTALL_DIR/whisper.cpp/main /usr/local/bin/whisper"
    echo ""
    echo "3. Or copy it to the AudioLog directory"
    echo ""
else
    echo "❌ Build failed. Please check the error messages above."
    exit 1
fi

echo "Installation complete!"