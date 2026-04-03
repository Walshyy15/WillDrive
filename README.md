# WillDrive

AI-native Windows 11 desktop application for intelligent drive decluttering.

Built with Electron, React, TypeScript, and Vite.

## Features

- **Smart Scanning** — Recursively scans local and external drives
- **AI Classification** — Categorizes files by type, age, and clutter potential
- **Duplicate Detection** — xxHash3-based high-performance duplicate finding
- **Safe Actions** — Quarantine-based delete, archive, and move with full undo
- **Scan History** — SQLite-backed action logging and scan tracking
- **Modern UI** — Dark-themed, glassmorphic interface with smooth animations

## Development

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Build for production
npm run build
```

## Tech Stack

- **Framework**: Electron + Electron Forge
- **Frontend**: React 19 + TypeScript
- **Bundler**: Vite
- **Database**: better-sqlite3
- **Hashing**: xxhash-addon (xxHash3)
