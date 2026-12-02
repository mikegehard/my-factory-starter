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
    val maxAttempts: Int
)
internal sealed interface ValidationResult {
    data object Satisfied : ValidationResult
    data class Rejected(val findings: JsonArray) : ValidationResult
}
internal sealed interface PlannerEvent {
    data object InspectPlan : PlannerEvent
    data class WorkRejected(val findings: JsonArray) : PlannerEvent
    data object WorkAccepted : PlannerEvent
}
internal sealed interface PlannerResult {
    val isComplete: Boolean get() = this == PlanComplete

    data object PlanCreated : PlannerResult
    data object WorkRemaining : PlannerResult
    data object PlanComplete : PlannerResult
}

internal fun PlannerResult.toJson(): JsonObject = kotlinx.serialization.json.buildJsonObject {
    put("complete", JsonPrimitive(this@toJson.isComplete))
    put("action", JsonPrimitive(when (this@toJson) {
        PlannerResult.PlanCreated -> "plan-created"
        PlannerResult.WorkRemaining -> "do-task"
        PlannerResult.PlanComplete -> "stop"
    }))
}

internal fun PlannerEvent.toJson(): JsonObject = kotlinx.serialization.json.buildJsonObject {
    when (val event = this@toJson) {
        PlannerEvent.InspectPlan -> put("type", JsonPrimitive("InspectPlan"))
        is PlannerEvent.WorkRejected -> {
            put("type", JsonPrimitive("WorkRejected"))
            put("findings", event.findings)
        }
        PlannerEvent.WorkAccepted -> put("type", JsonPrimitive("WorkAccepted"))
    }
}

internal fun parseOptions(args: List<String>): Result<Options> = runCatching {
    fun option(name: String): String? = args.indexOf(name).takeIf { it >= 0 }
        ?.let { args.getOrNull(it + 1)?.takeUnless { value -> value.startsWith("--") } }

    Options(
        target = requireNotNull(option("--target")) { "a target is required" },
        seed = requireNotNull(option("--seed")) { "there is no seed" },
        maxAttempts = option("--max-attempts")?.let {
            requireNotNull(it.toIntOrNull()?.takeIf { count -> count > 0 }) { "max-attempts must be a positive integer" }
        } ?: 3
    )
}

internal fun plannerPrompt(seedPath: String, planPath: String, event: PlannerEvent): String = """
    Machine: planner
    Event: ${event.toJson()}
    Read the seed at $seedPath. Keep your plan at $planPath.
    End with one line of JSON containing boolean "complete" and "action": "plan-created", "do-task", or "stop".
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

internal fun parsePlannerResult(answer: String): Result<PlannerResult> = runCatching {
    val error = "could not read the planner's result"
    val result = requireNotNull(lastJsonLine(answer)) { error }
    val complete = requireNotNull(booleanField(result, "complete")) { error }
    val action = ((result as? JsonObject)?.get("action") as? JsonPrimitive)?.content
    val outcome = when (action) {
        "plan-created" -> PlannerResult.PlanCreated
        "do-task" -> PlannerResult.WorkRemaining
        "stop" -> PlannerResult.PlanComplete
        else -> throw IllegalArgumentException(error)
    }
    require(complete == outcome.isComplete) { error }
    outcome
}

internal fun lastJsonLine(answer: String): JsonElement? = answer.lineSequence().mapNotNull { line ->
    runCatching { Json.parseToJsonElement(line) }.getOrNull()
}.lastOrNull()

internal fun booleanField(value: JsonElement, field: String): Boolean? = ((value as? JsonObject)?.get(field) as? JsonPrimitive)
    ?.takeUnless { it.isString }?.booleanOrNull
