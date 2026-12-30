# Instructions for Claude

Project: Riordina LEGO. Start from `README.md`, then read the files in `docs/` that concern the task.

## Language

- All documents are written in English, including this one, `README.md`, everything in `docs/`, code comments and commit messages.
- Code, names, database and API are in English.
- **The user interface is the only part in Italian:** labels, messages, piece categories and colors.
- When a document mentions a UI label, quote it in Italian, for example "Trovati tutti".
- Talk to Davide in Italian.

## Where things are

| Topic | File |
|---|---|
| Scope and use cases | `docs/requirements.md` |
| Counting and assignment rules | `docs/domain-rules.md` |
| Screens and interaction | `docs/user-experience.md` |
| Technologies, repository, configuration | `docs/architecture.md` |
| Tables, import, saving | `docs/data-model.md` |
| Endpoints and events | `docs/api.md` |
| Rebrickable, Brickognize, BrickLink | `docs/external-services.md` |
| Phases and tasks | `docs/roadmap.md` |
| Decision log | `docs/decisions.md` |

Each fact lives in one file. Link to it instead of repeating it. Keep `README.md` generic: what the app does, with no technical detail.

## How to work

"Implement phase N" is already the approval. Do not ask whether to proceed.

1. Read the phase in `docs/roadmap.md` and open the mockups it lists.
2. If something is unclear, ask all the questions together before writing code, with options and a recommendation. If everything is clear, start.
3. Implement the whole phase and nothing from later phases. Respect "Not included".
4. At the end, say in a few lines what is new, how to try it, and what does not work or was not verified.
5. Tick the tasks in `docs/roadmap.md`, and update `docs/decisions.md` and any other affected document.

- Davide does the testing. It is not a condition for finishing a phase or starting the next one.
- You may write and run automated tests as your own tool, above all for the assignment rule. If they fail, say so, but do not let them block the work.
- If a doubt that changes the app's behavior comes up along the way, ask. Decide internal details that are easy to change yourself.
- If the mockups and the documents disagree, the documents win.
- Davide cares about the result. Show code only when it matters or when he asks.

## Replies to Davide

- Answer fast: do only the steps the request needs, and run independent steps together. Never skip a needed check to save time.
- Make them quick to understand: result first, short sentences, plain words. No preambles, no repetitions.
- Make them clean and good-looking: short sections, tables for comparisons, bold only for key words, no walls of text.
- A simple question gets one or two sentences, with no headings.

## Rules that must not be broken

- A piece is an exact Rebrickable part number plus a color. Never merge mold variants.
- Built sets are complete and receive no pieces.
- Spares, minifigures and stickers do not count towards the percentage.
- The assignment rule is a pure function, with no database or network access.
- Quantities are computed from movements. Never edit or delete a movement: to undo, add the opposite ones.
- Every change to pieces goes through the server, in a transaction, with a `requestId`.
- While checking a set, or in "Cerca i pezzi", a piece belongs to whoever has been on it for more than a second, or has pressed "Lo cerco io". The others cannot select it. Pieces already counted are never refused for this.
- A person always confirms a piece recognized from a photo.
- If a BrickLink code cannot be mapped, show it as unrecognized. Do not guess.
- A removed set leaves with its pieces. Do not reassign them.

## User interface

- The interface must look good and be understood at a glance: clean layout, generous spacing, consistent colors and sizes, one main action per screen, the important number or image largest.
- The interface must need no learning. On PC everything can be done with the mouse and visible buttons. The keys for counting pieces are an extra, listed in `docs/user-experience.md` and shown on screen. Do not add others without asking.
- Update numbers immediately, before the server answers, and correct them if it refuses.
- Filter in the browser. No confirmation dialogs, except when removing a set.
- Items do not move while someone is counting.
- "Smista" exists on phone and tablet only.

## Technical limits

- Use the stack and the libraries listed in `docs/architecture.md`. Ask before adding any other library or service.
- The app runs over HTTP on the home network. Do not use browser features that need HTTPS, such as `crypto.randomUUID()`, service workers, system notifications, Wake Lock and `getUserMedia`.
- Do not add HTTPS, backups or passwords.
- Check formats and addresses of external services in their current documentation, not from memory.
- Automated tests never call real services.

## Security

- The code is on GitHub, in a private repository.
- Passwords and keys live only in environment variables, never in Git or in logs.
- The PostgreSQL port stays inside Docker. The app must never be exposed to the internet.
- Ask before deleting data or recreating the database.
