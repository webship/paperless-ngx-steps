'use strict';

// Signing in and out of the document archive, what its menu offers a user, and the pages it refuses a user.

const { Given, When, Then } = require('@cucumber/cucumber');
const h = require('./paperless-support');

/** The labels of the archive's side menu, as a person reads them. */
async function menu(page) {
  const links = await page.locator('pngx-app-frame nav a, app-app-frame nav a').evaluateAll((a) => a.map((x) => (x.innerText || x.title || '').replace(/\s+/g, ' ').trim()).filter(Boolean));
  return [...new Set(links)];
}

/**
 * Sign in as the archive's admin (worldParameters.documentArchive.username, "admin" by default), the password read from
 * its file (PAPERLESS_PASSWORD_FILE, or worldParameters.documentArchive.passwordFile), set on its field from inside the
 * page. The step waits until the archive's app has loaded.
 *
 * Example #1: Given I am signed in to the document archive as its admin
 * Example #2: And I am signed in to the document archive as its admin
 * Example #3: Given we are signed in to the document archive as its admin
 * Example #4: And we are signed in to the document archive as its admin
 * Example #5: * I am signed in to the document archive as its admin
 *
 */
Given(/^(?:I am|we are) signed in to the document archive as its admin$/, async function () {
  await h.signIn(this, h.settings(this).username, h.password(this, 'admin'));
});

/**
 * Sign in as another user of the archive, the password read from the users' file (PAPERLESS_USER_PASSWORD_FILE, or
 * worldParameters.documentArchive.userPasswordFile; the admin's file by default). The step waits until the archive's
 * app has loaded.
 *
 * Example #1: Given I am signed in to the document archive as "reader"
 * Example #2: And I am signed in to the document archive as "clerk"
 * Example #3: Given we are signed in to the document archive as "auditor"
 * Example #4: And we are signed in to the document archive as "treasurer"
 * Example #5: * I am signed in to the document archive as "secretary"
 *
 */
Given(/^(?:I am|we are) signed in to the document archive as "([^"]+)"$/, async function (name) {
  await h.signIn(this, name, h.password(this, 'user'));
});

/**
 * Sign out of the archive: its sign-out address, waited for until its sign-in page answers.
 *
 * Example #1: When I sign out of the document archive
 * Example #2: And I sign out of the document archive
 * Example #3: When we sign out of the document archive
 * Example #4: Then I sign out of the document archive
 * Example #5: * we sign out of the document archive
 *
 */
When(/^(?:I|we) sign out of the document archive$/, async function () {
  await h.signOut(this);
});

/**
 * The archive's sign-in page is what a person sees: its username and password fields, and no app behind them.
 *
 * Example #1: Then I should be signed out of the document archive
 * Example #2: And I should be signed out of the document archive
 * Example #3: Then we should be signed out of the document archive
 * Example #4: And we should be signed out of the document archive
 * Example #5: * I should be signed out of the document archive
 *
 */
Then(/^(?:I|we) should be signed out of the document archive$/, async function () {
  const page = this.page;
  await page.goto(`${h.base(this)}/dashboard`, { waitUntil: 'domcontentloaded' });
  const out = await h.until(async () => new URL(page.url()).pathname.startsWith('/accounts/login') && (await page.locator('#inputUsername').isVisible()));
  if (!out) throw h.failure(page, 'The document archive still has a signed-in session: its dashboard opened instead of its sign-in page.', { hint: 'Sign out first: "When I sign out of the document archive".' });
});

/**
 * The archive's side menu does not offer this item to the signed-in user (it lists only what the user may open). Checked
 * once the menu has loaded.
 *
 * Example #1: Then the document archive's menu should not offer "Documents"
 * Example #2: And the document archive's menu should not offer "Settings"
 * Example #3: Then the document archive's menu should not offer "Tags"
 * Example #4: And the document archive's menu should not offer "Correspondents"
 * Example #5: * the document archive's menu should not offer "Users & Groups"
 *
 * Fails with: The document archive's menu offers "Documents"
 * Hint: The signed-in user may open it: check the user's permissions, or the user the scenario signed in as.
 */
