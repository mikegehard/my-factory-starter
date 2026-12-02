package steps

import io.cucumber.java.After

class FactoryHooks(private val context: FactoryContext) {
    @After
    fun cleanUp(scenario: io.cucumber.java.Scenario) {
        if (context.realAgent && scenario.isFailed) {
            context.workspace.resolve("factory/assembly-lines/careful/machines").walkTopDown()
                .filter { it.name == "auth.json" }.forEach { it.delete() }
            System.err.println("Real-agent failure artifacts: ${context.workspace}")
        } else context.cleanUp()
    }
}
