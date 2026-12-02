package factory

import java.io.File
import java.io.IOException
import kotlinx.serialization.json.JsonArray
import kotlin.system.exitProcess

fun main(args: Array<String>) {
    val options = parseOptions(args.toList()).getOrElse { fail(it.message.orEmpty()) }
    val target = File(options.target).canonicalFile
    val seed = File(options.seed).canonicalFile.takeIf { it.isFile } ?: fail("there is no seed")
    val machines = listOf("planner", "doer", "validator").associateWith { loadMachine(it) }
    machines.values.forEach { it.checkLogin() }
    prepareTarget(target)
    do {
        val result = runPass(target, seed, machines, options.maxAttempts)
        println(result.toJson())
        if (result.isComplete) {
            println("factory stopped")
            break
        }
    } while (options.all)
}

private fun runPass(target: File, seed: File, machines: Map<String, Machine>, maxAttempts: Int): PlannerResult {
    val decision = preparePlan(target, seed, machines.getValue("planner"))

    val result = when (decision) {
        PlannerResult.WorkRemaining -> workUntilAccepted(target, seed, machines, maxAttempts)
        PlannerResult.PlanCreated, PlannerResult.PlanComplete -> decision
    }
    commitTarget(target)
    return result
}

private fun workUntilAccepted(
    target: File,
    seed: File,
    machines: Map<String, Machine>,
    maxAttempts: Int
): PlannerResult {
    var findings = JsonArray(emptyList())
    for (attempt in 1..maxAttempts) {
        runDoer(target, seed, machines.getValue("doer"), findings)
        val review = runValidator(target, machines.getValue("validator"))

        when (review) {
            ValidationResult.Satisfied -> {
                commitTarget(target)
                return recordAcceptedWork(target, seed, machines.getValue("planner"))
            }
            is ValidationResult.Rejected -> {
                findings = review.findings
                System.err.println("Validator findings: $findings")
                recordFindings(target, seed, machines.getValue("planner"), findings)
            }
        }
    }
    fail("pass hit its limit ($maxAttempts attempts)")
}

private fun preparePlan(target: File, seed: File, planner: Machine): PlannerResult =
    runPlanner(target, seed, planner, PlannerEvent.InspectPlan)

private fun recordAcceptedWork(target: File, seed: File, planner: Machine): PlannerResult =
    runPlanner(target, seed, planner, PlannerEvent.WorkAccepted)

private fun recordFindings(target: File, seed: File, planner: Machine, findings: JsonArray) {
    // Record feedback for the same unfinished task; the caller continues its retry loop.
    runPlanner(target, seed, planner, PlannerEvent.WorkRejected(findings))
}

private fun runPlanner(target: File, seed: File, machine: Machine, event: PlannerEvent): PlannerResult {
    val plan = File(target, ".factory/plan.md")
    val answer = callAgent(target, machine, plannerPrompt(seed.path, plan.path, event))
    return parsePlannerResult(answer).getOrElse { fail(it.message.orEmpty()) }
}

private fun runDoer(target: File, seed: File, machine: Machine, findings: JsonArray) {
    val plan = File(target, ".factory/plan.md")
    callAgent(target, machine, doerPrompt(seed.path, plan.path, findings))
}

private fun runValidator(target: File, machine: Machine): ValidationResult {
    val answer = callAgent(target, machine, validatorPrompt(currentWork(target)))
    return parseValidationResult(answer).getOrElse { fail(it.message.orEmpty()) }
}

private fun currentWork(target: File): String {
    val paths = arrayOf(".", ":(exclude).factory/plan.md")
    val tracked = checkedGit(target, "diff", "HEAD", "--", *paths)
    val untracked = checkedGit(target, "ls-files", "--others", "--exclude-standard", "-z", "--", *paths)
        .split('\u0000').filter { it.isNotEmpty() }
    return tracked + untracked.joinToString("\n") { path ->
        git(target, "diff", "--no-index", "--", "/dev/null", path).output
    }
}

