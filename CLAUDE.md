# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

Run from the repo root unless noted. The solution file is `RadioCalico.slnx` (.NET 10 SDK format).

- Build: `dotnet build RadioCalico.slnx`
- Run (matches `launchSettings.json` http profile): `dotnet run --project src/RadioCalico.Web --no-launch-profile --urls http://localhost:5298`
- Health check: `curl http://localhost:5298/api/health`
- Tests: none exist yet. There is no test project and no lint or format config.
- EF Core migrations (run from `src/RadioCalico.Web`):
  - Add: `dotnet ef migrations add <Name>`
  - Apply manually: `dotnet ef database update` (the app also applies pending migrations at startup)
  - The global `dotnet-ef` tool is pinned to 10.0.16 to match the EF Core packages. Keep them in step.

## Stack

- ASP.NET Core on .NET 10 (`src/RadioCalico.Web`), minimal APIs in `Program.cs`, no MVC or Razor.
- EF Core 10.0.16 with the SQLite provider. Packages are pinned to exact versions in the csproj.
- Database file: `src/RadioCalico.Web/App_Data/radiocalico.db`. The connection string is `ConnectionStrings:Default` in `appsettings.json`. The file and its `-wal`/`-shm` siblings are gitignored.
- No build step for the front end. Static files live in `wwwroot/` and are served by `UseDefaultFiles` and `UseStaticFiles`.
- hls.js is loaded from the jsDelivr CDN. Google Fonts (Montserrat, Open Sans) are loaded in the page head.

## Architecture

**Server (`Program.cs`, `Data/`, `Models/`)**
- One `AppDbContext` with `ContactMessages` and `SongVotes`.
- Endpoints: `GET /api/health`, `POST /api/contact`, `GET /api/votes?track=&voter=`, `POST /api/votes`.
- Vote rules: one row per (`TrackKey`, `VoterId`) enforced by a unique index. `value` is 1, -1, or 0, where 0 deletes the vote. The response always returns `{ up, down, mine }`.
- Validation is inline in the endpoints. The helpers `IsValidTrack`, `IsValidVoter`, and `VoteSummary` are static local functions at the bottom of `Program.cs`, below `app.Run()`.
- Migrations run in `Program.cs` at startup, before the static file middleware.

**Front end (`wwwroot/radio.html`, `css/radio.css`, `js/radio.js`)**
- `radio.html` is the player. `index.html` is an old placeholder page.
- `radio.js` is a single IIFE with no modules. It has three parts:
  1. The hls.js player, which plays the stream `https://d3d4yli4hf5bmh.cloudfront.net/hls/live.m3u8`. It falls back to native HLS on Safari.
  2. The now-playing panel. It polls `https://d3d4yli4hf5bmh.cloudfront.net/metadatav2.json` every 10 seconds and renders with `textContent` only. Metadata must never be inserted as HTML.
  3. Song voting. Each browser's voter ID is a random UUID stored in `localStorage` under `rc-voter-id`. The track key is `artist - title`.
- Element IDs are looked up with `getElementById`. Renaming an ID in the HTML breaks the script silently. Check the IDs in both files when you change either one.
- Cover art is `https://d3d4yli4hf5bmh.cloudfront.net/cover.jpg`. It is reloaded only when the track changes.

**External data sources**
- The stream host, which is not ours, supplies the HLS stream, `metadatav2.json`, and `cover.jpg`. Its paths are fixed, and `/hls/metadatav2.json` returns 404.

**Brand and UI**
- `RadioCalicoStyle/RadioCalico_Style_Guide.txt` is the source of truth for colors, type, spacing, and components. The palette is also defined as CSS variables in `css/radio.css`.
- The logo is `wwwroot/img/radiocalico-logo.png`. Do not stretch it, recolor it, or add shadows.
- Brand name: "Radio Calico" in UI copy. The guide's voice says "ad-free, data-free, subscription-free".

## Working in this repo

- After any change, stop the running `RadioCalico.Web` app, rebuild, and start it again on port 5298. Then check `/api/health`, `/radio.html`, `/css/radio.css`, and `/js/radio.js` return 200.
- Stop only the `RadioCalico.Web` process you started. Do not kill other processes on the port.
- Not a git repository yet.
