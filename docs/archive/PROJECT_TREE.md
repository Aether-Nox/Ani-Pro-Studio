# Project File Tree

- **Total Folders:** 83
- **Total Files:** 612
- **Total Items:** 695

```text
Manga-Pro-15/
|-- dist/
|   |-- advanced_renderer.js
|   |-- ai18.mjs
|   |-- auto.js
|   |-- background.js
|   |-- capture.js
|   |-- content.js
|   |-- core.js
|   |-- core17.js
|   |-- core18.js
|   |-- dual.js
|   |-- gpu-settings.js
|   |-- gpu18.mjs
|   |-- inference18.js
|   |-- manga_core.wasm
|   |-- memory-options.js
|   |-- memory-options18.js
|   |-- options17.js
|   |-- options18.js
|   |-- pcm.js
|   |-- reader17.js
|   |-- reader18.js
|   |-- strip_scan.wasm
|   |-- studio-options17.js
|   |-- studio-options18.js
|   |-- tri.js
|   |-- v17-content.js
|   |-- v17-pcm.js
|   |-- v17-worker.js
|   |-- v18-content.js
|   |-- v18-worker.js
|   |-- voices18.mjs
|   +-- wasm-config.js
|-- fixtures/
|   |-- frame.html
|   |-- index.html
|   |-- panel.png
|   +-- speech18.wav
|-- icons/
|   |-- icon128.png
|   |-- icon16.png
|   |-- icon32.png
|   +-- icon48.png
|-- node_modules/
|   |-- .bin/
|   |   |-- tsc
|   |   |-- tsc.cmd
|   |   |-- tsc.ps1
|   |   |-- tsserver
|   |   |-- tsserver.cmd
|   |   +-- tsserver.ps1
|   |-- mp18runtime/
|   |   |-- base/
|   |   |   |-- onnx/
|   |   |   |   |-- decoder_model_merged_quantized.onnx
|   |   |   |   +-- encoder_model_quantized.onnx
|   |   |   |-- added_tokens.json
|   |   |   |-- config.json
|   |   |   |-- generation_config.json
|   |   |   |-- normalizer.json
|   |   |   |-- preprocessor_config.json
|   |   |   |-- special_tokens_map.json
|   |   |   |-- tokenizer_config.json
|   |   |   +-- tokenizer.json
|   |   |-- fp32/
|   |   |   +-- whisper-small/
|   |   |       +-- onnx/
|   |   |           |-- decoder_model_merged.onnx
|   |   |           +-- encoder_model.onnx
|   |   |-- package/
|   |   |   |-- dist/
|   |   |   |   |-- ort-wasm-simd-threaded.jsep.mjs
|   |   |   |   |-- ort-wasm-simd-threaded.jsep.wasm
|   |   |   |   |-- ort.webgpu.min.mjs
|   |   |   |   |-- transformers.min.js
|   |   |   |   +-- transformers.web.min.js
|   |   |   +-- LICENSE
|   |   |-- rejected/
|   |   |   |-- decoder_model_merged_fp16.onnx
|   |   |   |-- decoder_model_merged_quantized.onnx
|   |   |   +-- encoder_model_fp16.onnx
|   |   |-- small/
|   |   |   |-- onnx/
|   |   |   |   |-- decoder_model_merged_quantized.onnx
|   |   |   |   +-- encoder_model_quantized.onnx
|   |   |   |-- added_tokens.json
|   |   |   |-- config.json
|   |   |   |-- generation_config.json
|   |   |   |-- normalizer.json
|   |   |   |-- preprocessor_config.json
|   |   |   |-- special_tokens_map.json
|   |   |   |-- tokenizer_config.json
|   |   |   +-- tokenizer.json
|   |   |-- upstream/
|   |   |   |-- decoder_model_merged_fp16.onnx
|   |   |   +-- encoder_model_fp16.onnx
|   |   |-- fleurs.json
|   |   |-- get32.py
|   |   |-- huggingface-transformers-3.8.1.tgz
|   |   |-- legacy.cjs
|   |   |-- onnxruntime-web-1.22.0-dev.20250409-89f8206ba4.tgz
|   |   |-- probe-high.cjs
|   |   |-- probe.cjs
|   |   |-- test-config.json
|   |   +-- test.wav
|   |-- typescript/
|   |   |-- bin/
|   |   |   |-- tsc
|   |   |   +-- tsserver
|   |   |-- lib/
|   |   |   |-- cs/
|   |   |   |   +-- diagnosticMessages.generated.json
|   |   |   |-- de/
|   |   |   |   +-- diagnosticMessages.generated.json
|   |   |   |-- es/
|   |   |   |   +-- diagnosticMessages.generated.json
|   |   |   |-- fr/
|   |   |   |   +-- diagnosticMessages.generated.json
|   |   |   |-- it/
|   |   |   |   +-- diagnosticMessages.generated.json
|   |   |   |-- ja/
|   |   |   |   +-- diagnosticMessages.generated.json
|   |   |   |-- ko/
|   |   |   |   +-- diagnosticMessages.generated.json
|   |   |   |-- pl/
|   |   |   |   +-- diagnosticMessages.generated.json
|   |   |   |-- pt-br/
|   |   |   |   +-- diagnosticMessages.generated.json
|   |   |   |-- ru/
|   |   |   |   +-- diagnosticMessages.generated.json
|   |   |   |-- tr/
|   |   |   |   +-- diagnosticMessages.generated.json
|   |   |   |-- zh-cn/
|   |   |   |   +-- diagnosticMessages.generated.json
|   |   |   |-- zh-tw/
|   |   |   |   +-- diagnosticMessages.generated.json
|   |   |   |-- _tsc.js
|   |   |   |-- _tsserver.js
|   |   |   |-- _typingsInstaller.js
|   |   |   |-- lib.d.ts
|   |   |   |-- lib.decorators.d.ts
|   |   |   |-- lib.decorators.legacy.d.ts
|   |   |   |-- lib.dom.asynciterable.d.ts
|   |   |   |-- lib.dom.d.ts
|   |   |   |-- lib.dom.iterable.d.ts
|   |   |   |-- lib.es2015.collection.d.ts
|   |   |   |-- lib.es2015.core.d.ts
|   |   |   |-- lib.es2015.d.ts
|   |   |   |-- lib.es2015.generator.d.ts
|   |   |   |-- lib.es2015.iterable.d.ts
|   |   |   |-- lib.es2015.promise.d.ts
|   |   |   |-- lib.es2015.proxy.d.ts
|   |   |   |-- lib.es2015.reflect.d.ts
|   |   |   |-- lib.es2015.symbol.d.ts
|   |   |   |-- lib.es2015.symbol.wellknown.d.ts
|   |   |   |-- lib.es2016.array.include.d.ts
|   |   |   |-- lib.es2016.d.ts
|   |   |   |-- lib.es2016.full.d.ts
|   |   |   |-- lib.es2016.intl.d.ts
|   |   |   |-- lib.es2017.arraybuffer.d.ts
|   |   |   |-- lib.es2017.d.ts
|   |   |   |-- lib.es2017.date.d.ts
|   |   |   |-- lib.es2017.full.d.ts
|   |   |   |-- lib.es2017.intl.d.ts
|   |   |   |-- lib.es2017.object.d.ts
|   |   |   |-- lib.es2017.sharedmemory.d.ts
|   |   |   |-- lib.es2017.string.d.ts
|   |   |   |-- lib.es2017.typedarrays.d.ts
|   |   |   |-- lib.es2018.asyncgenerator.d.ts
|   |   |   |-- lib.es2018.asynciterable.d.ts
|   |   |   |-- lib.es2018.d.ts
|   |   |   |-- lib.es2018.full.d.ts
|   |   |   |-- lib.es2018.intl.d.ts
|   |   |   |-- lib.es2018.promise.d.ts
|   |   |   |-- lib.es2018.regexp.d.ts
|   |   |   |-- lib.es2019.array.d.ts
|   |   |   |-- lib.es2019.d.ts
|   |   |   |-- lib.es2019.full.d.ts
|   |   |   |-- lib.es2019.intl.d.ts
|   |   |   |-- lib.es2019.object.d.ts
|   |   |   |-- lib.es2019.string.d.ts
|   |   |   |-- lib.es2019.symbol.d.ts
|   |   |   |-- lib.es2020.bigint.d.ts
|   |   |   |-- lib.es2020.d.ts
|   |   |   |-- lib.es2020.date.d.ts
|   |   |   |-- lib.es2020.full.d.ts
|   |   |   |-- lib.es2020.intl.d.ts
|   |   |   |-- lib.es2020.number.d.ts
|   |   |   |-- lib.es2020.promise.d.ts
|   |   |   |-- lib.es2020.sharedmemory.d.ts
|   |   |   |-- lib.es2020.string.d.ts
|   |   |   |-- lib.es2020.symbol.wellknown.d.ts
|   |   |   |-- lib.es2021.d.ts
|   |   |   |-- lib.es2021.full.d.ts
|   |   |   |-- lib.es2021.intl.d.ts
|   |   |   |-- lib.es2021.promise.d.ts
|   |   |   |-- lib.es2021.string.d.ts
|   |   |   |-- lib.es2021.weakref.d.ts
|   |   |   |-- lib.es2022.array.d.ts
|   |   |   |-- lib.es2022.d.ts
|   |   |   |-- lib.es2022.error.d.ts
|   |   |   |-- lib.es2022.full.d.ts
|   |   |   |-- lib.es2022.intl.d.ts
|   |   |   |-- lib.es2022.object.d.ts
|   |   |   |-- lib.es2022.regexp.d.ts
|   |   |   |-- lib.es2022.string.d.ts
|   |   |   |-- lib.es2023.array.d.ts
|   |   |   |-- lib.es2023.collection.d.ts
|   |   |   |-- lib.es2023.d.ts
|   |   |   |-- lib.es2023.full.d.ts
|   |   |   |-- lib.es2023.intl.d.ts
|   |   |   |-- lib.es2024.arraybuffer.d.ts
|   |   |   |-- lib.es2024.collection.d.ts
|   |   |   |-- lib.es2024.d.ts
|   |   |   |-- lib.es2024.full.d.ts
|   |   |   |-- lib.es2024.object.d.ts
|   |   |   |-- lib.es2024.promise.d.ts
|   |   |   |-- lib.es2024.regexp.d.ts
|   |   |   |-- lib.es2024.sharedmemory.d.ts
|   |   |   |-- lib.es2024.string.d.ts
|   |   |   |-- lib.es5.d.ts
|   |   |   |-- lib.es6.d.ts
|   |   |   |-- lib.esnext.array.d.ts
|   |   |   |-- lib.esnext.collection.d.ts
|   |   |   |-- lib.esnext.d.ts
|   |   |   |-- lib.esnext.decorators.d.ts
|   |   |   |-- lib.esnext.disposable.d.ts
|   |   |   |-- lib.esnext.error.d.ts
|   |   |   |-- lib.esnext.float16.d.ts
|   |   |   |-- lib.esnext.full.d.ts
|   |   |   |-- lib.esnext.intl.d.ts
|   |   |   |-- lib.esnext.iterator.d.ts
|   |   |   |-- lib.esnext.promise.d.ts
|   |   |   |-- lib.esnext.sharedmemory.d.ts
|   |   |   |-- lib.scripthost.d.ts
|   |   |   |-- lib.webworker.asynciterable.d.ts
|   |   |   |-- lib.webworker.d.ts
|   |   |   |-- lib.webworker.importscripts.d.ts
|   |   |   |-- lib.webworker.iterable.d.ts
|   |   |   |-- tsc.js
|   |   |   |-- tsserver.js
|   |   |   |-- tsserverlibrary.d.ts
|   |   |   |-- tsserverlibrary.js
|   |   |   |-- typescript.d.ts
|   |   |   |-- typescript.js
|   |   |   |-- typesMap.json
|   |   |   |-- typingsInstaller.js
|   |   |   +-- watchGuard.js
|   |   |-- LICENSE.txt
|   |   |-- package.json
|   |   |-- README.md
|   |   |-- SECURITY.md
|   |   +-- ThirdPartyNoticeText.txt
|   +-- .package-lock.json
|-- release/
|   |-- Brave-RTX.cmd
|   |-- Chrome-RTX.cmd
|   |-- Manga-Pro-16.8.0.zip
|   |-- Manga-Pro-17.0.0.zip
|   |-- Manga-Pro-17.1.0.zip
|   |-- Manga-Pro-18.0.0.zip
|   |-- Manga-Pro-18.1.0.zip
|   |-- Manga-Pro-store.zip
|   |-- SHA256SUMS-16.8.0.txt
|   |-- SHA256SUMS-17.0.0.txt
|   |-- SHA256SUMS-17.1.0.txt
|   |-- SHA256SUMS-18.0.0.txt
|   |-- SHA256SUMS-18.1.0.txt
|   +-- SHA256SUMS.txt
|-- rust-core/
|   |-- src/
|   |   +-- lib.rs
|   |-- target/
|   |   |-- debug/
|   |   |   |-- build/
|   |   |   |   +-- manga_core/
|   |   |   |       |-- 0f4edf6d878c8acb/
|   |   |   |       |   |-- fingerprint/
|   |   |   |       |   |   |-- dep-lib-manga_core
|   |   |   |       |   |   |-- invoked.timestamp
|   |   |   |       |   |   |-- lib-manga_core
|   |   |   |       |   |   |-- lib-manga_core.json
|   |   |   |       |   |   +-- output-lib-manga_core
|   |   |   |       |   +-- out/
|   |   |   |       |       |-- libmanga_core.dll.a
|   |   |   |       |       |-- libmanga_core.rlib
|   |   |   |       |       |-- manga_core.d
|   |   |   |       |       +-- manga_core.dll
|   |   |   |       |-- 1bbf96f19d8320b7/
|   |   |   |       |   |-- fingerprint/
|   |   |   |       |   |   |-- dep-test-lib-manga_core
|   |   |   |       |   |   |-- invoked.timestamp
|   |   |   |       |   |   |-- output-test-lib-manga_core
|   |   |   |       |   |   |-- test-lib-manga_core
|   |   |   |       |   |   +-- test-lib-manga_core.json
|   |   |   |       |   +-- out/
|   |   |   |       |       |-- manga_core-1bbf96f19d8320b7.d
|   |   |   |       |       +-- manga_core-1bbf96f19d8320b7.exe
|   |   |   |       +-- 28c7d2bc109af739/
|   |   |   |           +-- out/
|   |   |   |-- examples/
|   |   |   |-- incremental/
|   |   |   |   |-- manga_core-2m2etvelz96ik/
|   |   |   |   |   |-- s-hortkfs6nu-03e8i0f-4kxweudczk5ma6lgbk9o85wao/
|   |   |   |   |   |   |-- 016xw3xe1hdr2dv842ra4ibdz.o
|   |   |   |   |   |   |-- 02dk2td2dr96he9o9flrwsim3.o
|   |   |   |   |   |   |-- 0svigy66s5jw44km7pj6ly872.o
|   |   |   |   |   |   |-- 14063qbmdgrf8h7uiadr0hsn5.o
|   |   |   |   |   |   |-- 14c1o0ccy1ck7xnm0wuyr0pjy.o
|   |   |   |   |   |   |-- 166gdnmgmp2pqd4o8m4q5ojx1.o
|   |   |   |   |   |   |-- 1fwlw5oeptbcktzoh4nlhegpd.o
|   |   |   |   |   |   |-- 1q38lc80972l7c9v7jmu6eu32.o
|   |   |   |   |   |   |-- 1tet4ikxfht06vqrkonlsm5je.o
|   |   |   |   |   |   |-- 2098brvve6gkv7el25regcbko.o
|   |   |   |   |   |   |-- 268te33daf6iy9wt95zpmj76w.o
|   |   |   |   |   |   |-- 2f79emzx6q5nhtxliqbwjs47u.o
|   |   |   |   |   |   |-- 2izqhrx1ioc4au6hu42b1a2gj.o
|   |   |   |   |   |   |-- 2kpdca6hub8w5a89zcsta6xls.o
|   |   |   |   |   |   |-- 2ofhvru5mvus1hfwhu3dp5nx6.o
|   |   |   |   |   |   |-- 2pw26m3j47yu1vkd7jb1zxm6d.o
|   |   |   |   |   |   |-- 2qoo6jqenwmmrj487052hfg9p.o
|   |   |   |   |   |   |-- 3f0mi8z53447184ev1q8axwnj.o
|   |   |   |   |   |   |-- 3hxfni4rfx13nqm3w4qhjpt32.o
|   |   |   |   |   |   |-- 3ncno8mtc5f02rwguzkbyku9r.o
|   |   |   |   |   |   |-- 4051zlvw0svt9znyk2d2o3s1x.o
|   |   |   |   |   |   |-- 46306rdamcddol9as9qcghovf.o
|   |   |   |   |   |   |-- 4evu0yu7hbhji9khxhswzf67w.o
|   |   |   |   |   |   |-- 4gixh83rpjfhtu1n8z139q2h7.o
|   |   |   |   |   |   |-- 4kg1abixcv98g7uvgpriwoa8r.o
|   |   |   |   |   |   |-- 4plwp6h6bxf822hwamk6zs1ls.o
|   |   |   |   |   |   |-- 4sird274ildlpvxcofvv5pc1q.o
|   |   |   |   |   |   |-- 5cvima31af260fh04kd4ckfkw.o
|   |   |   |   |   |   |-- 5dxqt129hn6gpe87ajii8lrb0.o
|   |   |   |   |   |   |-- 5gxqz82eceaw3stsmatj22ax8.o
|   |   |   |   |   |   |-- 5m3tren64ed6njw90qo1z6q4m.o
|   |   |   |   |   |   |-- 5o1xiw26uexi4e7qhugl610z6.o
|   |   |   |   |   |   |-- 5xc3syuyi4tbmwn3vsadv0yd9.o
|   |   |   |   |   |   |-- 67u3qqwx1b5tq6u474cmetnvd.o
|   |   |   |   |   |   |-- 697nbcslw2fk4jby6nkqs1ibd.o
|   |   |   |   |   |   |-- 6gtawdmmhxs7xbp5m1zn3rois.o
|   |   |   |   |   |   |-- 6kry0qqh1npkcl46f34n1exvb.o
|   |   |   |   |   |   |-- 6oozjnquiqae5smf11qlmdqxq.o
|   |   |   |   |   |   |-- 6rln8go737y6r41ce1p193qj3.o
|   |   |   |   |   |   |-- 6sr89xklmv8sp6a3httilx9ju.o
|   |   |   |   |   |   |-- 6ymk5x5pdwag3g8jakvzwa7zg.o
|   |   |   |   |   |   |-- 729y4gjk3sbkmdrwa1n3jhyng.o
|   |   |   |   |   |   |-- 7p2mu8uoyvmeikkw4hevlrm18.o
|   |   |   |   |   |   |-- 7tesnbdo8mgihg3ctx017hguo.o
|   |   |   |   |   |   |-- 7vdpk3fiel9n6xkjzcdrrsuo7.o
|   |   |   |   |   |   |-- 7x27lb8eih95l9sm0jj06uumv.o
|   |   |   |   |   |   |-- 81chck7fycp2ubakuyeifk7k6.o
|   |   |   |   |   |   |-- 81is0vsrgoactw6z2qcfjs2he.o
|   |   |   |   |   |   |-- 8c2qrakybyxjec5dgt40ckqup.o
|   |   |   |   |   |   |-- 8e2g2jhhmlucz6oo5c4l74bq4.o
|   |   |   |   |   |   |-- 8ghxdyl8lget7jt84zeikqhzr.o
|   |   |   |   |   |   |-- 8ku4u2npc43arom0de36h2vbl.o
|   |   |   |   |   |   |-- 8qm8h202wwa86wczdc8ew0y41.o
|   |   |   |   |   |   |-- 8u8zk6iwp9jx8l75i8xkazogd.o
|   |   |   |   |   |   |-- 912wspdi2bgzzp7rvhthyzlb3.o
|   |   |   |   |   |   |-- 97j9agu5bkv490t6n1twy4dyx.o
|   |   |   |   |   |   |-- 9jeazcuvzyioxbl43xpk4ugx0.o
|   |   |   |   |   |   |-- 9nm2ld4gu4xn03ekpsq2ywct9.o
|   |   |   |   |   |   |-- ac3ev0273o2dszf65sv48nhod.o
|   |   |   |   |   |   |-- at0branrcnz0uij04q9ki7bur.o
|   |   |   |   |   |   |-- b9is9i8z2g20a7o8yi7r3slot.o
|   |   |   |   |   |   |-- baschvq7h5zj6yhihtqddd9q4.o
|   |   |   |   |   |   |-- beces6i3dbsze8oa4d7gih32y.o
|   |   |   |   |   |   |-- blu3cq82q4fi5r4n1spwq2ks2.o
|   |   |   |   |   |   |-- bpawnqur40pzzr0mmtdkuh4dg.o
|   |   |   |   |   |   |-- bqx56p8vtgcz6voad82ngvr19.o
|   |   |   |   |   |   |-- brupz15cfyyx42ajwk2n9qmda.o
|   |   |   |   |   |   |-- bxvow8swmyiry2isamhgyn5ud.o
|   |   |   |   |   |   |-- c3335889b6xvk9k47lon69h4t.o
|   |   |   |   |   |   |-- c5r5yfv58tkbm6jyl5yxrvv0s.o
|   |   |   |   |   |   |-- c8y047lknko09dixxyfzwweih.o
|   |   |   |   |   |   |-- cbue3oep0e4bg077t2ae59vln.o
|   |   |   |   |   |   |-- cbytfhvyhxt00yww4oucmpuco.o
|   |   |   |   |   |   |-- ce4iulda7ov5y6p6efwd7gydv.o
|   |   |   |   |   |   |-- cruyv2wwjrjflbyfm93jn8lyd.o
|   |   |   |   |   |   |-- cuh22w32q9s5wlljmtkdu1fqp.o
|   |   |   |   |   |   |-- d3eo1iyksnh7bi3eo9ecxz2lf.o
|   |   |   |   |   |   |-- d4hp72lad2f9k4bt8sss3gqrg.o
|   |   |   |   |   |   |-- dep-graph.bin
|   |   |   |   |   |   |-- dt5gadcshtxsrjhd4qcy84rll.o
|   |   |   |   |   |   |-- dv9ik3icarlp6d11j8edzv2xi.o
|   |   |   |   |   |   |-- dy0afsvdiogzwvyk4cs6j0ynt.o
|   |   |   |   |   |   |-- dzrdbjnnjhby078817xjeco5a.o
|   |   |   |   |   |   |-- ee51x7xqylulxla4cwgziaeyv.o
|   |   |   |   |   |   |-- ew8kra8l9xpzikpskwawub43n.o
|   |   |   |   |   |   |-- f08fbnqrknlezlbjba6t5vdzx.o
|   |   |   |   |   |   |-- f5i5x6hk75smxtvcbm7nnd5ex.o
|   |   |   |   |   |   |-- query-cache.bin
|   |   |   |   |   |   +-- work-products.bin
|   |   |   |   |   +-- s-hortkfs6nu-03e8i0f.lock
|   |   |   |   +-- manga_core-2oic90myp6q2y/
|   |   |   |       |-- s-hortkfs6l2-01oe557-169zot4lzzrc39lsi7n51plc0/
|   |   |   |       |   |-- 0176bc5tt06vqal8sno3d61a5.o
|   |   |   |       |   |-- 082bc2pm8pp5ug5q7k063qppb.o
|   |   |   |       |   |-- 082rrg4pkj4h5t2qs79bjdjmu.o
|   |   |   |       |   |-- 0mosixpx69eqq0mb24x8tw37s.o
|   |   |   |       |   |-- 0mzvpk1j0dk0m7t9b5ge4q9ei.o
|   |   |   |       |   |-- 0o43aza75wxghdpl36y0166eg.o
|   |   |   |       |   |-- 0pba5hr4csku0jor19x54k02l.o
|   |   |   |       |   |-- 1aisgt7yy9ic5ztdugu5du91q.o
|   |   |   |       |   |-- 1e25ks7svlwme6zw98uyu59n0.o
|   |   |   |       |   |-- 1kxu70rgho4n463h2y2qvtltn.o
|   |   |   |       |   |-- 298d84uz7xjx88sici9zbs33x.o
|   |   |   |       |   |-- 2do4sqqpvyiil1069casjeqqs.o
|   |   |   |       |   |-- 2sn599acz890vsjcbpuupiang.o
|   |   |   |       |   |-- 370vc525seipns1iwroc1xf2d.o
|   |   |   |       |   |-- 3dzcu8d3g555b936cu0dryjno.o
|   |   |   |       |   |-- 3e31m7esoijxnnspvazdye9xr.o
|   |   |   |       |   |-- 3j3jyd35us5x8r5yiefcpqst9.o
|   |   |   |       |   |-- 3m50kjizivv33vms6nrq3us9n.o
|   |   |   |       |   |-- 3ump1ynboaxnh5xt97a7l1sfi.o
|   |   |   |       |   |-- 3wvvggo4qsbmf2npfhzhse5cw.o
|   |   |   |       |   |-- 5129p9wu0y1q0c5n4260vw0dz.o
|   |   |   |       |   |-- 52szetgxmcm5gzgdvq09q100x.o
|   |   |   |       |   |-- 5qsajmi2gi47apb23n8o2xwm0.o
|   |   |   |       |   |-- 5x9zrxtb4trszcvca8cm8p9la.o
|   |   |   |       |   |-- 69f0btgik16t7akih98ssatam.o
|   |   |   |       |   |-- 6agyfgusomxpduybqwpi95r5n.o
|   |   |   |       |   |-- 6kp3daobd23dvq9mlgu6zg3mp.o
|   |   |   |       |   |-- 6r87hj7ughxlgzipcc3a5klu5.o
|   |   |   |       |   |-- 6te1dc3sfo0np4fp93v554za1.o
|   |   |   |       |   |-- 723pdarv6q8uo026tsjm0ao30.o
|   |   |   |       |   |-- 73nw7y4xmzil8a2q1389c7gzh.o
|   |   |   |       |   |-- 76tmo5ayrqb6y7bkqvho2md0g.o
|   |   |   |       |   |-- 7mooar59ck0iamqw6v0562142.o
|   |   |   |       |   |-- 8bo0h2btzpjafip3kp43ctnr6.o
|   |   |   |       |   |-- 8elibue578xxelfb462qny20r.o
|   |   |   |       |   |-- 8xi07pi1c0rq3j0aeqnjspbgs.o
|   |   |   |       |   |-- 9afnsyuu3urd1a4ihrx3l2zsi.o
|   |   |   |       |   |-- 9c81d1e1pl75ru9frg7qzj250.o
|   |   |   |       |   |-- 9db4v63qriqqduhlt0e1a46i5.o
|   |   |   |       |   |-- 9r1994uvixyjhm8znop93x423.o
|   |   |   |       |   |-- 9vwau236kqn0d36hycmjxirid.o
|   |   |   |       |   |-- a5304esmlm53ekvnvo206b7da.o
|   |   |   |       |   |-- bf1pgm53qe6ld8mhbhicz7ln5.o
|   |   |   |       |   |-- bqw6bugkota54hlnj2b9flt20.o
|   |   |   |       |   |-- bw92iflqvehzxmwuqzqzc8u6s.o
|   |   |   |       |   |-- by13va3hncyw49q1k7rek75id.o
|   |   |   |       |   |-- cexbzkqf3j5hqqyml8ykvsero.o
|   |   |   |       |   |-- cpack8vkqsb8uz1xhny37uyui.o
|   |   |   |       |   |-- d6wwg0e58759fka81td5stwgv.o
|   |   |   |       |   |-- d95vkmynsvkos6raottyu3jwh.o
|   |   |   |       |   |-- d9x3z98iw3122g3jkr9inla09.o
|   |   |   |       |   |-- dazgokep8izif0u3f5pwrdtge.o
|   |   |   |       |   |-- dep-graph.bin
|   |   |   |       |   |-- dq0u0jxtfd83uujba6m0uv924.o
|   |   |   |       |   |-- dssaecc8dflwts22flzutn0xg.o
|   |   |   |       |   |-- duhtr1z71mjz6m6n2tt9s7ial.o
|   |   |   |       |   |-- e368d2hktp3z93r29jxemmj8q.o
|   |   |   |       |   |-- ea3v24fi1wp645muzrhv2lww0.o
|   |   |   |       |   |-- efv5r2sq5e91ovpznapmnp5j4.o
|   |   |   |       |   |-- ej2q0178cudvsx9gdrnc3u9ph.o
|   |   |   |       |   |-- esau4km5sm10mlbd3aoo85ebs.o
|   |   |   |       |   |-- ews9jz434twe1zhmu6pse98wm.o
|   |   |   |       |   |-- ewupikhhv38ggawewffxj58hb.o
|   |   |   |       |   |-- f169iu5op160mhh6cib354gfy.o
|   |   |   |       |   |-- f2qljuygvw883z46b85e8otr6.o
|   |   |   |       |   |-- metadata.rmeta
|   |   |   |       |   |-- query-cache.bin
|   |   |   |       |   +-- work-products.bin
|   |   |   |       +-- s-hortkfs6l2-01oe557.lock
|   |   |   |-- .cargo-artifact-lock
|   |   |   |-- .cargo-build-lock
|   |   |   +-- .cargo-lock
|   |   |-- release/
|   |   |   |-- build/
|   |   |   |-- examples/
|   |   |   |-- incremental/
|   |   |   |-- .cargo-artifact-lock
|   |   |   |-- .cargo-build-lock
|   |   |   +-- .cargo-lock
|   |   |-- wasm32-unknown-unknown/
|   |   |   |-- release/
|   |   |   |   |-- build/
|   |   |   |   |   +-- manga_core/
|   |   |   |   |       +-- 6246583c697b902d/
|   |   |   |   |           |-- fingerprint/
|   |   |   |   |           |   |-- dep-lib-manga_core
|   |   |   |   |           |   |-- invoked.timestamp
|   |   |   |   |           |   |-- lib-manga_core
|   |   |   |   |           |   |-- lib-manga_core.json
|   |   |   |   |           |   +-- output-lib-manga_core
|   |   |   |   |           +-- out/
|   |   |   |   |               |-- libmanga_core.rlib
|   |   |   |   |               |-- manga_core.d
|   |   |   |   |               +-- manga_core.wasm
|   |   |   |   |-- examples/
|   |   |   |   |-- incremental/
|   |   |   |   |-- .cargo-artifact-lock
|   |   |   |   |-- .cargo-build-lock
|   |   |   |   |-- .cargo-lock
|   |   |   |   |-- libmanga_core.d
|   |   |   |   |-- libmanga_core.rlib
|   |   |   |   |-- manga_core.d
|   |   |   |   +-- manga_core.wasm
|   |   |   +-- CACHEDIR.TAG
|   |   |-- .rustc_info.json
|   |   +-- CACHEDIR.TAG
|   |-- Cargo.lock
|   +-- Cargo.toml
|-- rust-v17/
|   |-- src/
|   |   +-- lib.rs
|   |-- Cargo.lock
|   +-- Cargo.toml
|-- scripts/
|   |-- ai18-files.json
|   |-- build-rust.mjs
|   |-- build-rust17.mjs
|   |-- build.mjs
|   |-- build17.mjs
|   |-- build18.mjs
|   |-- gpu-models.py
|   |-- gpu18-files.json
|   |-- package.mjs
|   |-- trim-onnx.py
|   +-- verify18.py
|-- src/
|   |-- v17/
|   |   |-- auto.js
|   |   |-- caption-worker.js
|   |   |-- data-message.js
|   |   |-- dual.js
|   |   |-- features.js
|   |   |-- fit.js
|   |   |-- library.js
|   |   |-- memory-options.js
|   |   |-- memory.js
|   |   |-- panels.js
|   |   |-- pcm.js
|   |   |-- scan.js
|   |   |-- subtitles-ui.js
|   |   |-- subtitles.js
|   |   |-- timed-captions.js
|   |   |-- transfer.js
|   |   |-- translate-message.js
|   |   +-- vision.js
|   |-- v18/
|   |   |-- ai.mjs
|   |   |-- bridge.js
|   |   |-- caption-worker.js
|   |   |-- gpu-control.js
|   |   |-- gpu-settings.js
|   |   |-- gpu-ui.js
|   |   |-- gpu.mjs
|   |   |-- inference.js
|   |   |-- speech.js
|   |   |-- strip.js
|   |   |-- subtitles.js
|   |   |-- tools.js
|   |   |-- tri.js
|   |   |-- vision.js
|   |   |-- voice-match.js
|   |   +-- voices.mjs
|   |-- advanced_renderer.js
|   |-- background.js
|   |-- caption-worker.js
|   |-- capture.js
|   |-- content.js
|   |-- core.ts
|   |-- pcm.js
|   |-- studio.ts
|   |-- subtitles-ui.js
|   |-- subtitles.js
|   +-- timed-captions.js
|-- tests/
|   |-- bench-scan.cjs
|   |-- bench17.cjs
|   |-- browser_fixture.py
|   |-- browser-live.cjs
|   |-- core.test.cjs
|   |-- db_migration.py
|   |-- dual-smoke.cjs
|   |-- fleurs18.py
|   |-- gpu-browser.cjs
|   |-- gpu-smoke.cjs
|   |-- gpu18.test.cjs
|   |-- live-fixture18.js
|   |-- models18.cjs
|   |-- smoke18.cjs
|   |-- speech18.cjs
|   |-- start-mode.test.cjs
|   |-- studio.test.cjs
|   |-- v17.test.cjs
|   +-- v18.test.cjs
|-- vendor/
|   |-- ai18/
|   |   |-- whisper/
|   |   |   |-- onnx/
|   |   |   |   |-- decoder_model_merged_quantized.onnx
|   |   |   |   +-- encoder_model_quantized.onnx
|   |   |   |-- added_tokens.json
|   |   |   |-- config.json
|   |   |   |-- generation_config.json
|   |   |   |-- normalizer.json
|   |   |   |-- preprocessor_config.json
|   |   |   |-- special_tokens_map.json
|   |   |   |-- tokenizer_config.json
|   |   |   +-- tokenizer.json
|   |   |-- APACHE-2.0.txt
|   |   |-- detect.onnx
|   |   |-- NOTICE.md
|   |   |-- ONNX-LICENSE.txt
|   |   |-- ort-wasm-simd-threaded.jsep.mjs
|   |   |-- ort-wasm-simd-threaded.jsep.wasm
|   |   |-- ort.webgpu.min.mjs
|   |   |-- paint.onnx
|   |   |-- transformers.mjs
|   |   +-- WHISPER-LICENSE.txt
|   |-- gpu18/
|   |   |-- speaker/
|   |   |   +-- onnx/
|   |   |       +-- model.onnx
|   |   |-- whisper-small/
|   |   |   |-- onnx/
|   |   |   |   |-- decoder_model_merged.onnx
|   |   |   |   +-- encoder_model.onnx
|   |   |   |-- added_tokens.json
|   |   |   |-- config.json
|   |   |   |-- generation_config.json
|   |   |   |-- normalizer.json
|   |   |   |-- preprocessor_config.json
|   |   |   |-- special_tokens_map.json
|   |   |   |-- tokenizer_config.json
|   |   |   +-- tokenizer.json
|   |   |-- NOTICE.md
|   |   +-- sample.wav
|   |-- JSZip-LICENSE.md
|   +-- jszip.min.js
|-- .gitignore
|-- AQ_KEY_FIX_16.4.2.md
|-- BUILD_FIX_README.txt
|-- CACHE_RECOVERY_16.4.1.md
|-- capture.html
|-- dashboard-preview.png
|-- GPU_RESULTS.md
|-- gpu.css
|-- gpu.html
|-- hud-preview.png
|-- inference18.html
|-- KEY_COUNT_FIX_16.4.3.md
|-- manifest.json
|-- options.html
|-- options.js
|-- options17.html
|-- options18.html
|-- package-lock.json
|-- package.json
|-- popup.css
|-- popup.html
|-- popup.js
|-- PREFLIGHT_16.4.6.md
|-- PRIVACY_DRAFT.md
|-- PROJECT_TREE.md
|-- QUEUE_FIX_16.4.8.md
|-- QUOTA_DIAGNOSTICS_16.4.7.md
|-- QUOTA_RESET_16.4.5.md
|-- reader.css
|-- reader.html
|-- reader.js
|-- reader17.html
|-- reader18.html
|-- README.md
|-- REVIEW_16.5.md
|-- SECURITY_REVIEW.md
|-- START_MODE_FIX_16.4.4.md
|-- studio-options.js
|-- studio.css
|-- TEST_RESULTS_15.1.txt
|-- TEST_RESULTS_15.2.txt
|-- TEST_RESULTS_15.3.txt
|-- TEST_RESULTS_15.4.txt
|-- TEST_RESULTS_16.4.1.txt
|-- TEST_RESULTS_16.4.2.txt
|-- TEST_RESULTS_16.4.3.txt
|-- TEST_RESULTS_16.4.4.txt
|-- TEST_RESULTS_16.4.5.txt
|-- TEST_RESULTS_16.4.6.txt
|-- TEST_RESULTS_16.4.7.txt
|-- TEST_RESULTS_16.4.8.txt
|-- TEST_RESULTS_16.4.txt
|-- TEST_RESULTS_16.txt
|-- TEST_RESULTS.txt
|-- tsconfig.json
|-- UPDATE_15.1.md
|-- UPDATE_15.2.md
|-- UPDATE_15.3.md
|-- UPDATE_15.4.md
|-- UPDATE_16.4.md
|-- UPDATE_16.md
+-- V18_RESULTS.md
```
