package steps

import io.cucumber.java.en.Given
import io.cucumber.java.en.Then
import java.io.File
import kotlin.test.assertTrue

class AgentSteps(private val context: FactoryContext) {
    @Given("the agent plans the tasks alpha and beta, and does one task a pass")
    fun planningAgent() = with(context) {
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
    fun noHarness() = with(context) {
        harness = null
    }

    @Then("pi has been called")
    fun piCalled() = with(context) {
        val calls = File(workspace, "agent-calls")
        assertTrue(calls.exists() && "pi" in calls.readLines(), "Expected pi to be called. Factory output:\n$output")
    }

    @Then("the chosen agent has been called")
    fun chosenAgentCalled() = with(context) {
        val calls = File(workspace, "agent-calls")
        assertTrue(
            calls.exists() && checkNotNull(harness) in calls.readLines(),
            "Expected the chosen agent to be called. Factory output:\n$output"
        )
    }

    @Then("pi has not been called")
    fun piNotCalled() = with(context) {
        val calls = File(workspace, "agent-calls")
        assertTrue(
            !calls.exists() || "pi" !in calls.readLines(),
            "Expected pi not to be called. Factory output:\n$output"
        )
    }

    @Given("the agent cannot be run")
    fun missingAgent() = with(context) { harness = File(workspace, "missing-agent").absolutePath }

    @Then("it reports that it could not run the agent")
    fun agentError() = with(context) { assertTrue("could not run the agent" in output, output) }

    @Then("the plan has the tasks {string} and {string}, and no others")
    fun exactTasks(first: String, second: String) = with(context) {
        kotlin.test.assertEquals(listOf("- [ ] $first", "- [ ] $second"), File(target, ".factory/plan.md").readLines())
    }

    @Given("the agent writes a file called SENTINEL")
    fun sentinel() = with(context) { options["PRODUCT_FILE"] = "SENTINEL" }

    @Then("its only product file is SENTINEL")
    fun onlySentinel() = with(context) {
        kotlin.test.assertEquals(listOf("target/SENTINEL"), files(workCommits().single()).filter { !it.endsWith(".factory/plan.md") })
        kotlin.test.assertEquals("Work for alpha\n", File(target, "SENTINEL").readText())
    }

    @Then("the agent was pointed at the plan and at the seed")
    fun promptPaths() = with(context) {
        val prompt = File(workspace, "agent-prompt").readText()
        assertTrue(seed.canonicalPath in prompt, prompt)
        assertTrue(plan.canonicalPath in prompt, prompt)
    }

    @Then("the agent was asked for a result with the field {string}")
    fun promptResult(field: String) = with(context) {
        val prompt = File(workspace, "agent-prompt").readText()
        assertTrue(field in prompt && "JSON" in prompt, prompt)
    }

    @Given("the agent says {string} before its result")
    fun chatter(message: String) = with(context) { options["AGENT_CHAT"] = "{\"complete\": false}\n$message" }

    @Then("the agent has been called once")
    fun once() = with(context) { kotlin.test.assertEquals(1, File(workspace, "agent-calls").readLines().size) }

    @Given("the agent answers in prose, with no result")
    fun proseAnswer() = with(context) { options["PROSE_ONLY"] = "yes" }

    @Then("it reports that it could not read the agent's result")
    fun resultError() = with(context) { assertTrue(exitCode != 0 && "could not read the agent's result" in output, output) }

    @Then("no agent has been called")
    fun noCalls() = with(context) { assertTrue(!File(workspace, "agent-calls").exists()) }
}
