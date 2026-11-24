package steps

import io.cucumber.java.After
import io.cucumber.java.en.Given
import io.cucumber.java.en.Then
import io.cucumber.java.en.When
import java.io.File
import java.nio.file.Files
import kotlin.test.assertTrue

class FactorySteps {
    private lateinit var workspace: File
    private lateinit var target: File
    private lateinit var seed: File
    private var harness: String? = "test-agent"
    private var absoluteTarget = true
    private var outside: File? = null
    private var unrelatedSnapshot = emptyMap<String, Int>()
    private var stagedBefore = ""
    private var unstagedBefore = ""
    private val generations = mutableMapOf<String, Pair<Map<String, Int>, String>>()
    private var chooseSeed = true
    private var chooseTarget = true
    private var all = false
    private var exitCode = -1
    private var output = ""
    private var before = emptyList<String>()
    private val options = mutableMapOf<String, String>()
    private val plan get() = File(target, ".factory/plan.md")

    private fun git(vararg args: String): String {
        val builder = ProcessBuilder(listOf("git") + args).directory(target.takeIf { it.isDirectory } ?: workspace)
            .redirectErrorStream(true)
        identity(builder)
        val process = builder.start()
        val result = process.inputStream.bufferedReader().readText().trim()
        check(process.waitFor() == 0) { result }
        return result
    }

    private fun identity(builder: ProcessBuilder) {
        builder.environment().putAll(mapOf(
            "GIT_AUTHOR_NAME" to "Factory test", "GIT_AUTHOR_EMAIL" to "factory@example.test",
            "GIT_COMMITTER_NAME" to "Factory test", "GIT_COMMITTER_EMAIL" to "factory@example.test"
        ))
    }

    private fun commits(): List<String> {
        val process = ProcessBuilder("git", "rev-list", "--all")
            .directory(target.takeIf { it.isDirectory } ?: workspace).redirectErrorStream(true).start()
        val result = process.inputStream.bufferedReader().readText()
        return if (process.waitFor() == 0) result.lines().filter { it.isNotBlank() } else emptyList()
    }
    private fun newCommits() = commits().filter { it !in before }
    private fun files(commit: String) = git("diff-tree", "--root", "--no-commit-id", "--name-only", "-r", commit)
        .lines().filter { it.isNotBlank() }
    private fun workCommits() = newCommits().filter { hash -> files(hash).any { !it.endsWith(".factory/plan.md") } }

    private fun preparePlan(text: String) {
        plan.parentFile.mkdirs()
        plan.writeText(text)
        git("add", "--", ".factory/plan.md")
        git("commit", "--quiet", "-m", "Existing plan", "--", ".factory/plan.md")
    }

    @Given("a copy of the factory")
    fun copyFactory() {
        workspace = Files.createTempDirectory("factory-example-").toFile()
        File("build/install/factory").copyRecursively(File(workspace, "factory"))
        File(workspace, "factory/bin/factory").setExecutable(true)
        val git = ProcessBuilder("git", "init", "--quiet")
            .directory(workspace).redirectErrorStream(true).start()
        val message = git.inputStream.bufferedReader().readText()
        check(git.waitFor() == 0) { message }
    }

    @Given("a new target")
    fun newTarget() {
        target = File(workspace, "target").apply { mkdirs() }
    }

    @Given("a seed describing a game of Tetris")
    fun tetrisSeed() {
        seed = File(workspace, "seed.md")
        seed.writeText("Build a game of Tetris in the terminal, started with npm start, within 24 rows.\n")
    }

    @Given("the agent plans the tasks alpha and beta, and does one task a pass")
    fun planningAgent() {
        val script = checkNotNull(javaClass.getResource("/agents/planning-agent.sh")).readText()
        val agents = File(workspace, "agents").apply { mkdirs() }
        for (name in listOf("pi", "test-agent")) {
            File(agents, name).apply {
                writeText(script)
                setExecutable(true)
            }
        }
    }

    @Given("no harness is chosen")
    fun noHarness() {
        harness = null
    }

