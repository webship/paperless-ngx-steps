@demo
Feature: Finding documents in the document archive
  As the keeper of a society's papers
  I want to filter, search, sort and tag the documents
  So that I find a letter or a bill when someone asks for it

  Background:
    Given I am signed in to the document archive as its admin

  Scenario: The inbox count on the dashboard leads to the inbox
    Then the dashboard should count 6 documents in the inbox
    When I follow the inbox count on the dashboard
    Then the document list should count 6 documents

  Scenario: Filtering by a tag, a correspondent and a document type
    When I filter the documents by the tag "Bills"
    Then the document list should count 4 documents
    And the document list should show "letter-water-rates"
    And the document list should not show "minutes-spring-meeting"
    When I reset the document filters
    Then the document list should count 6 documents
    When I filter the documents by the correspondent "Green Valley Seeds"
    Then the document list should count 2 documents
    When I filter the documents by the document type "Invoice"
    Then the document list should count one document
    And the document list should show "invoice-seeds-2026-03"

  Scenario: Searching the content and the titles
    When I search the documents for "compost"
    Then the document list should count one document
    And the document list should show "receipt-compost"
    When I search the documents for "invoice" in their titles
    Then the document list should count 2 documents
    And the document list should show "invoice-tools-2026-04"

  Scenario: Sorting, and showing the list as a table or as cards
    When I sort the documents by "Title"
    Then the document list should show "invoice-seeds-2026-03" before "letter-water-rates"
    When I sort the documents by "Title" from last to first
    Then the document list should show "letter-water-rates" before "invoice-seeds-2026-03"
    When I show the documents as a table
    Then the documents should be shown as a table
    When I show the documents as large cards
    Then the documents should be shown as large cards
    When I show the documents as small cards
    Then the documents should be shown as small cards

  Scenario: A tag added to two documents, then taken from them
    When I add the tag "Society" to the documents "invoice-seeds-2026-03" and "letter-water-rates"
    Then the document "invoice-seeds-2026-03" should have the tag "Society"
    And the document "letter-water-rates" should have the tag "Society"
    When I remove the tag "Society" from the documents "invoice-seeds-2026-03" and "letter-water-rates"
    Then the document "invoice-seeds-2026-03" should not have the tag "Society"
    And the document "letter-water-rates" should not have the tag "Society"
