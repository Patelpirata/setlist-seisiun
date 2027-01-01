/// <reference path="../pb_data/types.d.ts" />
// Slows down password guessing: 20 sign-in tries a minute from one address.
migrate((app) => {
  const s = app.settings();
  s.meta.appName = "Setlist Seisiún";
  s.rateLimits.enabled = true;
  s.rateLimits.rules = [{ label: "*:authWithPassword", audience: "", duration: 60, maxRequests: 20 }];
  // Behind the Cloudflare tunnel every visitor seems to come from the proxy: this header has the real address
  s.trustedProxy.headers = ["CF-Connecting-IP"];
  app.save(s);
}, (app) => { const s = app.settings(); s.rateLimits.enabled = false; app.save(s); });
