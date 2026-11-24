package factory

import java.io.File
import java.io.IOException
import kotlinx.serialization.json.JsonArray
import kotlin.system.exitProcess

fun main(args: Array<String>) {
    val options = parseOptions(args.toList()).getOrElse { fail(it.message.orEmpty()) }
    val target = File(options.target).canonicalFile
    val seed = File(options.seed).canonicalFile.takeIf { it.isFile } ?: fail("there is no seed")
    prepareTarget(target)
    val plan = File(target, ".factory/plan.md")

    fun planner(completed: Boolean): PlannerResult {
        val answer = callAgent(target, options.harness, "planner", plannerPrompt(seed.path, plan.path, completed))
        return parsePlannerResult(answer).getOrElse { fail(it.message.orEmpty()) }
    }

    do {
        val hadPlan = plan.isFile
        var status = planner(completed = false)
        if (hadPlan && !status.complete) {
            var findings = JsonArray(emptyList())
            for (attempt in 1..options.maxAttempts) {
                callAgent(target, options.harness, "doer", doerPrompt(seed.path, plan.path, findings))
                val answer = callAgent(target, options.harness, "validator", validatorPrompt(options.lens, currentWork(target)))
                val verdict = parseValidationResult(answer).getOrElse { fail(it.message.orEmpty()) }
                if (verdict.satisfied) break
                if (attempt == options.maxAttempts) fail("pass hit its limit (${options.maxAttempts} attempts)")
                findings = verdict.findings
            }
            commitTarget(target)
            status = planner(completed = true)
        }
        commitTarget(target)
        println(status.json)
        if (status.complete) {
            println("factory stopped")
            break
        }
    } while (options.all)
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

private fun callAgent(target: File, harness: String, machine: String, prompt: String): String {
    val process = try {
        ProcessBuilder(harness, "-p", prompt).directory(target)
            .redirectError(ProcessBuilder.Redirect.INHERIT).start()
    } catch (e: IOException) {
        fail("could not run the $machine: ${e.message}")
    }
    process.outputStream.close()
    val answer = process.inputStream.bufferedReader().readText()
    if (process.waitFor() != 0) fail("could not run the $machine")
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
