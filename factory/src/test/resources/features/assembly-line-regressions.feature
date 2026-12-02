@regression
Feature: Routing follows the assembly line

  Background:
    Given a copy of the factory
    And a new target
    And a seed describing a game of Tetris
    And the planner plans the tasks alpha and beta
    And the doer does the next task in the plan
    And a plan with three tasks, none of them done

  Scenario: A renamed validator field can approve work
    Given the edges from validator are labelled "approved" and "not approved"
    And the validator answers with this result
      """
      {"approved":true,"findings":[]}
      """
    When the factory runs
    Then the plan shows every task as done
    And there are three new work commits
    And the target has no uncommitted changes

  Scenario: A retry edge can go directly to the doer
    Given this assembly line:
      """
      digraph assembly_line {
        start -> planner
        planner -> doer [label="not complete"]
        planner -> finish [label="complete"]
        doer -> validator
        validator -> doer [label="not satisfied"]
        validator -> planner [label="satisfied"]
      }
      """
    And the validator is not satisfied the first time
    When the factory runs
    Then the first rejected review routes directly to the doer
    And the plan shows every task as done
    And there are three new work commits
