@regression
Feature: Factory review regressions

  Background:
    Given a copy of the factory
    And a new target
    And a seed describing a game of Tetris
    And the planner plans the tasks alpha and beta
    And the doer does the next task in the plan
    And a plan with three tasks, none of them done

  Scenario Outline: Invalid planner outcomes cannot drive the workflow
    Given the planner answers with this result
      """
      <result>
      """
    When the factory runs one pass
    Then the factory reports an unreadable planner result
    And the doer has not been called
    And there are no new commits

    Examples:
      | result                                    |
      | {"complete":false,"action":"stop"}        |
      | {"complete":true,"action":"do-task"}      |
      | {"complete":true,"action":"plan-created"} |
      | {"complete":false,"action":"unknown"}     |
      | {"complete":false}                        |
      | {"action":"do-task"}                      |

  Scenario Outline: Invalid validator outcomes cannot approve the work
    Given the validator answers with this result
      """
      <result>
      """
    When the factory runs one pass
    Then it reports that it could not read the validator's result
    And the doer has been called once
    And there are no new commits

    Examples:
      | result                                          |
      | {"satisfied":true,"findings":["Still broken"]}    |
      | {"satisfied":true}                               |
      | {"satisfied":false,"findings":"Still broken"}     |
      | {"satisfied":"true","findings":[]}               |
      | {"findings":[]}                                  |
      | {"satisfied":false,"findings":null}               |

  Scenario: Rejection with empty findings still leaves the task unfinished
    Given the validator answers with this result
      """
      {"satisfied":false,"findings":[]}
      """
    And the attempt limit is 1
    When the factory runs one pass
    Then it reports that the pass hit its limit
    And the plan still has those three tasks
    And the plan shows every task as not done
    And there are no new commits

  Scenario Outline: The final review remains visible when attempts run out
    Given the validator returns a distinct finding on every attempt
    And the attempt limit is <limit>
    When the factory runs one pass
    Then it reports that the pass hit its limit
    And the final finding from review <limit> is reported

    Examples:
      | limit |
      | 1     |
      | 3     |

  Scenario: Resuming an exhausted pass retains the last review
    Given the validator returns a distinct finding on every attempt
    And the attempt limit is 1
    When the factory runs one pass
    Then it reports that the pass hit its limit
    When the validator is satisfied and the factory resumes
    Then the resumed work addresses the final finding from review 1

  Scenario: Pi receives an explicit provider and model
    Given pi is configured with provider "openai" and model "example-model"
    When the factory runs one pass
    Then every pi call selects provider "openai" and model "example-model"

  Scenario: Accepted feedback does not leak into the next task
    Given the validator returns a distinct finding on every attempt
    And the attempt limit is 1
    When the factory runs one pass
    Then it reports that the pass hit its limit
    When the validator is satisfied and the factory resumes
    Then the resumed work addresses the final finding from review 1
    When the factory runs one pass
    Then the next task starts without findings
    And the target has no uncommitted retry state

  Scenario: A provider without a model is never silently ignored
    Given pi is configured with provider "openai" without a model
    When the factory runs one pass
    Then pi selects provider "openai" or the factory reports an unsupported configuration

  Scenario: The planner owns plan changes across rejected and accepted work
    Given the validator is not satisfied the first time
    When the factory runs one pass
    Then the planner receives inspection, rejection, and acceptance in order
    And only the planner changes the plan

  Scenario: Rejection is recorded even when the pass cannot retry
    Given the validator returns a distinct finding on every attempt
    And the attempt limit is 1
    When the factory runs one pass
    Then it reports that the pass hit its limit
    And the last finding is an unfinished subtask in the plan
    And only the planner changes the plan
