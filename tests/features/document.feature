Feature: One document in the document archive
  As the keeper of a society's papers
  I want to read a document, note something on it, and not lose an edit by mistake
  So that each paper carries what the committee knows about it

  Background:
    Given I am signed in to the document archive as its admin

  @demo
  Scenario: An unsaved title is not lost without a warning
    When I open the document "invoice-seeds-2026-03"
    Then the "Details" tab of the document should be selected
    And the document's changes should not be ready to save
    When I change the document's title to "Seeds invoice for March"
    Then the document's changes should be ready to save
    When I close the document
    Then the document archive should warn me of unsaved changes
    When I keep editing
    And I discard the document's changes
    Then the document's title should be "invoice-seeds-2026-03"
    And the document's changes should not be ready to save

  @demo
  Scenario: The content the archive read, and a note
    When I open the document "invoice-seeds-2026-03"
    And I open the "Content" tab of the document
    Then the "Content" tab of the document should be selected
    And the document's content should read "Total due: 18.00"
    When I add the note "Paid by the treasurer." to the document
    Then the document should have 1 note
    When I delete the note "Paid by the treasurer." of the document
    Then the document should have no notes

  @demo
  Scenario: The history of a document
    When I open the document "letter-water-rates"
    And I open the "History" tab of the document
    Then the "History" tab of the document should be selected

  # Notes are Markdown, shown formatted, from 3.5 on: on 3.4 the scenario is skipped by name.
  @v35 @demo
  Scenario: A note written in Markdown
    When I open the document "letter-water-rates"
    And I add the note "Paid by **the treasurer**." to the document
    Then the document's notes should show "the treasurer" in bold
    When I delete the note "Paid by **the treasurer**." of the document
    Then the document should have no notes

  Scenario: A document uploaded, read, and deleted for good
    When I upload the document "tests/files/receipt-netting.pdf" to the document archive
    Then the document archive should have a document "receipt-netting"
    When I open the document "receipt-netting"
    Then the document's content should read "Bird netting, 20 metres: 22.00"
    When I delete the document "receipt-netting" for good
    Then the document archive should not have a document "receipt-netting"

  Scenario: Dark mode
    When I turn dark mode on in the document archive's settings
    Then the document archive should be shown in dark mode
    When I turn dark mode off in the document archive's settings
    Then the document archive should be shown in the system's colours
