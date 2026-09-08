# 沉没之境 · Hyper3D 海底遗迹

在一片可以探索的海洋中，寻找石门、古老石碑、木船残骸和沉海宝箱。

本项目基于 [emollick/abyssal-living-deep](https://github.com/emollick/abyssal-living-deep) 改造，原项目基于 [Token-Gremlin 的 ABYSSAL](https://github.com/Token-Gremlin/natural-disasters)。保留原作者版权声明和 MIT 许可；原版介绍见 [UPSTREAM_README](docs/UPSTREAM_README.md)。

## 在线体验

- [进入海底探索](https://aiwhos.github.io/hyper3d-sunken-relics/)
- [GitHub 项目](https://github.com/AIWHOS/hyper3d-sunken-relics)

## 本次新增

- 接入四件通过 **Hyper3D Rodin MCP** 真实生成的 GLB 模型：遗迹之门、古老石碑、木船残骸和沉海宝箱。
- 四件模型随世界种子和地形设置重新定位，复用海洋的水下雾、光照和双输出渲染流程。
- 四个藏品入口：分别返回预设观察角度。点击入口会显示模型，避免此前处于隐藏状态时找不到藏品。
- “对比原海洋”：同时隐藏四件新增模型，便于在同一视角观察改造前后。
- 中文主题、主要导航和模型来源说明。高级海洋功能保留原项目设置。
- 保留海洋探索、天气、生物观察与原有摄影按钮。

这是真实运行的三维资产接入代码，不是视频背景。这些资产是静态展示，没有开门、开箱、拾取或模型碰撞玩法。

## 开发

需要 Node.js 20.19+ 或 22.12+。项目使用 npm 与 Vite。

```sh
PUPPETEER_SKIP_DOWNLOAD=true npm ci
npm run dev
npm test
node tools/relic-assets.mjs
npm run build
```

网页入口是 index.html，构建产物在 dist。模型位于 public/models，使用相对路径，因此可以放在 GitHub Pages 的仓库子路径。

建议使用支持 WebGL2、浮点渲染目标和硬件加速的桌面浏览器。移动端可使用触屏游动按钮，但大型海洋场景的流畅度取决于设备；可以降低海洋设置中的画质。

## 发布到 GitHub Pages

1. 将本项目放入你自己的 GitHub 仓库，保留 LICENSE 和来源说明。
2. 在仓库 Settings → Pages，将 Source 设为 GitHub Actions。
3. 在 Actions 中运行 **Deploy to GitHub Pages** 工作流。
4. 发布成功后，工作流会给出网页地址。

已有工作流只在手动触发时发布，避免每次普通提交都自动上线。没有把 Hyper3D API 密钥放进前端：生成发生在制作阶段，网页只加载生成好的模型。

## 模型与制作记录

当前四件资产均已在 **AIwhos** 新账号下重新生成（2026-09-08），模型文件与来源链接同步更新。

四次生成均通过 Hyper3D Rodin MCP / rodin_generate，参数为 Gen-2.5-Medium、PBR、Quad、GLB。网页只加载已生成的文件，不在访问时消耗生成额度。

| 模型 | 区域 | 新账号生成结果 |
|---|---|---|
| 遗迹之门 | 珊瑚礁中心 | [查看生成结果](https://hyper3d.ai/workspace/rodin/8211aaea-31c9-4caf-9f38-29a4931b8f1c) |
| 古老石碑 | 遗迹附近 | [查看生成结果](https://hyper3d.ai/workspace/rodin/531df94d-ec45-4d60-b901-9952e233257a) |
| 木船残骸 | 海带林边缘 | [查看生成结果](https://hyper3d.ai/workspace/rodin/9f821f72-cca2-4e42-9944-dfe4d5f05c91) |
| 沉海宝箱 | 珊瑚礁区域 | [查看生成结果](https://hyper3d.ai/workspace/rodin/86688897-f371-4b09-9cb3-73e92eca4366) |

模型来源面板提供四个永久结果页。源文件在 public/models；尺寸、摆放、观察点和生成 ID 在 src/underwater/RelicCatalog.js。材质沿用原始颜色、法线、粗糙度和金属度贴图，适配海洋渲染流程。

新增模型在后台独立载入，某件失败不会阻止探索其余海洋；界面显示逐件状态并提供重试。链接中的 asset=gate|stele|wreck|chest 可指定初始藏品；relic=0 隐藏全部藏品，relic=1 显示。

模型由本次用户授权生成，作为本项目的展示资产提供；原上游 MIT 许可适用于其代码，不代表上游作者创作了这些模型。进一步使用应遵守生成服务适用条款。

## 可选的 WebMCP

在支持 document.modelContext 的浏览器中，页面注册 get_relic_state、visit_relic、set_relic_visibility 三个工具，与可见按钮共用操作。visit_relic 接受 id（gate、stele、wreck、chest），set_relic_visibility 接受布尔值 visible。普通浏览器不需要此能力。WebMCP 是网页操作接口；与制作模型时调用的 Hyper3D Rodin MCP 是不同环节。
