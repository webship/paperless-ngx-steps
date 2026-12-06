'use strict';

// Shared helpers for the step files of this pack.
//
// Not a step file: it registers no step definitions (only hooks: one that skips a scenario tagged for a later line on
// an archive of an earlier one, one that keeps secrets out of webship-js's list of the browser's errors, and one that
// removes what a scenario made). It holds what the steps share, and what a project can require for steps of its own:
// the settings (worldParameters.documentArchive), signing in and out, the admin's own request context (the archive's
// REST API, to find documents by their exact title and to remove what a scenario made), and the masking of every secret.
//
// A secret is never shown: not a password (read from a file only its owner can read), not the session cookie's value,
// not the CSRF cookie or a form's CSRF token. What a scenario makes (an uploaded document, a note, a tag added to
// documents) is removed or undone at its end, and only that.

const fs = require('fs');
const path = require('path');
const { Before, After, AfterStep } = require('@cucumber/cucumber');
// Playwright as webship-js has it (the pack adds no copy of its own).
const { request: playwrightRequest } = require(require.resolve('playwright', { paths: [require.resolve('webship-js/package.json')] }));
const webship = require('webship-js/tests/step-definitions/webship');

// The scenario that runs now: a failure's whole text (with the page's address webship-js adds, "Page: …") is masked.
let current = null;

/** webship-js's failure, its whole message masked. */
function failure(page, message, options) {
  const e = webship.failure(page, message, options);
  if (current && e && e.message) e.message = hide(current, e.message);
  return e;
}

/** webship-js's friendly error, its whole message masked. */
function friendly(options) {
  const e = webship.friendly(options);
  if (current && e && e.message) e.message = hide(current, e.message);
  return e;
}

// The budgets of the waits (milliseconds): each is a ceiling, not a pause.
const WAIT = { element: 15000, request: 20000, form: 20000, consume: 90000 };

/**
 * The settings of the pack, `worldParameters.documentArchive` in cucumber.js: `username` (the admin's, "admin" by
 * default), `passwordFile` (a file holding the admin's password; PAPERLESS_PASSWORD_FILE in the environment wins) and
 * `userPasswordFile` (a file holding the password of the other users a feature signs in as; the admin's by default,
 * PAPERLESS_USER_PASSWORD_FILE wins).
 */
function settings(world) {
  const own = (world.parameters && world.parameters.documentArchive) || {};
  const passwordFile = process.env.PAPERLESS_PASSWORD_FILE || own.passwordFile || '';
  return {
    username: own.username || 'admin',
    passwordFile,
    userPasswordFile: process.env.PAPERLESS_USER_PASSWORD_FILE || own.userPasswordFile || passwordFile,
  };
}

/** The archive's address, the launch URL of cucumber.js, without a trailing slash. */
function base(world) {
  const url = (world.parameters && world.parameters.launchUrl) || world.launchUrl || '';
  if (!url) throw friendly({ message: 'No launch URL is set, so the document archive has no address.', hint: 'Set worldParameters.launchUrl in cucumber.js, or LAUNCH_URL in the environment.' });
  return String(url).replace(/\/+$/, '');
}

/** A password read from its file (never from a feature or a command line); `which` is 'admin' or 'user'. */
function password(world, which = 'admin') {
  const s = settings(world);
  const file = which === 'admin' ? s.passwordFile : s.userPasswordFile;
  const names = which === 'admin' ? 'PAPERLESS_PASSWORD_FILE (or worldParameters.documentArchive.passwordFile)' : 'PAPERLESS_USER_PASSWORD_FILE (or worldParameters.documentArchive.userPasswordFile; the admin\'s file by default)';
  if (!file) throw friendly({ message: `No password file is set for the document archive's ${which === 'admin' ? 'admin' : 'users'}.`, hint: `Set ${names}: a file only you can read, holding the password.` });
  let text;
  try { text = fs.readFileSync(file, 'utf8').trim(); } catch (e) {
    throw friendly({ message: `The document archive's ${which} password could not be read from its file: ${e.code || e.message}.`, hint: `Check ${names}.` });
  }
  if (!text) throw friendly({ message: `The document archive's ${which} password file is empty.`, hint: 'Write the password into it.' });
  if (!world.paSecrets.includes(text)) world.paSecrets.push(text);
  return text;
}

