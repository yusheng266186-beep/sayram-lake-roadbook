# 赛里木湖畔 · 伊犁八日

自贡往返，五至六人同行。攻略包含八天行程、路线与地点地图、住宿、食单、行前清单和返程试算。

[打开攻略](https://yusheng266186-beep.github.io/sayram-lake-roadbook/) · [下载离线版](https://yusheng266186-beep.github.io/sayram-lake-roadbook/sayram-offline.zip)

## 本地构建

```sh
python3 -m pip install -r source/requirements-build.txt
SAYRAM_RELEASE=1 SAYRAM_SITE_DIST=_site python3 source/build.py
```

生成的 `赛里木湖畔-伊犁八日.html` 可直接打开。`_site/` 包含在线版和离线下载包。`main` 分支的站点源码更新后，GitHub Actions 会重新构建并发布。
