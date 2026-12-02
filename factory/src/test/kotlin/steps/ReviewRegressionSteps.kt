package steps

import io.cucumber.java.en.Given
import io.cucumber.java.en.Then
import io.cucumber.java.en.When
import java.io.File
import kotlinx.serialization.json.*
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class ReviewRegressionSteps(private val context: FactoryContext) {
    private var doerCallsBeforeResume = 0

    @Given("the planner answers with this result")
    fun plannerAnswer(result: String) { context.options["PLANNER_RESULT"] = result }

    @Given("the validator answers with this result")
    fun validatorAnswer(result: String) { context.options["VALIDATOR_RESULT"] = result }

    @Then("the factory reports an unreadable planner result")
    fun unreadablePlanner() {
        assertTrue(context.exitCode != 0 && "could not read the planner's result" in context.output, context.output)
    }

    @Given("the validator returns a distinct finding on every attempt")
    fun distinctFindings() {
        context.options["VALIDATION"] = "never"
        context.options["VALIDATOR_FINDINGS"] = """["Inject the clock before testing"]"""
        context.options["NUMBER_FINDINGS"] = "yes"
    }

    @Given("the attempt limit is {int}")
    fun limit(attempts: Int) { context.extraArgs.addAll(listOf("--max-attempts", attempts.toString())) }

    private fun finding(review: Int) = "Inject the clock before testing (review $review)"

    @Then("the final finding from review {int} is reported")
    fun finalFinding(review: Int) {
        assertTrue(finding(review) in context.output,
            "The operator needs the final review to understand why the pass stopped.\n${context.output}")
    }

    @When("the validator is satisfied and the factory resumes")
    fun resume() {
        doerCallsBeforeResume = context.machineCalls("doer").size
        context.options["VALIDATION"] = "always"
        context.runFactory()
        assertEquals(0, context.exitCode, context.output)
    }

    @Then("the resumed work addresses the final finding from review {int}")
    fun resumedFinding(review: Int) {
        val call = context.machineCalls("doer").drop(doerCallsBeforeResume).first()
        val plan = call.getValue("plan_before").jsonPrimitive.content
        assertTrue("  - [ ] ${finding(review)}" in plan, "The resumed task lost the final review:\n$plan")
        val product = context.git("show", "HEAD:./alpha.txt")
        assertTrue("Resolved: ${finding(review)}" in product, "The resumed work did not address the finding:\n$product")
        assertTrue("  - [x] ${finding(review)}" in context.plan.readText(), context.plan.readText())
    }

    @Then("the next task starts without findings")
    fun nextTask() {
        assertEquals(0, context.exitCode, context.output)
        assertTrue(File(context.target, "beta.txt").isFile, "The factory did not advance to the next task")
        assertEquals("Work for beta", context.git("show", "HEAD:./beta.txt"),
            "Feedback from the completed task leaked into the next task")
    }

    @Then("the target has no uncommitted retry state")
    fun cleanTarget() { context.cleanTarget() }

    private fun event(call: JsonObject) = Json.parseToJsonElement(
        call.getValue("prompt").jsonPrimitive.content.substringAfter("Event: ").lineSequence().first()
    ).jsonObject

    @Then("the planner receives inspection, rejection, and acceptance in order")
    fun plannerEvents() {
        assertEquals(0, context.exitCode, context.output)
        val calls = File(context.workspace, "agent-calls").readLines().map { Json.parseToJsonElement(it).jsonObject }
        assertEquals(listOf("planner", "doer", "validator", "planner", "doer", "validator", "planner"),
            calls.take(7).map { it.getValue("role").jsonPrimitive.content })
        val events = context.machineCalls("planner").take(3).map { event(it) }
        assertEquals(listOf("InspectPlan", "WorkRejected", "WorkAccepted"),
            events.map { it.getValue("type").jsonPrimitive.content })
        assertEquals(JsonArray(listOf(JsonPrimitive("Clock cannot be controlled in tests."))),
            events[1].getValue("findings"))
        val retry = context.machineCalls("doer")[1].getValue("plan_before").jsonPrimitive.content
        assertTrue("  - [ ] Clock cannot be controlled in tests." in retry, retry)
        assertTrue("  - [x] Clock cannot be controlled in tests." in context.plan.readText())
    }

    @Then("only the planner changes the plan")
    fun plannerOwnsPlan() {
        assertTrue(context.machineCalls("planner").any { it["plan_before"] != it["plan_after"] })
        for (role in listOf("doer", "validator")) {
            val calls = context.machineCalls(role)
            assertTrue(calls.isNotEmpty(), "$role was never called")
            calls.forEach { assertEquals(it["plan_before"], it["plan_after"], "$role edited the plan") }
        }
    }

    @Then("the last finding is an unfinished subtask in the plan")
    fun pendingSubtask() {
        assertTrue("- [ ] alpha\n  - [ ] ${finding(1)}" in context.plan.readText(), context.plan.readText())
    }

    private fun configurePi(provider: String, model: String?) {
        for (role in listOf("planner", "doer", "validator")) {
            File(context.workspace, "factory/assembly-lines/careful/machines/$role/machine.json").writeText(buildJsonObject {
                put("harness", "pi")
                put("provider", provider)
                model?.let { put("model", it) }
            }.toString())
        }
    }

    @Given("pi is configured with provider {string} and model {string}")
    fun providerAndModel(provider: String, model: String) { configurePi(provider, model) }

    @Given("pi is configured with provider {string} without a model")
    fun providerOnly(provider: String) { configurePi(provider, null) }

    private fun calls() = listOf("planner", "doer", "validator").flatMap { context.machineCalls(it) }

    private fun argument(call: JsonObject, flag: String): String? {
        val args = call.getValue("args").jsonArray.map { it.jsonPrimitive.content }
        val index = args.indexOf(flag)
        return if (index < 0) null else args.getOrNull(index + 1)
    }

    @Then("every pi call selects provider {string} and model {string}")
    fun configuredSelection(provider: String, model: String) {
        assertEquals(0, context.exitCode, context.output)
        for (role in listOf("planner", "doer", "validator")) {
            val calls = context.machineCalls(role)
            assertTrue(calls.isNotEmpty(), "$role was never called")
            calls.forEach {
                assertEquals(provider, argument(it, "--provider"))
                assertEquals(model, argument(it, "--model"))
            }
        }
    }

    @Then("pi selects provider {string} or the factory reports an unsupported configuration")
    fun providerNotIgnored(provider: String) {
        val calls = calls()
        // Pi requires --provider and --model together. Rejecting incomplete configuration
        // before invoking agents is also valid; silently falling back is not.
        val rejected = context.exitCode != 0 && calls.isEmpty() &&
            "provider" in context.output.lowercase() && "model" in context.output.lowercase()
        val selected = context.exitCode == 0 && calls.isNotEmpty() &&
            calls.all { argument(it, "--provider") == provider }
        assertTrue(rejected || selected,
            "Provider $provider was silently ignored. Calls: $calls\nOutput:\n${context.output}")
    }
}
