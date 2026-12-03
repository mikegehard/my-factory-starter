package steps

import io.cucumber.java.en.Then
import io.cucumber.java.en.When
import kotlin.test.assertTrue

class OrchestrationSteps(private val context: FactoryContext) {
    @When("the factory runs")
    fun runFactory() { context.runFactory() }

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

    @Then("there are two new work commits")
    fun twoCommits() = with(context) { kotlin.test.assertEquals(2, workCommits().size, output) }

    @Then("each new work commit contains the work for one task")
    fun oneTaskPerCommit() = with(context) {
        val products = workCommits().map { hash -> files(hash).filterNot { it.contains(".assembly-lines/") } }
        assertTrue(products.all { it.size == 1 }, products.toString())
        kotlin.test.assertEquals(setOf("alpha.txt", "beta.txt", "gamma.txt"),
            products.flatten().map { it.substringAfterLast('/') }.toSet())
    }

    @Then("no new commit contains the work for the first task")
    fun firstTaskUnchanged() = with(context) {
        assertTrue(newCommits().none { hash -> files(hash).any { it.endsWith("/alpha.txt") } })
    }

    @Then("the validator has not been called")
    fun noValidator() { assertTrue(context.machineCalls("validator").isEmpty(), context.output) }

    @Then("the planner was called before the doer")
    fun plannerFirst() = with(context) {
        val roles = java.io.File(workspace, "agent-calls").readLines().map {
            kotlinx.serialization.json.Json.parseToJsonElement(it).let { value ->
                (value as kotlinx.serialization.json.JsonObject).getValue("role").toString().trim('"')
            }
        }
        assertTrue(roles.indexOf("planner") >= 0 && roles.indexOf("planner") < roles.indexOf("doer"), roles.toString())
    }

    @Then("there are no new work commits")
    fun noWorkCommits() = with(context) { assertTrue(workCommits().isEmpty()) }
}
