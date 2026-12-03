package steps

import io.cucumber.java.en.Then
import io.cucumber.java.en.Given
import java.io.File
import kotlinx.serialization.json.*
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class PlanWorkflowSteps(private val context: FactoryContext) {
    private fun calls() = File(context.workspace, "agent-calls").readLines()
        .map { Json.parseToJsonElement(it).jsonObject }
    private fun role(call: JsonObject) = call.getValue("role").jsonPrimitive.content
    private fun plan(call: JsonObject, whenRead: String) = call.getValue("plan_$whenRead").jsonPrimitive.content

    @Given("the validator rejects the first two attempts of every task")
    fun rejectTwice() { context.options["REJECTIONS_PER_TASK"] = "2" }

    @Then("each task is accepted on its third attempt")
    fun attemptBudget() {
        assertEquals(0, context.exitCode, context.output)
        val tasks = context.machineCalls("doer").map {
            plan(it, "before").lines().first { line -> line.startsWith("- [ ] ") }.substring(6)
        }
        assertEquals(listOf("alpha", "alpha", "alpha", "beta", "beta", "beta", "gamma", "gamma", "gamma"), tasks)
        val reviews = context.prompts("plan-updater").map {
            Json.parseToJsonElement(it.substringAfter("Validation: ").lineSequence().first()).jsonObject
                .getValue("satisfied").jsonPrimitive.boolean
        }
        assertEquals(List(3) { listOf(false, false, true) }.flatten(), reviews)
        context.allDone()
    }

    @Then("the planner creates the initial plan before the doer runs")
    fun createsPlan() {
        val calls = calls()
        val planner = calls.first { role(it) == "planner" }
        assertEquals(JsonNull, planner["plan_before"])
        assertTrue(planner["plan_after"] != JsonNull, planner.toString())
        assertTrue(calls.indexOf(planner) < calls.indexOfFirst { role(it) == "doer" })
        context.machineCalls("planner").drop(1).forEach {
            assertEquals(it["plan_before"], it["plan_after"], "Planner changed an existing plan")
        }
    }

    @Then("the doer receives the planner's written plan")
    fun writtenPlan() {
        assertEquals(plan(context.machineCalls("planner").first(), "after"),
            plan(context.machineCalls("doer").first(), "before"))
    }

    @Then("the planner preserves the existing plan")
    fun preservesPlan() {
        val planners = context.machineCalls("planner")
        assertTrue(planners.isNotEmpty(), context.output)
        planners.forEach { assertEquals(it["plan_before"], it["plan_after"], "Planner changed an existing plan") }
    }

    @Then("the plan updater has not been called")
    fun noUpdates() { assertTrue(context.machineCalls("plan-updater").isEmpty(), context.output) }

    @Then("the second run calls only the planner")
    fun completedRun() {
        assertEquals(0, context.exitCode, context.output)
        assertEquals(listOf("planner"), calls().drop(context.callsBeforeRun).map { role(it) })
    }

    @Then("work continues from the existing plan")
    fun resume() {
        assertEquals(0, context.exitCode, context.output)
        assertEquals("- [ ] alpha\n- [ ] beta\n- [ ] gamma\n", plan(context.machineCalls("doer").first(), "before"))
        context.allDone()
        context.cleanTarget()
    }

    @Then("the plan updater adds the findings to the current task before the next doer runs")
    fun recordsBeforeRetry() {
        val calls = calls()
        val firstReview = calls.indexOfFirst { role(it) == "validator" }
        assertEquals("plan-updater", role(calls[firstReview + 1]))
        val retry = calls.drop(firstReview + 2).first { role(it) == "doer" }
        val recorded = plan(calls[firstReview + 1], "after")
        assertTrue("- [ ] alpha\n  - [ ] Clock cannot be controlled in tests." in recorded, recorded)
        assertEquals(recorded, plan(retry, "before"))
        context.machineCalls("planner").forEach { assertEquals(it["plan_before"], it["plan_after"], "Completion check edited the plan") }
    }

    @Then("the next doer receives those unfinished subtasks")
    fun pendingFeedback() {
        val retry = plan(context.machineCalls("doer")[1], "before")
        assertTrue("  - [ ] Clock cannot be controlled in tests." in retry, retry)
    }

    @Then("the work is committed before the plan updater marks it done")
    fun acceptedRecording() {
        val records = context.machineCalls("plan-updater")
        assertEquals(3, records.size)
        records.forEach { call ->
            assertEquals(JsonPrimitive(true), call["work_committed"], "Plan updater ran before work was committed")
            val before = plan(call, "before").lines().first { it.startsWith("- [ ] ") }
            assertTrue(before.replace("- [ ]", "- [x]") in plan(call, "after"))
        }
        context.committedPlan()
        context.cleanTarget()
    }

    @Then("the next doer works on the next unfinished task")
    fun nextTask() {
        assertEquals(listOf("alpha", "beta", "gamma"), context.machineCalls("doer").map {
            plan(it, "before").lines().first { line -> line.startsWith("- [ ] ") }.substring(6)
        })
    }

    @Then("the plan updater adds the final findings to the plan before the factory stops")
    fun finalFeedback() {
        assertTrue(context.exitCode != 0 && "task hit its limit" in context.output, context.output)
        val calls = calls()
        assertEquals("plan-updater", role(calls.last()))
        assertEquals(1, context.machineCalls("plan-updater").size)
        assertTrue("  - [ ] Clock cannot be controlled in tests." in context.plan.readText())
        assertEquals(context.plan.readText(), plan(calls.last(), "after"))
    }
}
