import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
const inBrowser = () => true;
const onServer = () => false;

export function useHydrated() {
  return useSyncExternalStore(subscribe, inBrowser, onServer);
}
