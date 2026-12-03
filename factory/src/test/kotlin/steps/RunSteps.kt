package steps

import io.cucumber.java.en.Given
import io.cucumber.java.en.When
import io.cucumber.java.en.Then
import java.io.File
import kotlin.test.assertTrue
import kotlin.test.assertEquals

class RunSteps(private val context: FactoryContext) {
    private data class Run(val target: File, val seed: File, val line: String)
    private val runs = mutableMapOf<String, Run>()

    @Given("the target has an assembly line {string} on which the doer's work is validated")
    fun careful(name: String) = createLine(name, true)

    @Given("the target has an assembly line {string} on which the doer goes straight to the planner")
    fun quick(name: String) = createLine(name, false)

    private fun createLine(name: String, validated: Boolean) = with(context) {
        val folder = File(target, ".assembly-lines/$name")
        if (!folder.exists()) File(workspace, "factory/assembly-lines/careful").copyRecursively(folder)
        File(folder, "assembly-line.dot").writeText("""
            digraph assembly_line {
              start -> planner
              planner -> doer [label="not complete"]
              planner -> finish [label="complete"]
              ${if (validated) "doer -> validator\nvalidator -> doer [label=\"not satisfied\"]\nvalidator -> planner [label=\"satisfied\"]" else "doer -> planner"}
            }
        """.trimIndent())
    }

    @Given("a run named {string}, on the {string} line, with that seed and target")
    fun named(name: String, line: String) = with(context) {
        runs[name] = Run(target, seed, line)
        select(name)
    }

    private fun select(name: String) = with(context) {
        val run = runs.getValue(name)
        target = run.target; seed = run.seed; lineName = run.line; runName = name
    }

    @When("the factory runs the {string} run")
    fun execute(name: String) {
        if (context.outside != null && name == context.runName) {
            runs[name] = runs.getValue(name).copy(target = context.target)
        }
        select(name); context.runFactory()
    }

    @Given("a plan for each run with three tasks of its own, none of them done")
    fun plans() {
        val selected = context.runName
        runs.keys.forEach { select(it); context.preparePlan("- [ ] alpha\n- [ ] beta\n- [ ] gamma\n") }
        select(selected)
    }

    @Given("on the {string} line, the doer's AGENTS.md says {string}")
    fun instructions(line: String, text: String) {
        File(context.target, ".assembly-lines/$line/machines/doer/AGENTS.md").writeText(text)
    }

    @Then("the validator was pointed at the run's folder")
    fun runPrompt() { assertTrue(context.runFolder.canonicalPath in context.prompts("validator").last()) }

    @Then("the run's folder has been committed in commits of its own")
    fun separateCommits() = with(context) {
        val prefix = runFolder.relativeTo(workspace).path + "/"
        val metadata = newCommits().filter { hash -> files(hash).any { it.startsWith(prefix) } }
        assertTrue(metadata.isNotEmpty())
        assertTrue(metadata.all { hash -> files(hash).all { it.startsWith(prefix) } })
    }

    @Then("the run's folder has no uncommitted changes")
    fun cleanRun() = with(context) { assertEquals("", git("status", "--porcelain", "--", runFolder.relativeTo(target).path)) }

    @Given("the validator has been taken out of the {string} line, so the doer goes straight to the planner")
    fun removeValidator(line: String) { createLine(line, false) }

    @Then("the validator was called for the {string} run")
    fun validated(name: String) { assertTrue(context.prompts("validator").any { "/runs/$name\n" in it }) }

    @Then("the validator was not called for the {string} run")
    fun unvalidated(name: String) { assertTrue(context.prompts("validator").none { "/runs/$name\n" in it }) }

    @Given("a new target, with a seed describing a game of Snake")
    fun snake() = with(context) {
        target = File(workspace, "snake").apply { mkdirs() }
        seed = File(workspace, "snake-seed.md").apply { writeText("Build Snake in the terminal.") }
    }

    @Given("the {string} line has been copied into the target")
    fun copyLine(name: String) = with(context) {
        val source = runs.values.first().target
        File(source, ".assembly-lines/$name").copyRecursively(File(target, ".assembly-lines/$name"))
        File(target, ".assembly-lines/$name/runs").deleteRecursively()
    }

    @Then("each target holds only its own run's work")
    fun targetWork() {
        runs.values.forEach { run ->
            assertTrue(File(run.target, "alpha.txt").isFile)
            assertTrue(File(run.target, "beta.txt").isFile)
            val folders = File(run.target, ".assembly-lines").walkTopDown().filter { it.name == "settings.json" }.toList()
            assertTrue(folders.all { it.parentFile.parentFile.parentFile.name == run.line })
            assertTrue(folders.all { it.parentFile.name in runs.filterValues { r -> r.target == run.target }.keys })
        }
    }

    @Given("{string} is misspelt {string} throughout the {string} line")
    fun misspelt(old: String, new: String, line: String) {
        val graph = File(context.target, ".assembly-lines/$line/assembly-line.dot")
        graph.writeText(graph.readText().replace(old, new))
    }

    @Then("the plan is plan.md in the {string} line's runs folder, under tetris")
    fun planLocation(line: String) {
        assertEquals(File(context.target, ".assembly-lines/$line/runs/tetris/plan.md"), context.plan)
        assertTrue(context.plan.isFile)
    }

    @Given("the {string} run has been started")
    fun started(name: String) {
        select(name)
        context.preparePlan("- [x] alpha\n- [x] beta\n")
        execute(name)
        assertEquals(0, context.exitCode, context.output)
    }

    @When("the factory runs the {string} run, given only its name and target")
    fun resume(name: String) {
        select(name)
        context.chooseSeed = false
        context.omitLine = true
        context.runFactory()
    }

    @Then("the validator has been called twice")
    fun twice() { assertEquals(2, context.invocationCalls("validator").size) }

    @When("the factory runs the {string} run on the {string} line")
    fun changedLine(name: String, line: String) { select(name); context.lineName = line; context.runFactory() }

    @Then("the factory refuses")
    fun refused() { assertTrue(context.exitCode != 0, context.output) }

    @Then("it says the {string} run already has a line")
    fun lineError(name: String) { assertTrue("$name run already has a line" in context.output, context.output) }

    @Then("each run has its own plan")
    fun ownPlans() {
        val plans = runs.map { (name, run) -> File(run.target, ".assembly-lines/${run.line}/runs/$name/plan.md") }
        assertEquals(plans.size, plans.toSet().size)
        assertTrue(plans.all { it.isFile })
    }
}
