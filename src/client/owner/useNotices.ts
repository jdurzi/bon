import { useEffect, useState } from 'react';
import { ApiError, api } from '../api';
import { useCopy } from '../i18n';
import { storage } from '../storage';
import { useFail, useToast } from '../toasts';

const NOTICE_OWNER = 'notices';

/** An iPhone only offers this to an app on the home screen; in Safari itself there is nothing to switch. */
const isPossible =
  'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const current = async () =>
  (await navigator.serviceWorker.ready).pushManager.getSubscription().catch(() => null);

/** Tells the server where to send. Asks nothing: that happens only in `turnOn`. */
async function register(pushKey: string, language: string) {
  const { pushManager } = await navigator.serviceWorker.ready;
  const options = { userVisibleOnly: true, applicationServerKey: pushKey };
  const subscription = await pushManager.subscribe(options).catch(async () => {
    // Made for another key: the server has a new secret since.
    await (await pushManager.getSubscription())?.unsubscribe();
    return pushManager.subscribe(options);
  });
  const { endpoint, keys } = subscription.toJSON();
  await api('/api/notifications', 'PUT', { endpoint, keys, language });
}

/** A push service that cannot be reached sometimes says nothing at all. */
const inTime = (work: Promise<void>) =>
  Promise.race([
    work,
    new Promise<void>((_, reject) => setTimeout(() => reject(new ApiError('offline')), 15_000)),
  ]);

/** For signing out too: afterwards this phone hears nothing about these bills. */
export async function stopNotices(scope: string) {
  if (!isPossible || storage.get(NOTICE_OWNER) !== scope) return;
  storage.drop(NOTICE_OWNER);
  const subscription = await current();
  if (!subscription) return;
  const { endpoint } = subscription;
  await api('/api/notifications', 'DELETE', { endpoint }).catch(() => {});
  await subscription.unsubscribe();
}

/** Phones sometimes replace a subscription, and signing in again starts a new session. */
export function useKeepNotices(pushKey: string | null, scope?: string) {
  const { lang } = useCopy();
  useEffect(() => {
    if (!pushKey || !isPossible || !scope) return;
    const owner = storage.get(NOTICE_OWNER);
    if (!owner) return;
    // A previous owner or the old device-wide preference cannot grant consent.
    if (owner !== scope) {
      void stopNotices(owner).catch(() => {});
      return;
    }
    if (Notification.permission === 'granted') register(pushKey, lang).catch(() => {});
  }, [pushKey, lang, scope]);
}

/** The switch in the settings, or nothing where notifications cannot work. */
export function useNotices(pushKey: string | null, scope: string) {
  const { t, lang } = useCopy();
  const toast = useToast();
  const fail = useFail();
  const [on, setOn] = useState(
    () =>
      isPossible && Notification.permission === 'granted' && storage.get(NOTICE_OWNER) === scope,
  );
  if (!pushKey || !isPossible) return null;
  const turnOn = async () => {
    if ((await Notification.requestPermission()) !== 'granted') {
      toast(t.noticesBlocked);
      return setOn(false);
    }
    await inTime(register(pushKey, lang));
    storage.set(NOTICE_OWNER, scope);
  };
  const toggle = () => {
    setOn(!on);
    (on ? stopNotices(scope) : turnOn()).catch((e) => {
      setOn(on);
      fail(e);
    });
  };
  return { on, toggle };
}
