'use strict';

// One document: opened from the list, its tabs, its title edited (typed, key by key, as the form listens to keys) with
// the archive's save state and its unsaved-changes warning, its notes, its content; a document uploaded and waited for
// until the archive has consumed it; a document deleted for good (by its exact title, one document only); dark mode.

const fs = require('fs');
const path = require('path');
const { When, Then } = require('@cucumber/cucumber');
const h = require('./paperless-support');

/** The open document's view, waited for. */
async function detail(world) {
  const page = world.page;
  const view = page.locator('pngx-document-detail').first();
  // Right after a page load the app has not drawn the document yet: it is waited for.
  const open = /^\/documents\/\d+/.test(new URL(page.url()).pathname) && await view.waitFor({ state: 'attached', timeout: h.WAIT.element }).then(() => true, () => false);
  if (!open) {
    throw h.failure(page, 'No document is open.', { hint: 'Open one first: "When I open the document "<title>"".' });
  }
  await view.getByRole('tab').first().waitFor({ state: 'visible', timeout: h.WAIT.element });
  return view;
}

/** A note's words as its card shows them: from 3.5 a note is Markdown, shown formatted (its marks gone). */
function shown(note) {
  return String(note).replace(/[*_`~]/g, '').replace(/\s+/g, ' ').trim();
}

/** The open document's own "Save" button (the visible one). */
function saveButton(view) {
  return view.getByRole('button', { name: 'Save', exact: true }).filter({ visible: true }).first();
}

/**
 * Open the document of this exact title: the document list searched for its title, and its card's "Open" link
 * followed. A title two documents share is refused. The step waits until the document's details show.
 *
 * Example #1: When I open the document "invoice-seeds-2026-03"
 * Example #2: And I open the document "letter-water-rates"
 * Example #3: When we open the document "minutes-spring-meeting"
 * Example #4: Given I open the document "receipt-compost"
 * Example #5: * I open the document "notice-shed-repairs"
 *
 */
When(/^(?:I|we) open the document "([^"]+)"$/, async function (title) {
  const page = this.page;
  const doc = await h.oneDocument(this, title);
  const open = page.locator(`pngx-document-list a[href="/documents/${doc.id}"], pngx-document-list a[href="/documents/${doc.id}/details"]`).first();
  // The list searched for the title; a document added a moment ago may not be in the archive's search index yet, so
  // then the list of the latest added, where it comes first.
  let shown = false;
  for (const query of [`title_search=${encodeURIComponent(title)}`, 'sort=added&reverse=1']) {
    await page.goto(`${h.base(this)}/documents?${query}`, { waitUntil: 'domcontentloaded' });
    await h.appReady(page);
    shown = await open.waitFor({ state: 'visible', timeout: query.startsWith('title') ? 6000 : h.WAIT.element }).then(() => true, () => false);
    if (shown) break;
  }
  if (!shown) throw h.failure(page, `The document list does not show "${title}" to open.`, { hint: 'Check that the signed-in user may view the document.' });
  await open.click();
  await page.waitForURL((u) => new RegExp(`^/documents/${doc.id}(/|$)`).test(u.pathname), { timeout: h.WAIT.element });
  const view = await detail(this);
  await view.getByLabel('Title', { exact: true }).waitFor({ state: 'visible', timeout: h.WAIT.element });
  // The form is ready once the title's field holds the document's title.
  await h.until(async () => (await view.getByLabel('Title', { exact: true }).inputValue()) === doc.title);
});

/**
 * Open one of the open document's tabs (Details, Content, Metadata, Notes, History, Permissions); the step waits until
 * the tab is selected.
 *
 * Example #1: When I open the "Notes" tab of the document
 * Example #2: And I open the "Content" tab of the document
 * Example #3: When we open the "Metadata" tab of the document
 * Example #4: And I open the "Details" tab of the document
 * Example #5: * I open the "Permissions" tab of the document
 *
 */
When(/^(?:I|we) open the "([^"]+)" tab of the document$/, async function (name) {
  const view = await detail(this);
  const tab = view.getByRole('tab', { name: new RegExp(`^${h.escape(name)}(\\s+\\d+)?$`) }).first();
  if (!(await tab.count())) {
    throw h.failure(this.page, `The document has no "${name}" tab.`, { hint: `Its tabs are ${(await view.getByRole('tab').allInnerTexts()).map((t) => `"${t.trim()}"`).join(', ')}.` });
  }
  await tab.click();
  await h.until(async () => (await tab.getAttribute('aria-selected')) === 'true');
});

/**
 * The open document's tab of this name is the selected one.
 *
 * Example #1: Then the "Details" tab of the document should be selected
 * Example #2: And the "Notes" tab of the document should be selected
 * Example #3: Then the "Content" tab of the document should be selected
 * Example #4: And the "Metadata" tab of the document should be selected
 * Example #5: * the "History" tab of the document should be selected
 *
 * Fails with: The document's "Metadata" tab is not selected
 * Hint: The selected tab is the one the address names (/documents/<id>/<tab>): open the tab first.
 */
Then(/^the "([^"]+)" tab of the document should be selected$/, async function (name) {
  const view = await detail(this);
  const tab = view.getByRole('tab', { name: new RegExp(`^${h.escape(name)}(\\s+\\d+)?$`) }).first();
  const ok = await h.until(async () => (await tab.getAttribute('aria-selected')) === 'true');
  if (!ok) throw h.failure(this.page, `The document's "${name}" tab is not selected`, { hint: 'The selected tab is the one the address names (/documents/<id>/<tab>): open the tab first.' });
});

/**
 * Change the open document's title: its field cleared and the new title typed key by key (the form counts a change only
 * from keys). Not saved: the save steps or the warning steps follow.
 *
 * Example #1: When I change the document's title to "Seeds invoice for March"
 * Example #2: And I change the document's title to "Water rates 2026"
 * Example #3: When we change the document's title to "Spring meeting minutes"
 * Example #4: And I change the document's title to "Compost receipt"
 * Example #5: * I change the document's title to "Shed repairs notice"
 *
 */
When(/^(?:I|we) change the document's title to "([^"]+)"$/, async function (title) {
  const view = await detail(this);
  const field = view.getByLabel('Title', { exact: true });
  await field.click();
  await field.press('ControlOrMeta+a');
  await field.press('Backspace');
  await field.pressSequentially(title, { delay: 10 });
  await field.press('Tab');
  await h.until(async () => (await field.inputValue()) === title);
});

