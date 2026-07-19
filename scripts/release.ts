#!/usr/bin/env bun

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";

const app = "flora-server";
const root = new URL("..", import.meta.url).pathname;
const dist = join(root, "dist");
const binDir = join(dist, "bin");
const packageJson = await Bun.file(join(root, "package.json")).json();
const version = (process.env.RELEASE_VERSION ?? packageJson.version).replace(/^v/, "");
const skipNativePackages = process.argv.includes("--skip-native-packages");
const buildOnly = process.argv.includes("--build-only");

const targets = [
  { id: "linux-x64", bun: "bun-linux-x64-baseline", archive: "tar.gz" },
  { id: "linux-x64-musl", bun: "bun-linux-x64-musl-baseline", archive: "tar.gz" },
  { id: "linux-arm64", bun: "bun-linux-arm64", archive: "tar.gz" },
  { id: "linux-arm64-musl", bun: "bun-linux-arm64-musl", archive: "tar.gz" },
  { id: "darwin-x64", bun: "bun-darwin-x64", archive: "tar.gz" },
  { id: "darwin-arm64", bun: "bun-darwin-arm64", archive: "tar.gz" },
  { id: "windows-x64", bun: "bun-windows-x64-baseline", archive: "zip" },
  { id: "windows-arm64", bun: "bun-windows-arm64", archive: "zip" },
] as const;

function run(command: string[], cwd = root) {
  const result = Bun.spawnSync({ cmd: command, cwd, stdout: "inherit", stderr: "inherit" });
  if (result.exitCode !== 0) throw new Error(`Command failed: ${command.join(" ")}`);
}

function sha256(file: string) {
  const result = Bun.spawnSync({ cmd: ["shasum", "-a", "256", file], stdout: "pipe", stderr: "inherit" });
  if (result.exitCode !== 0) throw new Error(`Could not checksum ${file}`);
  return new TextDecoder().decode(result.stdout).trim().split(/\s+/)[0];
}

function copyReleaseFiles(stage: string) {
  for (const name of ["README.md", "LICENSE", "LICENSE.md"]) {
    const source = join(root, name);
    if (existsSync(source)) cpSync(source, join(stage, name));
  }
  cpSync(join(root, "packaging", "runtime", "flora-server.env.example"), join(stage, "flora-server.env.example"));
}

function makeArchive(target: (typeof targets)[number], executable: string) {
  const archiveName = `${app}-${version}-${target.id}.${target.archive}`;
  const stage = join(dist, `.stage-${target.id}`);
  rmSync(stage, { recursive: true, force: true });
  mkdirSync(stage, { recursive: true });
  cpSync(executable, join(stage, target.id.startsWith("windows") ? `${app}.exe` : app));
  copyReleaseFiles(stage);
  if (target.archive === "tar.gz") run(["tar", "-C", stage, "-czf", join(dist, archiveName), "."]);
  else run(["zip", "-q", "-j", join(dist, archiveName), ...readdirSync(stage).map((file) => join(stage, file))]);
  rmSync(stage, { recursive: true, force: true });
}

async function buildDeb(executable: string) {
  const packageRoot = join(dist, `.deb-${app}`);
  rmSync(packageRoot, { recursive: true, force: true });
  mkdirSync(join(packageRoot, "DEBIAN"), { recursive: true });
  mkdirSync(join(packageRoot, "usr", "bin"), { recursive: true });
  mkdirSync(join(packageRoot, "etc", app), { recursive: true });
  cpSync(executable, join(packageRoot, "usr", "bin", app));
  cpSync(join(root, "packaging", "runtime", "flora-server.env.example"), join(packageRoot, "etc", app, "flora-server.env.example"));
  await Bun.write(join(packageRoot, "DEBIAN", "control"), `Package: ${app}\nVersion: ${version}\nSection: net\nPriority: optional\nArchitecture: amd64\nMaintainer: Flora Suite <maintainers@example.invalid>\nDescription: Flora Server API service\n`);
  run(["dpkg-deb", "--build", "--root-owner-group", packageRoot, join(dist, `${app}-${version}-linux-x64.deb`)]);
  rmSync(packageRoot, { recursive: true, force: true });
}

