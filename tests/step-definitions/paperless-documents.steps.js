'use strict';

// The dashboard's inbox count, and the document list: filtered by a tag, a correspondent or a document type, searched,
// sorted, shown as a table or as cards, and tags added to or taken from documents (the bulk editor, confirmed).

const { When, Then } = require('@cucumber/cucumber');
const h = require('./paperless-support');

const NUMBERS = { no: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

/** "4", "four", "one", "no" -> 4, 4, 1, 0. */
function number(word) {
  const w = String(word).toLowerCase();
  return /^\d+$/.test(w) ? parseInt(w, 10) : NUMBERS[w];
}

/** The document list's own count ("6 documents", "One document"), or null while the list loads. */
async function listCount(page) {
  const t = await h.text(page.locator('pngx-document-list').first());
  // "6 documents", "One document", or with a selection "Selected 2 of 6 documents" (the list's count is the 6).
  const m = t.match(/Selected \d+ of (\d+) documents?\b/i) || t.match(/(?<!of )\b(\d+|one|no) documents?\b/i);
  return m ? number(m[1]) : null;
}

/** The ids of the documents the list shows, in their order (cards and table rows alike). */
async function shownIds(page) {
  const hrefs = await page.locator('pngx-document-list a[href^="/documents/"]').evaluateAll((a) => a.map((x) => x.getAttribute('href')));
  const ids = [];
  for (const href of hrefs) {
    const m = String(href).match(/^\/documents\/(\d+)(?:\/details)?\/?$/);
    if (m && !ids.includes(Number(m[1]))) ids.push(Number(m[1]));
  }
  return ids;
}

/** The document list, opened when the page is elsewhere, and waited for until its count shows. */
async function list(world) {
  const page = world.page;
  if (!/^\/documents\/?$/.test(new URL(page.url()).pathname)) {
    await page.goto(`${h.base(world)}/documents`, { waitUntil: 'domcontentloaded' });
  }
  await h.appReady(page);
  const ok = await h.until(async () => (await listCount(page)) !== null, h.WAIT.element);
  if (!ok) throw h.failure(page, 'The document archive\'s document list did not load: no count of documents showed.', { hint: 'Check that the signed-in user may view documents.' });
  return page;
}

/** Wait until the list has settled after a change: its count and its documents unchanged for half a second. */
async function settled(page) {
  let last = '';
  let since = Date.now();
  await h.until(async () => {
    const now = `${await listCount(page)}|${(await shownIds(page)).join(',')}|${page.url()}`;
    if (now !== last) { last = now; since = Date.now(); return false; }
    return Date.now() - since >= 500;
  }, h.WAIT.element);
}

/**
 * The dashboard's statistics count this many documents in the inbox (documents with the inbox tag).
 *
 * Example #1: Then the dashboard should count 6 documents in the inbox
 * Example #2: And the dashboard should count 6 documents in the inbox
 * Example #3: Then the dashboard should count one document in the inbox
 * Example #4: And the dashboard should count no documents in the inbox
 * Example #5: * the dashboard should count 12 documents in the inbox
 *
 * Fails with: The dashboard counts 6 documents in the inbox, not 60
 * Hint: The inbox holds the documents with an inbox tag: check the documents and the tag.
 */
Then(/^the dashboard should count (\d+|no|one|two|three|four|five|six|seven|eight|nine|ten) documents? in the inbox$/, async function (n) {
  const page = this.page;
  if (!/^\/(dashboard)?\/?$/.test(new URL(page.url()).pathname)) await page.goto(`${h.base(this)}/dashboard`, { waitUntil: 'domcontentloaded' });
  await h.appReady(page);
  const wanted = number(n);
  const read = async () => {
    const t = await h.text(page.locator('pngx-statistics-widget').first());
    const m = t.match(/Documents in inbox:?\s*(\d+)/i);
    return m ? Number(m[1]) : (/Statistics/i.test(t) && !/inbox/i.test(t) ? 0 : null);
  };
  const seen = await h.until(async () => { const v = await read(); return v === wanted ? v : null; }, h.WAIT.element);
  if (seen !== wanted) {
    const v = await read();
    throw h.failure(page, v === null ? 'The dashboard shows no count of documents in the inbox.' : `The dashboard counts ${v} documents in the inbox, not ${wanted}`, { hint: 'The inbox holds the documents with an inbox tag: check the documents and the tag.' });
  }
});

/**
 * Follow the dashboard's inbox count: the document list opens, filtered by the inbox tag.
 *
 * Example #1: When I follow the inbox count on the dashboard
 * Example #2: And I follow the inbox count on the dashboard
 * Example #3: When we follow the inbox count on the dashboard
 * Example #4: Then I follow the inbox count on the dashboard
 * Example #5: * I follow the inbox count on the dashboard
 *
 */
When(/^(?:I|we) follow the inbox count on the dashboard$/, async function () {
  const page = this.page;
  if (!/^\/(dashboard)?\/?$/.test(new URL(page.url()).pathname)) await page.goto(`${h.base(this)}/dashboard`, { waitUntil: 'domcontentloaded' });
  await h.appReady(page);
  const link = page.locator('pngx-statistics-widget a').filter({ hasText: /Documents in inbox/i }).first();
  await link.waitFor({ state: 'visible', timeout: h.WAIT.element }).catch(() => {
    throw h.failure(page, 'The dashboard shows no inbox count to follow.', { hint: 'The count shows once the archive has an inbox tag: check that it has one.' });
  });
  await link.click();
  await page.waitForURL((u) => u.pathname.startsWith('/documents'), { timeout: h.WAIT.element }).catch(() => {});
  await list(this);
  await settled(page);
});

/**
 * Filter the document list by a tag, a correspondent or a document type: the filter's menu above the list, the item of
 * that exact name chosen, the menu closed. The step waits until the list shows the filtered documents.
 *
 * Example #1: When I filter the documents by the tag "Bills"
 * Example #2: And I filter the documents by the correspondent "Green Valley Seeds"
 * Example #3: When I filter the documents by the document type "Invoice"
 * Example #4: And we filter the documents by the tag "Society"
 * Example #5: * I filter the documents by the correspondent "Allotment Society"
 *
 */
When(/^(?:I|we) filter the documents by the (tag|correspondent|document type) "([^"]+)"$/, async function (kind, name) {
  const page = await list(this);
  const item = await h.named(this, kind, name);
  const button = { tag: 'Tags', correspondent: 'Correspondent', 'document type': 'Document type' }[kind];
  const param = { tag: 'tags__id__all', correspondent: 'correspondent__id__in', 'document type': 'document_type__id__in' }[kind];
  await page.locator('pngx-filter-editor').getByRole('button', { name: button, exact: true }).first().click();
  const choice = page.getByRole('menuitem', { name: new RegExp(`^${h.escape(item.name)}(\\s+\\d+)?$`, 'i') }).first();
  await choice.waitFor({ state: 'visible', timeout: h.WAIT.element }).catch(() => {
    throw h.failure(page, `The ${kind} filter does not offer "${name}".`, { hint: `The menu lists the ${kind}s the signed-in user may see.` });
  });
  await choice.click();
  const ok = await h.until(() => (new URL(page.url()).searchParams.get(param) || '').split(',').includes(String(item.id)));
  await page.keyboard.press('Escape');
  if (!ok) throw h.failure(page, `The document list did not filter by the ${kind} "${name}".`, { hint: 'Check that the filter\'s menu took the choice.' });
  await settled(page);
});

