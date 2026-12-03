package steps

import io.cucumber.java.en.Given
import io.cucumber.java.en.Then
import java.io.File
import kotlin.test.assertTrue

class MachineSteps(private val context: FactoryContext) {
    @Given("the planner plans the tasks alpha and beta")
    fun plannerDouble() = with(context) {
        val script = checkNotNull(javaClass.getResource("/agents/machines.py")).readText()
        val agents = File(workspace, "agents").apply { mkdirs() }
        for (name in listOf("pi", "test-agent")) {
            File(agents, name).apply {
                writeText(script)
                setExecutable(true)
            }
        }
    }

    @Given("the doer does the next task in the plan")
    fun doer() { context.options["DOER_BEHAVIOR"] = "next" }

    @Given("the validator is always satisfied")
    fun satisfied() { context.options["VALIDATION"] = "always" }

    @Given("no harness is chosen for the validator")
    fun noValidatorHarness() = with(context) {
        for (name in listOf("planner", "doer", "validator", "plan-updater")) {
            val folder = File(workspace, "factory/assembly-lines/careful/machines/$name").apply { mkdirs() }
            File(folder, "machine.json").writeText(
                if (name == "validator") "{}" else """{"harness":"$harness"}"""
            )
        }
    }

    @Given("the doer's AGENTS.md says {string}")
    fun doerInstructions(text: String) { File(context.workspace, "factory/assembly-lines/careful/machines/doer/AGENTS.md").writeText(text) }

    @Given("the validator's AGENTS.md says {string}")
    fun validatorInstructions(text: String) { File(context.workspace, "factory/assembly-lines/careful/machines/validator/AGENTS.md").writeText(text) }

    @Then("the doer was given {string}")
    fun doerGiven(text: String) { assertTrue(context.instructions("doer").contains(text)) }

    @Then("it was not given {string}")
    fun validatorNotGiven(text: String) { assertTrue(!context.instructions("validator").contains(text)) }

    @Given("the doer has its own login")
    fun ownLogin() { File(context.workspace, "factory/assembly-lines/careful/machines/doer/auth.json").writeText("""{"test_login":"doer"}""") }

    @Given("the doer has no login")
    fun noLogin() { File(context.workspace, "factory/assembly-lines/careful/machines/doer/auth.json").delete() }

    @Given("there is an API key for the doer's provider")
    fun apiKey() { context.options["ANTHROPIC_API_KEY"] = "example-key" }

    @Given("there is no API key for the doer's provider")
    fun noApiKey() { context.options["ANTHROPIC_API_KEY"] = "" }

    @Then("the doer signed in with its own login")
    fun signedInWithLogin() {
        assertTrue(context.machineCalls("doer").last()["login"].toString() == "true")
        assertTrue(context.machineCalls("doer").last()["config"].toString().trim('"') ==
            File(context.workspace, "factory/assembly-lines/careful/machines/doer").canonicalPath)
    }

    @Then("the doer's login is ignored by Git")
    fun ignoredLogin() { assertTrue(context.git("check-ignore", "../factory/assembly-lines/careful/machines/doer/auth.json").isNotBlank()) }

    @Then("the doer signed in with the API key")
    fun signedInWithKey() {
        val call = context.machineCalls("doer").last()
        assertTrue(call["login"].toString() == "false" && call["api_key"].toString() == "true")
    }

    @Then("it reports that the doer cannot sign in")
    fun cannotSignIn() = with(context) { assertTrue(exitCode != 0 && "doer cannot sign in" in output, output) }

    @Given("no harness is chosen")
    fun noHarness() = with(context) {
        harness = null
    }

    @Then("pi has been called")
    fun piCalled() = with(context) {
        val calls = File(workspace, "agent-calls")
        assertTrue(calls.exists() && calls.readLines().any { "\"harness\": \"pi\"" in it }, "Expected pi to be called. Factory output:\n$output")
    }

    @Then("the doer's chosen harness has been called")
    fun chosenAgentCalled() = with(context) {
        val calls = File(workspace, "agent-calls")
        assertTrue(
            calls.exists() && machineCalls("doer").any { it["harness"]?.toString() == "\"${checkNotNull(harness)}\"" },
            "Expected the chosen agent to be called. Factory output:\n$output"
        )
    }

    @Then("pi has not been called")
    fun piNotCalled() = with(context) {
        val calls = File(workspace, "agent-calls")
        assertTrue(
            !calls.exists() || calls.readLines().none { "\"harness\": \"pi\"" in it },
            "Expected pi not to be called. Factory output:\n$output"
        )
    }

    @Given("the doer cannot be run")
    fun missingAgent() = with(context) { options["DOER_UNAVAILABLE"] = "yes" }

    @Then("it reports that it could not run the doer")
    fun agentError() = with(context) { assertTrue("could not run the doer" in output, output) }

    @Then("the plan has the tasks {string} and {string}, and no others")
    fun exactTasks(first: String, second: String) = with(context) {
        kotlin.test.assertEquals(listOf(first, second), File(target, ".factory/plan.md").readLines().filter { it.startsWith("- [") }.map { it.substring(6) })
    }

    @Given("the doer writes a file called SENTINEL")
    fun sentinel() = with(context) { options["PRODUCT_FILE"] = "SENTINEL" }

    @Then("its only product file is SENTINEL")
    fun onlySentinel() = with(context) {
        kotlin.test.assertEquals(listOf("target/SENTINEL"), files(workCommits().single()).filter { !it.endsWith(".factory/plan.md") })
        kotlin.test.assertEquals("Work for alpha\n", File(target, "SENTINEL").readText())
    }

    @Then("the doer was pointed at the plan and at the seed")
    fun promptPaths() = with(context) {
        val prompt = prompts("doer").last()
        assertTrue(seed.canonicalPath in prompt, prompt)
        assertTrue(plan.canonicalPath in prompt, prompt)
    }

    @Then("the planner was asked for a result with the field {string}")
    fun promptResult(field: String) = with(context) {
        val prompt = prompts("planner").last()
        assertTrue(field in prompt && "JSON" in prompt, prompt)
    }

    @Given("the validator says {string} before its result")
    fun chatter(message: String) = with(context) { options["AGENT_CHAT"] = message }

    @Given("the validator answers in prose, with no result")
    fun proseAnswer() = with(context) { options["PROSE_ONLY"] = "yes" }

    @Then("it reports that it could not read the validator's result")
    fun resultError() = with(context) { assertTrue(exitCode != 0 && "could not read the validator's result" in output, output) }

    @Then("no agent has been called")
    fun noCalls() = with(context) { assertTrue(!File(workspace, "agent-calls").exists()) }

    @Then("the validator was asked for a result with the fields {string} and {string}")
    fun validatorResult(first: String, second: String) = with(context) {
        val prompt = prompts("validator").last()
        assertTrue(first in prompt && second in prompt && "JSON" in prompt, prompt)
    }
}
