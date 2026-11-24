package factory

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull

internal data class Options(
    val target: String,
    val seed: String,
    val harness: String,
    val all: Boolean,
    val lens: String,
    val maxAttempts: Int
)
internal data class ValidationResult(val satisfied: Boolean, val findings: JsonArray)
internal data class PlannerResult(val json: String, val complete: Boolean)

internal fun parseOptions(args: List<String>): Result<Options> = runCatching {
    fun option(name: String): String? = args.indexOf(name).takeIf { it >= 0 }
        ?.let { args.getOrNull(it + 1)?.takeUnless { value -> value.startsWith("--") } }

    Options(
        target = requireNotNull(option("--target")) { "a target is required" },
        seed = requireNotNull(option("--seed")) { "there is no seed" },
        harness = option("--harness") ?: "pi",
        all = "--all" in args,
        lens = option("--lens") ?: "testability",
        maxAttempts = option("--max-attempts")?.let {
            requireNotNull(it.toIntOrNull()?.takeIf { count -> count > 0 }) { "max-attempts must be a positive integer" }
        } ?: 3
    )
}

internal fun plannerPrompt(seedPath: String, planPath: String, completed: Boolean): String = """
    Machine: planner
    Phase: ${if (completed) "complete" else "prepare"}
    Read the seed at $seedPath. Keep your plan at $planPath.
    If no plan exists, write a few tasks from the seed without doing product work.
    ${if (completed) "The current task's work has been committed. Mark that task done, including its resolved subtasks." else "If a plan exists, report its status without changing it or doing product work."}
    Do not change product files or run Git staging or commits.
    End with one line of JSON containing the boolean field "complete": true only when no task remains.
""".trimIndent()

internal fun doerPrompt(seedPath: String, planPath: String, findings: JsonArray): String = """
    Machine: doer
    Read the seed at $seedPath and the plan at $planPath.
    Do the first unfinished task in the plan in this target.
    Record each validator finding as a subtask of that task, fix it, and mark the subtask resolved.
    Do not add top-level tasks for findings. Leave the parent task unfinished for the planner.
    Do not stage or commit anything. End with one line of JSON describing the work you did.
    Findings:
    $findings
""".trimIndent()

internal fun validatorPrompt(lens: String, work: String): String {
    val guidance = if (lens == "testability")
        "Look for game logic coupled to the terminal, uncontrolled time or randomness, or state that cannot be observed without elaborate setup. Explain what is difficult to test."
    else "Evaluate the changes against the chosen lens."
    return """
    Machine: validator
    Review the current task's changes using this lens: $lens.
    $guidance
    Report concrete findings with file locations.
    Avoid requests based only on style or speculative future needs.
    Review only the changes supplied below; do not recheck earlier committed tasks.
    You may inspect the changed files, but change neither the plan nor the product files.
    Do not stage or commit anything. Only report your verdict.
    End with one line of JSON with boolean "satisfied" and array "findings"; use an empty array when satisfied.
    Current task's changes:
""".trimIndent() + "\n$work"
}

internal fun parseValidationResult(answer: String): Result<ValidationResult> = runCatching {
    val error = "could not read the validator's result"
    val result = requireNotNull(lastJsonLine(answer)?.value as? JsonObject) { error }
    val satisfied = requireNotNull(booleanField(result, "satisfied")) { error }
    val findings = requireNotNull(result["findings"] as? JsonArray) { error }
    ValidationResult(satisfied, findings)
}

internal fun parsePlannerResult(answer: String): Result<PlannerResult> = runCatching {
    val error = "could not read the planner's result"
    val result = requireNotNull(lastJsonLine(answer)) { error }
    val complete = requireNotNull(booleanField(result.value, "complete")) { error }
    PlannerResult(result.text, complete)
}

private data class JsonLine(val text: String, val value: JsonElement)

private fun lastJsonLine(answer: String): JsonLine? = answer.lineSequence().mapNotNull { line ->
    runCatching { Json.parseToJsonElement(line) }.getOrNull()?.let { JsonLine(line, it) }
}.lastOrNull()

private fun booleanField(value: JsonElement, field: String): Boolean? = ((value as? JsonObject)?.get(field) as? JsonPrimitive)
    ?.takeUnless { it.isString }?.booleanOrNull
