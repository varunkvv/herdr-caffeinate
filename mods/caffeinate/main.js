import { View, div } from "gpui-kit";
import { agents, checking, exec, nextCommand, setShared, shared, window } from "herdr";

const MODES = ["auto", "on", "off"];
const LEASE_SECONDS = 45;
const RENEW_MS = 20000;

function readMode() {
  const m = shared("caffeinate.mode");
  return MODES.includes(m) ? m : "auto";
}

function summarize(working, blocked) {
  const parts = [];
  if (working > 0) parts.push(`${working} working`);
  if (blocked > 0) parts.push(`${blocked} blocked`);
  return parts.join(", ");
}

function buildStatusItem(mode, awake, working, blocked) {
  let color = "dim";
  let tooltip = "";

  if (mode === "on") {
    color = "accent";
    tooltip = "Keeping awake (Always On) · click to turn Off";
  } else if (mode === "off") {
    color = "dim";
    tooltip = "Caffeinate: Off · click for Auto";
  } else if (awake) {
    color = "working";
    tooltip = `Keeping awake (${summarize(working, blocked)}) · click for Always On`;
  } else {
    color = "dim";
    tooltip = "Caffeinate: Auto (idle) · click for Always On";
  }

  return {
    side: "right",
    order: 5,
    icon: "mods/caffeinate/coffee.svg",
    color,
    tooltip,
    command: "caffeinate.cycle",
  };
}

export default class Caffeinate extends View {
  pid = null;
  awake = false;
  lastKey = null;
  busy = false;
  pendingRenew = false;
  closed = false;

  init(_props, cx) {
    if (checking()) return;

    cx.spawn(async (cx) => {
      for (;;) {
        const cmd = await nextCommand();
        if (this.closed) break;
        const current = readMode();
        let next = current;
        if (cmd === "cycle") {
          next = MODES[(MODES.indexOf(current) + 1) % MODES.length];
        } else if (MODES.includes(cmd)) {
          next = cmd;
        }
        if (next !== current) {
          setShared("caffeinate.mode", next);
          cx.notify();
        }
      }
    });

    cx.timer.every(RENEW_MS, (cx) => {
      if (this.closed || !this.awake) return;
      this.scheduleReconcile(cx, true);
    });
  }

  publishStatusItem(mode, awake, working, blocked) {
    const existing = shared("statusbar.items");
    const items =
      existing && typeof existing === "object" && !Array.isArray(existing)
        ? { ...existing }
        : {};
    items.caffeinate = buildStatusItem(mode, awake, working, blocked);
    setShared("statusbar.items", items);
  }

  scheduleReconcile(cx, forceRenew) {
    if (checking() || this.closed) return;
    if (window()?.platform !== "macos") return;
    if (forceRenew) this.pendingRenew = true;
    if (this.busy) return;

    this.busy = true;
    cx.spawn(async () => {
      try {
        while (!this.closed) {
          const wantAwake = this.awake;
          const renew = this.pendingRenew;
          this.pendingRenew = false;

          if (wantAwake && (this.pid === null || renew)) {
            await this.startOrRenew();
          } else if (!wantAwake && this.pid !== null) {
            await this.stop();
          }

          const stillMismatch =
            (this.awake && this.pid === null) ||
            (!this.awake && this.pid !== null) ||
            (this.awake && this.pendingRenew);
          if (!stillMismatch) break;
        }
      } finally {
        this.busy = false;
      }
    });
  }

  async startOrRenew() {
    const oldPid = this.pid;
    try {
      const res = await exec("/bin/sh", [
        "-c",
        `nohup /usr/bin/caffeinate -di -t ${LEASE_SECONDS} >/dev/null 2>&1 & echo $!`,
      ]);
      const parsed = parseInt((res.stdout ?? "").trim(), 10);
      if (Number.isInteger(parsed) && parsed > 0) {
        this.pid = parsed;
      }
    } catch {
      // Ignore transient exec errors; next timer tick will retry.
    }
    if (oldPid !== null && oldPid !== this.pid) {
      await this.killPid(oldPid);
    }
  }

  async stop() {
    const pid = this.pid;
    this.pid = null;
    if (pid !== null) {
      await this.killPid(pid);
    }
  }

  async killPid(pid) {
    try {
      await exec("/bin/kill", [String(pid)]);
    } catch {
      // Process may have already exited.
    }
  }

  async close() {
    this.closed = true;
    if (checking()) return;
    await this.stop();
  }

  render(cx) {
    const mode = readMode();
    const list = agents();
    const working = list.filter((a) => a.status === "working").length;
    const blocked = list.filter((a) => a.status === "blocked").length;
    const awake = mode === "on" || (mode === "auto" && (working > 0 || blocked > 0));
    this.awake = awake;

    const key = `${mode}|${awake ? 1 : 0}|${working}|${blocked}`;
    if (!checking() && key !== this.lastKey) {
      this.lastKey = key;
      this.publishStatusItem(mode, awake, working, blocked);
      this.scheduleReconcile(cx, false);
    }

    return div().size(0);
  }
}
