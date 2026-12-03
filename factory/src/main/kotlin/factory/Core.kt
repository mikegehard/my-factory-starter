package factory

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull

internal data class Options(
    val target: String,
    val seed: String?,
    val run: String,
    val line: String?,
    val maxAttempts: Int
)
internal sealed interface ValidationResult {
    data object Satisfied : ValidationResult
    data class Rejected(val findings: JsonArray) : ValidationResult
}
internal fun ValidationResult.toJson(): JsonObject = kotlinx.serialization.json.buildJsonObject {
    put("satisfied", JsonPrimitive(this@toJson is ValidationResult.Satisfied))
    put("findings", (this@toJson as? ValidationResult.Rejected)?.findings ?: JsonArray(emptyList()))
}

internal fun parseOptions(args: List<String>): Result<Options> = runCatching {
    fun option(name: String): String? = args.indexOf(name).takeIf { it >= 0 }
        ?.let { args.getOrNull(it + 1)?.takeUnless { value -> value.startsWith("--") } }

    Options(
        target = requireNotNull(option("--target")) { "a target is required" },
        seed = option("--seed"),
        run = requireNotNull(option("--run")) { "a run is required" },
        line = option("--line"),
        maxAttempts = option("--max-attempts")?.let {
            requireNotNull(it.toIntOrNull()?.takeIf { count -> count > 0 }) { "max-attempts must be a positive integer" }
        } ?: 3
    )
}

internal fun plannerPrompt(seedPath: String, planPath: String): String = """
    Machine: planner
    Read the seed at $seedPath and the plan at $planPath.
    End with one JSON line containing boolean "complete".
""".trimIndent()

internal fun planUpdaterPrompt(planPath: String, validation: ValidationResult): String = """
    Machine: plan-updater
    Record the validation result in the plan at $planPath.
    Validation: ${validation.toJson()}
    End with one JSON line containing boolean "recorded".
""".trimIndent()

internal fun doerPrompt(seedPath: String, planPath: String, findings: JsonArray): String = """
    Machine: doer
    Read the seed at $seedPath and the plan at $planPath.
    End with one line of JSON describing the work you did.
    Findings:
    $findings
""".trimIndent()

internal fun validatorPrompt(work: String, field: String = "satisfied"): String = """
    Machine: validator
    End with one line of JSON with boolean "$field" and array "findings"; use an empty array when $field is true.
    Current task's changes:
""".trimIndent() + "\n$work"

internal fun parseValidationResult(answer: String, field: String = "satisfied"): Result<ValidationResult> = runCatching {
    val error = "could not read the validator's result"
    val result = requireNotNull(lastJsonLine(answer) as? JsonObject) { error }
    val satisfied = requireNotNull(booleanField(result, field)) { error }
    val findings = requireNotNull(result["findings"] as? JsonArray) { error }
    if (satisfied) {
        require(findings.isEmpty()) { error }
        ValidationResult.Satisfied
    } else ValidationResult.Rejected(findings)
}

internal fun lastJsonLine(answer: String): JsonElement? = answer.lineSequence().mapNotNull { line ->
    runCatching { Json.parseToJsonElement(line) }.getOrNull()
}.lastOrNull()

internal fun booleanField(value: JsonElement, field: String): Boolean? = ((value as? JsonObject)?.get(field) as? JsonPrimitive)
    ?.takeUnless { it.isString }?.booleanOrNull
