# Kotlin factory

Requires JDK 21 and Git; the test doubles also require Python 3.

Run the homework suite without real agents:

```sh
cd factory
./gradlew test
```

Fetched acceptance criteria live in `spec/features/`; additional local
scenarios live in `src/test/resources/features/`. Test machines live in
`src/test/resources/agents/`, outside the factory implementation.

## Homework 005: runs and targets

Each target holds its lines in `.assembly-lines/<line>/`: the graph,
`machines/`, and `runs/<name>/`. Each run keeps `settings.json`, `plan.md`,
and whatever notes, artifacts or logs its machines produce. The factory
stores no run state in its own folder and never reads the plan.

The previous careful line has moved to `tetris/tetris-005/.assembly-lines/`.
A quick line is also provided, with validation removed. Each line has its
own machine configuration and ignored login files, copied with the line.
Both currently use the existing plan-updater workflow: the planner creates
and checks the plan, and the updater records rejected findings or marks
accepted work done. Lines may also route accepted work directly to the
planner; the factory tells it when the task has been committed.

From the repository root:

```sh
bin/factory --check-line tetris/tetris-005/.assembly-lines/careful
bin/factory --run tetris --target tetris/tetris-005 --line careful --seed tetris/spec.md
bin/factory --run tetris --target tetris/tetris-005
npm --prefix tetris/tetris-005 start
```

The first invocation saves the line and absolute seed path. Later invocations
need only the target and run name. A different line or seed is refused.
Use `--max-attempts 5` to change the per-task retry budget for an invocation.

Work commits include only the selected target's product files. Run state
is committed separately, including when an invocation fails. Other lines,
runs, machine configuration and unrelated staged changes are left alone.

To build a different seed, write `snake/spec.md`, then copy a line without
its runs:

```sh
mkdir -p snake/snake1/.assembly-lines
cp -r tetris/tetris-005/.assembly-lines/quick snake/snake1/.assembly-lines/
rm -rf snake/snake1/.assembly-lines/quick/runs
bin/factory --run snake --target snake/snake1 --line quick --seed snake/spec.md
```

Machines use Pi by default or the harness in their `machine.json`. Each
uses its own instructions, login and model configuration. When specifying
a Pi provider, also supply its model. Machine logins are ignored by Git.

Optional real-agent examples require Pi and a login or provider API key:

```sh
cd factory
./gradlew cucumber -Ptags=@real-agent
```

`Core.kt` contains prompts and result parsing, `AssemblyLine.kt` reads and
routes the graph, and `Main.kt` resolves runs and drives machines and Git.
