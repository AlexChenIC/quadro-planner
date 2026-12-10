# QUADRO 搭建手册

[打开中文选型页](https://alexchenic.github.io/quadro-planner/) · [在 Claude 打开搭搭手册](https://claude.ai/artifact/Vv4iCJwTuCgjLmJoTLbN8T)

用已有的 Adventure、Beginner 和 Evolution 从 57 个精选官方模型中挑选。填写孩子的月龄、套装数量与可用空地的长宽，选择这次想玩的动作。每个候选都列出核对依据，并链接到 QUADRO 的模型资料和搭建说明。

## 页面如何筛选

- **套装**按官方模型的整套用料核对。一行代表一次搭一个模型，假设套装完整、零件可用。
- **月龄**取自各模型的起始月龄。孩子当天的兴趣、能力和所需看护仍需现场判断。
- **空间**按矩形净空计算，允许长宽旋转 90°。模型四周各留至少 200 cm，因此本体长宽分别加 400 cm。尺寸未填全时，结果会提示还需要核对什么。模型总高、平台高与自由跌落高度有不同含义。[官方安全手册 §6–8](https://quadroworld.com/files/manuals/Sicherheitsanweisung.pdf#page=16)
- **活动**采用本项目整理的中文标签。选择一个动作后，候选方案须同时包含这个动作。选「全部动作」即可浏览其他类型。
- **收藏与分享**保存在当前浏览器。配置链接可在两台设备间传递一次快照，持有链接的人可以读取其中的选型条件和收藏。家庭也可导出 JSON 另行保存。

## 资料来源

套装、模型编号、年龄、外形尺寸和说明书以制造商模型库为依据，打开具体模型可以复核。多件套、需要额外配件和有多组互相冲突尺寸的方案只在能准确表示条件时收录。型号目录覆盖上述三种套装，原厂数据库还包含其他产品。

- [Adventure 模型](https://quadroworld.com/en/designs/by-product/adventure) · [Beginner 模型](https://quadroworld.com/en/designs/by-product/beginner) · [Evolution 模型](https://quadroworld.com/en/designs/by-product/evolution)
- [官方套装与安全说明书下载](https://quadroworld.com/en/downloads)
- [参考项目「攀爬架宝库」](https://mynthquadro.github.io/)提供按零件盘点、搜索更多 DIY 方案的工具。

本项目由家庭独立制作。模型图和搭建说明链接到 QUADRO 官方资料，中文名称与活动分类由本项目整理。

## 本地运行

在仓库目录执行 `python3 -m http.server 8000`，然后打开 `http://localhost:8000`。网站以静态文件运行，支持 GitHub Pages。使用 Node 22 或更新版本执行 `node --test` 可检查选型规则。

## 在 Claude Code 发布

运行 `npm ci` 和 `npm run build:artifact`，得到可离线打开的 `dist/quadro-planner.html`。在已登录的 Claude Code 会话中让它把这个文件发布为 Artifact。页面会内嵌脚本、样式和首页插图。在限制外部图片的宿主里，方案卡仍可显示占地示意并打开原厂图纸。[Claude Code Artifacts 文档](https://code.claude.com/docs/en/artifacts)
