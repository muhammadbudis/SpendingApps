import java.net.URI

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val testOrigin = providers.gradleProperty("ragadCaptureTestOrigin").orElse("").get()
if (testOrigin.isNotEmpty()) {
    val u = URI(testOrigin)
    val host = u.host ?: error("Exact HTTPS staging origin required")
    require(u.scheme == "https" && u.rawUserInfo == null && u.port == -1 &&
            u.rawPath.isEmpty() && u.rawQuery == null && u.rawFragment == null &&
            u.rawAuthority == host && testOrigin == "https://" + host &&
            host.matches(Regex("[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.pages\\.dev")) &&
            host.endsWith(".pages.dev") && host != "pages.dev" && host != "ragad.id" && !host.endsWith(".ragad.id")) {
        "Exact non-production HTTPS *.pages.dev staging origin required; no Ragad production domains"
    }
}

android {
    namespace = "id.ragad.autocapture.k1"
    compileSdk = 35

    defaultConfig {
        applicationId = if (testOrigin.isEmpty()) "id.ragad.autocapture.k1" else "id.ragad.autocapture.k3"
        minSdk = 29
        targetSdk = 35
        versionCode = 1
        versionName = if (testOrigin.isEmpty()) "0.1.0-k1-test" else "0.1.0-k3-test"
        buildConfigField("String", "CAPTURE_TEST_ORIGIN", "\""+testOrigin+"\"")
        manifestPlaceholders["captureBridgeEnabled"] = testOrigin.isNotEmpty().toString()
        manifestPlaceholders["captureAppLabel"] = if(testOrigin.isEmpty()) "Ragad Capture K1 - TEST" else "Ragad Capture K3 - TEST"
        manifestPlaceholders["captureListenerLabel"] = if(testOrigin.isEmpty()) "Ragad Capture K1 TEST (synthetic only)" else "Ragad Capture K3 TEST (synthetic only)"
    }

    buildFeatures { buildConfig = true }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation("androidx.browser:browser:1.8.0")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
}