/**
 * The open document's changes are ready to save (its "Save" button can be pressed), or are not (nothing has changed
 * since it opened or was saved).
 *
 * Example #1: Then the document's changes should be ready to save
 * Example #2: And the document's changes should not be ready to save
 * Example #3: Then the document's changes should not be ready to save
 * Example #4: And the document's changes should be ready to save
 * Example #5: * the document's changes should be ready to save
 *
 * Fails with: The document's changes are not ready to save
 * Hint: The "Save" button can be pressed only after a change: change a field first (typed, key by key).
 */
Then(/^the document's changes should (not )?be ready to save$/, async function (not) {
  const view = await detail(this);
  const ok = await h.until(async () => (await saveButton(view).isEnabled()) === !not);
  if (!ok) {
    throw h.failure(this.page, not ? 'The document\'s changes are ready to save' : 'The document\'s changes are not ready to save', {
      hint: not ? 'A field was changed: discard the changes, or save them.' : 'The "Save" button can be pressed only after a change: change a field first (typed, key by key).',
    });
  }
});

/**
 * Close the open document (its "Close" button). With unsaved changes the archive asks first; the warning steps follow.
 *
 * Example #1: When I close the document
 * Example #2: And I close the document
 * Example #3: When we close the document
 * Example #4: Then I close the document
 * Example #5: * we close the document
 *
 */
