plugins {
    kotlin("jvm") version "2.2.21"
    application
}

repositories {
    mavenCentral()
}

kotlin {
    jvmToolchain(21)
}

application {
    mainClass.set("factory.MainKt")
}

dependencies {
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.9.0")
    testImplementation("io.cucumber:cucumber-java:8.1.0")
    testImplementation("io.cucumber:cucumber-picocontainer:8.1.0")
    testImplementation(kotlin("test"))
}

val cucumber by tasks.registering(JavaExec::class) {
    group = "verification"
    description = "Run the homework examples; use -Ptags=@real-agent for real agents."
    dependsOn(tasks.testClasses, tasks.installDist)
    classpath = sourceSets["test"].runtimeClasspath
    mainClass.set("io.cucumber.core.cli.Main")
    args(
        "--glue", "steps",
        "--plugin", "pretty",
        "--plugin", "summary",
        "--tags", providers.gradleProperty("tags").getOrElse("not @real-agent"),
        // spec/features is fetched course content; repository instructions say not to edit it.
        // Keep additional scenarios and regressions in src/test/resources/features, separate from course updates.
        "spec/features", "src/test/resources/features"
    )
    providers.gradleProperty("example").orNull?.let { args("--name", it) }
}

tasks.test {
    dependsOn(cucumber)
}

distributions {
    main {
        contents {
            from("assembly-lines") {
                into("assembly-lines")
                include("*/assembly-line.dot", "*/machines/*/AGENTS.md", "*/machines/*/machine.json", "*/machines/*/.gitignore", "*/machines/*/CLAUDE.md", "*/machines/*/config.toml")
            }
        }
    }
}
