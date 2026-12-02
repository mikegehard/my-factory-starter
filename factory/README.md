# Kotlin factory

Requires JDK 21 and Git; the test doubles also require Python 3.
The Gradle wrapper downloads Gradle on its first run.

From this folder, run the homework examples without calling real agents:

```sh
./gradlew test
```

Step definitions are grouped by feature in `src/test/kotlin/steps/` and share
one `FactoryContext` per scenario. The feature files in `spec/features/`
are the tests; do not edit them. The machines' doubles are external commands
in the test resources, outside the factory implementation.

## Homework 002: checking the work

The chosen validator lens is **testability**. It reviews obstacles to testing
behavior: terminal dependencies in game logic, uncontrolled time or
randomness, and state that cannot be observed without elaborate setup.
Findings should identify concrete code and explain what is difficult to test.
Style preferences and speculative future needs are outside this lens.

From the repository root:

```sh
bin/factory --seed tetris/spec.md --target tetris/tetris-002
bin/factory --seed tetris/spec.md --target tetris/tetris-002 --all
npm --prefix tetris/tetris-002 start
```

A new target's first pass asks the planner to write its plan. Later passes
ask the doer to do the next task, then ask the validator to review only the
current task's changes. The planner alone edits the plan: it receives
`InspectPlan`, `WorkRejected(findings)`, or `WorkAccepted`. It creates a
missing plan, records rejected findings as unfinished subtasks, and marks
the current task and its subtasks done after accepted work is committed.
The doer implements the task and addresses findings without editing the plan.
A further commit records the planner's completion update.
Only the selected target's files are staged and committed.

The default is at most three attempts per task. If validation remains
unsatisfied, the factory exits with an error and leaves the work available
without committing it. It prints the rejected findings and asks the planner
to record them as unfinished subtasks before stopping, including on the final
attempt. Rerunning the same target resumes from that plan; the doer addresses
its unfinished subtasks. The plan is the durable record of remaining work.
To change the attempt limit:

```sh
bin/factory --seed tetris/spec.md --target tetris/tetris-002 --max-attempts 5 --all
```

All three machines run `pi -p` by default. Each machine's
`machines/<name>/machine.json` chooses its harness, provider, and model.
When naming a Pi provider explicitly, also supply a model; incomplete
configuration is rejected before any machine runs. Each call receives its machine
role and instructions in the prompt. The factory reads the last JSON line
from the planner (`complete`, `action`) and validator (`satisfied`, `findings`).
Planner actions are `plan-created` (finish the planning pass), `do-task`
(run the current task), and `stop` (the plan is complete). The factory never
reads the plan or checks whether it exists; the planner decides from the
plan and the event. Prompts, argument parsing, and result parsing are pure
functions in `Core.kt`; processes, files, and Git stay in `Main.kt`.

The optional `@real-agent` scenarios still need step definitions for running
and inspecting the real game. The CLI commands above are the manual exercise.
After building, compare the generation with homework 001, starting with any
recorded findings in `.factory/plan.md`. Keep the seed and model the same if
you try a different lens in a fresh target.
