# 键数打字 · 拼音打字练习与成绩统计

纯静态站点（无后端、无构建步骤），可直接部署到 GitHub Pages。

在线地址：<https://romainyang.github.io/dazi-practice/>

## 功能

- **拼音打字练习**：汉字上方显示带声调拼音，直接敲拼音字母判定（不敲声调，`ü` 用 `v`），中文标点对应英文标点，英文/数字直接敲。无需在输入法里选候选词。
- **多音字容错**：一个字的所有读音都能通过，例如「长」打 `chang` 或 `zhang` 都算对。
- **上传任意文本**：
  - 粘贴文字
  - `.txt / .md / .csv`（自动识别 UTF-8 / GBK）
  - `.docx`（mammoth）
  - `.pdf`（pdf.js 提取文字层；扫描版自动转图片识别）
  - `.jpg / .png / .webp`（tesseract.js 中英混合 OCR）
  - 提取结果可在页面里手工修改后再保存
- **文章库**：内置 10 篇练习文本 + 自己上传的文章；支持搜索、分类/语言筛选、排序、收藏、分页。
- **成绩统计**：练习次数、累计字数/时长、平均与最高速度、平均准确率、连续练习天数；速度趋势折线、每日练习量柱状图、易错字排行、历史记录（可单条删除），支持导出/导入 JSON 备份。
- **练习辅助**：实时速度/准确率/用时/进度、键位提示（高亮下一个要按的键）、字号三档、拼音显示开关。

## 数据说明

所有数据（上传的文章、练习记录、设置）保存在**本机浏览器的 localStorage**，不上传服务器。换电脑或清浏览器数据前，请到「成绩统计 → 导出备份」保存 JSON。

## 目录结构

```
index.html      文章库 / 首页
practice.html   练习页
upload.html     上传文本
stats.html      成绩统计
assets/css/     样式
assets/js/      engine(打字判定) store(本地存储) parse(文件解析) practice/library/upload/stats
vendor/         第三方库（本地托管，不依赖 CDN）
  pinyin-pro / mammoth / pdf.js / tesseract.js + core + 中英语言包
```

## 本地运行

任意静态服务器即可，例如：

```bash
python -m http.server 8080
# 打开 http://127.0.0.1:8080/
```

直接双击 `index.html` 也能用，但图片识别（需要 Web Worker + fetch 本地文件）建议走 http。

## 部署

仓库 Settings → Pages → Source 选择 `Deploy from a branch`，分支 `main`、目录 `/ (root)`。仓库已带 `.nojekyll`，vendor 目录会被原样发布。

## 已知限制

- 老版 `.doc` 不支持，请先另存为 `.docx`。
- 图片 OCR 用的是 tesseract 中文字模型，印刷体识别率不错，手写体和复杂排版会有错字，保存前请在预览框里核对。
- 首次使用图片识别需加载约 5MB 语言包。
- 统计只在本机累计，没有账号和云同步。
