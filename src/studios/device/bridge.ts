// The phone's sensors, GPS, flash and device facts, through the Kotlin plugin (android-plugin). Readings arrive as
// plugin events; every hook stops its stream when the screen closes, and restarts it when the app comes back.
import { addPluginListener, invoke, type PluginListener } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import { inTauri } from "../../core/ipc";
import { errorText } from "../../templates/common";

export const onAndroid = () => inTauri() && /android/i.test(navigator.userAgent);
export const NOT_HERE = "This tool needs the phone's sensors; open it in the Android app.";

/** Android sensor type numbers. */
export const T = {
  accel: 1,
  magnet: 2,
  gyro: 4,
  light: 5,
  pressure: 6,
  proximity: 8,
  gravity: 9,
  linear: 10,
  rotation: 11,
  humidity: 12,
  temp: 13,
} as const;

export type Reading = { type: number; values: number[]; accuracy: number; angles?: number[] };
export type Fix = {
  lat: number;
  lon: number;
  speed: number;
  bearing: number;
  accuracy: number;
  altitude: number;
  time: number;
  off?: boolean;
};

/** Runs `start` now and whenever the app comes back to the front; `stop` on close. */
function useStream<E>(
  event: string,
  onEvent: (e: E) => void,
  start: () => Promise<void>,
  stop: () => Promise<unknown>,
  key: string,
  enabled = true,
) {
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled || !onAndroid()) return;
    let alive = true;
    let un: PluginListener | undefined;
    const go = () =>
      (async () => {
        un ??= await addPluginListener<E>("toolkit", event, (e) => alive && onEvent(e));
        if (!alive) return void un.unregister();
        await start();
        if (alive) setError(null);
      })().catch((e: unknown) => alive && setError(errorText(e)));
    void go();
    const vis = () => document.visibilityState === "visible" && void go();
    document.addEventListener("visibilitychange", vis);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", vis);
      void un?.unregister();
      void stop().catch(() => {});
    };
    // onEvent, start and stop are rebuilt each render; `key` says when the stream itself changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);
  return onAndroid() ? error : NOT_HERE;
}

/** The latest reading of each sensor type asked for. */
export function useSensors(types: number[], everyMs = 50) {
  const [r, setR] = useState<Record<number, Reading>>({});
  const [missing, setMissing] = useState(false);
  const error = useStream<Reading>(
    "sensor",
    (e) => setR((m) => ({ ...m, [e.type]: e })),
    async () => {
      const { found } = await invoke<{ found: number }>("plugin:toolkit|sensor_start", { types, everyMs });
      setMissing(found === 0);
    },
    () => invoke("plugin:toolkit|sensor_stop"),
    `${types.join(",")}@${everyMs}`,
    types.length > 0,
  );
  return { r, error: error ?? (missing ? "This phone doesn't have the sensor this tool needs." : null) };
}

/** GPS fixes once a second; asks for location the first time. */
export function useLocation(on: boolean, onFix: (f: Fix) => void) {
  return useStream<Fix>(
    "location",
    onFix,
    () => invoke("plugin:toolkit|location_start"),
    () => invoke("plugin:toolkit|location_stop"),
    "gps",
    on,
  );
}

export const openSettings = () => invoke("plugin:toolkit|open_settings").catch(() => {});