    @When("the factory runs one pass")
    fun runOnePass() {
        before = commits()
        val command = mutableListOf(
            File(workspace, "factory/bin/factory").absolutePath,
        )
        if (chooseSeed) command.addAll(listOf("--seed", seed.relativeTo(workspace).path))
        if (chooseTarget) command.addAll(listOf("--target", if (absoluteTarget) target.absolutePath else target.relativeTo(workspace).path))
        if (all) command.add("--all")
        harness?.let { command.addAll(listOf("--harness", it)) }
        val builder = ProcessBuilder(command).directory(workspace).redirectErrorStream(true)
        builder.environment()["PATH"] = File(workspace, "agents").absolutePath + ":" + System.getenv("PATH")
        builder.environment()["AGENT_PROMPT"] = File(workspace, "agent-prompt").absolutePath
        builder.environment()["AGENT_CALLS"] = File(workspace, "agent-calls").absolutePath
        identity(builder)
        builder.environment().putAll(options)
        val capture = File(workspace, "factory-output")
        builder.redirectOutput(capture)
        val process = builder.start()
        if (!process.waitFor(30, java.util.concurrent.TimeUnit.SECONDS)) {
            process.toHandle().descendants().forEach { it.destroyForcibly() }
            process.destroyForcibly()
            error("Factory did not stop within 30 seconds")
        }
        exitCode = process.exitValue()
        output = capture.readText()
    }

    @Then("pi has been called")
    fun piCalled() {
        val calls = File(workspace, "agent-calls")
        assertTrue(calls.exists() && "pi" in calls.readLines(), "Expected pi to be called. Factory output:\n$output")
    }

    @Then("the chosen agent has been called")
    fun chosenAgentCalled() {
        val calls = File(workspace, "agent-calls")
        assertTrue(
            calls.exists() && checkNotNull(harness) in calls.readLines(),
            "Expected the chosen agent to be called. Factory output:\n$output"
        )
    }

    @Then("pi has not been called")
    fun piNotCalled() {
        val calls = File(workspace, "agent-calls")
        assertTrue(
            !calls.exists() || "pi" !in calls.readLines(),
            "Expected pi not to be called. Factory output:\n$output"
        )
    }

    @Given("the agent cannot be run")
    fun missingAgent() { harness = File(workspace, "missing-agent").absolutePath }

    @Given("no plan")
    fun noPlan() { File(target, ".factory/plan.md").delete() }

    @Then("it reports that it could not run the agent")
    fun agentError() { assertTrue("could not run the agent" in output, output) }

    @Then("there is no plan")
    fun absentPlan() { assertTrue(!File(target, ".factory/plan.md").exists()) }

    @Then("there are no new commits")
    fun noCommits() {
        assertTrue(newCommits().isEmpty(), "Unexpected commits: ${newCommits()}")
    }

    @Then("the plan has the tasks {string} and {string}, and no others")
    fun exactTasks(first: String, second: String) {
        kotlin.test.assertEquals(listOf("- [ ] $first", "- [ ] $second"), File(target, ".factory/plan.md").readLines())
    }

    @Given("a plan with three tasks, none of them done")
    fun threeTasks() { options["FINAL_UPDATE"] = "yes"; preparePlan("- [ ] alpha\n- [ ] beta\n- [ ] gamma\n") }

    @Given("the agent writes a file called SENTINEL")
    fun sentinel() { options["PRODUCT_FILE"] = "SENTINEL" }

    @Then("there is one new work commit")
    fun oneWorkCommit() { kotlin.test.assertEquals(1, workCommits().size, output) }

    @Then("its only product file is SENTINEL")
    fun onlySentinel() {
        kotlin.test.assertEquals(listOf("target/SENTINEL"), files(workCommits().single()).filter { !it.endsWith(".factory/plan.md") })
        kotlin.test.assertEquals("Work for alpha\n", File(target, "SENTINEL").readText())
    }

    @Then("the agent was pointed at the plan and at the seed")
    fun promptPaths() {
        val prompt = File(workspace, "agent-prompt").readText()
        assertTrue(seed.canonicalPath in prompt, prompt)
        assertTrue(plan.canonicalPath in prompt, prompt)
    }

    @Then("the agent was asked for a result with the field {string}")
    fun promptResult(field: String) {
        val prompt = File(workspace, "agent-prompt").readText()
        assertTrue(field in prompt && "JSON" in prompt, prompt)
    }

    @Given("a plan in which every task is done")
    fun donePlan() { preparePlan("- [x] alpha\n- [x] beta\n") }

    @Given("the agent says {string} before its result")
    fun chatter(message: String) { options["AGENT_CHAT"] = "{\"complete\": false}\n$message" }

