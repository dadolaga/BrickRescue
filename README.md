# BrickRescue

A home web app that helps a family put mixed-up LEGO pieces back into their original sets, and find out which sets are complete.

## The problem

About 30 LEGO sets, some built and some taken apart, with the loose pieces mixed together. Sorting them by hand means checking every piece against every set, with no easy way to tell what is still missing.

## What the app does

- **Checks a set.** Enter a set number, count the pieces you have, and see how complete it is and what is missing.
- **Tells you what to look for.** One list shows the missing pieces of all sets together, starting with the most needed, and can be filtered by color.
- **Tells you where a piece goes.** Pick the piece in your hand and the app shows the picture, name and number of the set it belongs to.
- **Recognizes a piece from a photo.** Useful when you do not know what a piece is called.
- **Lets several people work together.** One person finds pieces from the PC, another puts them away from the phone, and everyone sees the same numbers.
- **Lists what to buy.** Missing pieces can be exported for BrickLink.

## How it works

1. Add your sets by number. Keep a box for each set that is not built.
2. Find pieces, either by going through the list or by picking up a piece and looking it up.
3. Put each piece with the set the app shows. When several sets need it, it goes to the one closest to completion.
4. Watch the sets fill up, then look for or buy whatever is still missing.

## Where it runs

The app runs on a home server and opens in the browser of a phone, a tablet or a PC. It is made for private use on the home network. There are no accounts or passwords: people just pick their name.

The user interface is in Italian.

## How to install it

Follow [the installation steps](docs/architecture.md#running-the-app).

## Status

The app runs: several people at once can add sets, count their pieces, look for the missing ones, recognize a piece from a photo and put it with its set, and list the missing pieces, ready to be bought.

## Documentation

| Document | Content |
|---|---|
| [Requirements](docs/requirements.md) | Scope, use cases and what is left out |
| [Domain rules](docs/domain-rules.md) | How pieces are counted and assigned to sets |
| [User experience](docs/user-experience.md) | Screens, interaction rules and language |
| [Architecture](docs/architecture.md) | Installation, technologies, repository layout and configuration |
| [Data model](docs/data-model.md) | Tables, catalog import and how changes are saved |
| [API](docs/api.md) | Endpoints, errors and real-time events |
| [External services](docs/external-services.md) | Rebrickable, Brickognize and BrickLink |
| [Roadmap](docs/roadmap.md) | Development phases |
| [Decisions](docs/decisions.md) | Decision log |

Mockups: https://claude.ai/artifact/KQ11EzYVXmUsaKdrZpNhPx
