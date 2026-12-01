/**
 * Almanac Storage Adapter & Anki SM-2 Scheduler
 * - Local-first persistence via localStorage
 * - Cross-device sync via Cloudflare Pages Function (/api/progress -> D1)
 * - Conflict resolution by latest ISO updated_at timestamp
 */

const LOCAL_KEY = "almanac_anki_progress_v1";
const LOGS_KEY = "almanac_anki_logs_v1";
const API_ENDPOINT = "/api/progress";

window.AlmanacStorage = (() => {
  let syncStatus = "local"; // 'local' | 'synced' | 'syncing' | 'offline'

  function loadLocalMap() {
    try {
      return JSON.parse(localStorage.getItem(LOCAL_KEY) || "{}");
    } catch {
      return {};
    }
  }

  function saveLocalMap(map) {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(map));
  }

  function loadLocalLogs() {
    try {
      return JSON.parse(localStorage.getItem(LOGS_KEY) || "[]");
    } catch {
      return [];
    }
  }

  function appendLocalLog(log) {
    const logs = loadLocalLogs();
    logs.push(log);
    // Keep last 1000 local logs to stay lean
    if (logs.length > 1000) logs.splice(0, logs.length - 1000);
    localStorage.setItem(LOGS_KEY, JSON.stringify(logs));
  }

  function defaultCardState(card) {
    return {
      card_id: card.id,
      module: card.module,
      topic: card.topic,
      state: "new",
      ease_factor: 2.5,
      interval_days: 0,
      repetitions: 0,
      lapses: 0,
      due_date: new Date(0).toISOString(),
      last_reviewed: null,
      updated_at: new Date(0).toISOString(),
    };
  }

  /**
   * Anki SM-2 scheduling algorithm.
   * rating: 'again' | 'hard' | 'good' | 'easy'
   */
  function scheduleCard(prev, rating, now = new Date()) {
    const next = { ...prev };
    const ef = prev.ease_factor || 2.5;
    const reps = prev.repetitions || 0;
    const interval = prev.interval_days || 0;

    if (rating === "again") {
      next.repetitions = 0;
      next.lapses = (prev.lapses || 0) + 1;
      next.interval_days = 0; // re-queue in current session (< 1 min)
      next.ease_factor = Math.max(1.3, ef - 0.2);
      next.state = "learning";
      next.due_date = new Date(now.getTime() + 60 * 1000).toISOString();
    } else if (rating === "hard") {
      if (reps === 0) {
        next.interval_days = 0.5; // 12 hours
        next.repetitions = 1;
        next.state = "learning";
      } else {
        next.interval_days = Math.max(1, Math.round(interval * 1.2 * 10) / 10);
        next.repetitions = reps + 1;
        next.state = "review";
      }
      next.ease_factor = Math.max(1.3, ef - 0.15);
      next.due_date = new Date(now.getTime() + next.interval_days * 86400 * 1000).toISOString();
    } else if (rating === "good") {
      if (reps === 0) {
        next.interval_days = 1;
        next.state = "learning";
      } else if (reps === 1) {
        next.interval_days = 6;
        next.state = "review";
      } else {
        next.interval_days = Math.round(interval * ef);
        next.state = "review";
      }
      next.repetitions = reps + 1;
      next.due_date = new Date(now.getTime() + next.interval_days * 86400 * 1000).toISOString();
    } else if (rating === "easy") {
      if (reps === 0) {
        next.interval_days = 4;
      } else if (reps === 1) {
        next.interval_days = 8;
      } else {
        next.interval_days = Math.round(interval * ef * 1.3);
      }
      next.repetitions = reps + 1;
      next.ease_factor = Math.min(3.2, ef + 0.15);
      next.state = "review";
      next.due_date = new Date(now.getTime() + next.interval_days * 86400 * 1000).toISOString();
    }

    next.last_reviewed = now.toISOString();
    next.updated_at = now.toISOString();
    return next;
  }

  function formatInterval(days) {
    if (days <= 0) return "< 1m";
    if (days < 1) return `${Math.round(days * 24)}h`;
    if (days === 1) return "1d";
    if (days < 30) return `${Math.round(days)}d`;
    if (days < 365) return `${Math.round((days / 30) * 10) / 10}mo`;
    return `${Math.round((days / 365) * 10) / 10}y`;
  }

  function previewIntervals(prev) {
    return {
      again: formatInterval(scheduleCard(prev, "again").interval_days),
      hard: formatInterval(scheduleCard(prev, "hard").interval_days),
      good: formatInterval(scheduleCard(prev, "good").interval_days),
      easy: formatInterval(scheduleCard(prev, "easy").interval_days),
    };
  }

  async function syncFromRemote() {
    const localMap = loadLocalMap();
    if (window.location.protocol === "file:") {
      syncStatus = "local";
      return { map: localMap, status: syncStatus, stats: null };
    }

    try {
      syncStatus = "syncing";
      const res = await fetch(API_ENDPOINT, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || "Sync failed");

      const merged = { ...localMap };
      const toPush = [];

      for (const remoteCard of data.cards || []) {
        const localCard = merged[remoteCard.card_id];
        if (!localCard || remoteCard.updated_at > localCard.updated_at) {
          merged[remoteCard.card_id] = remoteCard;
        }
      }

      for (const [id, localCard] of Object.entries(localMap)) {
        const remoteCard = (data.cards || []).find((c) => c.card_id === id);
        if (!remoteCard || localCard.updated_at > remoteCard.updated_at) {
          toPush.push(localCard);
        }
      }

      saveLocalMap(merged);
      if (toPush.length > 0) {
        await fetch(API_ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ cards: toPush }),
        });
      }

      syncStatus = "synced";
      return { map: merged, status: syncStatus, stats: data.stats };
    } catch {
      syncStatus = "local";
      return { map: localMap, status: syncStatus, stats: null };
    }
  }

  async function recordReview(card, rating) {
    const map = loadLocalMap();
    const prev = map[card.id] || defaultCardState(card);
    const next = scheduleCard(prev, rating);
    map[card.id] = next;
    saveLocalMap(map);

    const log = {
      card_id: card.id,
      module: card.module,
      rating,
      prev_interval: prev.interval_days,
      new_interval: next.interval_days,
      reviewed_at: next.last_reviewed,
    };
    appendLocalLog(log);

    if (window.location.protocol !== "file:") {
      try {
        const res = await fetch(API_ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ card: next, log }),
        });
        syncStatus = res.ok ? "synced" : "local";
      } catch {
        syncStatus = "local";
      }
    }
    return { next, syncStatus };
  }

  function getProgressMap() {
    return loadLocalMap();
  }

  function getTodayReviewCount() {
    const today = new Date().toISOString().slice(0, 10);
    return loadLocalLogs().filter((l) => (l.reviewed_at || "").startsWith(today)).length;
  }

  function exportJSON() {
    return JSON.stringify(
      {
        exported_at: new Date().toISOString(),
        progress: loadLocalMap(),
        logs: loadLocalLogs(),
      },
      null,
      2
    );
  }

  function importJSON(jsonStr) {
    const parsed = JSON.parse(jsonStr);
    if (parsed.progress) saveLocalMap(parsed.progress);
    if (parsed.logs) localStorage.setItem(LOGS_KEY, JSON.stringify(parsed.logs));
  }

  return {
    defaultCardState,
    scheduleCard,
    previewIntervals,
    formatInterval,
    syncFromRemote,
    recordReview,
    getProgressMap,
    getTodayReviewCount,
    exportJSON,
    importJSON,
    getSyncStatus: () => syncStatus,
  };
})();
