# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview


UIGen is an AI-powered React component generator with live preview. Users describe components in natural language; Claude generates and edits code in a virtual file system that's rendered live in an iframe.

## Commands

```bash
npm run setup       # Install dependencies + initialize SQLite DB (run first)
npm run dev         # Start dev server with Turbopack
npm run build       # Production build
npm run lint        # ESLint
npm run test        # Vitest (jsdom environment)
npm run db:reset    # Reset database (destructive)
```

Environment: set `ANTHROPIC_API_KEY` in `.env` for real Claude; without it, a mock provider is used automatically.

## Architecture

### Request Flow

1. User sends a message in the chat UI
2. `POST /api/chat` (`src/app/api/chat/route.ts`) forwards it to Claude with tool definitions
3. Claude runs an agentic loop, calling tools to create/edit files
4. Tool results update the **virtual file system** (in-memory `Map`, never written to disk)
5. The preview iframe picks up file changes and re-transforms JSX via Babel Standalone

### Key Contexts

- **`FileSystemContext`** (`src/lib/contexts/file-system-context.tsx`) — owns the virtual file system state; all file reads/writes go through here
- **`ChatContext`** (`src/lib/contexts/chat-context.tsx`) — owns message history and streaming state

### Claude Tools

Defined in `src/lib/tools/`:
- **`str_replace_editor`** — create or edit file content with string replacement (primary tool for code generation)
- **`file_manager`** — rename, delete, list files in the virtual FS

The system prompt lives in `src/lib/prompts/`.

### Live Preview

`src/components/preview/` renders an iframe that receives file contents, uses Babel Standalone to transform JSX/TSX at runtime, and re-renders on every file change. No build step required for preview updates.

### Auth & Persistence

- JWT via `jose`, passwords via `bcrypt`
- Prisma + SQLite (`prisma/schema.prisma`): `User` and `Project` models
- Projects store chat `messages` and virtual FS `data` as JSON strings
- Anonymous users can generate freely; only authenticated users can save/load projects
- Server actions in `src/actions/` handle project CRUD

### Provider Abstraction

`src/lib/provider.ts` returns either the real Anthropic client or a mock. Check here first if AI responses aren't working.
