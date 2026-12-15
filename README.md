# herdr-caffeinate

Keeps macOS system and display awake (`caffeinate -di`) whenever any Herdr agent is `working` or `blocked`, and shows a subtle coffee icon in [`herdr-statusbar`](../herdr-statusbar).

## Modes

Click the coffee icon in the status bar (or use the command palette) to cycle:
- **Auto** (default): awake while any agent is `working` or `blocked` (`working` color); dim when idle.
- **Always On**: awake regardless of agent status (`accent` color).
- **Off**: never inhibits sleep (`dim` color).

Uses a self-expiring 45-second `caffeinate -di -t 45` lease renewed every 20 seconds, so macOS can never get stuck awake if Herdr quits or crashes, and stops immediately when all agents go idle.

## Install

```sh
./install.sh
```

Mount it as a `0px` headless block in your layout (for example, right next to `status-bar` in `~/.config/herdr-app/layouts/main-statusbar.json`):

```json
{
  "id": "caffeinate",
  "type": "block",
  "size": { "px": 0 },
  "content": { "mod": "caffeinate" }
}
```
