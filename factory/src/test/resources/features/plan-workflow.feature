@additional
Feature: Writing a plan and recording validation results

  The planner creates a plan from the seed only when one is missing. On
  every visit it reports whether the plan is complete, preserving existing
  tasks and findings. Unfinished work is implemented, validated, and sent
  to the plan updater before looping back to the planner. The final review
  is recorded before the attempt limit stops the factory.

  Background:
    Given a copy of the factory
    And a new target
    And a seed describing a game of Tetris
    And the planner plans the tasks alpha and beta
    And the doer does the next task in the plan
    And the validator is always satisfied

  Scenario: A fresh run writes its plan before doing work
    Given no plan
    When the factory runs
    Then the planner creates the initial plan before the doer runs
    And the doer receives the planner's written plan

  Scenario: Resuming preserves the existing plan
    Given a plan with three tasks, none of them done
    When the factory runs
    Then the planner preserves the existing plan
    And work continues from the existing plan

  Scenario: Rejected feedback is recorded before retrying
    Given a plan with three tasks, none of them done
    And the validator is not satisfied the first time
    When the factory runs
    Then the plan updater adds the findings to the current task before the next doer runs
    And the next doer receives those unfinished subtasks

  Scenario: Accepted work is recorded before advancing
    Given a plan with three tasks, none of them done
    When the factory runs
    Then the work is committed before the plan updater marks it done
    And the next doer works on the next unfinished task

  Scenario: The final rejection is recorded before stopping
    Given a plan with three tasks, none of them done
    And the attempt limit is 1
    And the validator is never satisfied
    When the factory runs
    Then the plan updater adds the final findings to the plan before the factory stops
    And the doer has been called once
    And there are no new work commits
    And the plan shows every task as not done

  Scenario: A completed plan needs no work
    Given a plan in which every task is done
    When the factory runs
    Then the planner preserves the existing plan
    And the doer has not been called
    And the validator has not been called
    And the plan updater has not been called
    And there are no new work commits
    And the factory has stopped

  Scenario: Running a completed target again leaves it unchanged
    Given a plan with three tasks, none of them done
    When the factory runs
    And the factory runs
    Then the second run calls only the planner
    And the plan shows every task as done
    And there are no new work commits
    And the target has no uncommitted changes