When(/^(?:I|we) close the document$/, async function () {
  const view = await detail(this);
  await view.getByRole('button', { name: 'Close', exact: true }).first().click();
  await h.until(async () => (await this.page.getByRole('dialog').first().isVisible()) || !/^\/documents\/\d+/.test(new URL(this.page.url()).pathname), h.WAIT.element);
});

/**
 * The archive warns of unsaved changes: its dialog says so, and offers to stay.
 *
 * Example #1: Then the document archive should warn me of unsaved changes
 * Example #2: And the document archive should warn me of unsaved changes
 * Example #3: Then the document archive should warn us of unsaved changes
 * Example #4: And the document archive should warn us of unsaved changes
 * Example #5: * the document archive should warn me of unsaved changes
 *
 * Fails with: The document archive did not warn of unsaved changes
 * Hint: The archive warns only when a field was changed (typed, key by key) and not saved.
 */
Then(/^the document archive should warn (?:me|us) of unsaved changes$/, async function () {
  const dialog = this.page.getByRole('dialog').first();
  const ok = await h.until(async () => (await dialog.isVisible()) && /unsaved changes/i.test(await h.text(dialog)));
  if (!ok) throw h.failure(this.page, 'The document archive did not warn of unsaved changes', { hint: 'The archive warns only when a field was changed (typed, key by key) and not saved.' });
});

/**
 * Keep editing: the unsaved-changes dialog's "Cancel"; the step waits until the dialog has closed.
 *
 * Example #1: When I keep editing
 * Example #2: And I keep editing
 * Example #3: When we keep editing
 * Example #4: Then I keep editing
 * Example #5: * we keep editing
 *
 */
When(/^(?:I|we) keep editing$/, async function () {
  const dialog = this.page.getByRole('dialog').first();
  await dialog.getByRole('button', { name: /^Cancel/ }).click();
  await dialog.waitFor({ state: 'hidden', timeout: h.WAIT.element }).catch(() => {});
});

/**
 * Discard the open document's changes (its "Discard" button); the step waits until nothing is left to save.
 *
 * Example #1: When I discard the document's changes
 * Example #2: And I discard the document's changes
 * Example #3: When we discard the document's changes
 * Example #4: Then I discard the document's changes
 * Example #5: * we discard the document's changes
 *
 */
When(/^(?:I|we) discard the document's changes$/, async function () {
  const view = await detail(this);
  await view.getByRole('button', { name: 'Discard', exact: true }).filter({ visible: true }).first().click();
  await h.until(async () => !(await saveButton(view).isEnabled()));
});

/**
 * The open document's title field reads this title.
 *
 * Example #1: Then the document's title should be "invoice-seeds-2026-03"
 * Example #2: And the document's title should be "Seeds invoice for March"
 * Example #3: Then the document's title should be "letter-water-rates"
 * Example #4: And the document's title should be "Water rates 2026"
 * Example #5: * the document's title should be "minutes-spring-meeting"
 *
 * Fails with: The document's title is "invoice-seeds-2026-03", not "Nobody's title"
 * Hint: Check the step that changes the title, and whether the change was saved or discarded.
 */
Then(/^the document's title should be "([^"]+)"$/, async function (title) {
  const view = await detail(this);
  const field = view.getByLabel('Title', { exact: true });
  if (!(await h.until(async () => (await field.inputValue()) === title))) {
    throw h.failure(this.page, `The document's title is "${await field.inputValue()}", not "${title}"`, { hint: 'Check the step that changes the title, and whether the change was saved or discarded.' });
  }
});

/**
 * Add a note to the open document: its "Notes" tab, the note typed and added. The step waits until the note shows; the
 * scenario removes it at its end.
 *
 * Example #1: When I add the note "Paid by the treasurer." to the document
 * Example #2: And I add the note "Filed with the spring papers." to the document
 * Example #3: When we add the note "Ask about the discount." to the document
 * Example #4: And I add the note "Copy sent to the committee." to the document
 * Example #5: * I add the note "Checked against the receipt." to the document
 *
 */
