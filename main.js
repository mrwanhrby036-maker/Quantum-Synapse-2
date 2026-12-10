(() => {
  const input = document.querySelector('#fileInput');
  const dropzone = document.querySelector('#dropzone');
  const browseButton = document.querySelector('#browseButton');
  const imageList = document.querySelector('#imageList');
  const imageSection = document.querySelector('#imageSection');
  const counter = document.querySelector('#fileCounter');
  const clearButton = document.querySelector('#clearButton');
  const convertButton = document.querySelector('#convertButton');
  const statusMessage = document.querySelector('#statusMessage');
  const pageSizeSelect = document.querySelector('#pageSize');
  const marginInput = document.querySelector('#margin');
  const marginValue = document.querySelector('#marginValue');
  const orientationButtons = [...document.querySelectorAll('.orientation-option')];
  const arabicDigits = new Intl.NumberFormat('ar-EG');
  let images = [];
  let orientation = 'auto';
  let dragIndex = null;
  let isConverting = false;

  const formatSize = bytes => bytes < 1024 * 1024
    ? `${(bytes / 1024).toFixed(0)} KB`
    : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

  function setStatus(message, kind = '') {
    statusMessage.textContent = message;
    statusMessage.className = `status-message${kind ? ` ${kind}` : ''}`;
  }

  function render() {
    imageSection.hidden = images.length === 0;
    counter.textContent = `${arabicDigits.format(images.length)} ${images.length === 1 ? 'صورة' : 'صور'}`;
    convertButton.disabled = images.length === 0 || isConverting;
    imageList.replaceChildren();

    images.forEach((image, index) => {
      const item = document.createElement('div');
      item.className = 'image-item';
      item.draggable = true;
      item.dataset.index = String(index);
      item.addEventListener('dragstart', event => {
        dragIndex = index;
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', String(index));
        requestAnimationFrame(() => item.classList.add('dragging'));
      });
      item.addEventListener('dragend', () => {
        dragIndex = null;
        item.classList.remove('dragging');
        imageList.querySelectorAll('.drag-over').forEach(el => el.classList.remove('drag-over'));
      });
      item.addEventListener('dragover', event => {
        if (dragIndex === null) return;
        event.preventDefault();
        item.classList.add('drag-over');
      });
      item.addEventListener('dragleave', () => item.classList.remove('drag-over'));
      item.addEventListener('drop', event => {
        event.preventDefault();
        const from = dragIndex ?? Number(event.dataTransfer.getData('text/plain'));
        if (!Number.isNaN(from) && from !== index) {
          const [moved] = images.splice(from, 1);
          images.splice(index, 0, moved);
          render();
        }
      });

      const thumb = document.createElement('img');
      thumb.className = 'thumb';
      thumb.src = image.url;
      thumb.alt = '';
      const meta = document.createElement('div');
      meta.className = 'image-meta';
      const name = document.createElement('span');
      name.className = 'image-name';
      name.textContent = image.file.name;
      name.title = image.file.name;
      const size = document.createElement('span');
      size.className = 'image-size';
      size.textContent = `${formatSize(image.file.size)} · ${arabicDigits.format(image.width)} × ${arabicDigits.format(image.height)}`;
      meta.append(name, size);

      const actions = document.createElement('div');
      actions.className = 'item-actions';
      const up = makeAction('↑', 'تحريك لأعلى', index === 0, () => moveImage(index, -1));
      const down = makeAction('↓', 'تحريك لأسفل', index === images.length - 1, () => moveImage(index, 1));
      const remove = makeAction('×', `إزالة ${image.file.name}`, false, () => removeImage(index));
      remove.classList.add('remove');
      actions.append(up, down, remove);
      item.append(thumb, meta, actions);
      imageList.append(item);
    });

    if (images.length === 0 && !isConverting) setStatus('أضف صورة واحدة على الأقل للبدء');
    else if (images.length > 0 && !isConverting && !statusMessage.classList.contains('success')) {
      setStatus(`جاهز لتحويل ${arabicDigits.format(images.length)} ${images.length === 1 ? 'صورة' : 'صور'}`);
    }
  }

  function makeAction(symbol, label, disabled, handler) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'icon-button';
    button.textContent = symbol;
    button.setAttribute('aria-label', label);
    button.disabled = disabled;
    button.addEventListener('click', handler);
    return button;
  }

  function moveImage(index, direction) {
    const target = index + direction;
    if (target < 0 || target >= images.length) return;
    [images[index], images[target]] = [images[target], images[index]];
    render();
  }

  function removeImage(index) {
    URL.revokeObjectURL(images[index].url);
    images.splice(index, 1);
    setStatus(images.length ? `تمت إزالة الصورة. بقيت ${arabicDigits.format(images.length)} صور.` : 'أضف صورة واحدة على الأقل للبدء');
    render();
  }

  async function addFiles(fileList) {
    const files = [...fileList];
    const accepted = files.filter(file => file.type.startsWith('image/'));
    const rejected = files.length - accepted.length;
    if (rejected) setStatus(`تم تجاهل ${arabicDigits.format(rejected)} ملف غير صوري.`, 'error');
    if (!accepted.length) {
      if (!rejected) setStatus('لم يتم اختيار أي صور.', 'error');
      return;
    }

    setStatus('جارٍ تجهيز الصور…');
    const results = await Promise.allSettled(accepted.map(async file => {
      const url = URL.createObjectURL(file);
      try {
        const image = new Image();
        image.src = url;
        await image.decode();
        if (!image.naturalWidth || !image.naturalHeight) throw new Error('صورة غير صالحة');
        return { file, url, width: image.naturalWidth, height: image.naturalHeight };
      } catch (error) {
        URL.revokeObjectURL(url);
        throw error;
      }
    }));

    let failures = 0;
    for (const result of results) {
      if (result.status === 'fulfilled') images.push(result.value);
      else failures++;
    }
    render();
    if (failures) setStatus(`تعذّر فتح ${arabicDigits.format(failures)} من الصور المختارة.`, 'error');
    else if (rejected) setStatus(`تمت إضافة الصور. تم تجاهل ${arabicDigits.format(rejected)} ملف غير صوري.`, 'error');
    else setStatus(`تمت إضافة ${arabicDigits.format(accepted.length)} ${accepted.length === 1 ? 'صورة' : 'صور'} بنجاح.`, 'success');
  }

  browseButton.addEventListener('click', event => {
    event.stopPropagation();
    input.click();
  });
  dropzone.addEventListener('click', event => {
    if (event.target !== browseButton) input.click();
  });
  dropzone.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      input.click();
    }
  });
  input.addEventListener('change', async () => {
    await addFiles(input.files);
    input.value = '';
  });
  ['dragenter', 'dragover'].forEach(type => dropzone.addEventListener(type, event => {
    event.preventDefault();
    dropzone.classList.add('dragging');
  }));
  ['dragleave', 'drop'].forEach(type => dropzone.addEventListener(type, event => {
    event.preventDefault();
    dropzone.classList.remove('dragging');
  }));
  dropzone.addEventListener('drop', event => {
    if (event.dataTransfer?.files) addFiles(event.dataTransfer.files);
  });
  clearButton.addEventListener('click', () => {
    images.forEach(image => URL.revokeObjectURL(image.url));
    images = [];
    setStatus('تمت إزالة جميع الصور.');
    render();
  });

  orientationButtons.forEach(button => button.addEventListener('click', () => {
    orientation = button.dataset.orientation;
    orientationButtons.forEach(option => {
      const active = option === button;
      option.classList.toggle('active', active);
      option.setAttribute('aria-pressed', String(active));
    });
  }));

  marginInput.addEventListener('input', () => {
    const value = Number(marginInput.value);
    marginValue.textContent = `${arabicDigits.format(value)} مم`;
    const percent = ((value - Number(marginInput.min)) / (Number(marginInput.max) - Number(marginInput.min))) * 100;
    marginInput.style.background = `linear-gradient(to left,#6d5ce8 0%,#6d5ce8 ${percent}%,#ececf3 ${percent}%,#ececf3 100%)`;
  });

  function mmToPt(mm) { return mm * 72 / 25.4; }

  function canvasToJpeg(image, maxDimension = 4200) {
    const scale = Math.min(1, maxDimension / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('تعذّر تجهيز الصورة في هذا المتصفح.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const outputWidth = canvas.width;
    const outputHeight = canvas.height;
    return new Promise((resolve, reject) => canvas.toBlob(blob => {
      canvas.width = 1;
      canvas.height = 1;
      if (!blob) reject(new Error('تعذّر تحويل إحدى الصور.'));
      else resolve({ blob, width: outputWidth, height: outputHeight });
    }, 'image/jpeg', 0.92));
  }

  function concatBytes(parts) {
    const length = parts.reduce((sum, part) => sum + part.length, 0);
    const result = new Uint8Array(length);
    let offset = 0;
    for (const part of parts) {
      result.set(part, offset);
      offset += part.length;
    }
    return result;
  }

  function ascii(text) { return new TextEncoder().encode(text); }

  async function makePdf(imageItems) {
    const pageSpecs = [];
    for (const item of imageItems) {
      const jpeg = await canvasToJpeg(item.image);
      const jpegBytes = new Uint8Array(await jpeg.blob.arrayBuffer());
      const value = pageSizeSelect.value;
      let pageWidth, pageHeight;
      if (value === 'fit') {
        pageWidth = item.image.width;
        pageHeight = item.image.height;
      } else {
        [pageWidth, pageHeight] = value === 'letter' ? [612, 792] : [595.28, 841.89];
        if (orientation === 'auto') {
          const isLandscape = item.image.width > item.image.height;
          if (isLandscape) [pageWidth, pageHeight] = [pageHeight, pageWidth];
        } else if ((orientation === 'landscape') !== (pageWidth > pageHeight)) {
          [pageWidth, pageHeight] = [pageHeight, pageWidth];
        }
      }
      const margin = value === 'fit' ? 0 : mmToPt(Number(marginInput.value));
      const pageMarginX = Math.min(margin, pageWidth / 2 - 1);
      const pageMarginY = Math.min(margin, pageHeight / 2 - 1);
      const availableWidth = pageWidth - pageMarginX * 2;
      const availableHeight = pageHeight - pageMarginY * 2;
      const scale = Math.min(availableWidth / item.image.width, availableHeight / item.image.height);
      const drawWidth = item.image.width * scale;
      const drawHeight = item.image.height * scale;
      const x = (pageWidth - drawWidth) / 2;
      const y = (pageHeight - drawHeight) / 2;
      pageSpecs.push({ jpegBytes, pixelWidth: jpeg.width, pixelHeight: jpeg.height, pageWidth, pageHeight, x, y, drawWidth, drawHeight });
    }

    const objectCount = 2 + pageSpecs.length * 3;
    const objects = new Array(objectCount + 1);
    objects[1] = ascii('<< /Type /Catalog /Pages 2 0 R >>');
    const pageRefs = pageSpecs.map((_, index) => `${3 + index * 3} 0 R`).join(' ');
    objects[2] = ascii(`<< /Type /Pages /Kids [${pageRefs}] /Count ${pageSpecs.length} >>`);

    pageSpecs.forEach((page, index) => {
      const pageId = 3 + index * 3;
      const imageId = pageId + 1;
      const contentId = pageId + 2;
      objects[pageId] = ascii(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${page.pageWidth.toFixed(3)} ${page.pageHeight.toFixed(3)}] /Resources << /XObject << /Im0 ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>`);
      objects[imageId] = { stream: page.jpegBytes, dictionary: `<< /Type /XObject /Subtype /Image /Width ${page.pixelWidth} /Height ${page.pixelHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpegBytes.length} >>` };
      const content = `q\n${page.drawWidth.toFixed(3)} 0 0 ${page.drawHeight.toFixed(3)} ${page.x.toFixed(3)} ${page.y.toFixed(3)} cm\n/Im0 Do\nQ\n`;
      const contentBytes = ascii(content);
      objects[contentId] = { stream: contentBytes, dictionary: `<< /Length ${contentBytes.length} >>` };
    });

    const chunks = [ascii('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n')];
    const offsets = new Array(objectCount + 1).fill(0);
    let position = chunks[0].length;
    for (let id = 1; id <= objectCount; id++) {
      offsets[id] = position;
      const object = objects[id];
      const head = ascii(`${id} 0 obj\n`);
      chunks.push(head);
      position += head.length;
      if (object.stream) {
        const before = ascii(`${object.dictionary}\nstream\n`);
        const after = ascii('\nendstream');
        chunks.push(before, object.stream, after);
        position += before.length + object.stream.length + after.length;
      } else {
        const body = concatBytes([object, ascii('\n')]);
        chunks.push(body);
        position += body.length;
      }
      const end = ascii('\nendobj\n');
      chunks.push(end);
      position += end.length;
    }
    const xrefOffset = position;
    let xref = `xref\n0 ${objectCount + 1}\n0000000000 65535 f \n`;
    for (let id = 1; id <= objectCount; id++) xref += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
    const trailer = `trailer\n<< /Size ${objectCount + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
    chunks.push(ascii(xref + trailer));
    return new Blob(chunks, { type: 'application/pdf' });
  }

  convertButton.addEventListener('click', async () => {
    if (!images.length || isConverting) return;
    isConverting = true;
    convertButton.classList.add('loading');
    convertButton.disabled = true;
    setStatus(`جارٍ تجهيز ${arabicDigits.format(images.length)} ${images.length === 1 ? 'صفحة' : 'صفحات'}…`);
    try {
      const decoded = await Promise.all(images.map(async item => {
        const image = new Image();
        image.src = item.url;
        await image.decode();
        return { ...item, image };
      }));
      const pdf = await makePdf(decoded);
      const url = URL.createObjectURL(pdf);
      const link = document.createElement('a');
      link.href = url;
      link.download = `صور-${new Date().toISOString().slice(0, 10)}.pdf`;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setStatus(`تم إنشاء ملف PDF بنجاح · ${formatSize(pdf.size)}`, 'success');
    } catch (error) {
      console.error(error);
      setStatus(error instanceof Error ? error.message : 'حدث خطأ أثناء إنشاء الملف. حاول مرة أخرى.', 'error');
    } finally {
      isConverting = false;
      convertButton.classList.remove('loading');
      render();
    }
  });

  window.addEventListener('beforeunload', () => images.forEach(image => URL.revokeObjectURL(image.url)));
  render();
})();