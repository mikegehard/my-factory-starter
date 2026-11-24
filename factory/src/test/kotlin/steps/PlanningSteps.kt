package steps

import io.cucumber.java.en.Given
import io.cucumber.java.en.Then
import java.io.File
import kotlin.test.assertTrue

class PlanningSteps(private val context: FactoryContext) {
    @Given("no plan")
    fun noPlan() = with(context) { File(target, ".factory/plan.md").delete() }

    @Then("there is no plan")
    fun absentPlan() = with(context) { assertTrue(!File(target, ".factory/plan.md").exists()) }

    @Given("a plan with three tasks, none of them done")
    fun threeTasks() = with(context) { preparePlan("- [ ] alpha\n- [ ] beta\n- [ ] gamma\n") }

    @Given("a plan in which every task is done")
    fun donePlan() = with(context) { preparePlan("- [x] alpha\n- [x] beta\n") }

    @Then("the plan shows the first task as done")
    fun firstDone() = with(context) { assertTrue(plan.readLines().first() == "- [x] alpha") }

    @Then("the plan shows the other two as not done")
    fun othersUndone() = with(context) { kotlin.test.assertEquals(listOf("- [ ] beta", "- [ ] gamma"), plan.readLines().drop(1)) }

    @Given("a plan whose first task is done")
    fun firstAlreadyDone() = with(context) {
        preparePlan("- [x] alpha\n- [ ] beta\n- [ ] gamma\n")
        File(target, "alpha.txt").writeText("Work for alpha\n")
        git("add", "--", "alpha.txt")
        git("commit", "--quiet", "-m", "Earlier task's work", "--", "alpha.txt")
    }

    @Then("the plan shows every task as done")
    fun allDone() { context.allDone() }

    @Given("no seed is chosen")
    fun noSeedChosen() = with(context) { chooseSeed = false }

    @Given("the seed has been deleted")
    fun deleteSeed() = with(context) { seed.delete() }

    @Then("it reports that there is no seed")
    fun seedError() = with(context) { assertTrue(exitCode != 0 && "there is no seed" in output, output) }

    @Then("there is a plan")
    fun hasPlan() = with(context) { assertTrue(plan.isFile, output) }

    @Then("the plan shows every task as not done")
    fun allUndone() = with(context) {
        val tasks = plan.readLines().filter { it.startsWith("- [") }
        assertTrue(tasks.isNotEmpty() && tasks.all { it.startsWith("- [ ] ") }, plan.readText())
    }

    @Then("the committed plan matches the plan on disk")
    fun committedPlan() { context.committedPlan() }

    @Then("the plan still has those three tasks")
    fun sameTasks() = with(context) { kotlin.test.assertEquals(listOf("alpha", "beta", "gamma"), plan.readLines().map { it.substring(6) }) }

    @Then("the plan is .factory\\/plan.md in the target")
    fun planLocation() = with(context) { assertTrue(plan.isFile, output) }

    @Then("there is no plan in the factory's folder")
    fun noFactoryPlan() = with(context) { assertTrue(!File(workspace, "factory/.factory/plan.md").exists()) }

    @Then("the plan shows the first two tasks as done")
    fun firstTwoDone() = with(context) { kotlin.test.assertEquals(listOf("- [x] alpha", "- [x] beta", "- [ ] gamma"), plan.readLines()) }

    @Given("the planner keeps its plan in prose")
    fun prosePlan() = with(context) { options["PROSE_PLAN"] = "yes" }

    @Then("the work for alpha and beta has been committed")
    fun proseWork() = with(context) {
        kotlin.test.assertEquals(setOf("target/alpha.txt", "target/beta.txt"),
            workCommits().flatMap { files(it) }.filter { !it.endsWith(".factory/plan.md") }.toSet())
        cleanTarget()
    }

    @Given("the doer keeps its plan in prose")
    fun doerProsePlan() = with(context) { options["PROSE_PLAN"] = "yes" }

}
