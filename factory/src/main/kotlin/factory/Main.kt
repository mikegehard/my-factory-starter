package factory

import java.io.File
import java.io.IOException
import kotlin.system.exitProcess

fun main(args: Array<String>) {
    val options = parseOptions(args.toList()).getOrElse { fail(it.message.orEmpty()) }
    val target = File(options.target).canonicalFile
    val seed = File(options.seed).canonicalFile.takeIf { it.isFile } ?: fail("there is no seed")
    prepareTarget(target)
    val prompt = buildPrompt(seed.path, File(target, ".factory/plan.md").path)

    do {
        val answer = callAgent(target, options.harness, prompt)
        val result = parseAgentResult(answer).getOrElse { fail(it.message.orEmpty()) }
        commitTarget(target)
        println(result.json)
        if (result.complete) {
            println("factory stopped")
            break
        }
    } while (options.all)
}

private fun fail(message: String): Nothing {
    System.err.println(message)
    exitProcess(1)
}

private fun prepareTarget(target: File) {
    target.mkdirs()
    if (git(target, "rev-parse", "--show-toplevel").exitCode != 0) checkedGit(target, "init", "--quiet")
}

private fun callAgent(target: File, harness: String, prompt: String): String {
    val process = try {
        ProcessBuilder(harness, "-p", prompt).directory(target)
            .redirectError(ProcessBuilder.Redirect.INHERIT).start()
    } catch (e: IOException) {
        fail("could not run the agent: ${e.message}")
    }
    process.outputStream.close()
    val answer = process.inputStream.bufferedReader().readText()
    if (process.waitFor() != 0) fail("could not run the agent")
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

private fun checkedGit(target: File, vararg command: String) {
    val result = git(target, *command)
    if (result.exitCode != 0) fail(result.output)
}
