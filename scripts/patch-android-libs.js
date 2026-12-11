const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');

function writeIfExists(relPath, content) {
  const fullPath = path.join(root, relPath);
  if (fs.existsSync(path.dirname(fullPath))) {
    fs.writeFileSync(fullPath, content, 'utf8');
    console.log(`[patch-android-libs] Patched ${relPath}`);
  }
}

function patchIfExists(relPath, transform) {
  const fullPath = path.join(root, relPath);
  if (!fs.existsSync(fullPath)) {
    return;
  }
  const before = fs.readFileSync(fullPath, 'utf8');
  const after = transform(before);
  if (after !== before) {
    fs.writeFileSync(fullPath, after, 'utf8');
    console.log(`[patch-android-libs] Updated ${relPath}`);
  }
}

// 1. react-native-sqlite-storage (Gradle 9 + AGP 9 ready)
writeIfExists(
  'node_modules/react-native-sqlite-storage/platforms/android/build.gradle',
  `apply plugin: 'com.android.library'

def safeExtGet(prop, fallback) {
    rootProject.ext.has(prop) ? rootProject.ext.get(prop) : fallback
}

android {
    namespace = "org.pgsqlite"
    compileSdkVersion safeExtGet('compileSdkVersion', 35)

    defaultConfig {
        minSdkVersion safeExtGet('minSdkVersion', 24)
        targetSdkVersion safeExtGet('targetSdkVersion', 35)
        versionCode 1
        versionName "1.0"
    }
    lint {
        abortOnError false
    }
}

repositories {
    mavenCentral()
    google()
}

dependencies {
    implementation 'com.facebook.react:react-native:+'
}
`,
);

writeIfExists(
  'node_modules/react-native-sqlite-storage/platforms/android/src/main/AndroidManifest.xml',
  `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
</manifest>
`,
);

// Also silence the ios.project config warning inside react-native-sqlite-storage
writeIfExists(
  'node_modules/react-native-sqlite-storage/react-native.config.js',
  `module.exports = {
  dependency: {
    platforms: {
      android: {
        sourceDir: './platforms/android',
      },
    },
  },
};
`,
);

// 2. react-native-fs (Gradle 9 + AGP 9 ready)
writeIfExists(
  'node_modules/react-native-fs/android/build.gradle',
  `apply plugin: 'com.android.library'

def safeExtGet(prop, fallback) {
    rootProject.ext.has(prop) ? rootProject.ext.get(prop) : fallback
}

android {
    namespace = "com.rnfs"
    compileSdkVersion safeExtGet('compileSdkVersion', 35)

    defaultConfig {
        minSdkVersion safeExtGet('minSdkVersion', 24)
        targetSdkVersion safeExtGet('targetSdkVersion', 35)
        versionCode 1
        versionName "1.0"
    }
    lint {
        abortOnError false
    }
}

repositories {
    mavenCentral()
    google()
}

dependencies {
    implementation 'com.facebook.react:react-native:+'
}
`,
);

writeIfExists(
  'node_modules/react-native-fs/android/src/main/AndroidManifest.xml',
  `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
</manifest>
`,
);

// 3. Ensure buildFeatures { buildConfig = true } for libraries using buildConfigField in AGP 9
for (const rel of [
  'node_modules/react-native-pdf/android/build.gradle',
  'node_modules/react-native-vector-icons/android/build.gradle',
  'node_modules/react-native-image-picker/android/build.gradle',
]) {
  patchIfExists(rel, src => {
    let next = src.replace(
      /classpath\s*\(?["']com\.android\.tools\.build:gradle:[^"']+["']\)?/g,
      '// classpath removed for AGP 9 compatibility',
    );
    if (next.includes('buildConfigField') && !next.includes('buildFeatures')) {
      next = next.replace(
        /android\s*\{/,
        'android {\n    buildFeatures {\n        buildConfig = true\n    }',
      );
    }
    return next;
  });
}

// 4. Remove package="..." from vector-icons & image-picker manifests if present (AGP 9 forbids it)
for (const rel of [
  'node_modules/react-native-vector-icons/android/src/main/AndroidManifest.xml',
  'node_modules/react-native-image-picker/android/src/main/AndroidManifest.xml',
  'node_modules/react-native-share/android/src/main/AndroidManifest.xml',
]) {
  patchIfExists(rel, src => src.replace(/\s+package="[^"]*"/g, ''));
}
