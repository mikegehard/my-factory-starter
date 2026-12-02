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
    val all: Boolean,
    val maxAttempts: Int
)
internal data class ValidationResult(val satisfied: Boolean, val findings: JsonArray)
internal sealed interface PlannerEvent {
    data object InspectPlan : PlannerEvent
    data class WorkRejected(val findings: JsonArray) : PlannerEvent
    data object WorkAccepted : PlannerEvent
}
internal enum class PlannerAction(val value: String) {
    PlanCreated("plan-created"), DoTask("do-task"), Stop("stop")
}
internal data class PlannerResult(val json: String, val complete: Boolean, val action: PlannerAction)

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
        all = "--all" in args,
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

internal fun validatorPrompt(work: String): String = """
    Machine: validator
    End with one line of JSON with boolean "satisfied" and array "findings"; use an empty array when satisfied.
    Current task's changes:
""".trimIndent() + "\n$work"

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
    val actionValue = ((result.value as? JsonObject)?.get("action") as? JsonPrimitive)?.content
    val action = requireNotNull(PlannerAction.entries.find { it.value == actionValue }) { error }
    require(complete == (action == PlannerAction.Stop)) { error }
    PlannerResult(result.text, complete, action)
}

private data class JsonLine(val text: String, val value: JsonElement)

private fun lastJsonLine(answer: String): JsonLine? = answer.lineSequence().mapNotNull { line ->
    runCatching { Json.parseToJsonElement(line) }.getOrNull()?.let { JsonLine(line, it) }
}.lastOrNull()

private fun booleanField(value: JsonElement, field: String): Boolean? = ((value as? JsonObject)?.get(field) as? JsonPrimitive)
    ?.takeUnless { it.isString }?.booleanOrNull
