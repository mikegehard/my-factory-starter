@real-agent @regression
Feature: Resume feedback from the plan

  Scenario: Rejected feedback survives a restart and is addressed
    Given a copy of the factory
    And a new target
    And a seed describing a game of Tetris
    And the planner plans the tasks alpha and beta
    And every machine runs pi
    And the validator's lens is testability
    When the factory stops after its first rejected review
    And the factory resumes from the recorded plan
    Then the recorded feedback has been addressed
