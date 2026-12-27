import { beforeAll, describe, expect, it, vi } from 'vitest';
import { createClient, createDb, hoursRecord, loadApp, readJson } from './helpers/harness.js';

let App;
let brazil;
beforeAll(async () => {
  App = await loadApp();
  brazil = { data: readJson('app/holidays/BR.json'), region: '' };
});
const keys = (rows) => rows.map((row) => App.holidays.iso(row.date));

describe('holidays', () => {
  it('ticks public holidays and leaves optional ones for the team', () => {
    const rows = App.holidays.rowsOf(brazil, 2027, 'pt');
    expect(rows.find((row) => row.label === 'Tiradentes').on).toBe(true);
    expect(rows.filter((row) => row.label === 'Carnaval').map((row) => row.on)).toEqual([false, false]);
  });

  it('adds what only the region observes', () => {
    const rows = App.holidays.rowsOf({ data: brazil.data, region: 'SP' }, 2027, 'pt');
    expect(keys(rows)).toContain('2027-07-09');
    expect(keys(App.holidays.rowsOf(brazil, 2027, 'pt'))).not.toContain('2027-07-09');
  });

  it('keeps a tick on the same holiday when its date moves next year', () => {
    const row = App.holidays.rowsOf(brazil, 2027, 'pt').filter((entry) => entry.label === 'Carnaval')[1];
    const record = App.holidays.apply(App.holidays.EMPTY_RECORD, { type: 'tick', id: row.id, on: true });
    const next = App.holidays.rowsOf(brazil, 2028, 'pt', record).filter((entry) => entry.label === 'Carnaval');
    expect(next.map((entry) => entry.on)).toEqual([false, true]);
  });

  it('takes every change back to where it was', () => {
    const { apply, inverse } = App.holidays;
    const start = { ticks: { 'Carnaval|1': true }, own: [{ d: '2027-01-25', n: 'City day' }] };
    const ops = [
      { type: 'tick', id: 'Carnaval|1', on: false }, { type: 'tick', id: 'Tiradentes|1', on: false },
      { type: 'add', entry: { d: '2027-06-04', n: 'Bridge' } }, { type: 'remove', entry: { d: '2027-01-25', n: 'City day' } }
    ];
    ops.forEach((op) => expect(apply(apply(start, op), inverse(start, op))).toEqual(start));
  });

  it('joins two names on one day and lists what moved between years', () => {
    const at = (iso, label) => ({ date: App.holidays.fromIso(iso), label, on: true });
    expect(App.holidays.daysOff([at('2027-01-01', 'A'), at('2027-01-01', 'B'), at('2027-01-01', 'A')])).toHaveLength(1);
    expect(App.holidays.daysOff([at('2027-01-01', 'A'), at('2027-01-01', 'B')])[0].label).toBe('A / B');
    const swap = App.holidays.swap([at('2026-04-03', 'Good Friday'), at('2026-12-25', 'X')], [at('2027-03-26', 'Good Friday'), at('2027-12-25', 'X')]);
    expect([keys(swap.out), keys(swap.in)]).toEqual([['2026-04-03'], ['2027-03-26']]);
  });

  it('uses the weekend of the country', () => {
    const saudi = { data: readJson('app/holidays/SA.json'), region: '' };
    expect(App.holidays.isWeekend(saudi, App.holidays.fromIso('2027-01-01'))).toBe(true);   // a Friday
    expect(App.holidays.isWeekend(brazil, App.holidays.fromIso('2027-01-01'))).toBe(false);
  });

  it('reads every country file in every year and language', () => {
    const index = readJson('app/holidays/index.json');
    index.countries.forEach((code) => {
      const data = readJson(`app/holidays/${code}.json`);
      const places = [''].concat(App.holidays.regionsOf(data, 'en').map((region) => region.code));
      places.forEach((region) => index.years.forEach((year) => {
        const rows = App.holidays.rowsOf({ data, region }, year, 'es');
        expect(rows.every((row) => row.label && !Number.isNaN(row.date.getTime())), `${code} ${region} ${year}`).toBe(true);
      }));
    });
  });
});

