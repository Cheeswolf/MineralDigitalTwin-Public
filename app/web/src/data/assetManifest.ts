export interface AssetRecord {
  id: string;
  name: string;
  file: string;
  url: string;
  page: string;
  license: string;
  bytes: number;
  sha256: string;
  triangles: number;
  sourceSizeM: [number, number, number];
  source: string;
  note: string;
}

/** CC0 assets still used at runtime (verified in Task 004; BM replaced by a self-built mill in Task 007). */
export const ASSET_MANIFEST: Record<'CY-01' | 'FD-01', AssetRecord> = {
  'CY-01': {
    id: 'CY-01',
    name: '水力旋流器组',
    file: 'hydrocyclone-13403.glb',
    url: 'https://cdn.3dassets.dev/assets/13403/v1/model.glb',
    page: 'https://3dassets.dev/assets/ore-processing-and-haulage-plant-cyclone-cluster-0c656350',
    license: 'CC0 1.0 Universal',
    bytes: 231740,
    sha256: 'fe32487d5e8ce872f81541a53fd1e8b4ea2c1b5a298f5a6e8e77cdf182b404a3',
    triangles: 4748,
    sourceSizeM: [6.39, 8.42, 5.91],
    source: '3D Assets · Ore Processing and Haulage Plant（AI 生成，发布者声明 CC0）',
    note: '八旋流器、溢流/底流溜槽与支架；缩放至水平最大边 6.0 m 并置于 3.6 m 平台。',
  },
  'FD-01': {
    id: 'FD-01',
    name: '重载板式给料机',
    file: 'apron-feeder-13382.glb',
    url: 'https://cdn.3dassets.dev/assets/13382/v1/model.glb',
    page: 'https://3dassets.dev/assets/ore-processing-and-haulage-plant-apron-feeder-3357b8e3',
    license: 'CC0 1.0 Universal',
    bytes: 131308,
    sha256: 'cd1ee570317477f86a03aec9907be1a156129b69f670096eaafd98e9ddbf29ba',
    triangles: 2668,
    sourceSizeM: [5.9, 6.1, 10.19],
    source: '3D Assets · Ore Processing and Haulage Plant（AI 生成，发布者声明 CC0）',
    note: '含受料斗；源长轴沿 Z，产品绕 Y 旋转 90° 对齐工艺 +X，缩放至长 7.5 m。',
  },
};

export const OTHER_ASSETS_NOTE =
  'BN-01 给料仓、BM-01 球磨机、SU-01 矿浆池、PU-01 渣浆泵为项目自有程序化几何（无第三方资产）。BM-01 原 CC0 GLB（ball-mill-13401.glb，SHA256 4cb5dd7b…）因网格按材质合并、无法安全拆分其集成平台/排矿池/泵，Task 007 改为自制单机模型并保留独立筒体旋转；原文件与许可记录保留在 app/docs/ASSETS.md。未使用 kernelCAD 候选（其 GLB 链接 2026-11-30 返回 404）。';