/**
 * Reset the document list's filters (its "Reset filters" button); the step waits until the list has settled.
 *
 * Example #1: When I reset the document filters
 * Example #2: And I reset the document filters
 * Example #3: When we reset the document filters
 * Example #4: Then I reset the document filters
 * Example #5: * we reset the document filters
 *
 */
When(/^(?:I|we) reset the document filters$/, async function () {
  const page = await list(this);
  const reset = page.getByRole('button', { name: 'Reset filters' }).first();
  if (await reset.isEnabled().catch(() => false)) await reset.click();
  await settled(page);
});

/**
 * Search the document list for a text: in the documents' titles and content (the archive's default), or in their titles
 * only. The step waits until the list shows what the search found.
 *
 * Example #1: When I search the documents for "compost"
 * Example #2: And I search the documents for "Invoice" in their titles
 * Example #3: When we search the documents for "seeds"
 * Example #4: And I search the documents for "minutes" in their titles
 * Example #5: * I search the documents for "Payable within 30 days"
 *
 */
When(/^(?:I|we) search the documents for "([^"]+)"( in their titles)?$/, async function (words, titles) {
  const page = await list(this);
  const mode = page.locator('pngx-filter-editor').getByRole('button', { name: /^(Title & content|Title|Advanced search|ASN|Custom fields|File type)$/ }).first();
  const now = (await mode.innerText().catch(() => '')).trim();
  const wanted = titles ? 'Title' : 'Title & content';
  if (now && now !== wanted) {
    await mode.click();
    await page.locator('pngx-filter-editor .dropdown-menu.show').getByRole('button', { name: wanted, exact: true }).click();
  }
  const box = page.getByRole('main').getByRole('combobox').first();
  await box.fill(words);
  const param = titles ? 'title_search' : 'text';
  const ok = await h.until(() => new URL(page.url()).searchParams.get(param) === words);
  if (!ok) throw h.failure(page, `The document list did not search for "${words}"${titles ? ' in titles' : ''}.`, { hint: 'Check the search box above the list.' });
  await settled(page);
});

