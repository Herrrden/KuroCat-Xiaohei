# 本地构建与验证

代码基于 KuroCat 5.2.5。应用内的基础版本号保留为 5.2.5，分支的发布标签另带 `-xiaohei.N`。请从本仓库根目录运行命令。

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

准备 Node.js、Rust stable 和 Xcode 命令行工具。构建产物位于 `src-tauri/target/release/bundle/macos`。本仓库不提供 Apple 发行证书。

```bash
npm ci
npm test
npm run tauri -- build --bundles app --ci
```

macOS 会按应用签名管理授权。自编译的应用可能需要单独确认输入监控。这个版本沿用 Mac 端原有的衣橱目录，建议先退出其他 KuroCat 实例。如果已有设置，手动从 2D 衣橱导入 `src-tauri/assets/xiaohei.kurocat.json`。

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
