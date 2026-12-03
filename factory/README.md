# Kotlin factory

Requires JDK 21 and Git; the test doubles also require Python 3.
The Gradle wrapper downloads Gradle on its first run.

Run the homework examples without calling real agents:

```sh
cd factory
./gradlew test
```

Fetched acceptance criteria live in `spec/features/`; additional local
acceptance scenarios and regressions live in `src/test/resources/features/`.
The plan workflow scenarios are tagged `@additional`; run them with
`./gradlew cucumber -Ptags=@additional`.
Step definitions share one
`FactoryContext` per scenario. External test machines live in test resources.

## Homework 004: the assembly line

From the repository root:

```sh
bin/factory --check-line
bin/factory --seed tetris/spec.md --target tetris/tetris-004
npm --prefix tetris/tetris-004 start
```

The factory reads its one line in `assembly-lines/careful/assembly-line.dot`
and follows its edges from `start` to `finish`. An unlabelled edge always
routes; `complete` tests a result field for true and `not complete` tests it
for false. Fields named by outgoing edges are requested in machine prompts.
The CLI runs the whole line; `--all` is no longer needed.

Each machine's configuration and ignored login live beside the graph, under
`assembly-lines/careful/machines/<name>/`. All four currently use Pi. When
naming a Pi provider explicitly, also supply a model. Each machine receives
its own instructions and runs in the target, isolated from other instruction
files. Only the target's files are staged and committed.

## Local workflow contract

The assembly line follows this repeatable flow:

```dot
digraph assembly_line {
  start -> planner
  planner -> finish [label="complete"]
  planner -> doer   [label="not complete"]
  doer -> validator
  validator -> "plan-updater"
  "plan-updater" -> planner
}
```

`planner` creates the initial plan from the seed only if the plan is missing.
On every visit it determines whether all tasks and subtasks are done. It
preserves an existing plan, including its tasks, completion marks, and
findings. It does not record validation results.

`plan-updater` maintains the plan after validation: rejected findings become
unfinished subtasks without duplicates; accepted work is marked done after
it has been committed. The doer implements the next unfinished task without
changing the plan. The validator reviews current changes through the lens
**clarity of intent and workflow**.

Every review follows the same edge to the plan updater, then loops back to
the planner. A completed plan goes straight to finish. Rerunning a completed
target leaves its plan and product unchanged and makes no new commits.

To run this flow without a validator, connect `doer -> "plan-updater"`.
The updater then records the work as accepted without validation.

The factory still owns the attempt limit, defaulting to three attempts per
task. Rejected findings are printed and recorded in the plan before stopping,
including on the final attempt. The limit is checked after recording. Rerunning the same target resumes its plan:

```sh
bin/factory --seed tetris/spec.md --target tetris/tetris-004 --max-attempts 5
```

`Core.kt` contains prompts and result parsing, `AssemblyLine.kt` reads and
routes the graph, and `Main.kt` runs machines and Git. Machines' results are
the last JSON line of their answers. The factory never reads the plan.

Optional real-agent examples require Pi and its login or provider API key:

```sh
cd factory
./gradlew cucumber -Ptags=@real-agent
```
