# Architecture

```mermaid
flowchart LR
    T[Phone and tablet] --> S
    P[PC] --> S
    subgraph H["Home server, Docker Compose"]
        S[App: API, SignalR and React pages] --> D[(PostgreSQL)]
    end
    S -->|CSV catalog| R[Rebrickable]
    S -->|photo of a piece| B[Brickognize]
```

## Technologies

| Part | Choice | Reason |
|---|---|---|
| Backend | ASP.NET Core on .NET 10 | API and real time in one product; long-term support until 14 November 2028 |
| Real time | SignalR | Included in ASP.NET Core |
| Frontend | React, TypeScript strict, Vite | One web app for phone, tablet and PC |
| Database | PostgreSQL | Handles several people writing at once |
| Deployment | Docker Compose | One container for the app and one for the database |

## Approved libraries

| Part | Libraries |
|---|---|
| Backend | Entity Framework Core with Npgsql, SignalR, CsvHelper, xUnit |
| Frontend | React Router, TanStack Query, TanStack Virtual, SignalR client |

Ask Davide before adding others.

## Repository

Private GitHub repository `BrickRescue`.

```text
BrickRescue/
├── README.md
├── CLAUDE.md
├── docs/
├── docker-compose.yml
├── Dockerfile              # builds frontend and backend into one image
├── .env.example
├── tools/                  # phase 0 scripts
├── server/                 # Riordina.slnx
│   ├── Riordina.Domain/    # counting and assignment rules, no database or network
│   ├── Riordina.Api/       # endpoints, SignalR, import, external services
│   └── Riordina.Tests/
└── web/
    ├── public/fonts/       # Barlow, served by the app
    └── src/
        ├── api/            # client and types
        ├── components/     # piece card, search bar, set picture and number
        ├── features/       # sets, check, search, sorting, tray, photo, missing
        └── i18n/           # Italian dictionary for colors and categories
```

## Configuration

| Variable | Use | Initial value |
|---|---|---|
| `APP_PORT` | Port on the home network | `8090` |
| `DB_PASSWORD` | PostgreSQL password | to be set |

- Two containers, `app` and `db`, with pinned versions and `restart: unless-stopped`.
- The PostgreSQL port is not published. Data is kept in a Docker volume.
- With the `postgres:18` image, mount the volume at `/var/lib/postgresql`, no longer at `/var/lib/postgresql/data`.
- Database migrations run when the app starts.
- Passwords and keys never go into Git. Only `.env.example` does.

## Running the app

Only Docker is needed.

1. Copy `.env.example` to `.env` and set `DB_PASSWORD`.
2. Run `docker compose up -d --build`. The same command installs a new version and keeps the data.
3. Open `http://<server address>:8090` and download the catalog from the first screen. It takes about a minute and needs internet access.

`docker compose down` stops the app and keeps the data. Adding `-v` deletes the database.

For development, run `npm run dev` in `web/`: the pages come from Vite and the data from the app in Docker. The tests run with `dotnet test server/Riordina.slnx`. A new migration is created in `server/` with `dotnet ef migrations add <Name> -p Riordina.Api -o Data/Migrations`.

## Phone, tablet and PC

- Below 700 px of width the app uses the phone layout, above it the side menu.
- The sections for PC only appear when the main pointer is a mouse. This is how a large tablet is told apart from a PC.
- The pages show images straight from Rebrickable, so the devices also need internet access.

## Limits of HTTP

The app runs over plain HTTP on the home network. Some browser features need HTTPS and are not available.

| Not available | What to do instead |
|---|---|
| `crypto.randomUUID()` | Generate identifiers with `crypto.getRandomValues()` |
| Live camera preview (`getUserMedia`) | `<input type="file" accept="image/*" capture="environment">`, which opens the phone camera |
| System notifications and service workers | Notice inside the app. Nothing arrives when the phone is locked or the browser is closed |
| Wake Lock | Set a longer screen timeout in the phone settings while working |

Browsers also allow sounds only after a tap, with or without HTTPS. The app enables them when the person chooses a name, or at the first tap.

## Accepted risks

- Without backups, a disk failure on the server means losing the counts.
- Without passwords, anyone on the home network can change the data. The app must never be exposed to the internet.