async function buildRpm(executable: string) {
  const rpmRoot = join(dist, ".rpmbuild");
  const sourceRoot = join(rpmRoot, "SOURCES", `${app}-${version}`);
  const [baseVersion, prerelease] = version.split("-", 2);
  const rpmVersion = baseVersion.replace(/\+.*/, "");
  const rpmRelease = prerelease
    ? `0.${prerelease.replace(/[^A-Za-z0-9.]/g, ".")}%{?dist}`
    : "1%{?dist}";
  rmSync(rpmRoot, { recursive: true, force: true });
  mkdirSync(sourceRoot, { recursive: true });
  mkdirSync(join(rpmRoot, "SPECS"), { recursive: true });
  cpSync(executable, join(sourceRoot, app));
  cpSync(join(root, "packaging", "runtime", "flora-server.env.example"), join(sourceRoot, "flora-server.env.example"));
  run(["tar", "-C", join(rpmRoot, "SOURCES"), "-czf", join(rpmRoot, "SOURCES", `${app}-${version}.tar.gz`), `${app}-${version}`]);
  await Bun.write(join(rpmRoot, "SPECS", `${app}.spec`), `Name: ${app}\nVersion: ${rpmVersion}\nRelease: ${rpmRelease}\nSummary: Flora Server API service\nLicense: MIT\nSource0: ${app}-${version}.tar.gz\nBuildArch: x86_64\n\n%description\nFlora Server API service.\n\n%prep\n%setup -q -n ${app}-${version}\n\n%install\nmkdir -p %{buildroot}/usr/bin %{buildroot}/etc/${app}\ninstall -m 0755 ${app} %{buildroot}/usr/bin/${app}\ninstall -m 0644 flora-server.env.example %{buildroot}/etc/${app}/flora-server.env.example\n\n%files\n/usr/bin/${app}\n%config(noreplace) /etc/${app}/flora-server.env.example\n`);
  run(["rpmbuild", "--define", `_topdir ${rpmRoot}`, "-bb", join(rpmRoot, "SPECS", `${app}.spec`)]);
  const rpmDir = join(rpmRoot, "RPMS", "x86_64");
  const rpm = readdirSync(rpmDir).find((name) => name.endsWith(".rpm"));
  if (!rpm) throw new Error("rpmbuild did not produce an RPM");
  cpSync(join(rpmDir, rpm), join(dist, `${app}-${version}-linux-x64.rpm`));
  rmSync(rpmRoot, { recursive: true, force: true });
}

rmSync(dist, { recursive: true, force: true });
mkdirSync(binDir, { recursive: true });
for (const target of targets) {
  const executable = join(binDir, `${app}-${target.id}${target.id.startsWith("windows") ? ".exe" : ""}`);
  console.log(`Building ${target.bun}`);
  run(["bun", "build", "--compile", "--target", target.bun, "--define", `process.env.APP_VERSION=${JSON.stringify(version)}`, "src/index.ts", "--outfile", executable]);
  if (statSync(executable).size === 0) throw new Error(`${executable} is empty`);
  if (!buildOnly) makeArchive(target, executable);
}
if (!buildOnly && !skipNativePackages) {
  const linuxX64 = join(binDir, `${app}-linux-x64`);
  await buildDeb(linuxX64);
  await buildRpm(linuxX64);
}
if (buildOnly) {
  console.log(`Created ${targets.length} executables in dist/bin for ${app} ${version}`);
} else {
  const assets = readdirSync(dist).filter((name) => /\.(tar\.gz|zip|deb|rpm)$/.test(name)).sort();
  await Bun.write(join(dist, "checksums.txt"), assets.map((name) => `${sha256(join(dist, name))}  ${name}`).join("\n") + "\n");
  console.log(`Created ${assets.length} release assets in dist/ for ${app} ${version}`);
}