describe('compare', () => {
  const day = (iso, label) => ({ date: App.holidays.fromIso(iso), label });

  it('finds the missing date and the one left from last year', () => {
    const hours = App.compare.toHours(hoursRecord());
    const result = App.compare.compare(hours, [day('2027-01-01', 'New Year'), day('2027-02-09', 'Carnaval')], 2027, [day('2026-02-17', 'Carnaval')]);
    expect(result.missing.map((entry) => entry.label)).toEqual(['Carnaval']);
    expect(result.extra.map((entry) => [App.holidays.iso(entry.date), entry.stale])).toEqual([['2027-02-17', true]]);
  });

  it('counts closed days too: next year they fall on others', () => {
    const hours = App.compare.toHours(hoursRecord({ list_of_holidays: [{ holiday_date: '--05-02', holiday_name: 'Sunday' }] }));
    expect(App.compare.compare(hours, [day('2027-05-01', 'Labour Day')], 2027, [])).toMatchObject({ missing: [{ label: 'Labour Day' }], extra: [{ label: 'Sunday' }] });
  });

  it('reads a record with almost nothing in it', () => {
    const hours = App.compare.toHours({ id: 1 });
    expect(hours).toMatchObject({ name: '1', holidays: [] });
    expect(App.compare.compare(hours, [day('2027-05-01', 'Labour Day')], 2027, []).missing).toHaveLength(1);
  });

  it('skips February 29 in a common year and dates it cannot read', () => {
    const hours = App.compare.toHours(hoursRecord({ list_of_holidays: [{ holiday_date: '--02-29' }, { holiday_date: 'soon' }] }));
    expect(hours.holidays).toHaveLength(1);
    expect(App.compare.compare(hours, [], 2027, []).extra).toEqual([]);
    expect(App.compare.compare(hours, [], 2028, []).extra).toHaveLength(1);
  });
});

describe('files', () => {
  it('writes all-day events that end the next day, in short lines', () => {
    const text = App.files.ics([{ date: App.holidays.fromIso('2027-12-31'), label: 'Véspera; ano novo, ção '.repeat(5), note: 'x' }], { id: 'br', place: 'Brasil', title: 'Brasil 2027', stamp: '20270101T000000Z' });
    expect(text).toContain('DTSTART;VALUE=DATE:20271231\r\nDTEND;VALUE=DATE:20280101');
    expect(text).toContain('SUMMARY:Véspera\\; ano novo\\,');
    text.split('\r\n').forEach((line) => expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75));
  });

  it('never lets a typed name run as a formula', () => {
    expect(App.files.csvCell('=1+1')).toBe("'=1+1");
    expect(App.files.csvCell('a "b"; c')).toBe('"a ""b""; c"');
  });
});

