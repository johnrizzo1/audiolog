# Technical Context - AudioLog

## Technology Stack

### Core Technologies
- **Electron**: Cross-platform desktop app framework
- **Node.js**: Backend runtime for file operations and database integration
- **Web Speech API**: Browser-based speech-to-text transcription
- **Qdrant**: Vector database for semantic search and similarity
- **JavaScript/HTML/CSS**: Frontend development

### Key Libraries & Dependencies
- **Electron**: `^28.0.0` - Desktop app framework
- **@qdrant/js-client-rest**: Qdrant JavaScript client
- **marked**: Markdown parsing and rendering
- **date-fns**: Date formatting and manipulation
- **electron-store**: Persistent app configuration
- **uuid**: Unique identifiers for entries

### Development Environment
- **Package Manager**: npm
- **Build System**: Electron Builder for packaging
- **Development**: Hot reload with electron-reload
- **Code Style**: ESLint + Prettier

### Audio Handling
- **Recording Format**: WebM or WAV (browser dependent)
- **Storage**: Local filesystem with organized directory structure
- **Playback**: HTML5 Audio API
- **Compression**: Consider opus codec for storage efficiency

### Vector Database Setup
- **Qdrant**: Local instance or cloud-hosted
- **Embeddings**: Use a lightweight model (e.g., all-MiniLM-L6-v2)
- **Collections**: Separate collection for journal entries
- **Indexing**: Real-time indexing as entries are created

### File Structure
```
/journal-data/
  /entries/
    /2025/
      /01/
        2025-01-15-morning.md
        2025-01-15-morning.webm
        2025-01-15-evening.md
        2025-01-15-evening.webm
  /config/
    app-settings.json
  /search-index/
    (qdrant data files)
```

### Performance Considerations
- Lazy loading of audio files
- Incremental vector indexing
- Efficient search result pagination
- Background processing for heavy operations