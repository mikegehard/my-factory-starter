package factory

import java.io.File
import java.io.IOException
import kotlinx.serialization.json.*
import kotlin.system.exitProcess

fun main(args: Array<String>) {
    try {
        if ("--check-line" in args) {
            val folder = File(args[args.indexOf("--check-line") + 1])
            readAssemblyLine(folder)
            println("assembly line accepted")
            return
        }
        val options = parseOptions(args.toList()).getOrThrow()
        val target = File(options.target).canonicalFile
        val lines = File(target, ".assembly-lines")
        val existing = lines.listFiles().orEmpty().map { File(it, "runs/${options.run}") }
            .singleOrNull { File(it, "settings.json").isFile }
        val saved = existing?.let { Json.parseToJsonElement(File(it, "settings.json").readText()).jsonObject }
        val lineName = saved?.getValue("line")?.jsonPrimitive?.content ?: requireNotNull(options.line) { "a line is required" }
        require(options.line == null || options.line == lineName) { "${options.run} run already has a line" }
        val seed = File(saved?.getValue("seed")?.jsonPrimitive?.content
            ?: requireNotNull(options.seed) { "there is no seed" }).canonicalFile
        require(options.seed == null || File(options.seed).canonicalFile == seed) { "${options.run} run already has a seed" }
        require(seed.isFile) { "there is no seed" }
        val line = readAssemblyLine(File(lines, lineName))
        val machines = line.machines.associateWith { loadMachine(it, line.folder) }
        machines.values.forEach { it.checkLogin() }
        prepareTarget(target)
        val run = File(line.folder, "runs/${options.run}")
        run.mkdirs()
        File(run, "settings.json").writeText(buildJsonObject {
            put("line", lineName); put("seed", seed.path)
        }.toString() + "\n")
        try {
            runAssemblyLine(target, seed, line, machines, options.maxAttempts, run)
        } finally {
            commitPaths(target, arrayOf(run.relativeTo(target).path), "Factory run ${options.run}")
        }
        println("factory stopped")
    } catch (e: Exception) {
        System.err.println(e.message)
        exitProcess(1)
    }
}

private fun runAssemblyLine(
    target: File,
    seed: File,
    line: AssemblyLine,
    machines: Map<String, Machine>,
    maxAttempts: Int,
    run: File
) {
    var node = line.next("start", JsonObject(emptyMap()))
    var validation: ValidationResult? = null
    var attempts = 0
    var plannerAccepted = false
    val plan = File(run, "plan.md")

    while (node != "finish") {
        val machine = machines.getValue(node)
        val fields = line.fields(node)
        val result = when (node) {
            "planner" -> {
                println("Running planner: ensuring plan and checking completion")
                val creatingPlan = !plan.isFile
                val completion = if (plannerAccepted)
                    "\nThe previous task has been committed. Mark it done before checking completion." else ""
                val result = readResult(node, callAgent(target, machine, run,
                    plannerPrompt(seed.path, plan.path) + completion, fields))
                if (booleanField(result, "complete") == null) fail("could not read the planner's result")
                if (creatingPlan) commitPaths(target, arrayOf(run.relativeTo(target).path), "Factory run plan")
                plannerAccepted = false
                println(result)
                result
            }
            "doer" -> {
                if (attempts >= maxAttempts) fail("task hit its limit ($maxAttempts attempts)")
                attempts++
                println("Running doer: attempt $attempts/$maxAttempts")
                val findings = (validation as? ValidationResult.Rejected)?.findings ?: JsonArray(emptyList())
                validation = null
                readResult(node, callAgent(target, machine, run, doerPrompt(seed.path, plan.path, findings), fields))
            }
            "validator" -> {
                println("Running validator: attempt $attempts/$maxAttempts")
                val field = fields.firstOrNull() ?: "satisfied"
                val answer = callAgent(target, machine, run, validatorPrompt(currentWork(target), field), fields)
                val result = readResult(node, answer)
                if (field != "satisfied" && result[field] == null) {
                    fail("result of $node has no field \"$field\"")
                }
                val review = parseValidationResult(answer, field).getOrElse { fail(it.message.orEmpty()) }
                validation = review
                when (review) {
                    ValidationResult.Satisfied -> println("Validation satisfied")
                    is ValidationResult.Rejected -> System.err.println("Validator findings: ${review.findings}")
                }
                result
            }
            "plan-updater" -> {
                // A line without validation accepts the doer's work unchecked.
                val review = validation ?: ValidationResult.Satisfied
                val accepted = review is ValidationResult.Satisfied
                println("Running plan-updater: ${if (accepted) "accepted" else "rejected"} review ($attempts/$maxAttempts)")
                if (accepted) commitTarget(target)
                val result = acknowledgedResult(node,
                    callAgent(target, machine, run, planUpdaterPrompt(plan.path, review), fields), "recorded")
                println("Validation recorded in plan")
                if (accepted) {
                    attempts = 0
                    validation = null
                } else if (attempts >= maxAttempts) {
                    fail("task hit its limit ($maxAttempts attempts)")
                }
                result
            }
            else -> {
                println("Running $node")
                readResult(node, callAgent(target, machine, run, """
                    Machine: $node
                    Read the seed at ${seed.path} and the plan at ${plan.path}.
                    End with one line of JSON containing boolean fields: ${fields.joinToString()}.
                """.trimIndent(), fields))
            }
        }
        val next = line.next(node, result)
        if (next == "planner" && node != "start" && node != "plan-updater") {
            commitTarget(target)
            plannerAccepted = true
            attempts = 0
            validation = null
        }
        node = next
    }
}

private fun acknowledgedResult(machine: String, answer: String, field: String): JsonObject {
    val result = readResult(machine, answer)
    if (booleanField(result, field) != true) fail("could not read the ${machine}'s result")
    return result
}

private fun readResult(machine: String, answer: String): JsonObject =
    lastJsonLine(answer) as? JsonObject ?: fail("could not read the ${machine}'s result")

private fun currentWork(target: File): String {
    val paths = arrayOf(".", ":(exclude).assembly-lines/**")
    val tracked = checkedGit(target, "diff", "HEAD", "--", *paths)
    val untracked = checkedGit(target, "ls-files", "--others", "--exclude-standard", "-z", "--", *paths)
        .split('\u0000').filter { it.isNotEmpty() }
    return tracked + untracked.joinToString("\n") { path ->
        git(target, "diff", "--no-index", "--", "/dev/null", path).output
    }
}

private fun fail(message: String): Nothing = throw IllegalStateException(message)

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

private fun loadMachine(name: String, line: File): Machine {
    val folder = File(line, "machines/$name").canonicalFile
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

private fun callAgent(target: File, machine: Machine, run: File, prompt: String, fields: List<String> = emptyList()): String {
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
    val routing = if (fields.isEmpty()) "" else
        "Include these boolean routing fields in the final JSON result: ${fields.joinToString()}.\n"
    val runPrompt = "Run folder: ${run.path}\nKeep run notes, artifacts and logs there.\n"
    command.add(prompt.substringBefore('\n') + "\n" + runPrompt + routing + prompt.substringAfter('\n'))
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

private fun commitTarget(target: File) =
    commitPaths(target, arrayOf(".", ":(exclude).assembly-lines/**"), "Factory task")

private fun commitPaths(target: File, paths: Array<String>, message: String) {
    checkedGit(target, "add", "--", *paths)
    when (git(target, "diff", "--cached", "--quiet", "--", *paths).exitCode) {
        0 -> Unit
        1 -> checkedGit(target, "commit", "--quiet", "-m", message, "--", *paths)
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
