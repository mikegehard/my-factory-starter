package steps

import io.cucumber.java.en.Given
import io.cucumber.java.en.Then
import io.cucumber.java.en.When
import java.io.File
import java.nio.file.Files
import kotlin.test.assertTrue

class TargetSteps(private val context: FactoryContext) {
    @Then("the target has no uncommitted changes")
    fun cleanTarget() { context.cleanTarget() }

    @Given("the factory has staged and unstaged changes")
    fun unrelatedChanges() = with(context) {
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
    fun noTarget() = with(context) { chooseTarget = false }

    @Then("it reports that a target is required")
    fun targetError() = with(context) { assertTrue(exitCode != 0 && "a target is required" in output, output) }

    @Then("the factory's own files and unrelated uncommitted changes are as they were")
    fun unrelatedPreserved() = with(context) {
        kotlin.test.assertEquals(unrelatedSnapshot, unrelatedFiles())
        val selected = target
        target = workspace
        try {
            kotlin.test.assertEquals(stagedBefore, git("diff", "--cached", "--binary", "--", "factory", "unrelated.txt"))
            kotlin.test.assertEquals(unstagedBefore, git("diff", "--binary", "--", "factory", "unrelated.txt"))
        } finally { target = selected }
    }

    @Given("the target folder does not exist")
    fun missingFolder() = with(context) { target.deleteRecursively() }

    @Then("the target uses the containing repository")
    fun containingRepo() = with(context) {
        kotlin.test.assertEquals(workspace.canonicalPath, git("rev-parse", "--show-toplevel"))
        assertTrue(!File(target, ".git").exists())
        assertTrue(newCommits().all { hash -> files(hash).all { it.startsWith("target/") } })
    }

    @Given("the target is outside any Git repository")
    fun standalone() = with(context) {
        outside = Files.createTempDirectory("standalone-generation-").toFile()
        val oldTarget = target
        target = File(outside, "generation")
        oldTarget.copyRecursively(target)
    }

    @Then("the target is a Git repository")
    fun targetRepo() = with(context) { kotlin.test.assertEquals(target.canonicalPath, git("rev-parse", "--show-toplevel")) }

    @When("the factory builds the target {string} to completion")
    fun buildNamed(name: String) = with(context) {
        target = File(workspace, name)
        absoluteTarget = false
        runFactory()
        kotlin.test.assertEquals(0, exitCode, output)
        generations.putIfAbsent(name, snapshot(target) to git("log", "--format=%H", "--", "."))
    }

    @When("the factory builds the same target using its absolute path")
    fun buildAbsolute() = with(context) { absoluteTarget = true; runFactory(); kotlin.test.assertEquals(0, exitCode, output) }

    @Then("the target {string} is unchanged")
    fun unchanged(name: String) = with(context) {
        val selected = target
        target = File(workspace, name)
        try {
            kotlin.test.assertEquals(generations.getValue(name), snapshot(target) to git("log", "--format=%H", "--", "."))
        } finally { target = selected }
    }

    @Then("the targets {string} and {string} each have their own completed plan and committed work")
    fun separateTargets(first: String, second: String) = with(context) {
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
}