    @When("the factory runs to completion")
    fun runAll() { all = true; runOnePass() }

    @Then("the agent has been called once")
    fun once() { kotlin.test.assertEquals(1, File(workspace, "agent-calls").readLines().size) }

    @Then("the factory has stopped")
    fun stopped() { assertTrue(exitCode >= 0, output) }

    @Then("the plan shows the first task as done")
    fun firstDone() { assertTrue(plan.readLines().first() == "- [x] alpha") }

    @Then("the plan shows the other two as not done")
    fun othersUndone() { kotlin.test.assertEquals(listOf("- [ ] beta", "- [ ] gamma"), plan.readLines().drop(1)) }

    @Then("it contains the work for the first task")
    fun firstWork() { assertTrue(files(workCommits().single()).any { it.endsWith("/alpha.txt") }) }

    @Given("a plan whose first task is done")
    fun firstAlreadyDone() { preparePlan("- [x] alpha\n- [ ] beta\n- [ ] gamma\n") }

    @Then("it contains the work for the second task")
    fun secondWork() { assertTrue(files(workCommits().single()).any { it.endsWith("/beta.txt") }) }

    @Then("the plan shows every task as done")
    fun allDone() { assertTrue(plan.readLines().isNotEmpty() && plan.readLines().all { it.startsWith("- [x] ") }, plan.readText()) }

    @Then("there are three new work commits")
    fun threeCommits() { kotlin.test.assertEquals(3, workCommits().size, output) }

    @Given("the agent answers in prose, with no result")
    fun proseAnswer() { options["PROSE_ONLY"] = "yes" }

    @Then("it reports that it could not read the agent's result")
    fun resultError() { assertTrue(exitCode != 0 && "could not read the agent's result" in output, output) }

    @Given("no seed is chosen")
    fun noSeedChosen() { chooseSeed = false }

    @Given("the seed has been deleted")
    fun deleteSeed() { seed.delete() }

    @Then("it reports that there is no seed")
    fun seedError() { assertTrue(exitCode != 0 && "there is no seed" in output, output) }

    @Then("no agent has been called")
    fun noCalls() { assertTrue(!File(workspace, "agent-calls").exists()) }

    @Then("there is a plan")
    fun hasPlan() { assertTrue(plan.isFile, output) }

    @Then("the plan shows every task as not done")
    fun allUndone() { assertTrue(plan.readLines().isNotEmpty() && plan.readLines().all { it.startsWith("- [ ] ") }) }

    @Then("there are no new work commits")
    fun noWorkCommits() { assertTrue(workCommits().isEmpty()) }

    @Then("the committed plan matches the plan on disk")
    fun committedPlan() {
        kotlin.test.assertEquals(plan.readText().trimEnd(), git("show", "HEAD:./.factory/plan.md"))
    }

    @Then("the target has no uncommitted changes")
    fun cleanTarget() { kotlin.test.assertEquals("", git("status", "--porcelain", "--", ".")) }

    @Then("the plan still has those three tasks")
    fun sameTasks() { kotlin.test.assertEquals(listOf("alpha", "beta", "gamma"), plan.readLines().map { it.substring(6) }) }

    @Then("the plan is .factory\\/plan.md in the target")
    fun planLocation() { assertTrue(plan.isFile, output) }

    @Then("there is no plan in the factory's folder")
    fun noFactoryPlan() { assertTrue(!File(workspace, "factory/.factory/plan.md").exists()) }

    @Then("the plan shows the first two tasks as done")
    fun firstTwoDone() { kotlin.test.assertEquals(listOf("- [x] alpha", "- [x] beta", "- [ ] gamma"), plan.readLines()) }

    @Given("the agent keeps its plan in prose")
    fun prosePlan() { options["PROSE_PLAN"] = "yes" }

    @Then("the work for alpha and beta has been committed")
    fun proseWork() {
        kotlin.test.assertEquals(setOf("target/alpha.txt", "target/beta.txt"),
            workCommits().flatMap { files(it) }.filter { !it.endsWith(".factory/plan.md") }.toSet())
        cleanTarget()
    }

    private fun snapshot(folder: File): Map<String, Int> = folder.walkTopDown()
        .onEnter { it.name != ".git" }.filter { it.isFile }
        .associate { it.relativeTo(folder).path to it.readBytes().contentHashCode() }

