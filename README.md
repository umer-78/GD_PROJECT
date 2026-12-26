# Treasure Hunt

[![CI](https://github.com/umer-78/GD_PROJECT/actions/workflows/ci.yml/badge.svg)](https://github.com/umer-78/GD_PROJECT/actions/workflows/ci.yml)

**Type a word, get a temple, rob it.** A 3D maze game for the browser, first made in Unity.

[![A stone maze on a blue ground, built from the word Lahore, with an explorer walking it](.github/preview.jpg)](https://umer-78.github.io/GD_PROJECT/)

[See the project page](https://umer-78.github.io/GD_PROJECT/) or [go straight into the game](https://umer-78.github.io/GD_PROJECT/play/).

Collect every coin to open the exit, stay out of the sentries' light, and get out. There are two
versions here: a complete game in three.js ([`docs/play/`](docs/play/)) and the Unity 2019.4
project it started as ([`Assets/`](Assets/)).

| | |
|---|---|
| ![A sentry's red sight cone covers the explorer](docs/shots/sentry.jpg) | ![A sentry walks over to a pebble](docs/shots/pebble.jpg) |
| ![The ghost of an earlier run beside the explorer](docs/shots/ghost.jpg) | ![The finish screen with stars and the route walked](docs/shots/route.jpg) |

## What you can do in the browser version

- **Build a temple from any word**, in three sizes and any script. The same word always builds the
  same maze, so its link (`play/#t=Lahore~medium`) is a race with a friend. There is one temple
  of the day, too, and five levels that come with the game.
- **Read the sentries.** What a sentry can see is drawn on the floor and cut off by walls. It turns
  red when it spots you and charges for 0.75 s before it fires a slow orb.
- **Throw a pebble.** Every sentry within nine steps of the noise leaves its route to look, then
  walks back. Sound follows the corridors, not straight lines through walls.
- **Race your ghost.** Your best run on each temple is recorded and runs beside you next time.
- **Earn three stars:** out alive, never hit, and under the time to beat. That time comes from the
  shortest way round all the coins, which the game works out for each temple.
- **See your route afterwards,** drawn over the maze next to the short way, with every hit marked.
- **Ask the way.** Lights lead to the nearest coin, for five seconds on the clock.
- **Play it your way:** gentle mode (half the damage, slower sentries), camera speed, no screen
  shake, keyboard and mouse, touch, or gamepad.

| Key | Action |
|---|---|
| WASD or arrows, Shift | Walk, run |
| Space | Dash. Nothing hits you while you do |
| F | Throw a pebble |
| H | Light the way to the nearest coin (adds 5 s) |
| Q, E, drag, wheel | Turn and zoom the camera |
| P or Esc, M | Pause, sound |

On a phone the left thumb walks, the right thumb turns the camera, and Dash and Pebble are buttons.
On a gamepad: sticks to walk and turn, A to dash, X for a pebble, Y for the way.

No account and no tracking. Times, stars and ghosts stay in your browser. About 280 KB to download.

## How it is put together

| Files in `docs/play/` | What they do |
|---|---|
| `maze.js`, `temple.js` | The rules as plain functions: carving the maze, placing things, collision, line of sight, words to seeds, links, the short way round, stars, recorded runs |
| `world.js`, `build.js`, `run.js` | The state of a game, turning a level into a maze, and one step of play |
| `explorer.js`, `sentries.js`, `pebbles.js`, `way.js` | You, the sentries and their orbs, the pebbles, the lights that show the way |
| `stage.js`, `textures.js`, `props.js`, `effects.js`, `camera.js` | The three.js scene, stone drawn on canvases, the models, sparks and dust, the camera |
| `input.js`, `hud.js`, `map.js`, `menu.js`, `screens.js`, `route.js`, `settings.js` | Keys, touch and gamepad, and everything drawn over the game |
| `sound.js`, `progress.js`, `tuning.js` | Sounds made from oscillators, what is saved, and every number that shapes the feel |

The project page (`docs/site.js`, `docs/model.js`) builds its model on the table with the same maze code.

### Decisions

- **The same word gives the same temple.** A word is hashed (FNV-1a) to a number, and that number
  seeds every choice after it, so a link needs only the word and the size.
- **There is always a way round a sentry.** The maze is a recursive backtracker with some dead ends
  opened, because a perfect maze has one route and a guard on it would end the game.
- **The time to beat is worked out, not typed in.** The short way round starts from the nearest coin
  each time and is improved by 2-opt swaps. On level 1 a test compares it with trying every order.
- **A pebble is heard along the corridors.** Distance through walls would send sentries that could
  not have heard it.
- **No build step.** The browser loads the modules as they are written, so what you read is what runs.

### Tests

| File | Tests | What they check |
|---|---|---|
| `tests/maze.test.mjs`, `tests/temple.test.mjs` | 17 | Every coin, potion and exit can be reached in 300 word temples; words, links, routes, stars and ghosts |
| `tests/play.browser.mjs` | 25 | A real browser walks, dashes, gets hit, throws, wins and loses with keys, mouse, touch and a gamepad; broken saves, no WebGL, the project page |

The browser tests also count what they run: at least nine in ten of the game's functions, or they
fail. CI runs both sets and a linter that keeps files under 300 lines.

```bash
npm ci --prefix tests
npm run lint --prefix tests
npm run unit --prefix tests
tests/node_modules/.bin/playwright install chromium
npm run browser --prefix tests
```

### Limits

- It needs WebGL 2. Without it the page says so and does not load the game.
- Best times are kept in your browser and nobody checks them, so there is no shared score table.
- The temple of the day follows the date on your device, so it changes at your own midnight.
- The browser tests draw without a graphics card at low resolution. They check rules and controls,
  not how fast it runs on a given phone.

## Unity project

The sound files, the 3D models and most textures are **not in this repository**: they came from Asset
Store packs. The scripts and scenes are complete and missing references are handled, but the project
opens silent and without its art. That is why the browser version was written from scratch.

### Features

- **5 hand-authored levels** plus a main menu (Level1–Level5 are in Build Settings)
- **Enemies:** NavMesh-driven guards that patrol and shoot (`EnemyController.cs`, `Bullet.prefab`)
- **Player:** physics-based movement and health (`PlayerController.cs`, `PlayerHealth.cs`)
- **Collectibles:** coins open the exit door when all are collected (`CoinManager.cs`)
- **Obstacles:** each level has moving and rotating obstacles that damage the player on contact (`ObstacleController.cs`)
- **Game flow:** `GameManager` for pause / game over / victory; `LevelManager` for level progression
- **UI:** HUD, pause, game-over and victory panels (`UIManager.cs`)
- **Audio:** an audio manager for music and effects that lasts between scenes (`AudioManager.cs`; the clips are not included)
- **Exit:** walk into the exit zone (tag `END`) to complete the level
- **Optional / unused scripts (not wired in shipped scenes):** `PowerUpManager.cs`,
  `MazeGenerator.cs`, `ExitController.cs`, kept as experiments

### Repository layout

| Folder | Contents |
|---|---|
| `Assets/Core/` | Gameplay scripts |
| `Assets/Environment/` | Obstacles (`ObstacleController.cs`) and the unused `MazeGenerator.cs` |
| `Assets/UI/` | UI manager and panel prefabs |
| `Assets/Audio/` | Audio manager |
| `Assets/Prefabs/` | Wall, Coin, Guard, door, Floor, Bullet, Player model |
| `Assets/Scenes/` | `MainMenu` and `Level1`–`Level5` |
| `Assets/Materials/` | Materials, physics material and textures |
| `docs/` | The project page, the three.js game (`docs/play/`) and the Unity WebGL build (`docs/unity/`) |
| `tests/` | Tests for the browser version and the project page |

More: [every file in the Unity project](<Project Structure.md>), [the first design of the scene](<Assets/Hierarchy Structure.md>) and [what each core script does](<Assets/Core/Scripts Details.md>).

### Running it

1. Open this folder as a Unity project (Unity 2019.4.x).
2. Let the Package Manager resolve Cinemachine and TextMesh Pro.
3. Open `Assets/Scenes/MainMenu.unity` and press Play.

Build Settings already list MainMenu and Level1–Level5 in order.

To rebuild the browser version, run the `WebGLBuild.Build` editor script in batch mode:

```bash
Unity -batchmode -quit -projectPath . -executeMethod WebGLBuild.Build -buildPath build/WebGL
```

then copy `build/WebGL/Build/` into `docs/unity/Build/`. On macOS 12.3 and later, Unity 2019 needs
`EMSDK_PYTHON` set to a Python 3 (3.11 or older), because `/usr/bin/python` no longer exists.

### Controls

| Key | Action |
|---|---|
| WASD / arrow keys | Move |
| Esc or P | Pause / resume |

Collect every coin to open the exit door, then walk into the exit to finish the level.

## Licence

MIT licence (see [LICENSE](LICENSE)). The fonts Dela Gothic One and Figtree are under the SIL Open
Font License ([docs/fonts/OFL.txt](docs/fonts/OFL.txt)).
