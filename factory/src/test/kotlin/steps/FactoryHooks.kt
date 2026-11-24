package steps

import io.cucumber.java.After

class FactoryHooks(private val context: FactoryContext) {
    @After
    fun cleanUp() { context.cleanUp() }
}
