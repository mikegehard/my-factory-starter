# Kotlin factory

Requires JDK 21. The Gradle wrapper downloads Gradle on its first run.

From this folder, run the homework examples without calling real agents:

```sh
./gradlew test
```

To select only the optional real-agent examples:

```sh
./gradlew cucumber -Ptags=@real-agent
```

Step definitions belong in `src/test/kotlin/steps/`, in package `steps`.
The feature files in `spec/features/` are the tests; do not edit them.

From the repository root, run the factory:

```sh
bin/factory --seed tetris/spec.md --target tetris/tetris-001
```

Each invocation asks the agent to write a plan or do its next task, then commits
only the selected target's work and `.factory/plan.md`. Add `--all` to keep
running until the agent reports `{"complete": true}`. The factory reads the
agent's last JSON result; it never reads the plan itself.

The default agent is `pi`, invoked with `-p` and the prompt. Use
`--harness /path/to/agent` to choose another compatible command.

To build and play the first practice generation from the repository root:

```sh
bin/factory --seed tetris/spec.md --target tetris/tetris-001 --all
npm --prefix tetris/tetris-001 start
```

The regular suite uses external test agents in temporary repositories. The
optional `@real-agent` scenarios still require step definitions for running
and inspecting the real game; the commands above are the manual exercise.
This iteration does not validate the generated work.
