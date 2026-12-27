const analyticsKey = import.meta.env.VITE_ANALYTICS_KEY;

export function track(event: string): void {
  if (import.meta.env.PROD && analyticsKey) {
    navigator.sendBeacon(`/collect?key=${analyticsKey}`, event);
  }
}
