plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}
val releaseStore = System.getenv("MP_RELEASE_STORE")
val releasePassword = System.getenv("MP_RELEASE_PASSWORD")
android {
    namespace = "com.mangapro.mobile"
    compileSdk = 35
    defaultConfig {
        applicationId = "com.mangapro.mobile"
        minSdk = 26
        targetSdk = 35
        versionCode = System.getenv("MP_VERSION_CODE")?.toIntOrNull() ?: 2
        versionName = "18.2.6"
    }
    signingConfigs {
        if (!releaseStore.isNullOrBlank()) {
            create("protectedRelease") {
                storeFile = file(releaseStore)
                storePassword = releasePassword
                keyAlias = "mangapro"
                keyPassword = releasePassword
            }
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            signingConfig = signingConfigs.findByName("protectedRelease")
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}
dependencies {
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.webkit:webkit:1.14.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
}