private fun fail(message: String): Nothing {
    System.err.println(message)
    exitProcess(1)
}

private fun prepareTarget(target: File) {
    target.mkdirs()
    if (git(target, "rev-parse", "--show-toplevel").exitCode != 0) checkedGit(target, "init", "--quiet")
}

private data class Machine(val name: String, val folder: File, val harness: String, val model: String?, val provider: String) {
    val login get() = File(folder, if (harness == "claude") ".credentials.json" else "auth.json")
    val key get() = when (harness) {
        "codex" -> "CODEX_API_KEY"
        "claude" -> "ANTHROPIC_API_KEY"
        else -> provider.uppercase() + "_API_KEY"
    }

    fun checkLogin() {
        if (!login.isFile && System.getenv(key).isNullOrBlank()) fail("$name cannot sign in")
    }
}

private fun loadMachine(name: String): Machine {
    val home = File(System.getenv("FACTORY_HOME")
        ?: File(object {}.javaClass.protectionDomain.codeSource.location.toURI()).parentFile.parentFile.path)
    val folder = File(home, "machines/$name").canonicalFile
    val config = kotlinx.serialization.json.Json.parseToJsonElement(File(folder, "machine.json").readText())
        as kotlinx.serialization.json.JsonObject
    fun field(key: String) = (config[key] as? kotlinx.serialization.json.JsonPrimitive)?.content
    val harness = field("harness") ?: "pi"
    val model = field("model")?.takeIf { it.isNotBlank() }
    if (harness == "pi" && field("provider") != null && model == null) {
        fail("$name: pi provider configuration requires a model in machine.json")
    }
    return Machine(name, folder, harness, model, field("provider") ?: "anthropic")
}

private fun callAgent(target: File, machine: Machine, prompt: String): String {
    val command = mutableListOf(machine.harness)
    val environment = mutableMapOf<String, String>()
    when (machine.harness) {
        "claude" -> {
            environment["CLAUDE_CONFIG_DIR"] = machine.folder.path
            command.addAll(listOf("-p", "--setting-sources", "user"))
        }
        "codex" -> {
            environment["CODEX_HOME"] = machine.folder.path
            command.addAll(listOf("exec", "--skip-git-repo-check", "-c", "project_doc_max_bytes=0"))
        }
        else -> {
            environment["PI_CODING_AGENT_DIR"] = machine.folder.path
            command.addAll(listOf("-p", "--no-session", "--no-context-files",
                "--append-system-prompt", File(machine.folder, "AGENTS.md").path))
            if (machine.harness == "pi" && machine.model != null) command.addAll(listOf("--provider", machine.provider))
        }
    }
    machine.model?.let { command.addAll(listOf("--model", it)) }
    command.add(prompt)
    val process = try {
        val builder = ProcessBuilder(command).directory(target)
            .redirectError(ProcessBuilder.Redirect.INHERIT)
        builder.environment().putAll(environment)
        builder.start()
    } catch (e: IOException) {
        fail("could not run the ${machine.name}: ${e.message}")
    }
    process.outputStream.close()
    val answer = process.inputStream.bufferedReader().readText()
    if (process.waitFor() != 0) fail("could not run the ${machine.name}")
    return answer
}

private fun commitTarget(target: File) {
    checkedGit(target, "add", "--", ".")
    when (git(target, "diff", "--cached", "--quiet", "--", ".").exitCode) {
        0 -> Unit
        1 -> checkedGit(target, "commit", "--quiet", "-m", "Factory pass", "--", ".")
        else -> fail("could not inspect target changes")
    }
}

private data class CommandResult(val exitCode: Int, val output: String)

private fun git(target: File, vararg command: String): CommandResult {
    val process = ProcessBuilder(listOf("git") + command).directory(target)
        .redirectErrorStream(true).start()
    val output = process.inputStream.bufferedReader().readText()
    return CommandResult(process.waitFor(), output)
}

private fun checkedGit(target: File, vararg command: String): String {
    val result = git(target, *command)
    if (result.exitCode != 0) fail(result.output)
    return result.output
}