Then(/^the document archive's menu should (not )?offer "([^"]+)"$/, async function (not, item) {
  const page = this.page;
  await h.appReady(page);
  // The menu is built once the user's permissions have loaded: the Dashboard link comes first.
  await page.locator('pngx-app-frame nav a, app-app-frame nav a').filter({ hasText: /Dashboard/ }).first().waitFor({ state: 'visible', timeout: h.WAIT.element });
  const has = async () => (await menu(page)).some((x) => x.toLowerCase() === item.toLowerCase());
  if (not) {
    if (await has()) throw h.failure(page, `The document archive's menu offers "${item}"`, { hint: 'The signed-in user may open it: check the user\'s permissions, or the user the scenario signed in as.' });
  } else if (!(await h.until(has))) {
    throw h.failure(page, `The document archive's menu does not offer "${item}" (it offers ${(await menu(page)).map((x) => `"${x}"`).join(', ')}).`, { hint: 'Check the item\'s label, and that the signed-in user may open it.' });
  }
});

/**
 * Opening one of the archive's pages by its address is refused: the archive sends the user back to its dashboard and
 * says "You don't have permissions to do that". The page is the address after the archive's own (documents, settings,
 * tags, correspondents, documenttypes, storagepaths, logs, tasks, ...).
 *
 * Example #1: Then the document archive should not let me open its "documents" page
 * Example #2: And the document archive should not let me open its "settings" page
 * Example #3: Then the document archive should not let us open its "tags" page
 * Example #4: And the document archive should not let me open its "correspondents" page
 * Example #5: * the document archive should not let me open its "tasks" page
 *
 * Fails with: The document archive let me open its "documents" page
 * Hint: The signed-in user may open it: check the user's permissions, or the user the scenario signed in as.
 */
Then(/^the document archive should not let (?:me|us) open its "([a-z\/_-]+)" page$/, async function (where) {
  const page = this.page;
  await page.goto(`${h.base(this)}/${where.replace(/^\/+/, '')}`, { waitUntil: 'domcontentloaded' });
  await h.appReady(page);
  const said = page.getByText(/You don't have permissions to do that/i).first();
  const refused = await h.until(async () => (await said.isVisible()) && !new URL(page.url()).pathname.startsWith(`/${where}`), h.WAIT.element);
  if (!refused) {
    throw h.failure(page, `The document archive let me open its "${where}" page`, { hint: 'The signed-in user may open it: check the user\'s permissions, or the user the scenario signed in as.' });
  }
});

/**
 * The archive's session cookie and CSRF cookie are safe for the page's scheme: both SameSite=Lax or Strict, both Secure
 * exactly when the archive is served over https (a Secure cookie never comes back over plain http), and the session
 * cookie HttpOnly. The CSRF cookie is not HttpOnly on purpose: the archive's own page reads it to send its token back.
 * Checked after a sign-in (the session cookie comes with a session).
 *
 * Example #1: Then the document archive's cookies should be safe for its scheme
 * Example #2: And the document archive's cookies should be safe for its scheme
 * Example #3: Then the document archive's cookies should be safe for its scheme
 * Example #4: And the document archive's cookies should be safe for its scheme
 * Example #5: * the document archive's cookies should be safe for its scheme
 *
 * Fails with: The document archive has set no session cookie.
 * Hint: Sign in first: the session cookie comes with a session.
 */
Then(/^the document archive's cookies should be safe for its scheme$/, async function () {
  const page = this.page;
  const https = new URL(h.base(this)).protocol === 'https:';
  const cookies = await page.context().cookies(h.base(this));
  const session = cookies.find((c) => /sessionid$/.test(c.name));
  const csrf = cookies.find((c) => /csrftoken$/.test(c.name));
  if (!session) throw h.failure(page, 'The document archive has set no session cookie.', { hint: 'Sign in first: the session cookie comes with a session.' });
  const wrong = [];
  for (const c of [session, csrf].filter(Boolean)) {
    if (c.sameSite !== 'Lax' && c.sameSite !== 'Strict') wrong.push(`${c.name} is SameSite=${c.sameSite}`);
    if (https && !c.secure) wrong.push(`${c.name} is not Secure on https`);
    if (!https && c.secure) wrong.push(`${c.name} is Secure on plain http (it never comes back)`);
  }
  if (!session.httpOnly) wrong.push(`${session.name} is not HttpOnly`);
  if (wrong.length) {
    throw h.failure(page, `The document archive's cookies are not safe for ${https ? 'https' : 'http'}: ${wrong.join('; ')}.`, {
      hint: 'Behind a TLS proxy the archive flags its cookies Secure only when told to: Django\'s SESSION_COOKIE_SECURE and CSRF_COOKIE_SECURE (the Webship Workspace\'s plugin sets them for an https address).',
    });
  }
});
