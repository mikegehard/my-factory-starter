package factory

import java.io.File
import java.io.IOException
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlin.system.exitProcess

private fun fail(message: String): Nothing {
    System.err.println(message)
    exitProcess(1)
}

fun main(args: Array<String>) {
    fun option(name: String): String? = args.indexOf(name).takeIf { it >= 0 }
        ?.let { args.getOrNull(it + 1)?.takeUnless { value -> value.startsWith("--") } }

    val target = File(option("--target") ?: fail("a target is required")).canonicalFile
    val seed = option("--seed")?.let { File(it).canonicalFile }
        ?.takeIf { it.isFile } ?: fail("there is no seed")
    val harness = option("--harness") ?: "pi"
    target.mkdirs()

    fun git(vararg command: String): Pair<Int, String> {
        val process = ProcessBuilder(listOf("git") + command).directory(target)
            .redirectErrorStream(true).start()
        val output = process.inputStream.bufferedReader().readText()
        return process.waitFor() to output
    }
    fun checkedGit(vararg command: String) {
        val (status, output) = git(*command)
        if (status != 0) fail(output)
    }
    if (git("rev-parse", "--show-toplevel").first != 0) checkedGit("init", "--quiet")

    val plan = File(target, ".factory/plan.md")
    val prompt = """
        Read the seed at ${seed.path}. Keep your plan at ${plan.path}.
        If there is no plan, write a few tasks from the seed without doing product work.
        Otherwise do the first unfinished task in this target and mark it done in the plan.
        If no tasks remain, report completion.
        End with one line of JSON containing the boolean field "complete" and, if you did a task, "task".
    """.trimIndent()
    do {
        val process = try {
            ProcessBuilder(harness, "-p", prompt).directory(target)
                .redirectError(ProcessBuilder.Redirect.INHERIT).start()
        } catch (e: IOException) {
            fail("could not run the agent: ${e.message}")
        }
        process.outputStream.close()
        val answer = process.inputStream.bufferedReader().readText()
        if (process.waitFor() != 0) fail("could not run the agent")
        val result = answer.lineSequence().mapNotNull { line ->
            runCatching { Json.parseToJsonElement(line) }.getOrNull()?.let { line to it }
        }.lastOrNull() ?: fail("could not read the agent's result")
        val complete = (((result.second as? JsonObject)?.get("complete")) as? JsonPrimitive)
            ?.takeUnless { it.isString }?.booleanOrNull
            ?: fail("could not read the agent's result")
        checkedGit("add", "--", ".")
        when (git("diff", "--cached", "--quiet", "--", ".").first) {
            0 -> Unit
            1 -> checkedGit("commit", "--quiet", "-m", "Factory pass", "--", ".")
            else -> fail("could not inspect target changes")
        }
        println(result.first)
        if (complete) {
            println("factory stopped")
            break
        }
    } while ("--all" in args)
}
