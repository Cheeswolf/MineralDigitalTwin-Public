# 测试与复现说明（Task 007）

所有命令在 `app/` 下执行。实测环境：Windows 10.0.26200、Node v22.21.0、npm 10.9.4、Chrome 158；GPU 性能测试使用 RTX 4060 Laptop（有界面 Chrome），稳定性使用无头 SwiftShader。

## 1. 单元与集成测试（模拟核心）

```bash
npm test
```

- 16 个 Vitest 用例（`packages/sim/test/simulator.test.ts`），覆盖 T01–T05：稳态/单位、固体与水**分别**守恒、事件与恢复、滞回/重置/确定性、快照一致性；原断言保留，未放宽阈值。
- 守恒阈值 `max(1e-6 t, 1e-8 × 该物料累计输入)`。

## 2. 质量证据脚本（T02/T06/T07）

```bash
node --experimental-strip-types tests/perf/mass-balance.mjs
node --experimental-strip-types tests/perf/topology-audit.mjs
node --experimental-strip-types tests/assets/verify-assets.mjs
```

- `mass-balance.mjs`：正常、三个独立故障、组合、零给矿、零泵流、零给矿+零泵流共 8 个场景各 3600 tick；逐 tick 计算两种物料误差、非负/有限、最终库存与累计输入/产出/池溢流，输出 `tests/task-007/mass-balance.json`。
- `topology-audit.mjs`：6 设备/9 边端口世界坐标、端点误差、waypoints 与**实际渲染用 Catmull-Rom 曲线**采样（64 点）的最大上升与净落差，输出 `tests/task-007/topology.json`。
- `verify-assets.mjs`：剩余 2 个 GLB 的字节与 SHA256，输出 `tests/task-007/assets-verify.json`。

## 3. 浏览器验收（T09–T13、T15 历史）

```bash
npm run test:e2e        # 开发服务器（5190），14 个用例
npm run test:e2e:prod   # 生产构建 + preview，14 个用例（正式证据）
```

覆盖：

1. 加载总览、模拟标识、KPI、六设备列表与 6 个 3D 标签、无 pageError/console/资源失败/外部请求；
2. **六个设备逐一真实画布鼠标拾取**（不调用 store/列表），焦点相机与 Esc 复位 position/target ≤0.1 m；
3. 拖拽不误选、空白点击取消；
4. 工艺图六个节点、水边界、同 ID 选择、3D↔SVG 10 次；
5. 泵故障：流量/压力下降、池位初期上升、溢流下降、图/3D 状态、告警定位、恢复与 reset（用产品同源 step 加速时钟，未改 UI 数据）；
6. 轴承温升：温度/振动、状态、工艺图、趋势、恢复与 reset；
7. 分级异常：P80 上升与预警、复位；
8. 六设备详情/趋势；BN 给矿趋势明确标注“不是独立料位测量”；
9. **T15 历史**：产品 store 连续 1800 次真实 `step`，断言 history=900、首样本滚动淘汰、最后样本=当前快照，输出 `history-bound.json`；
10. 拓扑自检：9 边端点 ≤0.15 m、waypoints 与渲染曲线重力全部通过；
11. 滚轮缩放、右键平移；
12. 1280×720 干净总览、工艺图、详情滚动与关键控件；六设备 1280 包围盒投影均在画布内（边缘 ≥4 px）；
13. WebGL 不可用回退（独立项目，`--disable-webgl`）；
14. 左键拖拽旋转：相机 position 变化、target 保持稳定且不误选。

截图输出：`tests/task-007/after/`（本地生成，不提交到 Git）。

## 4. 性能（T14）

```bash
npm run build
cd web && npx vite preview --port 5191 --strictPort   # 另开终端
cd .. && node tests/perf/perf.mjs
```

有界面 Chrome（真实 GPU）、1440×900、预热 10 s、连续采样 60 s；输出 `tests/task-007/perf.json` 与 `after/12-perf-overview.png`。判定（Task 005 预算）：中位 FPS ≥30、p95 ≤50 ms、calls ≤250、triangles ≤200k。

## 5. 长时间稳定性（T15）

PowerShell：

```powershell
$env:STABILITY_MINUTES=30; node tests/perf/stability.mjs
```

bash：

```bash
STABILITY_MINUTES=30 node tests/perf/stability.mjs
```

生产预览、30 分钟、每 15 s 交互（选设备、切换视图、暂停/继续），每 2 分钟注入事件、每 5 分钟重置；记录异常、JS 堆、历史、FPS，输出 `tests/task-007/stability.json`。历史上限由第 3 节第 9 项单独验证（无重置 1800 step）。

## 6. 独立可移植（T16）

把 `app/` 复制到干净目录（排除 `node_modules`、`dist`、`test-results`），执行：

```bash
npm ci
npm test
npm run typecheck
npm run build
npm run test:e2e:prod
```

e2e 首个用例断言运行时请求仅 `127.0.0.1`/`localhost`；源码无 `upstream/`、`experiments/` 导入与绝对路径。


历史交付的测试结果见根 README。公开版不附原始实验日志，需自行执行测试复核。
