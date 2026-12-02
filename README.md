# MineralDigitalTwin · 选矿厂三维数字孪生

**V1.0.0 | MIT | 浏览器交互式概念原型**

一个闭路磨矿分级工段的数字孪生演示：通过三维设备、流程图、实时模拟指标、趋势和告警，展示工业监控界面与模拟模型的联动。

> 所有数据均为模拟数据，设备几何与工艺参数为概念演示。不得用于实际生产控制、工艺设计、施工或安全决策。

![三维总览](screenshots/01-overview-1440.png)

## 功能

- 六台/组设备：给料仓、板式给料机、球磨机、矿浆池、渣浆泵、水力旋流器组。
- 三维交互：拖拽旋转、滚轮缩放、右键平移；点击模型、列表或工艺图选择设备，Esc 返回总览。
- 工艺图、设备状态、KPI、趋势和告警使用同一模拟快照。
- 三类可恢复模拟故障：泵流量下降、磨机轴承温升、分级异常；支持暂停、继续和重置。
- 独立 TypeScript 模拟核心，简化库存模型、固体与水分别守恒。
- 无后端、账号或数据库；安装依赖后运行时无需公网。

| 球磨机详情 | 工艺流程 |
| --- | --- |
| ![详情](screenshots/02-mill-detail-1440.png) | ![工艺图](screenshots/03-diagram-1440.png) |

![泵故障演示](screenshots/04-pump-fault-1440.png)

## 快速启动

需要 Node.js ≥ 22.12、npm 和支持 WebGL2 的浏览器。首次安装需联网。

```bash
git clone https://github.com/Cheeswolf/MineralDigitalTwin-Public.git
cd MineralDigitalTwin-Public/app
npm ci
npm run build
npm run preview
```

打开 http://localhost:5190 。开发模式运行 `npm run dev`。请勿双击 HTML 文件。

## 技术架构

| 层次 | 技术 |
| --- | --- |
| 前端 | React、TypeScript、Vite |
| 三维 | Three.js、React Three Fiber、Drei、WebGL2 |
| 状态管理 | Zustand |
| 模拟 | 独立 TypeScript workspace |
| 测试 | Vitest、Playwright、守恒和拓扑检查 |

```text
app/
  web/             交互界面、三维场景、本地模型
  packages/sim/    模拟核心
  tests/           单元及端到端测试、质量核验脚本
  docs/            模型假设、资料来源、资产与测试文档
  licenses/        第三方许可说明
screenshots/       实际运行截图
LICENSE            自有代码 MIT 许可
```

## 测试

在 `app/` 内运行：

```bash
npm test
npm run typecheck
npm run build
npm run test:e2e:prod
node --experimental-strip-types tests/perf/mass-balance.mjs
node --experimental-strip-types tests/perf/topology-audit.mjs
node --experimental-strip-types tests/assets/verify-assets.mjs
```

端到端测试默认使用系统 Chrome，可设置 PW_CHROMIUM_PATH 使用指定 Chromium。历史交付记录为单元测试 16/16、生产端到端测试 14/14、8 场景 × 3600 tick 双物料守恒通过、2/2 资产哈希匹配。仅在同一台 Windows 机器进行独立解压验证；公开快照未重新实测。未附原始测试日志，以上数字为历史记录而非新的 CI 结果。

## 技术文档

[模型假设](app/docs/ASSUMPTIONS.md) · [资料来源](app/docs/SOURCES.md) · [资产清单](app/docs/ASSETS.md) · [复用说明](app/docs/REUSE.md) · [测试方法](app/docs/TESTING.md)

## 已知限制

概念级接口与几何、总览中泵的局部遮挡、小屏工艺图字号偏小；未验证移动端、其他机器或 Edge。不含真实 PLC/OPC UA、完整历史回放或工业级物理校准。

## 许可

项目自有代码使用 [MIT License](LICENSE)。两份第三方 GLB 由 3DAssets.dev 发布，资产包声明 CC0 1.0；发布者权属未独立核实，不纳入 MIT 授权范围。第三方依赖遵循各自许可。详见[第三方许可](app/licenses/README.md)。

本项目为 AI 辅助完成的学习型工程原型，公开版仅保留可复现产品及必要技术资料。
