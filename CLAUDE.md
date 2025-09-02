# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## AudioLog - Voice-Dictated Journal Application

AudioLog is an Electron-based desktop application that enables users to record journal entries through voice dictation with real-time speech-to-text transcription and semantic search capabilities.

## Development Commands

### Standard Development
```bash
# Start the application
npm start          # Production mode
npm run dev        # Development mode with dev tools

# Build for distribution
npm run build      # Build for current platform
npm run dist       # Build without publishing
```

### Using devenv (Recommended)
```bash
# Start the application
audiolog-dev       # Development mode
audiolog-start     # Production mode

# Build for distribution
audiolog-build     # Build distributable packages
```

## Architecture Overview

### Technology Stack
- **Framework**: Electron v37.2.6 for cross-platform desktop
- **Language**: JavaScript (no TypeScript config yet)
- **UI**: Vanilla HTML/CSS/JavaScript
- **Speech**: Web Speech API (planned)
- **Database**: Qdrant vector database (planned)
- **Build**: electron-builder

### Project Structure
```
src/
├── main.js        # Electron main process - handles window management, menus, IPC
├── preload.js     # Preload script - secure bridge between main and renderer
├── app.js         # Main application logic - AudioLogApp class, state management
├── index.html     # UI structure - recording controls, search, entries list
└── styles.css     # Application styling - clean, modern design

memory-bank/       # Project documentation and planning
├── projectbrief.md          # Core requirements and vision
├── techContext.md           # Technical specifications
├── implementation-plan.md   # 8-week development roadmap
└── progress.md             # Current implementation status
```

### Key Architectural Patterns

1. **Process Separation**: Clean Electron architecture with main/renderer process separation
   - Main process (main.js): Window management, menu system, file operations
   - Renderer process (app.js): UI logic, state management, user interactions
   - IPC communication through contextBridge in preload.js

2. **State Management**: Centralized state in AudioLogApp class
   - Recording states: idle, recording, paused, processing
   - Entry management with metadata (timestamps, duration, word count)
   - Search functionality with modal interface

3. **Security**: Context isolation enabled, node integration disabled in renderer

## Current Implementation Status

**Phase 1 (Foundation) - Completed:**
- ✅ Electron app structure with window management
- ✅ UI layout with recording controls and search interface
- ✅ Menu system with keyboard shortcuts (Space to record, Esc to stop, Ctrl+F to search)
- ✅ Development environment with devenv.nix and Nix packages
- ✅ Global error handling and logging system
- ✅ Automatic directory creation for entries

**Phase 2 (Voice Recording & Transcription) - Completed:**
- ✅ Local speech-to-text with Whisper.cpp integration
- ✅ MediaRecorder API for audio capture
- ✅ Voice command detection system (start, pause, resume, stop)
- ✅ Real-time transcription display (2-second chunks)
- ✅ Audio playback in entry viewer modal
- ✅ Mode switching between online/local transcription (Cmd+L)
- ✅ Always-on voice command listening

**Current Voice Commands:**
- "start recording" / "start" - Begin recording
- "pause" / "pause recording" - Pause transcription
- "resume" / "continue" - Resume transcription  
- "stop" / "done" / "finish" - End and save entry

**Next Phase (Phase 3 - Data Persistence):**
1. Save entries as Markdown files with YAML frontmatter
2. Store audio files alongside entries
3. Implement entry browsing interface
4. Add entry editing capabilities
5. Build file watcher for external changes

## Key Implementation Notes

### Recording System
- Currently uses simulated transcription (random words)
- Real Web Speech API integration needed in `startRecording()` method
- Voice commands should be detected in transcription stream
- Visual feedback system already in place for recording states

### Data Storage (Planned)
- Entries will be saved as Markdown files
- File structure: `entries/YYYY/MM/YYYYMMDD_HHMMSS.md`
- Audio files linked from Markdown entries
- Metadata in YAML frontmatter

### Search System (Planned)
- Qdrant vector database for semantic search
- Embedding generation for entries
- Related entry discovery feature
- Search visualization component

## Development Notes

- Pre-commit hooks configured for ESLint and Prettier (in devenv.nix)
- No test framework currently configured
- Project follows 8-week implementation plan documented in memory-bank/
- Check memory-bank/progress.md for current status and completed tasks