    private fun unrelatedFiles(): Map<String, Int> = snapshot(File(workspace, "factory")) +
        listOf("unrelated.txt", "untracked.txt").associateWith { File(workspace, it).readBytes().contentHashCode() }

    @Given("the factory has staged and unstaged changes")
    fun unrelatedChanges() {
        File(workspace, "factory/notes.txt").writeText("Factory original\n")
        File(workspace, "unrelated.txt").writeText("Original\n")
        git("add", "--", "../factory/notes.txt", "../unrelated.txt")
        git("commit", "--quiet", "-m", "Existing unrelated files", "--", "../factory/notes.txt", "../unrelated.txt")
        File(workspace, "unrelated.txt").writeText("Staged\n")
        git("add", "--", "../unrelated.txt")
        File(workspace, "unrelated.txt").appendText("Unstaged\n")
        File(workspace, "factory/notes.txt").appendText("Student edits\n")
        File(workspace, "untracked.txt").writeText("Untracked\n")
        unrelatedSnapshot = unrelatedFiles()
        stagedBefore = git("diff", "--cached", "--binary", "--", "../factory", "../unrelated.txt")
        unstagedBefore = git("diff", "--binary", "--", "../factory", "../unrelated.txt")
    }

    @Given("no target is chosen")
    fun noTarget() { chooseTarget = false }

    @Then("it reports that a target is required")
    fun targetError() { assertTrue(exitCode != 0 && "a target is required" in output, output) }

    @Then("the factory's own files and unrelated uncommitted changes are as they were")
    fun unrelatedPreserved() {
        kotlin.test.assertEquals(unrelatedSnapshot, unrelatedFiles())
        val selected = target
        target = workspace
        try {
            kotlin.test.assertEquals(stagedBefore, git("diff", "--cached", "--binary", "--", "factory", "unrelated.txt"))
            kotlin.test.assertEquals(unstagedBefore, git("diff", "--binary", "--", "factory", "unrelated.txt"))
        } finally { target = selected }
    }

    @Given("the target folder does not exist")
    fun missingFolder() { target.deleteRecursively() }

    @Then("the target uses the containing repository")
    fun containingRepo() {
        kotlin.test.assertEquals(workspace.canonicalPath, git("rev-parse", "--show-toplevel"))
        assertTrue(!File(target, ".git").exists())
        assertTrue(newCommits().all { hash -> files(hash).all { it.startsWith("target/") } })
    }

    @Given("the target is outside any Git repository")
    fun standalone() {
        outside = Files.createTempDirectory("standalone-generation-").toFile()
        target = File(outside, "generation")
    }

    @Then("the target is a Git repository")
    fun targetRepo() { kotlin.test.assertEquals(target.canonicalPath, git("rev-parse", "--show-toplevel")) }

    @When("the factory builds the target {string} to completion")
    fun buildNamed(name: String) {
        target = File(workspace, name)
        absoluteTarget = false
        runAll()
        kotlin.test.assertEquals(0, exitCode, output)
        generations.putIfAbsent(name, snapshot(target) to git("log", "--format=%H", "--", "."))
    }

    @When("the factory builds the same target using its absolute path")
    fun buildAbsolute() { absoluteTarget = true; runAll(); kotlin.test.assertEquals(0, exitCode, output) }

    @Then("the target {string} is unchanged")
    fun unchanged(name: String) {
        val selected = target
        target = File(workspace, name)
        try {
            kotlin.test.assertEquals(generations.getValue(name), snapshot(target) to git("log", "--format=%H", "--", "."))
        } finally { target = selected }
    }

    @Then("the targets {string} and {string} each have their own completed plan and committed work")
    fun separateTargets(first: String, second: String) {
        val selected = target
        for (name in listOf(first, second)) {
            target = File(workspace, name)
            allDone()
            committedPlan()
            cleanTarget()
            for (task in listOf("alpha", "beta")) {
                kotlin.test.assertEquals("Work for $task\n", File(target, "$task.txt").readText())
                assertTrue(git("log", "--format=%H", "--", "$task.txt").isNotBlank())
            }
        }
        target = selected
    }

    @After
    fun cleanUp() {
        if (::workspace.isInitialized) workspace.deleteRecursively()
        outside?.deleteRecursively()
    }
}
