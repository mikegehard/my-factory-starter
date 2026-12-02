package factory

import java.io.File
import kotlinx.serialization.json.JsonObject

internal data class Edge(val from: String, val to: String, val label: String?) {
    val field get() = label?.removePrefix("not ")
    fun matches(result: JsonObject): Boolean = label == null ||
        booleanField(result, field!!) == !label.startsWith("not ")
}

internal data class AssemblyLine(val folder: File, val edges: List<Edge>) {
    val machines = edges.flatMap { listOf(it.from, it.to) }.toSet() - setOf("start", "finish")
    fun fields(machine: String) = edges.filter { it.from == machine }.mapNotNull { it.field }.distinct()

    fun next(machine: String, result: JsonObject): String {
        fields(machine).forEach { field ->
            require(booleanField(result, field) != null) { "result of $machine has no field \"$field\"" }
        }
        return requireNotNull(edges.singleOrNull { it.from == machine && it.matches(result) }) {
            "assembly line has no unique route from $machine"
        }.to
    }
}

internal fun readAssemblyLine(home: File): AssemblyLine {
    val folder = File(home, "assembly-lines").listFiles()?.singleOrNull { it.isDirectory }
    requireNotNull(folder) { "factory requires one assembly line" }
    val graph = File(folder, "assembly-line.dot").readText()
    // The line uses directed DOT edges with optional result-field labels.
    val id = "(?:[A-Za-z_][A-Za-z_0-9]*|\"[^\"]+\")"
    val edgePattern = Regex("($id)\\s*->\\s*($id)(?:[ \\t]*\\[\\s*label\\s*=\\s*\"([^\"]+)\"\\s*])?")
    require(Regex("\\bdigraph\\s+\\w*\\s*\\{").containsMatchIn(graph)) { "assembly line must be a directed Graphviz graph" }
    val line = AssemblyLine(folder, edgePattern.findAll(graph).map {
        Edge(it.groupValues[1].trim('"'), it.groupValues[2].trim('"'), it.groupValues[3].ifEmpty { null })
    }.toList())
    require(line.edges.any { it.from == "start" }) { "assembly line has no start" }
    for (name in line.machines) {
        require(File(folder, "machines/$name/AGENTS.md").isFile) { "no machine called \"$name\"" }
    }
    val canFinish = mutableSetOf("finish")
    do {
        val added = canFinish.addAll(line.edges.filter { it.to in canFinish }.map { it.from })
    } while (added)
    val stranded = (line.machines + "start") - canFinish
    require(stranded.isEmpty()) { stranded.joinToString("; ") { "finish cannot be reached from $it" } }
    return line
}