describe('settings, product and session', () => {
  it('reads the editors however they were typed', () => {
    const settings = App.settings.fromIparams({ editor_emails: 'Ana@acme.com; bob@acme.com\nana@acme.com, nobody', app_language: 'Español' });
    expect(settings).toEqual({ editors: ['ana@acme.com', 'bob@acme.com'], forcedLanguage: 'es' });
    expect(App.settings.canEdit(settings, 'ANA@acme.com')).toBe(true);
    expect(App.settings.canEdit(settings, '')).toBe(false);
    expect(App.settings.canEdit(App.settings.fromIparams(), '')).toBe(true);
  });

  it('asks for the settings again before giving up', async () => {
    const get = vi.fn().mockRejectedValueOnce(new Error('Request timed out!')).mockResolvedValue({});
    await App.settings.load({ iparams: { get } }, async () => {});
    expect(get).toHaveBeenCalledTimes(2);
    const never = vi.fn().mockRejectedValue(new Error('no'));
    await expect(App.settings.load({ iparams: { get: never } }, async () => {})).rejects.toMatchObject({ source: 'app' });
    expect(never).toHaveBeenCalledTimes(3);
  });

  it('recognises both products, by context or by host', async () => {
    const host = (urls) => ({ data: { get: async () => ({ currentHost: { endpoint_urls: urls } }) } });
    expect(await App.product.detect({ context: { productContext: { name: 'Freshservice' } } })).toBe('freshservice');
    expect(await App.product.detect(host({ freshdesk: 'https://acme.freshdesk.com' }))).toBe('freshdesk');
    expect(await App.product.detect(host({ freshdesk: 'https://a', freshservice: 'https://b' }))).toBe('');
    expect(await App.product.detect({ data: { get: async () => { throw new Error('no'); } } })).toBe('');
  });

  it('finds the person in each product\'s answer', async () => {
    const me = (payload) => App.session.readMe({ data: { get: async () => payload } });
    expect(await me({ loggedInUser: { contact: { name: 'Ana', email: 'a@x.com' } } })).toMatchObject({ email: 'a@x.com', name: 'Ana' });
    expect(await me({ loggedInUser: { user: { email: 'b@x.com', first_name: 'Bo', language: 'pt-BR' } } })).toMatchObject({ email: 'b@x.com', language: 'pt-BR' });
    expect(await me({ loggedInUser: { id: 3, email: 'c@x.com' } })).toMatchObject({ id: '3', email: 'c@x.com' });
    expect(await App.session.readMe({ data: { get: async () => { throw new Error('x'); } } })).toMatchObject({ email: '' });
  });
});

describe('storage', () => {
  const place = { country: 'BR', region: 'SP' };
  const add = (d) => ({ type: 'add', entry: { d, n: 'x' } });

  it('keeps the changes of two people who edit at the same time', async () => {
    const db = createDb();
    const [one, two] = [App.storage.createStore({ db }), App.storage.createStore({ db })];
    await one.change(place, add('2027-01-25'));
    await two.change(place, add('2027-06-04'));
    await Promise.all([one.change(place, add('2027-07-01')), one.change(place, add('2027-07-02'))]);
    expect((await two.loadDays(place)).own.map((entry) => entry.d)).toEqual(['2027-01-25', '2027-06-04', '2027-07-01', '2027-07-02']);
  });

  it('carries on after a failed save', async () => {
    const db = createDb();
    const store = App.storage.createStore({ db });
    db.fail = { status: 429, message: 'slow down' };
    await expect(store.change(place, add('2027-01-25'))).rejects.toMatchObject({ source: 'storage', status: 429 });
    db.fail = null;
    expect((await store.change(place, add('2027-06-04'))).own).toHaveLength(1);
  });

  it('answers an empty calendar and no default place at first', async () => {
    const store = App.storage.createStore({ db: createDb() });
    expect(await store.loadHome()).toBeNull();
    expect(await store.loadDays(place)).toEqual({ ticks: {}, own: [] });
    expect(App.storage.clean({ own: [null, { d: 'bad' }, { d: '2027-01-01' }] }).own).toEqual([{ d: '2027-01-01', n: '' }]);
  });
});

