import { configManager, logService, LOG_CONFIG } from "./core/LogService";

/**
 * Runtime log control exposed on `window.__alexquantLog`.
 *
 * Usage from browser console — see help() for full list.
 */
interface LogDevTools {
  /** Switch ALL namespaces to debug (verbose) */
  debug: () => void;
  /** Switch back to info mode (daily) */
  info: () => void;
  /** Errors + warnings only */
  quiet: () => void;
  /** Completely silent */
  silent: () => void;
  /** Override a single namespace level: ns('network') or ns('network','info') */
  ns: (namespace: string, level?: string) => void;
  /** Mute a single namespace */
  mute: (namespace: string) => void;
  /** Reset a single namespace back to its default level */
  reset: (namespace?: string) => void;
  /** Only show logs from the given namespace(s), mute everything else */
  only: (...namespaces: string[]) => void;
  /** Print current namespace → level table */
  status: () => void;
  /** Toggle object metadata display on/off */
  obj: (show?: boolean) => void;
  /** Toggle delta-time display */
  delta: (show?: boolean) => void;
  /** Print config change history */
  history: (limit?: number) => void;
  /** Print available commands */
  help: () => void;
}

function createLogDevTools(): LogDevTools {
  const log = logService.namespace("main");

  return {
    debug() {
      configManager.applyPreset("debug");
      log.info("logMode.switched", { mode: "debug" });
    },
    info() {
      configManager.applyPreset("info");
      log.info("logMode.switched", { mode: "info" });
    },
    quiet() {
      configManager.applyPreset("quiet");
      log.info("logMode.switched", { mode: "quiet" });
    },
    silent() {
      configManager.applyPreset("silent");
    },
    ns(namespace: string, level = "debug") {
      configManager.set(
        { namespaceFiltering: { console: { [namespace]: level } } },
        `devtools:ns(${namespace},${level})`,
      );
      log.info("logMode.nsOverride", { namespace, level });
    },
    mute(namespace: string) {
      configManager.set(
        { namespaceFiltering: { console: { [namespace]: "off" } } },
        `devtools:mute(${namespace})`,
      );
      log.info("logMode.muted", { namespace });
    },
    reset(namespace?: string) {
      if (namespace) {
        const defaultLevel =
          (LOG_CONFIG.namespaceFiltering.console as Record<string, string>)[
            namespace
          ] ?? "info";
        configManager.set(
          { namespaceFiltering: { console: { [namespace]: defaultLevel } } },
          `devtools:reset(${namespace})`,
        );
        log.info("logMode.reset", { namespace, level: defaultLevel });
      } else {
        configManager.reset();
        log.info("logMode.resetAll");
      }
    },
    only(...namespaces: string[]) {
      const cfg = configManager.get("namespaceFiltering") as any;
      const current = cfg?.console ?? {};
      const patch: Record<string, string> = {};
      for (const key of Object.keys(current)) {
        patch[key] = namespaces.includes(key) ? "debug" : "off";
      }
      // Also enable explicitly requested namespaces that may not be in the config yet
      for (const ns of namespaces) {
        patch[ns] = "debug";
      }
      configManager.set(
        { namespaceFiltering: { console: patch } },
        `devtools:only(${namespaces.join(",")})`,
      );
      log.info("logMode.only", { namespaces });
    },
    status() {
      const cfg = configManager.get("namespaceFiltering") as any;
      const consoleLevels = cfg?.console ?? {};
      console.table(
        Object.entries(consoleLevels)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([ns, lvl]) => ({ namespace: ns, level: lvl })),
      );
    },
    obj(show?: boolean) {
      const current = configManager.get("console") as any;
      const next = show ?? !(current?.showObject ?? true);
      configManager.set(
        { console: { showObject: next } },
        `devtools:obj(${next})`,
      );
      log.info("logMode.showObject", { showObject: next });
    },
    delta(show?: boolean) {
      const current = configManager.get("console") as any;
      const next = show ?? !(current?.showDelta ?? true);
      configManager.set(
        { console: { showDelta: next } },
        `devtools:delta(${next})`,
      );
      log.info("logMode.showDelta", { showDelta: next });
    },
    history(limit = 10) {
      const entries = configManager.getHistory(limit);
      if (entries.length === 0) {
        console.log("No config changes recorded.");
        return;
      }
      console.table(
        entries.map((e: any) => ({
          time: new Date(e.timestamp).toLocaleTimeString(),
          source: e.source,
          changes: JSON.stringify(e.changes).slice(0, 120),
        })),
      );
    },
    help() {
      const lines = [
        "%c__alexquantLog — Runtime Log Control",
        "",
        "  .debug()              Switch ALL namespaces to debug (verbose)",
        "  .info()               Switch back to info mode (daily)",
        "  .quiet()              Errors + warnings only",
        "  .silent()             Completely silent",
        "",
        "  .ns('network')        Set one namespace to debug",
        "  .ns('network','info') Set one namespace to a specific level",
        "  .mute('streamer')     Mute a single namespace",
        "  .reset('network')     Reset one namespace to default",
        "  .reset()              Reset ALL to factory defaults",
        "  .only('ai','network') Only show these namespaces, mute rest",
        "",
        "  .status()             Print namespace → level table",
        "  .obj()                Toggle metadata display",
        "  .delta()              Toggle delta-time display",
        "  .history(5)           Print recent config changes",
        "",
        "Levels: error > warn > info > debug",
        "Namespaces: main, network, storage, stats, render, ui, ai, auth,",
        "  streamer, worker, compute, risk, options, holdings, pipeline,",
        "  chart, news, phase, flow:hold, flow:quote, flow:strm, flow:over",
      ];
      console.log(
        lines.join("\n"),
        "font-weight: bold; font-size: 13px; color: #FF6B6B",
      );
    },
  };
}

