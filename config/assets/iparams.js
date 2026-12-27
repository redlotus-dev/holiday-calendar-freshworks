/* global app, utils */
/**
 * Install page behaviour. Each product has its own API key field: the fields
 * of the other products are hidden, and a typed key is checked against the
 * account.
 *
 * Callbacks named in iparams.json "events" must be top-level function
 * declarations here; fdk validate parses this file as ES2020.
 */
const HOST_PATTERN = /^(?:https:\/\/)?([a-z0-9][a-z0-9-]*\.(freshservice|freshdesk)\.com)\/?$/i;
const PRODUCTS = {
  freshservice: {
    field: 'freshservice_api_key',
    template: 'installCheckKey',
    update: 'installCheckUpdate',
    hint: 'With a key, the app compares the calendar with the holidays in your business hours and can update them. It must be the key of an admin: Profile settings > Your API key (if the page shows none, API keys have to be allowed for that person first). Stored encrypted and never sent to the browser. Leave it empty to use the calendar without this. Fill in "Who can change the calendar" too, so that only those people are offered the update.'
  },
  freshdesk: {
    field: 'freshdesk_api_key',
    template: 'installCheckFreshdesk',
    hint: 'With a key, the app compares the calendar with the holidays in your business hours and can update them. It must be the key of an admin: Profile settings > View API key. Stored encrypted and never sent to the browser. Leave it empty to use the calendar without this. Fill in "Who can change the calendar" too, so that only those people are offered the update.'
  }
};

const state = { client: null, checks: {}, subdomains: {} };

/** @returns {Promise<object>} the platform client, initialized once */
function getClient() {
  if (!state.client) state.client = app.initialized();
  return state.client;
}

function setHint(name, text) {
  utils.set(PRODUCTS[name].field, { hint: text });
}

/**
 * @param {object} payload what client.data.get('currentHost') answered
 * @returns {object} { subdomains: { freshdesk: 'acme' }, named: whether the platform named any product }
 */
function readHost(payload) {
  const urls = ((payload || {}).currentHost || payload || {}).endpoint_urls || {};
  const subdomains = {};
  Object.keys(PRODUCTS).filter((name) => urls[name]).forEach((name) => {
    const match = HOST_PATTERN.exec(String(urls[name]));
    subdomains[name] = match && match[2].toLowerCase() === name ? match[1].toLowerCase().split('.')[0] : '';
  });
  return { subdomains, named: Object.keys(urls).length > 0 };
}

/** @returns {string} the message that blocks the save, '' when the answer says nothing about the key */
function refusal(name, status) {
  if (status !== 401 && status !== 403) return '';
  return `${state.subdomains[name]}.${name}.com refused this API key. Copy it again from the profile settings of an admin, or leave the field empty.`;
}

/**
 * Freshservice documents no call that changes holidays, so the app saves where
 * the admin page does. That page has no JSON version to read: 406 means the key
 * got in, a refused key gets 401 or 403. Nothing is changed by asking.
 *
 * @returns {Promise<string>} what to add to "Key accepted", '' for a product that needs no check
 */
async function updateNote(client, name, context) {
  if (!PRODUCTS[name].update) return '';
  let status = 200;
  try {
    await client.request.invokeTemplate(PRODUCTS[name].update, { context });
  } catch (error) {
    status = Number(error && error.status) || 0;
  }
  if ([200, 406].includes(status)) return ' It also reaches the page where they are changed.';
  return ` It does not reach the page where they are changed (${status || 'no answer'}), so updating will not work. Use the key of an admin.`;
}

/**
 * @param {string} name 'freshservice' | 'freshdesk'
 * @returns {Promise<string>} the message for the field, '' when the key is fine, empty or could not be checked
 */
async function checkCredential(name) {
  const { field, template, hint } = PRODUCTS[name];
  const typed = String(utils.get(field) || '').trim();
  const mine = (state.checks[name] || 0) + 1;
  state.checks[name] = mine;
  setHint(name, hint);
  if (!typed || !state.subdomains[name]) return '';
  try {
    const client = await getClient();
    const context = { subdomain: state.subdomains[name], [field]: typed };
    await client.request.invokeTemplate(template, { context });
    const note = await updateNote(client, name, context);
    if (mine === state.checks[name]) setHint(name, `Key accepted. The app can read the business hours.${note}`);
    return '';
  } catch (error) {
    if (mine !== state.checks[name]) return '';
    const status = Number(error && error.status) || 0;
    const message = refusal(name, status);
    if (!message) setHint(name, `The key could not be checked right now (the account answered ${status || 'with an error'}), so it will be saved as typed. ${hint}`);
    return message;
  }
}

/** Change callback of the Freshservice key field. */
function freshserviceKeyChange() {
  return checkCredential('freshservice');
}

/** Change callback of the Freshdesk key field. */
function freshdeskKeyChange() {
  return checkCredential('freshdesk');
}

async function prepareField(name) {
  const message = await checkCredential(name);
  if (message) setHint(name, message);
}

/** Shows the field of the product the page opens in and reports on a saved key. */
async function onFormLoad() {
  const names = Object.keys(PRODUCTS);
  try {
    const client = await getClient();
    const host = readHost(await client.data.get('currentHost'));
    state.subdomains = host.subdomains;
    if (host.named) names.filter((name) => !(name in host.subdomains)).forEach((name) => utils.set(PRODUCTS[name].field, { visible: false }));
  } catch (error) {
    const reason = (error && error.message) || 'no answer';
    names.forEach((name) => setHint(name, `${PRODUCTS[name].hint} (The account could not be read, so the key will not be checked here: ${reason}.)`));
    return;
  }
  await Promise.all(Object.keys(state.subdomains).map(prepareField));
}

if (typeof module !== 'undefined') module.exports = { PRODUCTS, state, readHost, refusal, checkCredential, freshserviceKeyChange, freshdeskKeyChange, onFormLoad };
