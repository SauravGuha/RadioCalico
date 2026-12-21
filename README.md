# Radio Calico

A web player for the Radio Calico live stream, with a now-playing panel and song voting. Ad-free, data-free, subscription-free.

![Radio Calico logo](src/RadioCalico.Web/wwwroot/img/radiocalico-logo.png)

## Features

- **Live HLS playback** via hls.js, with native HLS fallback on Safari.
- **Now playing** panel that polls track metadata every 10 seconds and shows the current cover art.
- **Song voting**: thumbs up / thumbs down per track. One vote per browser, changeable or removable.
- **Contact form endpoint** that stores messages in SQLite.
- **Health check** endpoint for uptime monitoring.

## Tech stack

- ASP.NET Core on .NET 10, minimal APIs (no MVC or Razor)
- EF Core 10 with the SQLite provider
- Vanilla HTML, CSS and JavaScript for the front end (no build step)
- hls.js loaded from jsDelivr; Google Fonts (Montserrat, Open Sans)

## Project layout

```
RadioCalico.slnx                 Solution file (.NET 10 SDK format)
src/RadioCalico.Web/
  Program.cs                     Minimal API endpoints and startup
  Data/AppDbContext.cs           EF Core context (ContactMessages, SongVotes)
  Models/                        Entity and request models
  Migrations/                    EF Core migrations
  appsettings.json               Connection string and logging
  wwwroot/
    radio.html                   Player page
    css/radio.css                Styles (palette as CSS variables)
    js/radio.js                  Player, now-playing panel, voting
    img/radiocalico-logo.png     Logo
RadioCalicoStyle/                Brand style guide and assets
```

## Getting started

### Prerequisites

- .NET 10 SDK

### Run locally

```bash
dotnet build RadioCalico.slnx
dotnet run --project src/RadioCalico.Web --no-launch-profile --urls http://localhost:5298
```

Then open <http://localhost:5298/radio.html>.

The SQLite database is created at `src/RadioCalico.Web/App_Data/radiocalico.db` on first run. Pending migrations are applied at startup.

### Database migrations

Run these from `src/RadioCalico.Web`:

```bash
dotnet ef migrations add <Name>     # add a migration
dotnet ef database update           # apply manually (the app also does this at startup)
```

The `dotnet-ef` tool is pinned to 10.0.16 to match the EF Core packages. Keep them in step.

## API

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Returns `{ status, database }` (503 if the database is unreachable). |
| POST | `/api/contact` | Body: `{ name, email, message }`. Returns `{ id }` or 400 with `{ errors }`. |
| GET | `/api/votes?track=&voter=` | Returns `{ up, down, mine }` for a track. |
| POST | `/api/votes` | Body: `{ track, voter, value }`, where `value` is `1`, `-1` or `0` (`0` removes the vote). Returns `{ up, down, mine }`. |

Vote rules:

- `track` is the key `artist - title`, up to 300 characters.
- `voter` is a browser ID of 8 to 64 letters, digits or hyphens. The front end generates a UUID and stores it in `localStorage` under `rc-voter-id`.
- One row per (track, voter), enforced by a unique index.

## Configuration

| Setting | Location | Default |
| --- | --- | --- |
| Database path | `ConnectionStrings:Default` in `appsettings.json` | `Data Source=App_Data/radiocalico.db` |

The `App_Data/` database files (including `-wal` and `-shm`) are gitignored.

## External data sources

The stream and its metadata are hosted by a third party, not by this project:

- Stream: `https://d3d4yli4hf5bmh.cloudfront.net/hls/live.m3u8`
- Metadata: `https://d3d4yli4hf5bmh.cloudfront.net/metadatav2.json`
- Cover art: `https://d3d4yli4hf5bmh.cloudfront.net/cover.jpg`

Their paths are fixed. Changes on the host will break playback or the now-playing panel.

## Brand and UI

- `RadioCalicoStyle/RadioCalico_Style_Guide.txt` is the source of truth for colors, type, spacing and components.
- The logo must not be stretched, recolored or given shadows.
- Metadata from the stream is rendered with `textContent` only and never inserted as HTML.

## Notes

- `index.html` in `wwwroot/` is an old placeholder. The player is `radio.html`.
- Element IDs in `radio.html` are looked up by `radio.js` with `getElementById`. Renaming an ID in one file without the other breaks the player silently.
- There are no automated tests or lint/format configuration yet.