const BRIDGE_EVENT = "__alexquantLog__bridge__";

function exposeToPageWorld(tools: LogDevTools): void {
  if (typeof document === "undefined") return;
  if (document.querySelector("script[data-alexquant-log-bridge]")) return;

  document.addEventListener(BRIDGE_EVENT, (ev: Event) => {
    const raw = (ev as CustomEvent).detail;
    let payload: { cmd?: string; args?: unknown[] } | null = null;
    try {
      payload = typeof raw === "string" ? JSON.parse(raw) : (raw as any);
    } catch {
      payload = null;
    }
    if (!payload || typeof payload.cmd !== "string") return;
    const fn = (tools as any)[payload.cmd];
    if (typeof fn !== "function") return;
    try {
      fn.apply(tools, Array.isArray(payload.args) ? payload.args : []);
    } catch (err) {
      console.error("__alexquantLog bridge error:", err);
    }
  });

  const script = document.createElement("script");
  script.setAttribute("data-alexquant-log-bridge", "true");
  script.textContent = `(function(){
    var send = function(cmd){
      return function(){
        var args = Array.prototype.slice.call(arguments);
        document.dispatchEvent(new CustomEvent(${JSON.stringify(BRIDGE_EVENT)}, {
          detail: JSON.stringify({ cmd: cmd, args: args }),
        }));
      };
    };
    window.__alexquantLog = {
      debug:   send("debug"),
      info:    send("info"),
      quiet:   send("quiet"),
      silent:  send("silent"),
      ns:      send("ns"),
      mute:    send("mute"),
      reset:   send("reset"),
      only:    send("only"),
      status:  send("status"),
      obj:     send("obj"),
      delta:   send("delta"),
      history: send("history"),
      help:    send("help"),
    };
  })();`;
  (document.head || document.documentElement).appendChild(script);
  script.remove();
}

export function installLogDevTools(): void {
  const tools = createLogDevTools();
  const w = window as any;
  if (!w.__alexquantLog) w.__alexquantLog = tools;
  exposeToPageWorld(tools);
}