When(/^(?:I|we) add the note "([^"]+)" to the document$/, async function (note) {
  const page = this.page;
  const view = await detail(this);
  await view.getByRole('tab', { name: /^Notes(\s+\d+)?$/ }).first().click();
  const notes = page.locator('pngx-document-notes').first();
  await notes.waitFor({ state: 'visible', timeout: h.WAIT.element });
  const box = notes.locator('textarea').first();
  await box.click();
  await box.pressSequentially(note, { delay: 5 });
  await notes.getByRole('button', { name: 'Add note', exact: true }).click();
  const id = Number(new URL(page.url()).pathname.split('/')[2]);
  this.paNotes.push({ document: id, text: note });
  const ok = await h.until(async () => (await notes.locator('.card').filter({ hasText: shown(note) }).count()) > 0
    || (await notes.locator('.card').filter({ hasText: note }).count()) > 0);
  if (!ok) throw h.failure(page, `The document did not show the note "${note}".`, { hint: 'Check that notes are on in the archive\'s settings, and that the signed-in user may add them.' });
});

/**
 * Delete the open document's note of this text (its card's "Delete note"); the step waits until the note has gone.
 *
 * Example #1: When I delete the note "Paid by the treasurer." of the document
 * Example #2: And I delete the note "Filed with the spring papers." of the document
 * Example #3: When we delete the note "Ask about the discount." of the document
 * Example #4: And I delete the note "Copy sent to the committee." of the document
 * Example #5: * I delete the note "Checked against the receipt." of the document
 *
 */
When(/^(?:I|we) delete the note "([^"]+)" of the document$/, async function (note) {
  const page = this.page;
  const view = await detail(this);
  await view.getByRole('tab', { name: /^Notes(\s+\d+)?$/ }).first().click();
  const notes = page.locator('pngx-document-notes').first();
  const withButton = notes.locator('.card').filter({ has: page.getByRole('button', { name: /delete note/i }) });
  const card = withButton.filter({ hasText: shown(note) }).or(withButton.filter({ hasText: note })).first();
  if (!(await h.until(async () => (await card.count()) > 0))) throw h.failure(page, `The document has no note "${note}" to delete.`, { hint: 'Check the note\'s text.' });
  await card.getByRole('button', { name: /delete note/i }).click();
  const dialog = page.getByRole('dialog').first();
  if (await h.until(() => dialog.isVisible(), 1000)) await dialog.getByRole('button', { name: /^(Delete|Confirm)/ }).last().click();
  const gone = await h.until(async () => (await notes.locator('.card').filter({ hasText: shown(note) }).count()) === 0);
  if (!gone) throw h.failure(page, `The note "${note}" is still on the document.`, { hint: 'Check that the signed-in user may delete notes.' });
});

/**
 * The open document has this many notes (the cards on its "Notes" tab).
 *
 * Example #1: Then the document should have 1 note
 * Example #2: And the document should have no notes
 * Example #3: Then the document should have 2 notes
 * Example #4: And the document should have one note
 * Example #5: * the document should have 3 notes
 *
 * Fails with: The document has 0 notes, not 7
 * Hint: Check the steps that add and delete the notes, and that notes are on in the archive's settings.
 */
Then(/^the document should have (\d+|no|one) notes?$/, async function (n) {
  const page = this.page;
  const view = await detail(this);
  await view.getByRole('tab', { name: /^Notes(\s+\d+)?$/ }).first().click();
  const notes = page.locator('pngx-document-notes').first();
  await notes.waitFor({ state: 'visible', timeout: h.WAIT.element });
  const wanted = n === 'no' ? 0 : n === 'one' ? 1 : Number(n);
  const count = () => notes.getByRole('button', { name: /delete note/i, includeHidden: true }).count();
  if (!(await h.until(async () => (await count()) === wanted))) {
    throw h.failure(page, `The document has ${await count()} notes, not ${wanted}`, { hint: 'Check the steps that add and delete the notes, and that notes are on in the archive\'s settings.' });
  }
});

