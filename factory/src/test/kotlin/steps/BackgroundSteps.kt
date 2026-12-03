package steps

import io.cucumber.java.en.Given
import java.io.File
import java.nio.file.Files

class BackgroundSteps(private val context: FactoryContext) {
    @Given("a copy of the factory")
    fun copyFactory() = with(context) {
        workspace = Files.createTempDirectory("factory-example-").toFile()
        File("build/install/factory").copyRecursively(File(workspace, "factory"))
        File(workspace, "factory/bin/factory").setExecutable(true)
        val template = File("../tetris/tetris-005/.assembly-lines/careful")
        template.walkTopDown().filter { it.isFile && it.name in setOf("assembly-line.dot", "AGENTS.md", "machine.json", ".gitignore") }
            .forEach { source ->
                val destination = File(workspace, "factory/assembly-lines/careful/${source.relativeTo(template).path}")
                destination.parentFile.mkdirs()
                source.copyTo(destination)
            }
        for (name in listOf("planner", "doer", "validator", "plan-updater")) {
            val folder = File(workspace, "factory/assembly-lines/careful/machines/$name").apply { mkdirs() }
            File(folder, "machine.json").writeText("""{"harness":"test-agent","provider":"anthropic"}""")
            File(folder, "AGENTS.md").writeText(if (name == "validator") "Review through the lens: testability." else "You are the $name.")
            File(folder, ".gitignore").writeText("*\n!.gitignore\n!AGENTS.md\n!machine.json\n")
            File(folder, "auth.json").writeText("{}")
        }
        val git = ProcessBuilder("git", "init", "--quiet")
            .directory(workspace).redirectErrorStream(true).start()
        val message = git.inputStream.bufferedReader().readText()
        check(git.waitFor() == 0) { message }
    }

    @Given("a new target")
    fun newTarget() = with(context) {
        target = File(workspace, "target").apply { mkdirs() }
        File(workspace, "factory/assembly-lines").copyRecursively(File(target, ".assembly-lines"))
    }

    @Given("a new target, with a seed describing a game of Tetris")
    fun targetAndSeed() { newTarget(); tetrisSeed() }

    @Given("a seed describing a game of Tetris")
    fun tetrisSeed() = with(context) {
        seed = File(workspace, "seed.md")
        seed.writeText("Build a game of Tetris in the terminal, started with npm start, within 24 rows.\n")
    }
}