describe('freshservice', () => {
  it('sends the whole form the admin page sends', () => {
    const hours = { monday: { beginning_of_workday: '00:00', end_of_workday: '12:30' }, saturday: { beginning_of_workday: '09:00', end_of_workday: '17:00' } };
    const form = App.freshservice.formOf(hoursRecord({ service_desk_hours: hours }), [{ holiday_date: '--04-03', holiday_name: 'Páscoa "x"' }, { holiday_date: '--12-25', holiday_name: 'Natal' }]);
    expect(form).toEqual({
      business_calenders: { name: 'Default', description: '', time_zone: 'Brasilia', fullweek: 'false', weekdays: '["1","6"]', holiday_data: '[["Apr 3","Páscoa \\"x\\""],["Dec 25","Natal"]]' },
      business_time_data: { working_hours: { 1: { beginning_of_workday: '12:00 am', end_of_workday: '12:30 pm' }, 6: { beginning_of_workday: '9:00 am', end_of_workday: '5:00 pm' } } }
    });
    const always = Object.fromEntries(['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'].map((day) => [day, { beginning_of_workday: '00:00', end_of_workday: '23:59' }]));
    expect(App.freshservice.formOf(hoursRecord({ service_desk_hours: always }), []).business_calenders).toMatchObject({ fullweek: 'true', holiday_data: '[]' });
  });

  it('refuses to send a record it does not understand', () => {
    const day = (from) => ({ monday: { beginning_of_workday: from, end_of_workday: '17:00' } });
    [{ service_desk_hours: {} }, { service_desk_hours: { someday: {} } }, { service_desk_hours: day('9') }, { service_desk_hours: day('25:00') }, { time_zone: '' }]
      .forEach((gap) => expect(() => App.freshservice.formOf(hoursRecord(gap), [])).toThrow());
    expect(() => App.freshservice.formOf(hoursRecord(), [{ holiday_date: 'soon' }])).toThrow('without a date');
  });

  it('asks every workspace and the shared one, and lists each record once', async () => {
    const client = createClient({
      routes: {
        fsWorkspaces: { workspaces: [{ id: 2, name: 'IT' }, { id: 3, name: 'HR' }] },
        fsWorkspaceHours: ({ workspace_id: id }) => ({ business_hours: id === '1' ? [hoursRecord({ workspace_id: 1 })] : [hoursRecord({ workspace_id: 1 }), hoursRecord({ id: Number(id), name: `H${id}`, workspace_id: Number(id) })] })
      }
    });
    const { hours, unread } = await App.freshservice.readHours(client);
    expect(hours.map((entry) => [entry.name, entry.workspace])).toEqual([['Default', ''], ['H2', 'IT'], ['H3', 'HR']]);
    expect(unread).toEqual([]);
    expect(client.calls.map((call) => call[1].workspace_id)).toEqual([undefined, '2', '3', '1']);
  });

  it('names the workspaces that refused, and fails when all did', async () => {
    const routes = {
      fsWorkspaces: { workspaces: [{ id: 2, name: 'IT' }, { id: 3, name: 'HR' }] },
      fsWorkspaceHours: ({ workspace_id: id }) => (id === '3' ? { reject: { status: 403 } } : { business_hours: [hoursRecord()] })
    };
    expect((await App.freshservice.readHours(createClient({ routes }))).unread).toEqual(['HR']);
    routes.fsWorkspaceHours = { reject: { status: 403 } };
    await expect(App.freshservice.readHours(createClient({ routes }))).rejects.toMatchObject({ status: 403, source: 'freshservice' });
  });

  it('reads an account without workspaces and says which workspaces were left out', async () => {
    expect((await App.freshservice.readHours(createClient({ routes: { fsBusinessHours: { business_hours: [hoursRecord()] } } }))).hours).toHaveLength(1);
    const many = Array.from({ length: 17 }, (_, index) => ({ id: index + 2, name: `W${index + 1}` }));
    const answer = await App.freshservice.readHours(createClient({ routes: { fsWorkspaces: { workspaces: many }, fsWorkspaceHours: { business_hours: [hoursRecord()] } } }));
    expect(answer.unread).toEqual(['W16', 'W17']);
  });

  it('refuses an answer it cannot understand instead of calling it empty', async () => {
    await expect(App.freshservice.readHours(createClient({ routes: { fsBusinessHours: { something: 1 } } }))).rejects.toMatchObject({ source: 'freshservice' });
    await expect(App.freshservice.readHours(createClient({ routes: { fsWorkspaces: { reject: { status: 500 } } } }))).rejects.toMatchObject({ status: 500 });
    expect(App.updates.parse({ response: '<html>' })).toEqual({});
  });
});
