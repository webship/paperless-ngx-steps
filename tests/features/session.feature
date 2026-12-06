Feature: Signing in to the document archive, and what a user may open
  As the keeper of a society's papers
  I want to sign in and out, and give a reader no more than the dashboard
  So that only the people I choose see the documents

  Scenario: The admin signs in and out
    Given I am signed in to the document archive as its admin
    Then the document archive's cookies should be safe for its scheme
    And the document archive's menu should offer "Documents"
    And the document archive's menu should offer "Settings"
    When I sign out of the document archive
    Then I should be signed out of the document archive

  # The reader may see its own UI settings and nothing else: the archive's API refuses the rest (403 in the browser's
  # console), which is what this scenario checks, so the browser's errors are reported, not failed on.
  @js-warn @demo
  Scenario: A reader sees the dashboard and nothing else
    Given I am signed in to the document archive as "reader"
    Then the document archive's menu should not offer "Documents"
    And the document archive's menu should not offer "Settings"
    And the document archive's menu should not offer "Tags"
    And the document archive should not let me open its "documents" page
    And the document archive should not let me open its "settings" page
    And the document archive should not let me open its "tags" page
