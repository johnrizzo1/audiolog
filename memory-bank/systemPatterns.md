# System Patterns - AudioLog

## Architecture Overview

### High-Level Architecture
```
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│   Electron UI   │◄──►│   Main Process   │◄──►│  Qdrant Vector  │
│  (Renderer)     │    │   (Node.js)      │    │   Database      │
└─────────────────┘    └──────────────────┘    └─────────────────┘
         │                        │
         ▼                        ▼
┌─────────────────┐    ┌──────────────────┐
│  Web Speech API │    │  File System     │
│  (Browser STT)  │    │  (Audio + MD)    │
└─────────────────┘    └──────────────────┘
```

## Core Components

### 1. Voice Recording Manager
**Responsibility**: Handle speech recognition and voice commands
- Initialize and manage Web Speech API
- Detect pause/resume/end commands during continuous speech
- Stream transcription results to UI
- Handle recognition errors and retries

### 2. Entry Manager  
**Responsibility**: Create and manage journal entries
- Generate unique entry IDs and timestamps
- Save audio files with structured naming
- Create Markdown files with audio links
- Handle entry metadata (date, duration, word count)

### 3. Vector Search Engine
**Responsibility**: Semantic search and similarity
- Connect to Qdrant database
- Generate embeddings for transcribed text
- Index new entries in real-time
- Provide semantic search and related entry suggestions

### 4. File System Manager
**Responsibility**: Organize and access journal data
- Create date-based directory structure
- Handle file naming conventions
- Manage audio file storage and retrieval
- Backup and export functionality

## Key Design Patterns

### Command Pattern for Voice Commands
```javascript
const VoiceCommand = {
  'pause recording': () => recordingManager.pause(),
  'resume recording': () => recordingManager.resume(),
  'end entry': () => recordingManager.finishEntry()
}
```

### Observer Pattern for Real-Time Updates
- Speech recognition events → UI updates
- Recording state changes → Visual indicators
- New entries → Vector database indexing

### Strategy Pattern for STT Engines
- Web Speech API (primary)
- Fallback to cloud services if needed
- Offline capability consideration

### Repository Pattern for Data Access
- Abstract data layer for entries
- Support multiple storage backends
- Easy testing and mocking

## State Management

### Recording States
1. **IDLE**: Ready to start recording
2. **RECORDING**: Actively transcribing speech
3. **PAUSED**: Temporarily stopped, can resume
4. **PROCESSING**: Finalizing entry and saving
5. **ERROR**: Handle recognition/save failures

### Data Flow
1. User speaks → Web Speech API → Real-time transcription
2. Voice command detected → State change → UI update
3. Entry completed → Save audio + markdown → Vector indexing
4. Search query → Vector similarity → Related entries