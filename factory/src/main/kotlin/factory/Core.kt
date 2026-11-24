package factory

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull

internal data class Options(val target: String, val seed: String, val harness: String, val all: Boolean)
internal data class AgentResult(val json: String, val complete: Boolean)

internal fun parseOptions(args: List<String>): Result<Options> = runCatching {
    fun option(name: String): String? = args.indexOf(name).takeIf { it >= 0 }
        ?.let { args.getOrNull(it + 1)?.takeUnless { value -> value.startsWith("--") } }

    Options(
        target = requireNotNull(option("--target")) { "a target is required" },
        seed = requireNotNull(option("--seed")) { "there is no seed" },
        harness = option("--harness") ?: "pi",
        all = "--all" in args
    )
}

internal fun buildPrompt(seedPath: String, planPath: String): String = """
    Read the seed at $seedPath. Keep your plan at $planPath.
    If there is no plan, write a few tasks from the seed without doing product work.
    Otherwise do the first unfinished task in this target and mark it done in the plan.
    If no tasks remain, report completion.
    End with one line of JSON containing the boolean field "complete" and, if you did a task, "task".
""".trimIndent()

internal fun parseAgentResult(answer: String): Result<AgentResult> = runCatching {
    val error = "could not read the agent's result"
    val result = requireNotNull(lastJsonLine(answer)) { error }
    val complete = requireNotNull(completion(result.value)) { error }
    AgentResult(result.text, complete)
}

private data class JsonLine(val text: String, val value: JsonElement)

private fun lastJsonLine(answer: String): JsonLine? = answer.lineSequence().mapNotNull { line ->
    runCatching { Json.parseToJsonElement(line) }.getOrNull()?.let { JsonLine(line, it) }
}.lastOrNull()

private fun completion(value: JsonElement): Boolean? = ((value as? JsonObject)?.get("complete") as? JsonPrimitive)
    ?.takeUnless { it.isString }?.booleanOrNull
