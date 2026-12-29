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

Private GitHub repository `riordina-lego`.

```text
riordina-lego/
├── README.md
├── CLAUDE.md
├── docs/
├── docker-compose.yml
├── Dockerfile              # builds frontend and backend into one image
├── .env.example
├── tools/                  # phase 0 scripts
├── server/
│   ├── Riordina.Domain/    # assignment rule, no database or network
│   ├── Riordina.Api/       # endpoints, SignalR, import, external services
│   └── Riordina.Tests/
└── web/
    └── src/
        ├── api/            # client and types
        ├── components/     # piece card, search bar, container
        ├── features/       # sets, check, search, sorting, tray, photo, missing
        └── i18n/           # Italian dictionary for colors and categories
```

## Configuration

| Variable | Use | Initial value |
|---|---|---|
| `APP_PORT` | Port on the home network | `8090` |
| `DB_PASSWORD` | PostgreSQL password | to be set |
| `REBRICKABLE_KEY` | Only if phase 0 shows it is needed | empty |

- Two containers, `app` and `db`, with pinned versions and `restart: unless-stopped`.
- The PostgreSQL port is not published. Data is kept in a Docker volume.
- With the `postgres:18` image, mount the volume at `/var/lib/postgresql`, no longer at `/var/lib/postgresql/data`.
- Database migrations run when the app starts.
- Passwords and keys never go into Git. Only `.env.example` does.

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
