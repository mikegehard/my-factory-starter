# Kotlin factory

Requires JDK 21 and Git; the test doubles also require Python 3.
The Gradle wrapper downloads Gradle on its first run.

Run the homework examples without calling real agents:

```sh
cd factory
./gradlew test
```

Fetched acceptance criteria live in `spec/features/`; local regression
features live in `src/test/resources/features/`. Step definitions share one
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
`assembly-lines/careful/machines/<name>/`. All three currently use Pi. When
naming a Pi provider explicitly, also supply a model. Each machine receives
its own instructions and runs in the target, isolated from other instruction
files. Only the target's files are staged and committed.

The default graph sends both accepted and rejected reviews to the planner.
The planner alone edits the plan: `InspectPlan` creates or inspects it,
`WorkRejected(findings)` records unfinished subtasks, and `WorkAccepted`
marks committed work done. A rejected review returns through the planner to
the doer; it neither completes the task nor commits rejected work. This
makes the feedback handoff explicit in the graph. The doer implements the
next task without editing the plan. The validator reviews current changes
through the lens **clarity of intent and workflow**.

To run without a validator, replace the doer/validator edges with
`doer -> planner` and remove the validator edges. The factory loads and
checks login only for machines named by the graph.

The factory still owns the attempt limit, defaulting to three attempts per
task. Rejected findings are printed and recorded in the plan before stopping,
including on the final attempt. Rerunning the same target resumes its plan:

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
