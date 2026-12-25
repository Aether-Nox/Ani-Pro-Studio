// shield/stubs/ima3.js — Minimal Google IMA3 compatibility shim so video players
// fall back cleanly to main content instead of stalling on a black screen.
(() => {
  'use strict';
  const g = (window.google = window.google || {});
  if (g.ima && g.ima.__mpStub) return;

  class EventBus {
    constructor() { this._l = new Map(); }
    addEventListener(type, fn) {
      if (typeof fn !== 'function') return;
      let set = this._l.get(type);
      if (!set) { set = new Set(); this._l.set(type, set); }
      set.add(fn);
    }
    removeEventListener(type, fn) { this._l.get(type)?.delete(fn); }
    _emit(type, evt) {
      const set = this._l.get(type);
      if (!set) return;
      for (const fn of [...set]) { try { fn(evt); } catch {} }
    }
    _has(type) { return (this._l.get(type)?.size || 0) > 0; }
  }

  class AdError {
    constructor(msg = 'VAST empty response', code = 1009, vastCode = 303, type = 'adLoadError') {
      this._msg = msg; this._code = code; this._vast = vastCode; this._type = type;
    }
    getErrorCode() { return this._code; }
    getInnerError() { return null; }
    getMessage() { return this._msg; }
    getType() { return this._type; }
    getVastErrorCode() { return this._vast; }
    toString() { return `AdError ${this._code}: ${this._msg}`; }
  }

  class AdErrorEvent {
    constructor(error, ctx = null) { this._error = error; this._ctx = ctx; this.type = AdErrorEvent.Type.AD_ERROR; }
    getError() { return this._error; }
    getUserRequestContext() { return this._ctx; }
  }
  AdErrorEvent.Type = { AD_ERROR: 'adError' };

  class AdEvent {
    constructor(type) { this.type = type; }
    getAd() { return null; }
    getAdData() { return {}; }
  }
  AdEvent.Type = {
    AD_BREAK_READY: 'adBreakReady',
    AD_BUFFERING: 'adBuffering',
    AD_METADATA: 'adMetadata',
    AD_PROGRESS: 'adProgress',
    ALL_ADS_COMPLETED: 'allAdsCompleted',
    CLICK: 'click',
    COMPLETE: 'complete',
    CONTENT_PAUSE_REQUESTED: 'contentPauseRequested',
    CONTENT_RESUME_REQUESTED: 'contentResumeRequested',
    DURATION_CHANGE: 'durationChange',
    FIRST_QUARTILE: 'firstQuartile',
    IMPRESSION: 'impression',
    INTERACTION: 'interaction',
    LINEAR_CHANGED: 'linearChanged',
    LOADED: 'loaded',
    LOG: 'log',
    MIDPOINT: 'midpoint',
    PAUSED: 'pause',
    RESUMED: 'resume',
    SKIPPABLE_STATE_CHANGED: 'skippableStateChanged',
    SKIPPED: 'skip',
    STARTED: 'start',
    THIRD_QUARTILE: 'thirdQuartile',
    USER_CLOSE: 'userClose',
    VIDEO_CLICKED: 'videoClicked',
    VIDEO_ICON_CLICKED: 'videoIconClicked',
    VOLUME_CHANGED: 'volumeChange',
    VOLUME_MUTED: 'mute'
  };

  class ImaSdkSettings {
    constructor() {
      this._locale = 'en';
      this._vpaid = 2;
      this._cookies = true;
      this._autoPlay = true;
      this._redirects = 4;
      this._playerType = '';
      this._playerVersion = '';
      this._ppid = '';
      this._sessionId = '';
      this._disableCustomPlayback = false;
    }
    getCompanionBackfill() { return 'always'; }
    getDisableCustomPlaybackForIOS10Plus() { return this._disableCustomPlayback; }
    getFeatureFlags() { return {}; }
    getLocale() { return this._locale; }
    getNumRedirects() { return this._redirects; }
    getPlayerType() { return this._playerType; }
    getPlayerVersion() { return this._playerVersion; }
    getPpid() { return this._ppid; }
    getSessionId() { return this._sessionId; }
    getVpaidMode() { return this._vpaid; }
    isCookiesEnabled() { return this._cookies; }
    isVpaidAdapter() { return false; }
    setAutoPlayAdBreaks(v) { this._autoPlay = !!v; }
    setCompanionBackfill() {}
    setCookiesEnabled(v) { this._cookies = !!v; }
    setDisableCustomPlaybackForIOS10Plus(v) { this._disableCustomPlayback = !!v; }
    setFeatureFlags() {}
    setLocale(v) { this._locale = String(v || 'en'); }
    setNumRedirects(v) { this._redirects = Number(v) || 4; }
    setPlayerType(v) { this._playerType = String(v || ''); }
    setPlayerVersion(v) { this._playerVersion = String(v || ''); }
    setPpid(v) { this._ppid = String(v || ''); }
    setSessionId(v) { this._sessionId = String(v || ''); }
    setVpaidAdapter() {}
    setVpaidMode(v) { this._vpaid = v; }
  }
  ImaSdkSettings.CompanionBackfillMode = { ALWAYS: 'always', ON_MASTER_AD: 'on_master_ad' };
  ImaSdkSettings.VpaidMode = { DISABLED: 0, ENABLED: 1, INSECURE: 2 };

  const settings = new ImaSdkSettings();

  class AdDisplayContainer {
    constructor(containerElement, videoElement, customClickTrackingElement) {
      this._container = containerElement;
      this._video = videoElement;
      this._click = customClickTrackingElement;
    }
    initialize() {}
    destroy() {}
  }

  class AdsRenderingSettings {
    constructor() {
      this.autoAlign = true;
      this.bitrate = -1;
      this.enablePreloading = false;
      this.loadVideoTimeout = -1;
      this.mimeTypes = null;
      this.playAdsAfterTime = -1;
      this.restoreCustomPlaybackStateOnAdBreakComplete = true;
      this.uiElements = null;
      this.useStyledLinearAds = false;
      this.useStyledNonLinearAds = false;
    }
  }

  class AdsRequest {
    constructor() {
      this.adTagUrl = '';
      this.adsResponse = '';
      this.contentDuration = null;
      this.contentKeywords = null;
      this.contentTitle = null;
      this.forceNonLinearFullSlot = false;
      this.linearAdSlotHeight = 0;
      this.linearAdSlotWidth = 0;
      this.liveStreamPrefetchSeconds = 0;
      this.nonLinearAdSlotHeight = 0;
      this.nonLinearAdSlotWidth = 0;
      this.omidAccessModeRules = {};
      this.pageUrl = '';
      this.vastLoadTimeout = 5000;
    }
    setAdWillAutoPlay(v) { this._autoPlay = !!v; }
    setAdWillPlayMuted(v) { this._muted = !!v; }
    setContinuousPlayback(v) { this._continuous = !!v; }
  }

  class AdsManager extends EventBus {
    constructor() { super(); this._vol = 1; }
    collapse() {}
    configureAdsManager() {}
    destroy() { this._l.clear(); }
    discardAdBreak() {}
    expand() {}
    focus() {}
    getAdSkippableState() { return true; }
    getCuePoints() { return []; }
    getCurrentAd() { return null; }
    getCurrentAdCuePoints() { return []; }
    getRemainingTime() { return 0; }
    getVolume() { return this._vol; }
    init() {}
    isCustomClickTrackingUsed() { return false; }
    isCustomPlaybackUsed() { return false; }
    pause() {}
    resize() {}
    resume() {}
    setVolume(v) { this._vol = Number(v) || 0; }
    skip() {}
    start() {
      setTimeout(() => {
        this._emit(AdEvent.Type.CONTENT_RESUME_REQUESTED, new AdEvent(AdEvent.Type.CONTENT_RESUME_REQUESTED));
        this._emit(AdEvent.Type.ALL_ADS_COMPLETED, new AdEvent(AdEvent.Type.ALL_ADS_COMPLETED));
      }, 0);
    }
    stop() {}
    updateAdsRenderingSettings() {}
  }

  class AdsManagerLoadedEvent {
    constructor(ctx = null) { this._ctx = ctx; this._mgr = new AdsManager(); this.type = AdsManagerLoadedEvent.Type.ADS_MANAGER_LOADED; }
    getAdsManager() { return this._mgr; }
    getUserRequestContext() { return this._ctx; }
  }
  AdsManagerLoadedEvent.Type = { ADS_MANAGER_LOADED: 'adsManagerLoaded' };

  class AdsLoader extends EventBus {
    constructor(adDisplayContainer) { super(); this._container = adDisplayContainer; }
    contentComplete() {}
    destroy() { this._l.clear(); }
    getSettings() { return settings; }
    requestAds(adsRequest, userRequestContext) {
      setTimeout(() => {
        if (this._has(AdErrorEvent.Type.AD_ERROR)) {
          this._emit(AdErrorEvent.Type.AD_ERROR, new AdErrorEvent(new AdError(), userRequestContext));
        } else if (this._has(AdsManagerLoadedEvent.Type.ADS_MANAGER_LOADED)) {
          this._emit(AdsManagerLoadedEvent.Type.ADS_MANAGER_LOADED, new AdsManagerLoadedEvent(userRequestContext));
        }
      }, 0);
    }
  }

  g.ima = {
    __mpStub: true,
    VERSION: '3.600.0',
    AdDisplayContainer,
    AdError,
    AdErrorEvent,
    AdEvent,
    AdsLoader,
    AdsManager,
    AdsManagerLoadedEvent,
    AdsRenderingSettings,
    AdsRequest,
    CustomContentType: { HLS: 'hls', DASH: 'dash' },
    ImaSdkSettings,
    OmidAccessMode: { FULL: 'full', DOMAIN: 'domain', LIMITED: 'limited' },
    OmidVerificationVendor: { OTHER: 1 },
    UiElements: { AD_ATTRIBUTION: 'adAttribution', COUNTDOWN: 'countdown' },
    ViewMode: { NORMAL: 'normal', FULLSCREEN: 'fullscreen' },
    settings,
    dai: {
      api: {
        StreamManager: class extends EventBus {
          constructor() { super(); }
          requestStream() {}
          contentTimeForStreamTime(t) { return t; }
          streamTimeForContentTime(t) { return t; }
          previousCuePointForStreamTime() { return null; }
          replaceAdTagParameters() {}
          reset() {}
        },
        StreamRequest: class {},
        VODStreamRequest: class {},
        LiveStreamRequest: class {},
        StreamEvent: { Type: { LOADED: 'loaded', ERROR: 'error', COMPLETE: 'complete', AD_BREAK_STARTED: 'adBreakStarted', AD_BREAK_ENDED: 'adBreakEnded' } }
      }
    }
  };
})();