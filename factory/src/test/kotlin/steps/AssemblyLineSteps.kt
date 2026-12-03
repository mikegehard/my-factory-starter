package steps

import io.cucumber.java.en.Given
import io.cucumber.java.en.When
import io.cucumber.java.en.Then
import java.io.File
import kotlinx.serialization.json.*
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class AssemblyLineSteps(private val context: FactoryContext) {
    private val line get() = File(context.target, ".assembly-lines/careful/assembly-line.dot")

    @Given("this assembly line:")
    fun line(text: String) { line.parentFile.mkdirs(); line.writeText(text) }

    @Given("the validator has been taken out, so the doer goes straight to the planner")
    fun withoutValidator() {
        val next = if ("\"plan-updater\" ->" in line.readText()) "\"plan-updater\"" else "planner"
        line.writeText(line.readText()
            .replace("doer -> validator", "doer -> $next")
            .lineSequence().filterNot { it.trimStart().startsWith("validator ->") }.joinToString("\n"))
        File(line.parentFile, "machines/validator").deleteRecursively()
    }

    @Given("{string} is misspelt {string} throughout the assembly line")
    fun misspelt(original: String, replacement: String) { line.writeText(line.readText().replace(original, replacement)) }

    @Given("the edge from validator to planner has been taken out")
    fun removeExit() { line.writeText(line.readLines().filterNot { "validator -> planner" in it }.joinToString("\n")) }

    @When("the factory reads the assembly line")
    fun readLine() {
        val process = ProcessBuilder(File(context.workspace, "factory/bin/factory").absolutePath, "--check-line", line.parentFile.absolutePath)
            .directory(context.workspace).redirectErrorStream(true).start()
        context.output = process.inputStream.bufferedReader().readText()
        context.exitCode = process.waitFor()
    }

    @Then("the first rejected review routes directly to the doer")
    fun directRetry() {
        val roles = File(context.workspace, "agent-calls").readLines().map {
            Json.parseToJsonElement(it).jsonObject.getValue("role").jsonPrimitive.content
        }
        assertEquals(listOf("planner", "doer", "validator", "doer", "validator", "plan-updater"), roles.take(6))
        assertTrue("Clock cannot be controlled in tests." in context.prompts("doer")[1])
    }

    @Then("it accepts it")
    fun accepted() { assertEquals(0, context.exitCode, context.output) }

    @Then("it refuses it")
    fun refused() { assertTrue(context.exitCode != 0, context.output) }

    @Then("it reports that it has no machine called {string}")
    fun missingMachine(name: String) { assertTrue("no machine called \"$name\"" in context.output, context.output) }

    @Then("it reports that finish cannot be reached from validator")
    fun cannotFinish() { assertTrue("finish cannot be reached from validator" in context.output, context.output) }

    @Given("the edges from validator are labelled {string} and {string}")
    fun labels(positive: String, negative: String) {
        // An unconditional validator edge can be split into the two result routes.
        val graph = line.readLines().flatMap { edge ->
            if (edge.trimStart().startsWith("validator ->") && "label=" !in edge) {
                listOf("$edge [label=\"satisfied\"]", "$edge [label=\"not satisfied\"]")
            } else listOf(edge)
        }.joinToString("\n")
        line.writeText(graph.replace("not satisfied", negative).replace("\"satisfied\"", "\"$positive\""))
    }

    @Then("it reports that the result of validator has no field {string}")
    fun missingField(field: String) {
        assertTrue(context.exitCode != 0 && "result of validator has no field \"$field\"" in context.output, context.output)
    }
}