/**
 * The document list counts this many documents (its own count, above the documents). Checked again within the wait
 * budget while the list loads.
 *
 * Example #1: Then the document list should count 6 documents
 * Example #2: And the document list should count one document
 * Example #3: Then the document list should count 4 documents
 * Example #4: And the document list should count no documents
 * Example #5: * the document list should count two documents
 *
 * Fails with: The document list counts 6 documents, not 60
 * Hint: Check the list's filters and search, and the documents the signed-in user may see.
 */
Then(/^the document list should count (\d+|no|one|two|three|four|five|six|seven|eight|nine|ten) documents?$/, async function (n) {
  const page = await list(this);
  const wanted = number(n);
  const seen = await h.until(async () => ((await listCount(page)) === wanted ? true : null), h.WAIT.element);
  if (!seen) throw h.failure(page, `The document list counts ${await listCount(page)} documents, not ${wanted}`, { hint: 'Check the list\'s filters and search, and the documents the signed-in user may see.' });
});

/**
 * The document list shows (or does not show) the document of this exact title.
 *
 * Example #1: Then the document list should show "invoice-seeds-2026-03"
 * Example #2: And the document list should not show "letter-water-rates"
 * Example #3: Then the document list should show "minutes-spring-meeting"
 * Example #4: And the document list should not show "receipt-compost"
 * Example #5: * the document list should show "notice-shed-repairs"
 *
 * Fails with: The document list does not show "a-document-nobody-filed"
 * Hint: Check the title (as its card shows it), and the list's filters and search.
 */
Then(/^the document list should (not )?show "([^"]+)"$/, async function (not, title) {
  const page = await list(this);
  await settled(page);
  const found = await h.documentsTitled(this, title, 'id,title');
  const ids = found.map((d) => d.id);
  const shows = async () => (await shownIds(page)).some((id) => ids.includes(id));
  if (not) {
    if (await shows()) throw h.failure(page, `The document list shows "${title}"`, { hint: 'Check the list\'s filters and search.' });
  } else if (!ids.length || !(await h.until(shows))) {
    throw h.failure(page, `The document list does not show "${title}"`, { hint: 'Check the title (as its card shows it), and the list\'s filters and search.' });
  }
});

