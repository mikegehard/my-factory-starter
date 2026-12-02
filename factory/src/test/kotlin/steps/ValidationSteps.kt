package steps

import io.cucumber.java.en.Given
import io.cucumber.java.en.Then
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class ValidationSteps(private val context: FactoryContext) {
    @Given("the factory allows at most three attempts at a task")
    fun threeAttempts() { context.extraArgs.addAll(listOf("--max-attempts", "3")) }

    @Given("the validator is never satisfied")
    fun neverSatisfied() { context.options["VALIDATION"] = "never" }

    @Given("the validator is not satisfied the first time")
    fun retry() { context.options["VALIDATION"] = "retry" }

    @Then("the doer has been called once")
    fun once() { assertEquals(1, context.machineCalls("doer").size) }

    @Then("the doer has been called twice")
    fun twice() { assertEquals(2, context.machineCalls("doer").size) }

    @Then("the doer has been called three times")
    fun threeTimes() { assertEquals(3, context.machineCalls("doer").size) }

    @Then("the doer has been called four times")
    fun fourTimes() { assertEquals(4, context.machineCalls("doer").size) }

    @Then("the doer has not been called")
    fun noDoer() { assertTrue(context.machineCalls("doer").isEmpty()) }

    @Then("it reports that a task hit its limit")
    fun limit() = with(context) {
        assertTrue(exitCode != 0 && "task hit its limit" in output, output)
        assertTrue(plan.readText().contains("- [ ] alpha"))
        assertTrue(java.io.File(target, "alpha.txt").isFile, "Failed work should remain available")
    }

    @Then("the validator was given the work for the second task")
    fun secondTask() = with(context) {
        assertTrue(prompts("validator").any { "Work for beta" in it })
    }

    @Then("it was not given the work for the first task")
    fun notFirstTask() = with(context) {
        assertTrue(prompts("validator").none { "Work for alpha" in it || "alpha.txt" in it })
    }

    @Given("the validator's lens is testability")
    fun testability() { RealAgentSteps(context).setLens("testability") }

    @Then("the validator was given {string}")
    fun lens(lens: String) {
        assertTrue(context.instructions("validator").contains(lens))
    }

    @Then("the doer was given the validator's findings")
    fun feedback() = with(context) {
        assertTrue(prompts("doer").any { "Clock cannot be controlled in tests." in it })
        assertTrue(plan.readText().contains("- [x] alpha\n  - [x] Clock cannot be controlled in tests."))
    }
}