/**
 * The open document's notes show these words in bold: a note written in Markdown (**words**), shown formatted. The
 * archive shows notes so from 3.5 on (a scenario using it is tagged @v35).
 *
 * Example #1: Then the document's notes should show "the treasurer" in bold
 * Example #2: And the document's notes should show "before May" in bold
 * Example #3: Then the document's notes should show "paid" in bold
 * Example #4: And the document's notes should show "the committee" in bold
 * Example #5: * the document's notes should show "checked" in bold
 *
 * Fails with: The document's notes do not show "nobody's words" in bold
 * Hint: A note shows words in bold when they are written **so**, on an archive of 3.5 or later.
 */
Then(/^the document's notes should show "([^"]+)" in bold$/, async function (words) {
  const page = this.page;
  const view = await detail(this);
  await view.getByRole('tab', { name: /^Notes(\s+\d+)?$/ }).first().click();
  const notes = page.locator('pngx-document-notes').first();
  await notes.waitFor({ state: 'visible', timeout: h.WAIT.element });
  const bold = notes.locator('strong, b').filter({ hasText: new RegExp(`^\\s*${h.escape(words)}\\s*$`) });
  if (!(await h.until(async () => (await bold.count()) > 0))) {
    throw h.failure(page, `The document's notes do not show "${words}" in bold`, { hint: 'A note shows words in bold when they are written **so**, on an archive of 3.5 or later.' });
  }
});

/**
 * The open document's content (its "Content" tab, the text the archive read from the file) holds this text.
 *
 * Example #1: Then the document's content should read "Total due: 18.00"
 * Example #2: And the document's content should read "Payable within 30 days."
 * Example #3: Then the document's content should read "Ten bags of compost"
 * Example #4: And the document's content should read "Next meeting: first Saturday of May."
 * Example #5: * the document's content should read "Riverside Water Board"
 *
 * Fails with: The document's content does not read "A line nobody wrote"
 * Hint: The content is the text the archive read from the file (or found by OCR): check the file.
 */
Then(/^the document's content should read "([^"]+)"$/, async function (words) {
  const page = this.page;
  const view = await detail(this);
  await view.getByRole('tab', { name: 'Content', exact: true }).first().click();
  const area = view.locator('textarea').filter({ visible: true }).first();
  await area.waitFor({ state: 'visible', timeout: h.WAIT.element });
  const fold = (t) => String(t).replace(/\s+/g, ' ');
  if (!(await h.until(async () => fold(await area.inputValue()).includes(fold(words))))) {
    throw h.failure(page, `The document's content does not read "${words}"`, { hint: 'The content is the text the archive read from the file (or found by OCR): check the file.' });
  }
});

/**
 * Upload a file to the archive (the dashboard's upload box), and wait until the archive has consumed it: its own notice
 * that the document was added. The file is named relative to the project. The scenario deletes the new document for
 * good at its end (by its exact title and file name).
 *
 * Example #1: When I upload the document "tests/files/receipt-netting.pdf" to the document archive
 * Example #2: And I upload the document "tests/files/receipt-netting.pdf" to the document archive
 * Example #3: When we upload the document "files/minutes-autumn.pdf" to the document archive
 * Example #4: And I upload the document "fixtures/invoice-2026-11.pdf" to the document archive
 * Example #5: * I upload the document "tests/files/receipt-netting.pdf" to the document archive
 *
 */
