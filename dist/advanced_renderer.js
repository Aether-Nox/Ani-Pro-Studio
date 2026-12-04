// advanced_renderer.js
window.MangaRenderer = class MangaRenderer {
  static loadCustomFont(fontName, fontUrl) {
    if (!fontUrl) return;
    const cleanUrl = fontUrl.trim().replace(/^["']|["']$/g, "");
    const font = new FontFace(fontName, `url("${cleanUrl}")`);
    font
      .load()
      .then((loadedFont) => {
        document.fonts.add(loadedFont);
        console.log(`Loaded custom font: ${fontName}`);
        window.dispatchEvent(new CustomEvent("gemini-font-loaded", { detail: { fontName } }));
      })
      .catch((err) => console.error("Font load error:", err));
  }

  static renderSFX(ctx, text, x, y, maxW) {
    if (!ctx || !text) return;
    const canvasW = ctx.canvas.width;
    const canvasH = ctx.canvas.height;
    const safeMaxW = Math.max(80, Math.min(canvasW * 0.75, (maxW || 120) * 1.6));

    let fontSize = Math.max(20, Math.min(64, Math.round((maxW || 120) / 3.2)));
    const fontFamily =
      document.body?.style?.getPropertyValue("--manga-font") || "'Comic Sans MS', sans-serif";

    ctx.save();
    ctx.font = `italic 900 ${fontSize}px ${fontFamily}`;

    const words = String(text).trim().split(/\s+/);
    let lines = [];

    for (let attempt = 0; attempt < 6; attempt++) {
      ctx.font = `italic 900 ${fontSize}px ${fontFamily}`;
      lines = [];
      let currentLine = "";

      for (let i = 0; i < words.length; i++) {
        const testLine = currentLine ? `${currentLine} ${words[i]}` : words[i];
        if (ctx.measureText(testLine).width > safeMaxW && currentLine) {
          lines.push(currentLine);
          currentLine = words[i];
        } else {
          currentLine = testLine;
        }
      }
      if (currentLine) lines.push(currentLine);

      const widest = Math.max(...lines.map((l) => ctx.measureText(l).width), 0);
      if (widest <= safeMaxW || fontSize <= 16) break;
      fontSize = Math.max(16, Math.round(fontSize * 0.82));
    }

    const lineHeight = fontSize * 1.15;
    const totalH = lines.length * lineHeight;
    const widestLine = Math.max(...lines.map((l) => ctx.measureText(l).width), 40);

    const padX = widestLine / 2 + 16;
    const padY = totalH / 2 + 16;
    const clampedX = Math.max(padX, Math.min(canvasW - padX, x));
    const clampedY = Math.max(padY, Math.min(canvasH - padY, y));

    ctx.translate(clampedX, clampedY);
    ctx.rotate((-12 * Math.PI) / 180);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.fillStyle = "#fffa65";
    ctx.strokeStyle = "#2d3436";
    ctx.lineWidth = Math.max(4, Math.round(fontSize * 0.16));
    ctx.lineJoin = "round";
    ctx.miterLimit = 2;

    const startY = -((lines.length - 1) * lineHeight) / 2;
    lines.forEach((line, idx) => {
      const ly = startY + idx * lineHeight;
      ctx.shadowColor = "rgba(0,0,0,0.75)";
      ctx.shadowBlur = 8;
      ctx.shadowOffsetX = 3;
      ctx.shadowOffsetY = 3;
      ctx.strokeText(line, 0, ly);

      ctx.shadowColor = "transparent";
      ctx.fillText(line, 0, ly);
    });

    ctx.restore();
  }

  static _canvasToJpegBlob(canvas, quality = 0.94) {
    if(canvas.blob instanceof Blob)return Promise.resolve(canvas.blob);
    return new Promise((resolve) => {
      if (typeof canvas.toBlob === "function") {
        canvas.toBlob(
          (blob) => {
            if (blob) {
              resolve(blob);
            } else {
              const b64 = canvas.toDataURL("image/jpeg", quality).split(",")[1];
              resolve(b64);
            }
          },
          "image/jpeg",
          quality
        );
      } else {
        const b64 = canvas.toDataURL("image/jpeg", quality).split(",")[1];
        resolve(b64);
      }
    });
  }

  static _triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.style.display = "none";
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 10000);
  }

  static async exportCBZ(canvases) {
    if (typeof JSZip === "undefined") throw new Error("JSZip library not found.");
    if (!canvases || canvases.length === 0) throw new Error("No rendered pages to export.");

    const zip = new JSZip();
    const safeTitle = (document.title || "Translated Chapter")
      .replace(/[<>&'"]/g, "")
      .substring(0, 120);

    const xml = `<?xml version="1.0" encoding="utf-8"?>
<ComicInfo xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <Title>${safeTitle}</Title>
  <PageCount>${canvases.length}</PageCount>
  <Manga>Yes</Manga>
</ComicInfo>`;
    zip.file("ComicInfo.xml", xml);

    for (let i = 0; i < canvases.length; i++) {
      const payload = await MangaRenderer._canvasToJpegBlob(canvases[i], 0.94);
      const pageNum = String(i + 1).padStart(3, "0");
      if (typeof payload === "string") {
        zip.file(`Page_${pageNum}.jpg`, payload, { base64: true });
      } else {
        zip.file(`Page_${pageNum}.jpg`, payload);
      }
    }

    const content = await zip.generateAsync({ type: "blob" });
    MangaRenderer._triggerBlobDownload(content, "Translated_Chapter.cbz");
  }

  static async exportZIP(canvases) {
    if (typeof JSZip === "undefined") throw new Error("JSZip library not found.");
    if (!canvases || canvases.length === 0) throw new Error("No rendered pages to export.");

    const zip = new JSZip();
    const folder = zip.folder("Translated_Images");

    for (let i = 0; i < canvases.length; i++) {
      const payload = await MangaRenderer._canvasToJpegBlob(canvases[i], 0.94);
      const pageNum = String(i + 1).padStart(3, "0");
      if (typeof payload === "string") {
        folder.file(`Page_${pageNum}.jpg`, payload, { base64: true });
      } else {
        folder.file(`Page_${pageNum}.jpg`, payload);
      }
    }

    const content = await zip.generateAsync({ type: "blob" });
    MangaRenderer._triggerBlobDownload(content, "Translated_Images.zip");
  }

  // Minimal image-only PDF writer. Pages are already compressed JPEG blobs.
  static async exportPDF(pages) {
    if(!pages.length)throw new Error('No rendered pages.');
    const enc=new TextEncoder(),chunks=[],offsets=[0];let length=0;
    const put=x=>{const b=typeof x==='string'?enc.encode(x):x;chunks.push(b);length+=b.byteLength??b.size;};
    const obj=(id,body)=>{offsets[id]=length;put(`${id} 0 obj\n`);put(body);put('\nendobj\n');};
    put('%PDF-1.4\n% Manga Pro\n');obj(1,'<< /Type /Catalog /Pages 2 0 R >>');obj(2,`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_,i)=>`${3+i*3} 0 R`).join(' ')}] >>`);
    for(let i=0;i<pages.length;i++){
      const p=pages[i],id=3+i*3,jpeg=await MangaRenderer._canvasToJpegBlob(p);if(!(jpeg instanceof Blob))throw new Error('Invalid JPEG');
      const scale=Math.min(1,14400/p.width,14400/p.height),w=Math.max(1,Math.round(p.width*scale)),h=Math.max(1,Math.round(p.height*scale));
      obj(id,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Im0 ${id+1} 0 R >> >> /Contents ${id+2} 0 R >>`);
      offsets[id+1]=length;put(`${id+1} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.size} >>\nstream\n`);put(jpeg);put('\nendstream\nendobj\n');
      const stream=`q ${w} 0 0 ${h} 0 0 cm /Im0 Do Q\n`;obj(id+2,`<< /Length ${enc.encode(stream).length} >>\nstream\n${stream}endstream`);
    }
    const xref=length;put(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);for(let i=1;i<offsets.length;i++)put(`${String(offsets[i]).padStart(10,'0')} 00000 n \n`);put(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);MangaRenderer._triggerBlobDownload(new Blob(chunks,{type:'application/pdf'}),'Translated_Chapter.pdf');
  }
};
