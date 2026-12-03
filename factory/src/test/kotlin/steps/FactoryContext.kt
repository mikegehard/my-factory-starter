package steps

import java.io.File
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlin.test.assertTrue

// Cucumber creates one context per scenario and shares it through constructor injection.
class FactoryContext {
    lateinit var workspace: File
    lateinit var target: File
    lateinit var seed: File
    var realAgent = false
    var harness: String? = "test-agent"
    var absoluteTarget = true
    var outside: File? = null
    var unrelatedSnapshot = emptyMap<String, Int>()
    var stagedBefore = ""
    var unstagedBefore = ""
    val generations = mutableMapOf<String, Pair<Map<String, Int>, String>>()
    var chooseSeed = true
    var chooseTarget = true
    val extraArgs = mutableListOf<String>()
    var callsBeforeRun = 0
    var exitCode = -1
    var output = ""
    var before = emptyList<String>()
    val options = mutableMapOf<String, String>()
    var omitLine = false
    var runName = "tetris"
    var lineName = "careful"
    val runFolder get() = File(target, ".assembly-lines/$lineName/runs/$runName")
    val plan get() = File(runFolder, "plan.md")

    fun machineCalls(role: String): List<JsonObject> {
        val log = File(workspace, "agent-calls")
        return if (!log.exists()) emptyList() else log.readLines()
            .map { Json.parseToJsonElement(it).jsonObject }
            .filter { it["role"]?.jsonPrimitive?.contentOrNull == role }
    }

    fun invocationCalls(role: String): List<JsonObject> {
        val log = File(workspace, "agent-calls")
        return if (!log.exists()) emptyList() else log.readLines().drop(callsBeforeRun)
            .map { Json.parseToJsonElement(it).jsonObject }
            .filter { it["role"]?.jsonPrimitive?.contentOrNull == role }
    }

    fun instructions(role: String) = machineCalls(role).last().getValue("instructions").jsonPrimitive.content

    fun prompts(role: String) = machineCalls(role).map { it.getValue("prompt").jsonPrimitive.content }

    fun git(vararg args: String): String {
        val builder = ProcessBuilder(listOf("git") + args).directory(target.takeIf { it.isDirectory } ?: workspace)
            .redirectErrorStream(true)
        identity(builder)
        val process = builder.start()
        val result = process.inputStream.bufferedReader().readText().trim()
        check(process.waitFor() == 0) { result }
        return result
    }

    fun identity(builder: ProcessBuilder) {
        builder.environment().putAll(mapOf(
            "GIT_AUTHOR_NAME" to "Factory test", "GIT_AUTHOR_EMAIL" to "factory@example.test",
            "GIT_COMMITTER_NAME" to "Factory test", "GIT_COMMITTER_EMAIL" to "factory@example.test"
        ))
    }

    fun commits(): List<String> {
        val process = ProcessBuilder("git", "rev-list", "--all")
            .directory(target.takeIf { it.isDirectory } ?: workspace).redirectErrorStream(true).start()
        val result = process.inputStream.bufferedReader().readText()
        return if (process.waitFor() == 0) result.lines().filter { it.isNotBlank() } else emptyList()
    }

    fun newCommits() = commits().filter { it !in before }

    fun files(commit: String) = git("diff-tree", "--root", "--no-commit-id", "--name-only", "-r", commit)
        .lines().filter { it.isNotBlank() }

    fun workCommits() = newCommits().filter { hash -> files(hash).any { !it.contains(".assembly-lines/") } }

    fun preparePlan(text: String) {
        plan.parentFile.mkdirs()
        plan.writeText(text)
        git("add", "--", plan.relativeTo(target).path)
        git("commit", "--quiet", "-m", "Existing plan", "--", plan.relativeTo(target).path)
    }

    fun runFactory() {
        val calls = File(workspace, "agent-calls")
        callsBeforeRun = if (calls.isFile) calls.readLines().size else 0
        before = commits()
        val command = mutableListOf(
            File(workspace, "factory/bin/factory").absolutePath,
        )
        command.addAll(listOf("--run", runName))
        if (!omitLine) command.addAll(listOf("--line", lineName))
        if (chooseSeed) command.addAll(listOf("--seed", seed.relativeTo(workspace).path))
        if (chooseTarget) command.addAll(listOf("--target", if (absoluteTarget) target.absolutePath else target.relativeTo(workspace).path))
        command.addAll(extraArgs)

        val builder = ProcessBuilder(command).directory(workspace).redirectErrorStream(true)
        builder.environment()["PATH"] = File(workspace, "agents").absolutePath + ":" + System.getenv("PATH")
        builder.environment()["AGENT_CALLS"] = File(workspace, "agent-calls").absolutePath
        identity(builder)
        builder.environment().putAll(options)
        val capture = File(workspace, "factory-output")
        builder.redirectOutput(capture)
        val process = builder.start()
        if (!process.waitFor(if (realAgent) 1800 else 30, java.util.concurrent.TimeUnit.SECONDS)) {
            process.toHandle().descendants().forEach { it.destroyForcibly() }
            process.destroyForcibly()
            error("Factory timed out; output: \n" + capture.readText())
        }
        exitCode = process.exitValue()
        output = capture.readText()
    }


    fun allDone() { assertTrue(plan.readLines().isNotEmpty() && plan.readLines().all { it.trimStart().startsWith("- [x] ") }, plan.readText()) }

    fun committedPlan() {
        kotlin.test.assertEquals(plan.readText().trimEnd(), git("show", "HEAD:./${plan.relativeTo(target).path}"))
    }

    fun cleanTarget() { kotlin.test.assertEquals("", git("status", "--porcelain", "--", ".", ":(exclude).assembly-lines/*/machines/**", ":(exclude).assembly-lines/*/assembly-line.dot")) }

    fun snapshot(folder: File): Map<String, Int> = folder.walkTopDown()
        .onEnter { it.name != ".git" }.filter { it.isFile }
        .associate { it.relativeTo(folder).path to it.readBytes().contentHashCode() }

    fun unrelatedFiles(): Map<String, Int> = snapshot(File(workspace, "factory")) +
        listOf("unrelated.txt", "untracked.txt").associateWith { File(workspace, it).readBytes().contentHashCode() }

    fun cleanUp() {
        if (::workspace.isInitialized) workspace.deleteRecursively()
        outside?.deleteRecursively()
    }
}