/**
 * Sort the document list by a field (its "Sort" menu), in the field's natural order (A to Z, oldest first, lowest
 * first) or from last to first. The step waits until the list has settled.
 *
 * Example #1: When I sort the documents by "Title"
 * Example #2: And I sort the documents by "Title" from last to first
 * Example #3: When we sort the documents by "Created"
 * Example #4: And I sort the documents by "Correspondent"
 * Example #5: * I sort the documents by "Added" from last to first
 *
 */
When(/^(?:I|we) sort the documents by "([^"]+)"( from last to first)?$/, async function (field, reverse) {
  const page = await list(this);
  const header = page.locator('pngx-page-header');
  await header.getByRole('button', { name: 'Sort', exact: true }).click();
  const menu = page.locator('.dropdown-menu.show').filter({ has: page.locator('#listSortReverseTrue') }).first();
  await menu.waitFor({ state: 'visible', timeout: h.WAIT.element });
  const choice = menu.getByRole('button', { name: field, exact: true }).first();
  if (!(await choice.count())) {
    const offered = await menu.getByRole('button').allInnerTexts();
    await page.keyboard.press('Escape');
    throw h.failure(page, `The document list cannot be sorted by "${field}".`, { hint: `Its "Sort" menu offers ${offered.map((x) => `"${x.trim()}"`).join(', ')}.` });
  }
  await choice.click();
  // Choosing a field closes the menu: it is opened again for the order once it has closed.
  await h.until(async () => !(await page.locator('.dropdown-menu.show').filter({ has: page.locator('#listSortReverseTrue') }).count()), 2000);
  await header.getByRole('button', { name: 'Sort', exact: true }).click();
  const order = page.locator(`label[for=${reverse ? 'listSortReverseTrue' : 'listSortReverseFalse'}]`).filter({ visible: true }).first();
  await order.waitFor({ state: 'visible', timeout: h.WAIT.element });
  if (!(await page.locator(`#${reverse ? 'listSortReverseTrue' : 'listSortReverseFalse'}`).isChecked())) await order.click();
  await page.keyboard.press('Escape');
  await h.until(() => (new URL(page.url()).searchParams.get('reverse') === '1') === Boolean(reverse));
  await settled(page);
});

/**
 * The document list shows one document before another (both by their exact titles): the order a sort gave.
 *
 * Example #1: Then the document list should show "invoice-seeds-2026-03" before "letter-water-rates"
 * Example #2: And the document list should show "letter-water-rates" before "invoice-seeds-2026-03"
 * Example #3: Then the document list should show "minutes-spring-meeting" before "notice-shed-repairs"
 * Example #4: And the document list should show "receipt-compost" before "minutes-spring-meeting"
 * Example #5: * the document list should show "invoice-tools-2026-04" before "receipt-compost"
 *
 * Fails with: The document list shows "letter-water-rates" before "invoice-seeds-2026-03", not after it
 * Hint: Check the list's sort (its field, and its order).
 */
