package steps

import io.cucumber.java.en.Then
import io.cucumber.java.en.When
import kotlin.test.assertTrue

class OrchestrationSteps(private val context: FactoryContext) {
    @When("the factory runs one pass")
    fun runOnePass() { context.runOnePass() }

    @When("the factory runs to completion")
    fun runAll() { context.runAll() }

    @Then("the factory has stopped")
    fun stopped() = with(context) { assertTrue(exitCode >= 0, output) }

    @Then("there are no new commits")
    fun noCommits() = with(context) {
        assertTrue(newCommits().isEmpty(), "Unexpected commits: ${newCommits()}")
    }

    @Then("there is one new work commit")
    fun oneWorkCommit() = with(context) { kotlin.test.assertEquals(1, workCommits().size, output) }

    @Then("it contains the work for the first task")
    fun firstWork() = with(context) { assertTrue(files(workCommits().single()).any { it.endsWith("/alpha.txt") }) }

    @Then("it contains the work for the second task")
    fun secondWork() = with(context) { assertTrue(files(workCommits().single()).any { it.endsWith("/beta.txt") }) }

    @Then("there are three new work commits")
    fun threeCommits() = with(context) { kotlin.test.assertEquals(3, workCommits().size, output) }

    @Then("there are no new work commits")
    fun noWorkCommits() = with(context) { assertTrue(workCommits().isEmpty()) }
}
