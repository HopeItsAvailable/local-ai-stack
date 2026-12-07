# Local AI Stack

Self-hosted Docker Compose stack for chatting with local **LM Studio** models (such as `Qwen4-35B-A3B` and `Qwen4-35B-A3B-Heretic`) from any device on Tailscale (iPhone, MacBook, or desktop browser), with live read/write filesystem tools over your local `dev/` workspace.

## Architecture

| Service | Image | Port | Purpose |
|---|---|---|---|
| `open-webui` | `ghcr.io/open-webui/open-webui:main` | `3000` | ChatGPT-style web UI (PWA-friendly for iPhone Safari) connected to host LM Studio (`host.docker.internal:1234/v1`) |
| `fs-mcp` | `ghcr.io/open-webui/mcpo:main` | `8000` | OpenAPI-to-MCP bridge wrapping `@modelcontextprotocol/server-filesystem` with read+write access to `${DEV_WORKSPACE_DIR}` mounted at `/workspace` |

Persistent chat history and Open WebUI settings are stored in the named Docker volume `open-webui`.

## Prerequisites

1. **Docker Desktop** (Windows/macOS) or Docker Engine running on the host.
2. **LM Studio** running its local OpenAI-compatible server on port `1234` (`lms server start`) with a model loaded (e.g. `qwen4-35b-a3b` or `qwen4-35b-a3b-heretic`).
3. **Tailscale** active on both the host and remote devices (iPhone / MacBook) for secure private access.

## Quick Start

```bash
# Optional: customize paths or ports
cp .env.example .env

# Start or update the stack
docker compose up -d

# Check status and logs
docker compose ps
docker compose logs -f
```

## Connecting Open WebUI to the Filesystem MCP Bridge

1. Open Open WebUI at `http://localhost:3000` (or `http://<tailscale-ip>:3000` from your iPhone/Mac).
2. Go to **Profile → Admin Panel → Settings → External Tools → `+` (Add Server)**.
3. Configure:
   - **Type:** `OpenAPI`
   - **URL:** `http://host.docker.internal:8000`
   - **Auth:** `None`
4. Click **Save**. You should see `secure-filesystem-server` registered with tools (`read_file`, `write_file`, `list_directory`, `search_files`, etc.).
5. In any chat, click the **Tools / Integrations** icon under the message box and toggle **`secure-filesystem-server`** ON. Your local `dev` folder is accessible at **`/workspace`**.

## iPhone Setup (PWA)

1. Ensure Tailscale is connected on iOS.
2. Open `http://<tailscale-ip>:3000` in Safari.
3. Tap **Share → Add to Home Screen** for a full-screen native app experience.

## Secrets & Security Notes

- Never commit `.env` or API tokens to this repository.
- `fs-mcp` grants read+write access to `${DEV_WORKSPACE_DIR}` inside the container; keep ports `3000` and `8000` bound to private/Tailscale networks only and never expose them to the public internet.
- For GitHub MCP inside LM Studio Desktop, store `GITHUB_TOKEN_LM_STUDIO` in your gitignored dotfiles secrets file (`.config/.secrets.txt`) rather than in `mcp.json`.

## Useful Commands

```bash
# Pull latest Open WebUI & mcpo images and recreate
docker compose pull && docker compose up -d

# Stop containers (keeps chat history volume intact)
docker compose down
```