When(/^(?:I|we) upload the document "([^"]+)" to the document archive$/, async function (file) {
  const page = this.page;
  const full = h.projectFile(file);
  if (!fs.existsSync(full)) throw h.friendly({ message: `There is no file "${file}" to upload.`, hint: 'Name the file relative to the project (the folder cucumber-js runs in).' });
  const filename = path.basename(full);
  const title = filename.replace(/\.[^.]+$/, '');
  if ((await h.documentsTitled(this, title)).length) {
    throw h.failure(page, `The document archive has a document titled "${title}" already, so the upload would be refused as a copy.`, { hint: 'Delete it for good first, or upload another file.' });
  }
  if (!/^\/(dashboard)?\/?$/.test(new URL(page.url()).pathname)) await page.goto(`${h.base(this)}/dashboard`, { waitUntil: 'domcontentloaded' });
  await h.appReady(page);
  this.paUploads.push({ title, filename });
  await page.locator('pngx-upload-file-widget input[type=file]').first().setInputFiles(full);
  const toasts = page.locator('ngb-toast, pngx-toast');
  const said = await h.until(async () => {
    const all = (await toasts.allInnerTexts()).map((t) => t.replace(/\s+/g, ' '));
    return all.find((t) => t.includes(filename) && /was added|failed|error|duplicate|not consume/i.test(t));
  }, h.WAIT.consume);
  if (!said) throw h.failure(page, `The document archive did not say whether it consumed "${filename}".`, { hint: 'Check its task worker and consumer (the logs of the archive\'s container).' });
  if (!/was added/i.test(said)) throw h.failure(page, `The document archive did not add "${filename}": ${said.replace(/\s*\d+ seconds?\s*$/, '')}`, { hint: 'Read the archive\'s message: a copy of a document it has already, or a file it cannot read.' });
  await h.until(async () => (await h.documentsTitled(this, title)).length > 0, h.WAIT.request);
});

/**
 * The archive has a document of this exact title (as many as it has: the step only looks).
 *
 * Example #1: Then the document archive should have a document "receipt-netting"
 * Example #2: And the document archive should not have a document "receipt-netting"
 * Example #3: Then the document archive should have a document "invoice-seeds-2026-03"
 * Example #4: And the document archive should not have a document "a-letter-nobody-sent"
 * Example #5: * the document archive should have a document "letter-water-rates"
 *
 * Fails with: The document archive has no document "a-letter-nobody-sent"
 * Hint: Check the title (a new document takes its file's name), and the step that uploads it.
 */
Then(/^the document archive should (not )?have a document "([^"]+)"$/, async function (not, title) {
  const found = await h.documentsTitled(this, title, 'id,title');
  if (not && found.length) throw h.failure(this.page, `The document archive has a document "${title}"`, { hint: 'Delete it for good first.' });
  if (!not && !found.length) throw h.failure(this.page, `The document archive has no document "${title}"`, { hint: 'Check the title (a new document takes its file\'s name), and the step that uploads it.' });
});

/**
 * Delete the document of this exact title for good: opened, deleted (to the trash), then deleted from the trash, all on
 * the archive's own pages. Only the document named, and only when exactly one has its title: nothing else in the trash
 * is touched.
 *
 * Example #1: When I delete the document "receipt-netting" for good
 * Example #2: And I delete the document "receipt-netting" for good
 * Example #3: When we delete the document "minutes-autumn" for good
 * Example #4: And I delete the document "invoice-2026-11" for good
 * Example #5: * I delete the document "receipt-netting" for good
 *
 */
