@must-fail
Feature: Assertions that must fail on the demo archive
  Each scenario asserts something that is not true of the demo archive: its last step must fail with the message its
  description announces, and a hint. tests/check-must-fail.js runs them; what a scenario makes is removed at its end.

  Scenario: No session before signing in
    Fails with: The document archive has set no session cookie.
    Given I am on "/accounts/login/"
    Then the document archive's cookies should be safe for its scheme

  Scenario: The admin's menu offers Documents
    Fails with: The document archive's menu offers "Documents"
    Given I am signed in to the document archive as its admin
    Then the document archive's menu should not offer "Documents"

  Scenario: The admin may open the documents
    Fails with: The document archive let me open its "documents" page
    Given I am signed in to the document archive as its admin
    Then the document archive should not let me open its "documents" page

  Scenario: Still signed in
    Fails with: The document archive still has a signed-in session
    Given I am signed in to the document archive as its admin
    Then I should be signed out of the document archive

  Scenario: Another inbox count
    Fails with: The dashboard counts 6 documents in the inbox, not 60
    Given I am signed in to the document archive as its admin
    Then the dashboard should count 60 documents in the inbox

  Scenario: Another count in the list
    Fails with: The document list counts 6 documents, not 60
    Given I am signed in to the document archive as its admin
    Then the document list should count 60 documents

  Scenario: A document nobody filed
    Fails with: The document list does not show "a-document-nobody-filed"
    Given I am signed in to the document archive as its admin
    Then the document list should show "a-document-nobody-filed"

  Scenario: The order the other way round
    Fails with: The document list shows "letter-water-rates" before "invoice-seeds-2026-03", not after it
    Given I am signed in to the document archive as its admin
    When I sort the documents by "Title" from last to first
    Then the document list should show "invoice-seeds-2026-03" before "letter-water-rates"

  Scenario: Not large cards
    Fails with: The document list is not shown as large cards
    Given I am signed in to the document archive as its admin
    When I show the documents as small cards
    Then the documents should be shown as large cards

  Scenario: A tag the document does not have
    Fails with: The document "invoice-seeds-2026-03" does not have the tag "Society"
    Given I am signed in to the document archive as its admin
    Then the document "invoice-seeds-2026-03" should have the tag "Society"

  Scenario: A tab not opened
    Fails with: The document's "Metadata" tab is not selected
    Given I am signed in to the document archive as its admin
    When I open the document "invoice-seeds-2026-03"
    Then the "Metadata" tab of the document should be selected

  Scenario: Nothing changed yet
    Fails with: The document's changes are not ready to save
    Given I am signed in to the document archive as its admin
    When I open the document "invoice-seeds-2026-03"
    Then the document's changes should be ready to save

  Scenario: No warning without a change
    Fails with: The document archive did not warn of unsaved changes
    Given I am signed in to the document archive as its admin
    When I open the document "invoice-seeds-2026-03"
    And I close the document
    Then the document archive should warn me of unsaved changes

  Scenario: Another title
    Fails with: The document's title is "invoice-seeds-2026-03", not "Nobody's title"
    Given I am signed in to the document archive as its admin
    When I open the document "invoice-seeds-2026-03"
    Then the document's title should be "Nobody's title"

  Scenario: Notes nobody wrote
    Fails with: The document has 0 notes, not 7
    Given I am signed in to the document archive as its admin
    When I open the document "invoice-seeds-2026-03"
    Then the document should have 7 notes

  Scenario: Words in bold nobody wrote
    Fails with: The document's notes do not show "nobody's words" in bold
    Given I am signed in to the document archive as its admin
    When I open the document "invoice-seeds-2026-03"
    Then the document's notes should show "nobody's words" in bold

  Scenario: A line nobody wrote
    Fails with: The document's content does not read "A line nobody wrote"
    Given I am signed in to the document archive as its admin
    When I open the document "invoice-seeds-2026-03"
    Then the document's content should read "A line nobody wrote"

  Scenario: A document the archive does not have
    Fails with: The document archive has no document "a-letter-nobody-sent"
    Given I am signed in to the document archive as its admin
    Then the document archive should have a document "a-letter-nobody-sent"

  Scenario: Not dark mode
    Fails with: The document archive is shown in the system's colours, not in dark mode
    Given I am signed in to the document archive as its admin
    When I turn dark mode off in the document archive's settings
    Then the document archive should be shown in dark mode

  @unreachable
  Scenario: An archive that does not answer
    Fails with: The document archive did not answer at http://127.0.0.1:9
    Then the document archive should have a document "invoice-seeds-2026-03"

  @wrong-password
  Scenario: A wrong password
    Fails with: The document archive did not sign "admin" in
    Given I am signed in to the document archive as its admin
