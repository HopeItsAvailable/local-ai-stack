# Local AI Stack

A self-hosted Docker Compose stack for running **Open WebUI** on top of any local OpenAI-compatible inference server (such as **LM Studio** or `llama-server`), with reliable multi-turn tool calling, read/write local filesystem access via MCP, and private mobile/remote access over Tailscale.

## Architecture

| Service | Image | Port | Purpose |
|---|---|---|---|
| `open-webui` | `ghcr.io/open-webui/open-webui:main` | `3000` | Web chat UI (PWA-ready for mobile & desktop) with persistent chat history |
| `lm-proxy` | `node:20-alpine` | `1235` *(internal)* | Lightweight compatibility proxy (`lm-proxy.mjs`) between Open WebUI and LM Studio |
| `fs-mcp` | `ghcr.io/open-webui/mcpo:main` | `8000` | OpenAPI-to-MCP bridge wrapping `@modelcontextprotocol/server-filesystem` over `${DEV_WORKSPACE_DIR}` → `/workspace` |

### Why `lm-proxy`?
Many local GGUF chat templates and inference servers fail during multi-turn tool calling from Open WebUI. `lm-proxy.mjs` is a small zero-dependency Node proxy that transparently:
- Coerces `"content": null` to `""` on assistant `tool_calls` messages (preventing Jinja template `HTTP 500` errors on turn 2+).
- Caps oversized `role: "tool"` payloads (`12,000` chars) so large file reads don't overflow smaller local context windows.
- Automatically retries transient `5xx` responses (up to 3 attempts) while preserving SSE streaming.

## Prerequisites

1. **Docker Desktop** (Windows/macOS) or Docker Engine (Linux).
2. A local OpenAI-compatible inference server (e.g. **LM Studio** running `lms server start` on port `1234`) with any tool-capable model loaded.
3. *(Optional)* **Tailscale** for encrypted remote access from phones or laptops.

## Quick Start

```bash
# 1. Configure your local workspace path and ports
cp .env.example .env
# Edit .env and set DEV_WORKSPACE_DIR to the folder you want exposed at /workspace

# 2. Start the stack
docker compose up -d

# 3. Verify containers and logs
docker compose ps
docker compose logs -f
```

Open **`http://localhost:3000`** in your browser and create your local admin account.

## Connecting Filesystem Tools in Open WebUI

1. Go to **Profile → Admin Panel → Settings → External Tools → `+` (Add Server)**.
2. Set:
   - **Type:** `OpenAPI`
   - **URL:** `http://host.docker.internal:8000`
   - **Auth:** `None`
3. Click **Save** — `secure-filesystem-server` will register tools (`read_file`, `write_file`, `list_directory`, `search_files`, etc.).
4. In any chat, open the **Tools / Integrations** menu under the input box and toggle **`secure-filesystem-server`** ON.

## Recommended Open WebUI Settings for Local Models

- **Connections → OpenAI API:** Confirm the base URL is `http://lm-proxy:1235/v1` (with any non-empty placeholder key like `lm-studio`).
- **Model Settings → Advanced Params → Function Calling:** Set to **`Native`** for models with native tool-calling templates.
- **Model Settings → Builtin Tools:** Disable unused built-in Open WebUI tools (Calendar, Notes, Channels, Memories) so dozens of extra tool schemas don't eat your local context window.
- **Admin Panel → Settings → Interface (Tasks):** If your local model runs with `--parallel 1`, disable background **Title / Tags / Follow-Up / Autocomplete Generation** so background tasks don't collide with active chats or trigger model swaps.
- **System Prompt tip:** Mention that projects live under `/workspace/<repo>` and to prefer `list_directory` over recursive `directory_tree` on large folders containing `node_modules` or `.git`.

## Mobile Access (Tailscale HTTPS + PWA)

For iOS/Android notifications and full-screen PWA support, serve Open WebUI privately over Tailscale HTTPS (tailnet-only):

```bash
tailscale serve --bg --https=3000 http://127.0.0.1:3000
```

Then open `https://<your-host>.<tailnet>.ts.net:3000` in Safari/Chrome and choose **Add to Home Screen**.

## Security Notes

- Never commit `.env`, API keys, or personal tokens.
- `fs-mcp` grants **read and write** access to `${DEV_WORKSPACE_DIR}` inside the container. Mount only the workspace directory you intend to expose, and keep ports `3000` and `8000` restricted to localhost or your private Tailscale network — never expose them publicly.

## Maintenance

```bash
# Pull latest images and recreate containers (preserves chat history volume)
docker compose pull && docker compose up -d

# Stop the stack
docker compose down
```
