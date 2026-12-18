# KuroCat Xiaohei · 罗小黑与三只嘿咻

一只会用尾巴打字的桌面小黑猫。移动鼠标时，尾巴搭上小鼠标。边移动边打字，两只前爪就会伸过来接手。

[**下载 Windows x64 免安装版**](https://github.com/Herrrden/KuroCat-Xiaohei/releases/latest/download/KuroCat-Xiaohei-windows-x64.zip) · [版本与校验值](https://github.com/Herrrden/KuroCat-Xiaohei/releases/latest) · [构建说明](docs/BUILD.md)

![从尾巴敲键切换到双爪打字，再由尾巴接手](docs/typing.gif)

## Windows 快速开始

1. 在 Windows 10 或 11 的 x64 电脑上下载上方 ZIP，完整解压到一个可写的文件夹。
2. 双击 `KuroCat-Xiaohei.exe`。请保留同目录下的 `WebView2Loader.dll`。若系统提示缺少运行时，请从 [Microsoft 下载 WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。
3. 第一次启动会自动选中小黑。可以在托盘菜单调整大小、键盘朝向和按键气泡，也可以在衣橱中切换皮肤。按 `Alt + Shift + P` 暂停或恢复。
4. 想试试钢琴时，从技能菜单进入钢琴厅。普通演奏可按 `Esc` 退出。

这是社区构建的免安装版，未使用上游的代码签名证书。请核对下载来源和发布页的 SHA-256。Windows 设置保存在 `%APPDATA%\KuroCat-Xiaohei`。更新时先退出程序，再将新版本解压到独立文件夹。

## 动作

| 操作 | 小黑的反应 |
| --- | --- |
| 敲字母、Shift、回车、空格 | 尾巴从画面左侧伸出，按下对应键。近处收短，远处伸直 |
| 移动鼠标 | 尾尖小幅带动鼠标，目光跟着指针移动 |
| 一边移鼠一边打字 | 尾巴继续控鼠，左右前爪分区敲键，支持同时按下 P 和 Q |
| 停鼠后继续打字 | 前爪收回，尾巴接手。约一秒后视线回到键盘 |
| 把指针移入小黑身体 | 嘿咻跳进黑色圆环，从另一侧出现，随后被尾尖送回 |
| 待机和休息 | 看向镜头、眨眼、害羞、闭眼睡觉。隐私模式下双爪遮眼 |

小键盘有 41 个无字键位。默认朝向小黑，所以画面上的 Q 在右边、P 在左边。希望按自己的视角查看时，可切换键盘朝向。圣诞帽戴在头顶的嘿咻身上。动画没有加入影视原声。

![近键、远键、移鼠、单爪、双爪和收爪六个动作](docs/poses.png)

## 输入与设置

桌宠需要接收全局键鼠事件来显示动作。按键气泡可能显示正在按的键，分享屏幕前可在设置中关闭。新配置默认关闭开机启动和 MCP。检查更新会打开本项目的发布页。macOS 沿用 KuroCat 的本机衣橱和设置，已有衣橱不会被覆盖。

已有配置没有显示小黑时，可在 2D 衣橱手动导入 [基础皮肤包](src-tauri/assets/xiaohei.kurocat.json)。逐键定位、键鼠交接和钢琴动作由这个分支的渲染器实现，完整体验请使用本项目的程序。

## 项目与许可

这是基于 [qianyiai/KuroCat v5.2.5](https://github.com/qianyiai/KuroCat/tree/v5.2.5) 的非官方二次创作。保留原项目的 [MIT 许可](LICENSE) 与署名。罗小黑、嘿咻及相关名称和形象归各自权利人所有。项目代码的许可不授予第三方角色或商标的权利。详见[来源与致谢](docs/UPSTREAM.md)。
