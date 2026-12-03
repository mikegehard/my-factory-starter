package steps

import io.cucumber.java.After

class FactoryHooks(private val context: FactoryContext) {
    @After
    fun cleanUp(scenario: io.cucumber.java.Scenario) {
        if (context.realAgent && scenario.isFailed) {
            context.workspace.walkTopDown()
                .filter { it.name in setOf("auth.json", ".credentials.json") }.forEach { it.delete() }
            System.err.println("Real-agent failure artifacts: ${context.workspace}")
        } else context.cleanUp()
    }
}
