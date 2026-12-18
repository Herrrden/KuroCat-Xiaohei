# 本地构建与验证

代码基于 KuroCat 5.2.5。系统包信息保留基础版本号 5.2.5，应用菜单与分支发布标签另带 `-xiaohei.N`。发布时在 `src-tauri/src/updater.rs` 中同步更新 `XIAOHEI_VERSION`。请从本仓库根目录运行命令。

## Windows 10 / 11 x64

在 Windows 上准备 Node.js 24 或更高版本、Rust stable MSVC 工具链、Visual Studio 的 C++ 桌面开发工具及 Windows SDK。运行时使用 Microsoft Edge WebView2。

```powershell
rustup target add x86_64-pc-windows-msvc
npm ci
npm run build:win
Get-FileHash .\release\KuroCat-Xiaohei-windows-x64.zip -Algorithm SHA256
```

`build:win` 会先运行键位测试，再构建 Windows 图形程序并生成免安装包。打包脚本检查可执行文件的架构、窗口类型和内置皮肤，并写入许可证与 SHA-256 文件。MSVC 构建静态链接 WebView2 加载器。发布的 GNU 构建会随包复制同版本的 `WebView2Loader.dll`。

### 在 macOS 上交叉编译

本次 x64 发布包使用 Rust 1.100.1、LLVM-MinGW UCRT 20261215 及 `x86_64-pc-windows-gnu`。以下示例使用 Bash。请先将 `LLVM_MINGW` 指向解压后的 LLVM-MinGW 工具目录。GNU 目标会查找 GCC 运行库，使用 LLVM-MinGW 时将相应名称映射到 compiler-rt 和 libunwind。不要修改系统工具目录。

```bash
rustup target add x86_64-pc-windows-gnu
export PATH="$LLVM_MINGW/bin:$PATH"
export CARGO_TARGET_X86_64_PC_WINDOWS_GNU_LINKER=x86_64-w64-mingw32-gcc
export CC_x86_64_pc_windows_gnu=x86_64-w64-mingw32-gcc
export AR_x86_64_pc_windows_gnu=x86_64-w64-mingw32-ar
libs="$(mktemp -d)"
ln -s "$LLVM_MINGW"/lib/clang/*/lib/windows/libclang_rt.builtins-x86_64.a "$libs/libgcc.a"
ln -s "$LLVM_MINGW/x86_64-w64-mingw32/lib/libunwind.a" "$libs/libgcc_eh.a"
export CARGO_TARGET_X86_64_PC_WINDOWS_GNU_RUSTFLAGS="-Lnative=$libs --remap-path-prefix=$HOME=~"
export CARGO_PROFILE_RELEASE_LTO=false CARGO_PROFILE_RELEASE_CODEGEN_UNITS=16 CARGO_PROFILE_RELEASE_OPT_LEVEL=1
npm ci
npm test
npm run build
cargo build --manifest-path src-tauri/Cargo.toml --target x86_64-pc-windows-gnu --locked --release --bin KuroCat --features tauri/custom-protocol
LLVM_MINGW_LICENSE="$LLVM_MINGW/LICENSE.TXT" node scripts/package-windows.mjs x86_64-pc-windows-gnu
```

## macOS

准备 Node.js、Rust stable 和 Xcode 命令行工具。在 Mac 上执行下列命令构建 Apple 芯片和 Intel 通用版。

```bash
rustup target add aarch64-apple-darwin x86_64-apple-darwin
npm ci
npm run build:mac
(cd release && shasum -a 256 -c KuroCat-Xiaohei-macos-universal.dmg.sha256)
```

`build:mac` 会运行按键测试，编译两种架构，检查应用标识和内置皮肤，加入许可证，使用本地签名并验证磁盘映像。产物保存在 `release` 目录。仓库不含 Apple 发行证书，生成的 DMG 未经公证。如只需本机架构，可以单独执行 `npm run tauri -- build --bundles app --ci`。

Mac 版沿用原有衣橱和设置，先退出其他 KuroCat 实例。如已有衣橱且缺少小黑，可从 2D 衣橱导入 `src-tauri/assets/xiaohei.kurocat.json`。系统可能要求重新确认输入监控。应用只检查现有权限，不会重置系统授权。

要独立复核动画，先退出桌宠，再运行 `open -a "KuroCat Xiaohei" --args --xiaohei-demo`。演示将一组固定的键鼠动作发送到桌宠窗口，不向其他应用发送输入。演示结束后退出并正常启动，即可恢复实际输入。

## 验证

```bash
npm test
cargo test --manifest-path src-tauri/Cargo.toml --locked --lib xiaohei
```

- `npm test` 将 Windows 虚拟键码送入键盘布局和小黑动作模块，覆盖 65、98、108 三种布局、两种朝向、尾巴或前爪敲键，以及长按时来回切换。
- Rust 测试用独立临时目录检验首次启动、保存配置、已有衣橱保护和上游更新隔离。
- 在 Windows 上验收时，先确保压缩包已完整解压。检查托盘和桌宠窗口，分别按 P、Q 和空格。边移鼠边按 P、Q，再停鼠继续按键，确认尾巴在左侧接回。重启后检查衣橱和用户选择是否保留。

## 主要文件

| 文件 | 用途 |
| --- | --- |
| `src/xiaohei.ts` | 小黑和嘿咻绘制、交互状态、尾巴及前爪运动 |
| `src/xiaoheiKeyboard.ts` | 无字键帽、敲击队列、坐标投影、长按交接 |
| `src/catEngine.ts` | 真实输入、键盘朝向、鼠标和视线跟随 |
| `src/piano/pianoStage2d.ts` | 钢琴厅舞台 |
| `src-tauri/src/wardrobe.rs` | 内置皮肤导入和已有衣橱保护 |
