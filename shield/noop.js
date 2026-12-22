// shield/noop.js — harmless stub returned for redirected ad/bait scripts
(() => {
  window.canRunAds = true;
  window.isAdBlockActive = false;
  window.adblock = false;
  window.adblockDetected = false;
  if (!window.adsbygoogle) window.adsbygoogle = { loaded: true, push() {} };
  if (!window.googletag) {
    window.googletag = {
      cmd: { push(fn) { try { if (typeof fn === 'function') fn(); } catch {} } },
      apiReady: true,
      pubadsReady: true,
      pubads() {
        return {
          addEventListener() {}, enableSingleRequest() {}, collapseEmptyDivs() {},
          setTargeting() { return this; }, refresh() {}, getSlots() { return []; }
        };
      },
      defineSlot() { return { addService() { return this; }, setTargeting() { return this; } }; },
      enableServices() {}, display() {}, destroySlots() {}
    };
  }
})();