# 资料来源与引用

本产品不复制厂商图纸、报告原图或第三方源码；以下来源用于工艺、设备、布局与量级依据。访问日期均为 2026-11-30。

| ID | 来源 | 用途 | 限制 |
|---|---|---|---|
| S01 | [Digitalization Solutions in the Mineral Processing Industry: The Case of GTK Mintec, Finland](https://www.mdpi.com/2075-163x/12/2/210)，Minerals 2022 12(2) 210，§6.5.1/§6.5.2 | 闭路磨矿分级流程与监测参数 | 试验厂，非本项目现场；未复制图表 |
| S02 | [Equinox Gold, Technical Report on the Fazenda Gold Mine](https://www.sec.gov/Archives/edgar/data/1756607/000106299325001693/exhibit99-1.htm)，2025-01-31，§17.1.5 | 工业量级参考（66 t/h、635 kW、P80 75 μm 等） | 不还原该厂，不采用其整套参数 |
| S03 | [Metso Grinding classification system](https://www.metso.com/portfolio/grinding-classification-system/) | 模块化钢架/平台/连接概念 | 厂商资料，仅参考 |
| S04 | [Metso MHC Series hydrocyclones](https://www.metso.com/portfolio/mhc-series/) | 分级状态/roping 背景 | 不复制模型/图纸 |
| S05 | [Metso MD Series mill discharge pumps](https://www.metso.com/portfolio/md-series/) | 磨矿排料泵功能位置 | 厂商模型不代表再分发许可 |
| S06 | [Metso Horizontal grinding mills](https://www.metso.com/mining/grinding/grinding-mills/) | 卧式磨机外观/布置 | 仅参考 |
| S07 | [Metso flotation process audit](https://www.metso.com/insights/blog/mining-and-metals/flotation-process-audit-and-bottleneck-identification/) | 浮选复杂度背景（本期不做浮选） | 仅背景 |

## 软件与资产来源

| 项 | 来源 | 许可 | 使用方式 |
|---|---|---|---|
| C01 Factory Twin | https://github.com/michael-panamarou/factory-twin ，固定 commit `59da28bad6c0c9d6ea5d0ebf705a83245275ef18` | MIT | **学习架构与测试思路，未复制源码**；详见 `REUSE.md` |
| 两个运行时设备 GLB | 3D Assets 包：https://3dassets.dev/packs/ore-processing-and-haulage-plant | CC0 1.0（发布者声明，AI 生成） | 本地化使用，SHA256 见 `ASSETS.md` |
| React / Three.js / R3F / drei / Zustand / Vite | npm 生态 | MIT | 运行时依赖 |
| TypeScript | npm | Apache-2.0 | 构建依赖 |
| Playwright / Vitest | npm | Apache-2.0 / MIT | 测试依赖 |

## 明确未使用

- 厂商 P&ID、CAD、铭牌、泵曲线、现场数据（未取得）。
- C03/C04 代码（C03 无许可证；C04 AGPL-3.0 + 内容许可）。
- 任何付费 API、真实 PLC/OPC UA 连接、账号或密钥。
