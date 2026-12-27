import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { vi } from 'vitest';

const read = (path) => readFileSync(resolve(process.cwd(), path), 'utf8');
export const readJson = (path) => JSON.parse(read(path));

/** Script paths in the order the page loads them. */
export const scripts = () => Array.from(read('app/index.html').matchAll(/defer src="(scripts\/[^"]+)"/g), (match) => match[1]);

/** The real page, so a renamed id fails a test instead of shipping. */
export function mountPage() {
  document.body.innerHTML = /<body[^>]*>([\s\S]*)<\/body>/i.exec(read('app/index.html'))[1];
  document.documentElement.lang = 'en';
}

export async function loadApp() {
  globalThis.HolidayApp = globalThis.HolidayApp || {};
  globalThis.HolidayApp.autoStart = false;
  for (const file of scripts()) await import(/* @vite-ignore */ `../../app/${file}`);
  const english = readJson('app/locales/en.json');
  globalThis.HolidayApp.i18n.use('en', english, english);
  return globalThis.HolidayApp;
}

/** Serves the app's own static files, as the platform does. */
export function stubFetch(failing = () => false) {
  globalThis.fetch = vi.fn(async (url) => {
    if (failing(url)) return { ok: false, status: 503, json: async () => ({}) };
    try {
      const body = readJson(`app/${url}`);
      return { ok: true, status: 200, json: async () => body };
    } catch {
      return { ok: false, status: 404, json: async () => ({}) };
    }
  });
}

/** Key-value store answering like the platform: a missing record is a 404 rejection. */
export function createDb(seed = {}) {
  const kv = structuredClone(seed);
  const db = { kv, fail: null };
  db.get = vi.fn(async (name) => {
    if (db.fail) throw db.fail;
    if (!(name in kv)) throw { status: 404, message: 'Record not found' };
    return structuredClone(kv[name]);
  });
  db.set = vi.fn(async (name, value) => {
    if (db.fail) throw db.fail;
    if (name.length > 60) throw { status: 400, message: 'Key length should not exceed 60 characters' };
    kv[name] = structuredClone(value);
    return { Created: true };
  });
  return db;
}

export function createClient(config = {}) {
  const calls = [];
  return {
    calls,
    db: config.db || createDb(config.seed),
    context: { productContext: { name: config.product || 'freshservice' } },
    iparams: { get: vi.fn(async () => config.iparams || {}) },
    data: {
      get: vi.fn(async (name) => {
        const entry = (config.data || { loggedInUser: { loggedInUser: { user: { id: 1, email: 'Ana@acme.com', language: 'en' } } } })[name];
        if (!entry) throw new Error(`no ${name}`);
        return entry;
      })
    },
    request: {
      invokeTemplate: vi.fn(async (name, options) => {
        calls.push([name, options.context, options.body]);
        const route = (config.routes || {})[name];
        const answer = typeof route === 'function' ? route(options.context, options.body && JSON.parse(options.body)) : route;
        if (!answer) throw { status: 404, response: '{"error":"not_found"}' };
        if (answer.reject) throw answer.reject;
        return { status: 200, headers: {}, response: JSON.stringify(answer) };
      })
    }
  };
}

const weekdays = Object.fromEntries(['monday', 'tuesday', 'wednesday', 'thursday', 'friday'].map((day) => [day, { beginning_of_workday: '08:00', end_of_workday: '17:00' }]));

/** A business_hours record in the shape of the API documentation. */
export function hoursRecord(extra = {}) {
  return Object.assign({
    id: 41000000001, name: 'Default', description: '', time_zone: 'Brasilia', is_default: true, workspace_id: 2, service_desk_hours: weekdays,
    list_of_holidays: [{ holiday_date: '--01-01', holiday_name: 'New Year' }, { holiday_date: '--02-17', holiday_name: 'Carnaval' }]
  }, extra);
}

export async function flush() {
  for (let index = 0; index < 120; index += 1) await Promise.resolve();
}

export const byId = (id) => document.getElementById(id);
export const day = (key) => document.querySelector(`[data-day="${key}"]`);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const two = (number) => String(number).padStart(2, '0');
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

function clock24(text) {
  const [, hour, minutes, half] = /^(\d{1,2}):(\d{2}) (am|pm)$/.exec(text);
  return `${two((Number(hour) % 12) + (half === 'pm' ? 12 : 0))}:${minutes}`;
}

/**
 * A Freshservice that behaves like the one tested on 2026-12-26: a saved
 * change answers 404, a form with a gap answers 500 and changes nothing, and
 * February 29 is dropped.
 */
export function freshserviceDouble(records, over = {}) {
  const find = (id) => records.find((record) => String(record.id) === String(id));
  function put({ hours_id: id, workspace_id: workspace }, body) {
    const record = find(id);
    const form = body.business_calenders || {};
    const times = (body.business_time_data || {}).working_hours;
    if (!record || String(record.workspace_id) !== workspace) return { reject: { status: 404 } };
    if (['name', 'description', 'time_zone', 'fullweek', 'weekdays', 'holiday_data'].some((name) => typeof form[name] !== 'string') || !times) return { reject: { status: 500 } };
    const all = form.fullweek === 'true';
    Object.assign(record, {
      name: form.name, description: form.description, time_zone: form.time_zone,
      service_desk_hours: Object.fromEntries((all ? DAYS.map((_, index) => index) : JSON.parse(form.weekdays)).map((index) => [DAYS[index], {
        beginning_of_workday: all ? '00:00' : clock24(times[index].beginning_of_workday), end_of_workday: all ? '23:59' : clock24(times[index].end_of_workday)
      }])),
      list_of_holidays: JSON.parse(form.holiday_data).filter(([date]) => date !== 'Feb 29').map(([date, name]) => ({ holiday_date: `--${two(MONTHS.indexOf(date.slice(0, 3)) + 1)}-${two(date.slice(4))}`, holiday_name: name }))
    });
    return { reject: { status: 404, response: '{"status":404,"error":"Not Found"}' } };
  }
  return {
    records,
    routes: Object.assign({ fsBusinessHours: () => ({ business_hours: records }), fsHoursRecord: ({ hours_id: id }) => ({ business_hours: find(id) }), fsSaveHours: put }, over)
  };
}

/** A Freshdesk that keeps one calendar, in the shape answered on 2026-12-26. */
export function freshdeskDouble(holidays, over = {}) {
  const calendar = { id: 68, name: 'General', description: '', time_zone: 'Brasilia', default: true, holidays, channel_business_hours: [{ channel: 'ticket' }] };
  const record = { id: 68, name: 'General', is_default: true };
  return {
    calendar,
    routes: Object.assign({
      fdBusinessHours: [record],
      fdCalendar: () => calendar,
      fdSaveCalendar: (context, body) => Object.assign(calendar, structuredClone(body))
    }, over)
  };
}
