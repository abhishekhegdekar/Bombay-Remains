import groovy.json.JsonSlurper
import java.util.Properties

plugins {
    id("com.android.application")
}

/** The game's own version number is the only one: 5.2.0 becomes version code 502000. */
val gameVersion = (JsonSlurper().parse(rootProject.file("../package.json")) as Map<*, *>)["version"] as String
val gameCode = gameVersion.split(".").map { it.toInt() }.let { (major, minor, patch) -> major * 100_000 + minor * 1_000 + patch * 10 }

/** The game as `npm run build:android` leaves it. */
val gameDir = rootProject.file("../dist-android")

/** Where the signing key is. The file is not in the repository; without it a release build is left unsigned. */
val keys = Properties().apply {
    val file = rootProject.file("keystore.properties")
    if (file.exists()) file.inputStream().use { load(it) }
}

android {
    namespace = "com.abhishekhegdekar.bombayremains"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.abhishekhegdekar.bombayremains"
        minSdk = 26
        targetSdk = 36
        versionCode = gameCode
        versionName = gameVersion
        manifestPlaceholders["label"] = "@string/app_name"
    }

    signingConfigs {
        if (keys.containsKey("storeFile")) {
            create("upload") {
                storeFile = rootProject.file(keys.getProperty("storeFile"))
                storePassword = keys.getProperty("storePassword")
                keyAlias = keys.getProperty("keyAlias")
                keyPassword = keys.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        debug {
            // -PbesideTheGame: a test copy with saves of its own, next to the real game on somebody's phone.
            if (project.hasProperty("besideTheGame")) {
                applicationIdSuffix = ".test"
                manifestPlaceholders["label"] = "Bombay Remains test"
            }
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfig = signingConfigs.findByName("upload")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildFeatures {
        buildConfig = true
    }

    sourceSets["main"].assets.directories.add(layout.buildDirectory.dir("game").get().asFile.path)

    androidResources {
        // Already packed as tight as they go: stored as they are, they open at once and can be read from any point.
        noCompress += listOf("m4a", "mp3", "webp", "png")
    }

    lint {
        abortOnError = true
        checkReleaseBuilds = true
    }
}

/** Puts the built game in the app's assets, under www/. */
val packGame = tasks.register<Sync>("packGame") {
    val from = gameDir
    from(from) { into("www") }
    // The app is its own offline copy, so the browser's is left out.
    exclude("sw.js", "manifest.webmanifest")
    into(layout.buildDirectory.dir("game"))
    doFirst {
        check(from.resolve("index.html").exists()) { "Build the game first: npm run build:android" }
    }
}
tasks.named("preBuild") { dependsOn(packGame) }

dependencies {
    testImplementation("junit:junit:4.13.2")
}
