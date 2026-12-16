import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = join(root, "build");
const tauriRoot = join(root, "src-tauri");
const androidRoot = join(tauriRoot, "gen", "android");
const cargoTarget = join(tauriRoot, "target");
const cli = join(root, "node_modules", "@tauri-apps", "cli", "tauri.js");
const platform = process.argv[2] ?? "windows";
const env = { ...process.env, CARGO_TARGET_DIR: cargoTarget };

function installedDirectory(parent, matches) {
  if (!existsSync(parent)) return undefined;
  const names = readdirSync(parent, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && matches(entry.name))
    .map(entry => entry.name)
    .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
  return names.length ? join(parent, names[0]) : undefined;
}

function prepareAndroid() {
  if (!env.ANDROID_HOME) {
    const sdk = env.ANDROID_SDK_ROOT || (env.LOCALAPPDATA && join(env.LOCALAPPDATA, "Android", "Sdk"));
    if (sdk) env.ANDROID_HOME = sdk;
  }
  if (!env.NDK_HOME && env.ANDROID_HOME) {
    const ndkRoot = join(env.ANDROID_HOME, "ndk");
    const projectNdk = join(ndkRoot, "26.1.10909125");
    const ndk = env.ANDROID_NDK_HOME || (existsSync(projectNdk) ? projectNdk : installedDirectory(ndkRoot, () => true));
    if (ndk) env.NDK_HOME = ndk;
  }
  if (!env.JAVA_HOME && env.ProgramFiles) {
    const jdk = installedDirectory(join(env.ProgramFiles, "Microsoft"), name => name.startsWith("jdk-21"));
    if (jdk) env.JAVA_HOME = jdk;
  }
  const pathKey = Object.keys(env).find(key => key.toUpperCase() === "PATH") || "PATH";
  env[pathKey] = [
    env.JAVA_HOME && join(env.JAVA_HOME, "bin"),
    env.ANDROID_HOME && join(env.ANDROID_HOME, "platform-tools"),
    env[pathKey],
  ].filter(Boolean).join(delimiter);
}

function publish(source, destination) {
  const staging = join(output, `.${platform}-${process.pid}.tmp`);
  mkdirSync(output, { recursive: true });
  try {
    copyFileSync(source, staging);
    renameSync(staging, destination);
  } finally {
    rmSync(staging, { force: true });
  }
}

function run(command, args, cwd = root) {
  const result = spawnSync(command, args, { cwd, env, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

function buildAndroidOnWindows() {
  if (!env.ANDROID_HOME || !env.NDK_HOME) throw new Error("Set ANDROID_HOME and NDK_HOME to build the Android APK.");

  const arch = "aarch64-linux-android";
  const ndkBin = join(env.NDK_HOME, "toolchains", "llvm", "prebuilt", "windows-x86_64", "bin");
  const linker = join(ndkBin, `${arch}24-clang.cmd`);
  env.TAURI_ANDROID_PROJECT_PATH = androidRoot;
  env.CARGO_TARGET_AARCH64_LINUX_ANDROID_LINKER = linker;
  env.CC_aarch64_linux_android = linker;
  env.CXX_aarch64_linux_android = join(ndkBin, `${arch}24-clang++.cmd`);
  env.AR_aarch64_linux_android = join(ndkBin, "llvm-ar.exe");
  if (!existsSync(linker)) throw new Error(`Android NDK linker not found: ${linker}`);

  const { version, identifier, bundle } = JSON.parse(readFileSync(join(tauriRoot, "tauri.conf.json"), "utf8"));
  env.WRY_ANDROID_PACKAGE = identifier;
  const [major, minor, patch] = version.split(/[.+-]/).map(Number);
  const versionCode = bundle?.android?.versionCode ?? major * 1_000_000 + minor * 1000 + patch;
  run(process.execPath, [join(root, "node_modules", "vite", "bin", "vite.js"), "build"]);
  run("cargo", ["build", "--release", "--locked", "--target", arch, "--lib"], tauriRoot);

  env.SOUNDY_ANDROID_LIBRARY = join(cargoTarget, arch, "release", "libsoundytauri_lib.so");
  writeFileSync(join(androidRoot, "app", "tauri.properties"),
    `tauri.android.versionName=${version}\ntauri.android.versionCode=${versionCode}\n`);
  run(env.ComSpec || "cmd.exe", ["/d", "/c", "gradlew.bat", "assembleArm64Release"], androidRoot);
}

try {
  let source, destination;
  switch (platform) {
    case "windows":
      if (process.platform !== "win32") throw new Error("The Windows executable must be built on Windows.");
      run(process.execPath, [cli, "build", "--no-bundle", "--ci"]);
      source = join(cargoTarget, "release", "soundy-app.exe");
      destination = join(output, "Soundy.exe");
      break;
    case "android":
      prepareAndroid();
      if (process.platform === "win32") buildAndroidOnWindows();
      else run(process.execPath, [cli, "android", "build", "--target", "aarch64", "--split-per-abi", "--apk", "--ci"]);
      source = join(androidRoot, "app", "build", "outputs", "apk", "arm64", "release", "app-arm64-release.apk");
      destination = join(output, "Soundy-arm64.apk");
      break;
    default:
      throw new Error("Choose windows or android.");
  }

  try {
    publish(source, destination);
  } catch (error) {
    if (platform === "windows" && ["EACCES", "EPERM", "EBUSY"].includes(error.code)) {
      throw new Error(`Close any running copy of ${destination} and run the build again.`, { cause: error });
    }
    throw error;
  }

  console.log(`\nSoundy build: ${destination}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
