import { useEffect, useState } from "react";
import { api, path } from "./live";
import { failure } from "./Actions";

type Setup = {
  registration: ServiceWorkerRegistration;
  key: string;
  sub: PushSubscription | null;
};
export function Alerts({
  local,
  changed,
}: {
  local: boolean;
  changed: (on: boolean) => void;
}) {
  const [setup, set] = useState<Setup>();
  const [busy, working] = useState(false);
  const [message, note] = useState("");
  const [error, fail] = useState("");
  useEffect(() => {
    if (local) return;
    let active = true;
    const timeout = window.setTimeout(() => {
      if (active) fail("Notifications could not start. Refresh and try again.");
    }, 10000);
    async function prepare() {
      if (
        !window.isSecureContext ||
        !("PushManager" in window) ||
        !("serviceWorker" in navigator) ||
        !("Notification" in window)
      ) {
        throw Error(
          "Push is unavailable in this browser. On iPhone or iPad, add OverPulse to your Home Screen and open it there.",
        );
      }
      const [{ key }, registration] = await Promise.all([
        api<{ key: string | null }>(path + "/push"),
        navigator.serviceWorker.ready,
      ]);
      if (!key) throw Error("Wicket alerts are unavailable on this server.");
      const sub = await registration.pushManager.getSubscription();
      if (active) {
        set({ key, registration, sub });
        changed(!!sub);
        fail("");
      }
    }
    prepare()
      .catch((e) => {
        if (active) fail(failure(e));
      })
      .finally(() => clearTimeout(timeout));
    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [local, changed]);
  if (local)
    return (
      <p>
        Background notifications are disabled in this local preview. You can
        still follow wickets in the live feed.
      </p>
    );
  async function action(kind: "enable" | "test" | "disable") {
    if (!setup || busy) return;
    const { registration, sub, key } = setup;
    working(true);
    fail("");
    note("");
    try {
      if (kind === "test" && sub) {
        await api(path + "/push/test", { endpoint: sub.endpoint });
        note(
          "Push service accepted the test. Look for an OverPulse notification. If it’s missing, check your device’s notification settings.",
        );
      } else if (kind === "disable" && sub) {
        await api(path + "/push", { ...sub.toJSON(), remove: true });
        await sub.unsubscribe();
        set({ ...setup, sub: null });
        changed(false);
        note("Wicket alerts are off on this device.");
      } else if (kind === "enable" && !sub) {
        // Prompt directly in the click handler, before any network round trip.
        const permission =
          Notification.permission === "default"
            ? await Notification.requestPermission()
            : Notification.permission;
        if (permission !== "granted")
          throw Error("Allow notifications in site settings, then try again.");
        const subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: key,
        });
        try {
          await api(path + "/push", subscription.toJSON());
        } catch (e) {
          await subscription.unsubscribe();
          throw e;
        }
        set({ ...setup, sub: subscription });
        changed(true);
        note("Wicket alerts are on. Send a test to check delivery.");
      }
    } catch (e) {
      fail(failure(e));
    } finally {
      working(false);
    }
  }
  return (
    <div className="alert-controls">
      <p>
        Get a notification on this device when a wicket falls, even with the
        match tab closed. The simulated match repeats all day.
      </p>
      {!setup && !error && <p role="status">Checking browser support…</p>}
      {setup &&
        (setup.sub ? (
          <>
            <button
              className="primary"
              disabled={busy}
              onClick={() => action("test")}
            >
              Send test alert
            </button>
            <button
              className="link"
              disabled={busy}
              onClick={() => action("disable")}
            >
              Turn off alerts
            </button>
          </>
        ) : (
          <button
            className="primary"
            disabled={busy}
            onClick={() => action("enable")}
          >
            Enable wicket alerts
          </button>
        ))}
      <div role="status">{busy ? "Please wait…" : message}</div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </div>
  );
}