When(/^(?:I|we) delete the document "([^"]+)" for good$/, async function (title) {
  const page = this.page;
  const doc = await h.oneDocument(this, title);
  await page.goto(`${h.base(this)}/documents/${doc.id}/details`, { waitUntil: 'domcontentloaded' });
  const view = await detail(this);
  // The document has loaded once its title's field holds its title.
  await h.until(async () => (await view.getByLabel('Title', { exact: true }).inputValue()) === doc.title);
  await view.getByRole('button', { name: 'Delete', exact: true }).filter({ visible: true }).first().click();
  const dialog = page.getByRole('dialog').first();
  await dialog.waitFor({ state: 'visible', timeout: h.WAIT.element });
  await dialog.getByRole('button', { name: /^(Move to trash|Delete)/ }).last().click();
  const trashed = await h.until(async () => {
    const trash = await h.apiGet(this, '/api/trash/?page_size=1000');
    return (trash.results || []).some((d) => d.id === doc.id);
  }, h.WAIT.request);
  if (!trashed) throw h.failure(page, `The document "${title}" did not go to the trash.`, { hint: 'Check that the signed-in user may delete it.' });
  await page.goto(`${h.base(this)}/trash`, { waitUntil: 'domcontentloaded' });
  await h.appReady(page);
  // The row of this document in the trash: found by its title, and by its id among the rows the archive lists.
  const rows = page.locator('pngx-trash tbody tr').filter({ has: page.locator('td', { hasText: new RegExp(`^\\s*${h.escape(doc.title)}\\s*$`) }) });
  await rows.first().waitFor({ state: 'visible', timeout: h.WAIT.element });
  if ((await rows.count()) !== 1) {
    throw h.failure(page, `The trash holds ${await rows.count()} documents titled "${title}": the step deletes one document it can name, never a guess.`, { hint: 'Empty the trash of the others on the archive\'s Trash page first.' });
  }
  await rows.first().getByRole('button', { name: 'Delete', exact: true }).click();
  const confirm = page.getByRole('dialog').first();
  await confirm.waitFor({ state: 'visible', timeout: h.WAIT.element });
  await confirm.getByRole('button', { name: /^Delete/ }).last().click();
  const gone = await h.until(async () => {
    const trash = await h.apiGet(this, '/api/trash/?page_size=1000');
    return !(trash.results || []).some((d) => d.id === doc.id);
  }, h.WAIT.request);
  if (!gone) throw h.failure(page, `The document "${title}" is still in the trash.`, { hint: 'Check that the signed-in user may delete documents for good.' });
  this.paUploads = this.paUploads.filter((u) => u.title.toLowerCase() !== title.toLowerCase());
});

/**
 * Turn dark mode on or off in the archive's settings (its "Use system setting" and "Enable dark mode" switches). The
 * archive shows the change at once; it is kept only when the settings are saved, which the step does not do.
 *
 * Example #1: When I turn dark mode on in the document archive's settings
 * Example #2: And I turn dark mode off in the document archive's settings
 * Example #3: When we turn dark mode on in the document archive's settings
 * Example #4: And I turn dark mode on in the document archive's settings
 * Example #5: * I turn dark mode off in the document archive's settings
 *
 */
When(/^(?:I|we) turn dark mode (on|off) in the document archive's settings$/, async function (state) {
  const page = this.page;
  if (!/^\/settings/.test(new URL(page.url()).pathname)) await page.goto(`${h.base(this)}/settings`, { waitUntil: 'domcontentloaded' });
  await h.appReady(page);
  const system = page.getByLabel('Use system setting');
  const dark = page.getByLabel('Enable dark mode');
  await system.waitFor({ state: 'visible', timeout: h.WAIT.element });
  if (state === 'on') {
    if (await system.isChecked()) await system.click();
    if (!(await dark.isChecked())) await dark.click();
  } else {
    if (await dark.isChecked()) await dark.click();
    if (!(await system.isChecked())) await system.click();
  }
});

/**
 * The archive is shown in dark mode, in light mode, or in the system's colours (its page's colour theme: dark, light
 * or auto).
 *
 * Example #1: Then the document archive should be shown in dark mode
 * Example #2: And the document archive should be shown in the system's colours
 * Example #3: Then the document archive should be shown in light mode
 * Example #4: And the document archive should be shown in dark mode
 * Example #5: * the document archive should be shown in the system's colours
 *
 * Fails with: The document archive is shown in the system's colours, not in dark mode
 * Hint: Turn dark mode on in its settings first (the change shows at once, before it is saved).
 */
Then(/^the document archive should be shown in (dark mode|light mode|the system's colours)$/, async function (how) {
  const page = this.page;
  const want = { 'dark mode': 'dark', 'light mode': 'light', "the system's colours": 'auto' }[how];
  const theme = () => page.locator('html').getAttribute('data-bs-theme');
  if (!(await h.until(async () => (await theme()) === want))) {
    const now = await theme();
    const say = { dark: 'dark mode', light: 'light mode', auto: "the system's colours" }[now] || `"${now}"`;
    throw h.failure(page, `The document archive is shown in ${say}, not in ${how}`, { hint: 'Turn dark mode on in its settings first (the change shows at once, before it is saved).' });
  }
});