/** Every secret taken out of a text: passwords, cookie values, CSRF tokens. */
function hide(world, text) {
  let out = String(text === undefined || text === null ? '' : text);
  const secrets = [...(world.paSecrets || []), ...(world.paCookieValues || [])].filter((s) => s && s.length >= 6);
  for (const s of secrets) out = out.split(s).join('…');
  return out
    .replace(/(csrfmiddlewaretoken["']?\s*(?:value=)?["']?\s*[=:]?\s*["']?)[A-Za-z0-9]{16,}/gi, '$1…')
    .replace(/\b(sessionid|csrftoken)=[^;\s"']+/gi, '$1=…')
    .replace(/(Authorization["']?\s*[:=]\s*["']?Basic\s+)[A-Za-z0-9+/=]+/gi, '$1…');
}

/** Escape a text for a regular expression. */
function escape(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** A list of names of a step: "A", "B" and "C" -> ['A', 'B', 'C']. */
function names(text) {
  return [...String(text).matchAll(/"([^"]*)"/g)].map((m) => m[1]);
}

/** Wait until fn() gives a truthy value (polled every 100 ms within the budget); returns the last value. */
async function until(fn, budget = WAIT.element) {
  const end = Date.now() + budget;
  let value;
  for (;;) {
    try { value = await fn(); } catch (e) { value = undefined; }
    if (value || Date.now() > end) return value;
    await new Promise((r) => setTimeout(r, 100));
  }
}

/** The page's text, its whitespace folded. */
async function text(locator) {
  return (await locator.innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
}

/** The archive's frame is up: its side menu is on the page (the app has loaded after a sign-in or a page load). */
async function appReady(page) {
  await page.locator('pngx-app-frame, app-app-frame').first().waitFor({ state: 'visible', timeout: WAIT.form });
  await page.locator('pngx-app-frame nav, app-app-frame nav').first().waitFor({ state: 'visible', timeout: WAIT.form });
}

/**
 * Sign in on the page as a user: the sign-in form (username and password), sent, and waited for until the page has
 * left the sign-in page and the app has loaded. A user signed in already is signed out first.
 */
async function signIn(world, username, secret) {
  const page = world.page;
  await page.goto(`${base(world)}/accounts/login/`, { waitUntil: 'domcontentloaded' });
  if (!(await page.locator('#inputUsername').count())) {
    await signOut(world);
    await page.goto(`${base(world)}/accounts/login/`, { waitUntil: 'domcontentloaded' });
  }
  await page.locator('#inputUsername').fill(username);
  // The password set on the field itself, not typed by an action: an action's arguments are what a trace (when a
  // project turns tracing on) keeps.
  await page.locator('#inputPassword').evaluate((input, value) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, secret);
  await Promise.all([
    page.waitForURL((u) => !u.pathname.startsWith('/accounts/login'), { timeout: WAIT.form }).catch(() => {}),
    page.locator('form button[type=submit]').first().click(),
  ]);
  await page.waitForLoadState('domcontentloaded');
  await noteCookies(world);
  if (new URL(page.url()).pathname.startsWith('/accounts/login')) {
    const said = (await page.locator('.alert, .errorlist, .text-danger').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim()).filter(Boolean);
    throw failure(page, `The document archive did not sign "${username}" in: ${said.join(' ') || 'the sign-in page came back'}.`, {
      hint: 'Check the user\'s name and the password in its file (PAPERLESS_PASSWORD_FILE for the admin, PAPERLESS_USER_PASSWORD_FILE for the others), and that the user is active.',
    });
  }
  await appReady(page).catch(() => {
    throw failure(page, `The document archive signed "${username}" in, but its app did not load.`, { hint: 'Check that the archive\'s web server answers and serves its app.' });
  });
}

/** Sign out on the page (the archive's sign-out address), waited for until its sign-in page answers. */
async function signOut(world) {
  const page = world.page;
  await page.goto(`${base(world)}/accounts/logout/`, { waitUntil: 'domcontentloaded' });
  // A sign-out that asks first (a form with a button) is confirmed.
  const confirm = page.locator('form[action*="logout"] button[type=submit]');
  if (await confirm.count()) await Promise.all([page.waitForLoadState('domcontentloaded'), confirm.first().click()]);
  await page.locator('#inputUsername').waitFor({ state: 'attached', timeout: WAIT.form }).catch(() => {});
}

/**
 * The admin's own request context: the archive's REST API with the admin's name and password (basic authentication,
 * the API's own), never the page's session. Made once a scenario, closed at its end.
 */
async function api(world) {
  if (world.paApi) return world.paApi;
  const ctx = await playwrightRequest.newContext({
    baseURL: base(world),
    ignoreHTTPSErrors: true,
    httpCredentials: { username: settings(world).username, password: password(world, 'admin'), send: 'always' },
    extraHTTPHeaders: { Accept: 'application/json' },
  });
  let res;
  try {
    res = await ctx.get('/api/', { timeout: WAIT.request, failOnStatusCode: false });
  } catch (e) {
    await ctx.dispose();
    throw failure(world.page, `The document archive did not answer at ${base(world)}: ${hide(world, e.message).split('\n')[0]}`, { hint: 'Check that it is up at the launch URL.' });
  }
  if (res.status() === 401 || res.status() === 403) {
    await ctx.dispose();
    throw failure(world.page, `The document archive's API did not take its admin "${settings(world).username}" (it answered ${res.status()}).`, { hint: 'Check worldParameters.documentArchive.username and the admin\'s password file.' });
  }
  world.paApi = ctx;
  if (!world.paVersion) world.paVersion = res.headers()['x-version'] || '';
  return ctx;
}

/** A JSON answer of the API (GET), or a failure naming what was asked. */
async function apiGet(world, url) {
  const ctx = await api(world);
  const res = await ctx.get(url, { timeout: WAIT.request, failOnStatusCode: false });
  if (res.status() !== 200) throw failure(world.page, `The document archive's API answered ${res.status()} to ${url.split('?')[0]}.`, { hint: 'Check that its admin can sign in and sees this.' });
  return res.json();
}

/** A request of the API with a JSON body (POST, PATCH, DELETE): its status. */
async function apiSend(world, method, url, data) {
  const ctx = await api(world);
  const res = await ctx.fetch(url, { method, data, timeout: WAIT.request, failOnStatusCode: false, headers: { 'Content-Type': 'application/json' } });
  return res.status();
}

/**
 * The documents whose title is exactly this one (letter case aside): [{ id, title, ... }]. The archive's own filter
 * matches without regard to case; the exact title is checked here as well.
 */
async function documentsTitled(world, title, fields = 'id,title,original_filename,tags,notes') {
  const data = await apiGet(world, `/api/documents/?title__iexact=${encodeURIComponent(title)}&page_size=100&fields=${fields}`);
  return (data.results || []).filter((d) => String(d.title).toLowerCase() === String(title).toLowerCase());
}

/** The one document of this exact title: refused when there is none, or more than one. */
async function oneDocument(world, title) {
  const found = await documentsTitled(world, title);
  if (!found.length) throw failure(world.page, `The document archive has no document titled "${title}".`, { hint: 'Name a document by its exact title, as its card shows it.' });
  if (found.length > 1) throw failure(world.page, `The document archive has ${found.length} documents titled "${title}": a step acts on one document only, never on a guess.`, { hint: 'Give the documents different titles, or name another one.' });
  return found[0];
}

/** A tag, correspondent or document type by its exact name: { id, name }. */
async function named(world, kind, name) {
  const paths = { tag: 'tags', correspondent: 'correspondents', 'document type': 'document_types' };
  const data = await apiGet(world, `/api/${paths[kind]}/?name__iexact=${encodeURIComponent(name)}&fields=id,name`);
  const found = (data.results || []).filter((x) => String(x.name).toLowerCase() === String(name).toLowerCase());
  if (found.length !== 1) throw failure(world.page, `The document archive has ${found.length ? found.length : 'no'} ${kind}${found.length > 1 ? 's' : ''} named "${name}".`, { hint: `Name a ${kind} the archive has, by its exact name.` });
  return found[0];
}

/** The archive's version ("3.5.1"), from its API's answer. */
async function version(world) {
  if (!world.paVersion) await api(world);
  return world.paVersion;
}

/** a.b.c compared with x.y: is the version at least x.y? */
function atLeast(v, wanted) {
  const [a, b] = String(v).split('.').map((n) => parseInt(n, 10) || 0);
  const [x, y] = String(wanted).split('.').map((n) => parseInt(n, 10) || 0);
  return a > x || (a === x && b >= y);
}

/** The values of the archive's cookies now (to keep them out of any text the scenario prints). */
async function noteCookies(world) {
  if (!world.page) return;
  try {
    for (const c of await world.page.context().cookies(base(world))) if (c.value && c.value.length >= 6 && !world.paCookieValues.includes(c.value)) world.paCookieValues.push(c.value);
  } catch (e) { /* the page is gone */ }
}

/** Every secret out of webship-js's list of the browser's errors, in place. */
function redactErrors(world) {
  for (const e of world._jsErrors || []) {
    if (e.message) e.message = hide(world, e.message);
    if (e.url) e.url = hide(world, e.url);
  }
}

/** A file a step names, relative to the project (the folder cucumber-js runs in) unless absolute. */
function projectFile(file) {
  return path.isAbsolute(file) ? file : path.resolve(process.cwd(), file);
}

/**
 * Remove documents for good: moved to the trash, then deleted from it, by their ids (the ids of documents found by
 * their exact title, one each). Nothing else in the trash is touched.
 */
async function deleteForGood(world, ids) {
  if (!ids.length) return;
  await apiSend(world, 'POST', '/api/documents/bulk_edit/', { documents: ids, method: 'delete', parameters: {} });
  await until(async () => {
    const trash = await apiGet(world, '/api/trash/?page_size=1000');
    return ids.every((id) => (trash.results || []).some((d) => d.id === id));
  }, WAIT.request);
  await apiSend(world, 'POST', '/api/trash/', { documents: ids, action: 'empty' });
}

// Lines this pack knows apart: a scenario tagged @v35 needs 3.5 or later.
const LINE_TAGS = { '@v35': '3.5' };

Before(function () {
  current = this;
  this.paSecrets = [];
  this.paCookieValues = [];
  this.paApi = null;
  this.paVersion = '';
  this.paUploads = [];      // [{ title, filename }] uploaded by the scenario
  this.paNotes = [];        // [{ document, text }] added by the scenario
  this.paTagsBefore = {};   // { '<document>:<tag>': had it } before the scenario's first change of that tag on it
});

// A scenario tagged for a later line is skipped, by name, on an archive of an earlier one: it shows as skipped in the
// run and the report, never as passed.
Before({ tags: Object.keys(LINE_TAGS).join(' or ') }, async function (scenario) {
  const tags = (scenario.pickle.tags || []).map((t) => t.name);
  if (!settings(this).passwordFile) return undefined;
  let v = '';
  try { v = await version(this); } catch (e) { return undefined; }
  for (const tag of tags) {
    if (LINE_TAGS[tag] && v && !atLeast(v, LINE_TAGS[tag])) {
      const say = `Skipped: "${scenario.pickle.name}" is tagged ${tag} (the archive ${LINE_TAGS[tag]} or later), and this archive is ${v}.`;
      console.log(say);
      if (this.attach) this.attach(say, 'text/plain');
      return 'skipped';
    }
  }
  return undefined;
});

AfterStep(async function () {
  await noteCookies(this);
  redactErrors(this);
});

// What a scenario made, removed or undone through the admin's API, and only that: the documents it uploaded (found by
// their exact title and file name, one each, deleted for good), the notes it added (by their text, on their document),
// the tags it added to documents or took from them. Then the browser's errors once more without secrets.
After(async function () {
  await noteCookies(this);
  const made = this.paUploads.length || this.paNotes.length || Object.keys(this.paTagsBefore).length;
  if (made && settings(this).passwordFile) {
    try {
      // Each document's tags as they were before the scenario's first change to them, put back (a change runs in the
      // archive's task worker: each is waited for until the archive has it).
      const byState = {};
      for (const [key, had] of Object.entries(this.paTagsBefore)) {
        const [id, tag] = key.split(':').map(Number);
        (byState[`${tag}:${had}`] = byState[`${tag}:${had}`] || []).push(id);
      }
      for (const [k, ids] of Object.entries(byState)) {
        const [tag, had] = [Number(k.split(':')[0]), k.split(':')[1] === 'true'];
        await apiSend(this, 'POST', '/api/documents/bulk_edit/', { documents: ids, method: 'modify_tags', parameters: { add_tags: had ? [tag] : [], remove_tags: had ? [] : [tag] } });
        await until(async () => {
          const data = await apiGet(this, `/api/documents/?id__in=${ids.join(',')}&fields=id,tags`);
          return (data.results || []).every((d) => d.tags.includes(tag) === had);
        }, WAIT.request);
      }
      for (const { document, text: note } of this.paNotes) {
        const notes = await apiGet(this, `/api/documents/${document}/notes/`);
        for (const n of (Array.isArray(notes) ? notes : notes.results || []).filter((x) => x.note === note)) await apiSend(this, 'DELETE', `/api/documents/${document}/notes/?id=${n.id}`);
      }
      const ids = [];
      for (const { title, filename } of this.paUploads) {
        const found = (await documentsTitled(this, title)).filter((d) => !d.original_filename || d.original_filename === filename);
        if (found.length === 1) ids.push(found[0].id);
        else if (found.length > 1) console.log(`Not removed: ${found.length} documents are titled "${title}" from "${filename}", and the pack removes one document it can name, never a guess.`);
      }
      await deleteForGood(this, ids);
    } catch (e) { /* the archive is gone: nothing to remove */ }
  }
  if (this.paApi) await this.paApi.dispose().catch(() => {});
  this.paApi = null;
  redactErrors(this);
});

module.exports = {
  WAIT, settings, base, password, hide, escape, names, until, text, appReady, signIn, signOut, api, apiGet, apiSend,
  documentsTitled, oneDocument, named, version, atLeast, noteCookies, redactErrors, projectFile, deleteForGood, failure,
  friendly, LINE_TAGS,
};