Then(/^the document list should show "([^"]+)" before "([^"]+)"$/, async function (first, second) {
  const page = await list(this);
  await settled(page);
  const a = await h.oneDocument(this, first);
  const b = await h.oneDocument(this, second);
  const ids = await shownIds(page);
  const i = ids.indexOf(a.id);
  const j = ids.indexOf(b.id);
  if (i < 0 || j < 0) throw h.failure(page, `The document list does not show "${i < 0 ? first : second}".`, { hint: 'Check the list\'s filters and search.' });
  if (i > j) throw h.failure(page, `The document list shows "${second}" before "${first}", not after it`, { hint: 'Check the list\'s sort (its field, and its order).' });
});

/**
 * Show the document list as a table, as small cards or as large cards (the display buttons beside the list's menus).
 * The step waits until the list is shown that way.
 *
 * Example #1: When I show the documents as a table
 * Example #2: And I show the documents as small cards
 * Example #3: When we show the documents as large cards
 * Example #4: And I show the documents as a table
 * Example #5: * I show the documents as small cards
 *
 */
When(/^(?:I|we) show the documents as (a table|small cards|large cards)$/, async function (how) {
  const page = await list(this);
  const id = { 'a table': 'displayModeDetails', 'small cards': 'displayModeSmall', 'large cards': 'displayModeLarge' }[how];
  await page.locator(`label[for=${id}]`).first().click();
  if (!(await h.until(() => page.locator(`#${id}`).isChecked()))) throw h.failure(page, `The document list did not switch to ${how}.`, { hint: 'Check the display buttons beside the list\'s menus.' });
  await settled(page);
});

/**
 * The document list is shown as a table, as small cards or as large cards: what a person sees.
 *
 * Example #1: Then the documents should be shown as a table
 * Example #2: And the documents should be shown as small cards
 * Example #3: Then the documents should be shown as large cards
 * Example #4: And the documents should be shown as a table
 * Example #5: * the documents should be shown as small cards
 *
 * Fails with: The document list is not shown as large cards
 * Hint: Check the display buttons beside the list's menus.
 */
Then(/^the documents should be shown as (a table|small cards|large cards)$/, async function (how) {
  const page = await list(this);
  const sel = { 'a table': 'pngx-document-list table', 'small cards': 'pngx-document-card-small', 'large cards': 'pngx-document-card-large' }[how];
  if (!(await h.until(() => page.locator(sel).first().isVisible()))) throw h.failure(page, `The document list is not shown as ${how}`, { hint: 'Check the display buttons beside the list\'s menus.' });
});

/**
 * Add a tag to documents, or take it from them, all named by their exact titles: the documents selected on their cards,
 * the bulk editor's "Tags" menu, the tag chosen, applied and confirmed. The step waits until the archive has the change;
 * the scenario undoes it at its end.
 *
 * Example #1: When I add the tag "Society" to the documents "invoice-seeds-2026-03" and "letter-water-rates"
 * Example #2: And I remove the tag "Bills" from the document "receipt-compost"
 * Example #3: When we add the tag "Bills" to the document "minutes-spring-meeting"
 * Example #4: And I remove the tag "Society" from the documents "invoice-seeds-2026-03" and "letter-water-rates"
 * Example #5: * I add the tag "Society" to the documents "receipt-compost", "invoice-tools-2026-04" and "notice-shed-repairs"
 *
 */
When(/^(?:I|we) (add|remove) the tag "([^"]+)" (?:to|from) the documents? ((?:"[^"]+"(?:, | and )?)+)$/, async function (verb, tagName, titles) {
  // A fresh list (a selection left from before is not carried into this one).
  await this.page.goto(`${h.base(this)}/documents`, { waitUntil: 'domcontentloaded' });
  const page = await list(this);
  const tag = await h.named(this, 'tag', tagName);
  const docs = [];
  for (const t of h.names(titles)) docs.push(await h.oneDocument(this, t));
  const ids = docs.map((d) => d.id);
  // Cards: the selection is made on a card's thumbnail.
  await page.locator('label[for=displayModeSmall]').first().click();
  await h.until(() => page.locator('pngx-document-card-small').first().isVisible());
  for (const d of docs) {
    const card = page.locator('pngx-document-card-small').filter({ has: page.locator(`a[href="/documents/${d.id}"]`) }).first();
    if (!(await card.count())) throw h.failure(page, `The document list does not show "${d.title}", so it cannot be selected.`, { hint: 'Reset the list\'s filters first, or filter it to the documents to change.' });
    await card.locator('.doc-img-container').first().click();
  }
  const selected = await h.until(async () => new RegExp(`Selected ${ids.length} of`).test(await h.text(page.locator('pngx-document-list').first())));
  if (!selected) throw h.failure(page, `The document list did not select the ${ids.length} document(s).`, { hint: 'Check that the documents\' cards are on the page.' });
  const editor = page.locator('pngx-bulk-editor');
  await editor.getByRole('button', { name: 'Tags', exact: true }).click();
  const menu = editor.locator('.dropdown-menu.show').first();
  const item = menu.getByRole('menuitem', { name: new RegExp(`^${h.escape(tag.name)}(\\s+\\d+)?$`, 'i') }).first();
  const dialog = page.getByRole('dialog');
  const want = verb === 'add' ? /will add the tag/i : /will remove the tag/i;
  let confirmed = false;
  const said = [];
  await menu.waitFor({ state: 'visible', timeout: h.WAIT.element });
  for (let i = 0; i < 3 && !confirmed; i += 1) {
    await item.click();
    await menu.getByRole('button', { name: 'Apply', exact: true }).click();
    await dialog.first().waitFor({ state: 'visible', timeout: h.WAIT.element });
    // The dialog's words come a moment after the dialog itself.
    const words = await h.until(async () => { const t = await h.text(dialog.first()); return /will (add|remove)/i.test(t) ? t : null; }) || await h.text(dialog.first());
    said.push(words.replace(/\s*(Cancel|Confirm|\d+ seconds?)\b/g, '').trim());
    if (want.test(words)) {
      await dialog.getByRole('button', { name: /^Confirm/ }).click();
      confirmed = true;
    } else {
      await dialog.getByRole('button', { name: /^Cancel/ }).click();
      await dialog.first().waitFor({ state: 'hidden', timeout: h.WAIT.element }).catch(() => {});
      if (!(await menu.isVisible())) await editor.getByRole('button', { name: 'Tags', exact: true }).click();
    }
  }
  if (!confirmed) throw h.failure(page, `The bulk editor would not ${verb} the tag "${tagName}" (it said: ${said.map((x) => `"${x}"`).join('; ')}).`, { hint: verb === 'add' ? 'The documents may have the tag already.' : 'The documents may not have the tag.' });
  for (const d of docs) {
    const key = `${d.id}:${tag.id}`;
    if (!(key in this.paTagsBefore)) this.paTagsBefore[key] = d.tags.includes(tag.id);
  }
  const done = await h.until(async () => {
    const data = await h.apiGet(this, `/api/documents/?id__in=${ids.join(',')}&fields=id,tags`);
    return (data.results || []).every((d) => d.tags.includes(tag.id) === (verb === 'add'));
  }, h.WAIT.request);
  if (!done) throw h.failure(page, `The archive did not ${verb} the tag "${tagName}" ${verb === 'add' ? 'to' : 'from'} the documents.`, { hint: 'Check the archive\'s task worker (the bulk editor\'s changes run there).' });
  // The list loaded again, without the selection, as a person finds it next time.
  await page.goto(`${h.base(this)}/documents`, { waitUntil: 'domcontentloaded' });
  await list(this);
  await settled(page);
});

/**
 * The document of this exact title has (or has not) the tag, as the archive keeps it.
 *
 * Example #1: Then the document "invoice-seeds-2026-03" should have the tag "Society"
 * Example #2: And the document "letter-water-rates" should not have the tag "Society"
 * Example #3: Then the document "receipt-compost" should have the tag "Bills"
 * Example #4: And the document "minutes-spring-meeting" should not have the tag "Bills"
 * Example #5: * the document "notice-shed-repairs" should have the tag "Society"
 *
 * Fails with: The document "invoice-seeds-2026-03" does not have the tag "Society"
 * Hint: Check the tag's name, and the step that adds or removes it.
 */
Then(/^the document "([^"]+)" should (not )?have the tag "([^"]+)"$/, async function (title, not, tagName) {
  const tag = await h.named(this, 'tag', tagName);
  const doc = await h.oneDocument(this, title);
  if (doc.tags.includes(tag.id) === Boolean(not)) {
    throw h.failure(this.page, `The document "${title}" ${not ? 'has' : 'does not have'} the tag "${tagName}"`, { hint: 'Check the tag\'s name, and the step that adds or removes it.' });
  }
});
