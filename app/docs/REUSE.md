# 复用、借鉴与依赖许可

原则：只复用许可清晰、经过验证的成果；不整仓复制、不拼接不兼容框架。本产品是独立实现，**没有把 C01 源码复制进 `app/`**。

## C01 Factory Twin（MIT）

- 仓库：https://github.com/michael-panamarou/factory-twin
- 固定 commit：`59da28bad6c0c9d6ea5d0ebf705a83245275ef18`
- 许可：MIT（Copyright (c) 2026 Factory Twin contributors），完整文本见仓库 `LICENSE`；本产品未内置其代码副本。
- 借鉴（重新实现，不是复制）：
  - 单 Canvas + 相机飞行/复位 + 列表与画布共享选择的交互组织；
  - Zustand 单快照/历史/选择的状态结构；
  - “数据源不可用时回退”与可测试性的思路；
  - Playwright 用投影辅助点击 3D 设备的测试方法。
- 未复用：C01 的 React 组件源码、模型资产（Kenney CC0 未进入本产品）、2D 平面图代码、模拟器代码、WebSocket 协议实现。
- 差异：本产品无 WebSocket/服务端；工艺图为独立 SVG；模拟核心按 Task 004 E02 重写并补齐独立固体/水守恒、滞回与重置语义。

## Task 004 实验（本项目自有）

- 设备注册表/端口/管线思路、程序化泵/仓/池、资产清单与哈希方法迁移自 Task 004 实验（早期实验未纳入公开版），在 `app/` 内重写为产品结构。
- 模拟器在一阶库存模型基础上按 Task 004 审查补齐：固体/水分别守恒、reset 语义、3 s/5 s 滞后、独立告警历史、零给矿 null。

## 运行依赖许可（npm 实际安装版本，package-lock 锁定）

| 依赖 | 版本（实际） | 许可 |
|---|---|---|
| react / react-dom | 19.3.x | MIT |
| three | 0.187.0 | MIT |
| @react-three/fiber | 9.8.x | MIT |
| @react-three/drei | 10.7.x | MIT |
| zustand | 5.1.x | MIT |
| vite | 8.4.0 | MIT |
| typescript | 6.0.x | Apache-2.0 |
| vitest | 5.1.2 | MIT |
| @playwright/test | 1.65.x | Apache-2.0 |

依赖树与精确版本以 `app/package-lock.json` 为准；未引入 GPL/AGPL 运行时依赖。

## 资产

见 `ASSETS.md`：2 个 CC0 GLB（发布者声明，AI 生成）+ 4 个自有程序化模型。未使用 C02 的 Vue/Element Plus 代码、C03（无许可）、C04（AGPL）或 C05（仅浮选研究参考）。
