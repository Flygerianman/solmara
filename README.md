# Solmara

An open-world 3D driving game that runs in the browser, built for make.fun's "Make GTA 6" bounty.

You drive around a city with live traffic, take on missions, and deal with police pursuit when things get loud. The world, cars, traffic AI, police behaviour, missions and audio are all hand-written JavaScript with no game engine.

## What's inside

- `game/src/city.js` and `world.js` - the city layout and world generation
- `game/src/cars.js`, `traffic.js`, `player.js` - vehicles, traffic AI and player control
- `game/src/police.js` - pursuit behaviour
- `game/src/missions.js` - mission logic
- `game/src/render.js` - the renderer
- `game/src/audio.js`, `input.js`, `config.js`, `random.js` - sound, controls, tuning and seeded randomness
- `screenshots/` - captures from the game

## Run it

Serve the `game/` folder with any static file server and open `index.html`, for example:

```bash
npx serve game
```

## About

Built by Kingsley Uchenna Isichei with an AI agent for the make.fun bounty programme, November 2026.
