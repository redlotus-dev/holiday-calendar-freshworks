/**
 * HolidayApp.storage - the team's shared changes, in the app's key-value store.
 * One record per place, plus the place everybody's page opens on.
 */
(function attachStorage(root) {
  const HOME_RECORD = 'holiday_home';

  /** @returns {string} the record name of one place */
  function recordName(place) {
    return `holiday_days:${place.country}:${place.region || 'all'}`;
  }

  /** @returns {object} a record with both parts, whatever was stored */
  function clean(value) {
    const raw = value || {};
    const own = Array.isArray(raw.own) ? raw.own.filter((entry) => entry && /^\d{4}-\d{2}-\d{2}$/.test(entry.d)) : [];
    return { ticks: Object.assign({}, raw.ticks), own: own.map((entry) => ({ d: entry.d, n: String(entry.n || '') })) };
  }

  /**
   * @param {object} client
   * @returns {object} { loadHome, saveHome, loadDays, change }
   */
  function createStore(client) {
    const errors = () => root.HolidayApp.errors;
    const queue = { last: Promise.resolve() };

    async function read(name) {
      try {
        return await client.db.get(name);
      } catch (error) {
        if (errors().statusOf(error) === 404) return null;   // nothing saved yet
        throw errors().tag(error, 'storage');
      }
    }

    async function write(name, value) {
      try {
        await client.db.set(name, value);
      } catch (error) {
        throw errors().tag(error, 'storage');
      }
    }

    /** @returns {Promise<object|null>} { country, region } or null */
    async function loadHome() {
      const home = await read(HOME_RECORD);
      return home && home.country ? { country: String(home.country), region: String(home.region || '') } : null;
    }

    function saveHome(place) {
      return write(HOME_RECORD, { country: place.country, region: place.region || '' });
    }

    async function loadDays(place) {
      return clean(await read(recordName(place)));
    }

    async function applyStored(place, op) {
      const next = root.HolidayApp.holidays.apply(await loadDays(place), op);
      await write(recordName(place), next);
      return next;
    }

    /**
     * Applies one change to what is stored now, not to what this page loaded,
     * so two people changing different days keep both. One change at a time.
     *
     * @returns {Promise<object>} the record as saved
     */
    function change(place, op) {
      const run = () => applyStored(place, op);
      queue.last = queue.last.then(run, run);
      return queue.last;
    }

    return { loadHome, saveHome, loadDays, change };
  }

  root.HolidayApp = root.HolidayApp || {};
  root.HolidayApp.storage = { HOME_RECORD, recordName, clean, createStore };
})(typeof window === 'undefined' ? globalThis : window);
