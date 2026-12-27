import { AnimationProject, DriveFileItem } from '../types/animation';
import { formatTimecode } from '../utils/timecode';

export class WorkspaceApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'WorkspaceApiError';
    this.status = status;
  }
}

async function fetchJsonOrThrow(url: string, options: RequestInit, fallbackMsg: string) {
  const res = await fetch(url, options);
  if (!res.ok) {
    let detail = fallbackMsg;
    try {
      const errBody = await res.json();
      if (errBody?.error?.message) {
        detail = errBody.error.message;
      }
    } catch {
      // Ignore parse error
    }
    throw new WorkspaceApiError(detail, res.status);
  }
  if (res.status === 204) return null;
  return res.json();
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header?.match(/:(.*?);/);
  const mime = mimeMatch?.[1] || 'application/octet-stream';
  const binary = atob(base64 || '');
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export async function listDriveFiles(
  token: string,
  options: { query?: string; kind?: 'all' | 'projects' | 'images' | 'slides' } = {}
): Promise<DriveFileItem[]> {
  const filters: string[] = ['trashed = false'];
  if (options.kind === 'images') {
    filters.push("mimeType contains 'image/'");
  } else if (options.kind === 'slides') {
    filters.push("mimeType = 'application/vnd.google-apps.presentation'");
  } else if (options.kind === 'projects') {
    filters.push("(name contains '.rkn.json' or mimeType = 'application/json')");
  }

  const trimmedQuery = options.query?.trim();
  if (trimmedQuery) {
    const escaped = trimmedQuery.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    filters.push(`name contains '${escaped}'`);
  }

  const params = new URLSearchParams({
    q: filters.join(' and '),
    pageSize: '40',
    orderBy: 'modifiedTime desc',
    fields: 'files(id,name,mimeType,modifiedTime,size,thumbnailLink,webViewLink,iconLink)',
  });

  const data = await fetchJsonOrThrow(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    { headers: { Authorization: `Bearer ${token}` } },
    'تعذر تحميل ملفات Google Drive.'
  );

  return (data?.files ?? []) as DriveFileItem[];
}

export async function downloadDriveFileAsDataUrl(token: string, fileId: string): Promise<string> {
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new WorkspaceApiError('تعذر تنزيل الملف من Google Drive.', res.status);
  }
  const blob = await res.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('تعذر قراءة بيانات الملف.'));
    reader.readAsDataURL(blob);
  });
}

export async function downloadDriveProjectJson(
  token: string,
  fileId: string
): Promise<AnimationProject> {
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new WorkspaceApiError('تعذر فتح المشروع من Google Drive.', res.status);
  }
  const parsed = await res.json();
  if (!parsed || !Array.isArray(parsed.frames) || !Array.isArray(parsed.layers)) {
    throw new Error('ملف المشروع غير صالح أو تالف.');
  }
  return {
    ...parsed,
    driveFileId: fileId,
  } as AnimationProject;
}

async function uploadMultipartToDrive(
  token: string,
  metadata: Record<string, unknown>,
  blob: Blob,
  existingFileId?: string
): Promise<DriveFileItem> {
  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', blob);

  const url = existingFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existingFileId)}?uploadType=multipart&fields=id,name,mimeType,modifiedTime,size,webViewLink`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,modifiedTime,size,webViewLink';

  const data = await fetchJsonOrThrow(
    url,
    {
      method: existingFileId ? 'PATCH' : 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    },
    'تعذر رفع الملف إلى Google Drive.'
  );
  return data as DriveFileItem;
}

export async function saveProjectToDrive(
  token: string,
  project: AnimationProject,
  overwriteExisting = false
): Promise<DriveFileItem> {
  const safeName = `${project.name.trim().replace(/[\\/:*?"<>|]/g, '_') || 'animation'}.rkn.json`;
  const payload = JSON.stringify(
    { ...project, updatedAt: Date.now() },
    null,
    2
  );
  const blob = new Blob([payload], { type: 'application/json' });
  const existingId = overwriteExisting ? project.driveFileId : undefined;
  return uploadMultipartToDrive(
    token,
    existingId ? { name: safeName } : { name: safeName, mimeType: 'application/json' },
    blob,
    existingId
  );
}

export async function uploadBlobToDrive(
  token: string,
  fileName: string,
  blob: Blob,
  mimeType: string
): Promise<DriveFileItem> {
  return uploadMultipartToDrive(token, { name: fileName, mimeType }, blob);
}

export async function deleteDriveFile(token: string, fileId: string): Promise<void> {
  await fetchJsonOrThrow(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    },
    'تعذر حذف الملف من Google Drive.'
  );
}

export async function makeDriveFileReadableForSlides(token: string, fileId: string): Promise<void> {
  await fetchJsonOrThrow(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/permissions`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ role: 'reader', type: 'anyone' }),
    },
    'تعذر ضبط صلاحيات الصورة لإدراجها في Google Slides.'
  );
}

export interface SlidesExportFrame {
  frameNumber: number;
  frameIndex: number;
  pngDataUrl: string;
  note?: string;
}

export interface SlidesExportResult {
  presentationId: string;
  title: string;
  url: string;
  slideCount: number;
}

/**
 * Creates a Google Slides storyboard presentation with one slide per animation frame,
 * title, timing, optional note, and embedded frame image uploaded to Google Drive.
 */
export async function exportStoryboardToGoogleSlides(
  token: string,
  project: AnimationProject,
  framesToExport: SlidesExportFrame[],
  deckTitle: string,
  onProgress?: (current: number, total: number, message: string) => void
): Promise<SlidesExportResult> {
  if (framesToExport.length === 0) {
    throw new Error('اختر إطاراً واحداً على الأقل للتصدير إلى Google Slides.');
  }

  onProgress?.(0, framesToExport.length + 2, 'جارٍ إنشاء عرض Google Slides...');

  // 1. Create presentation
  const presentation = await fetchJsonOrThrow(
    'https://slides.googleapis.com/v1/presentations',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ title: deckTitle }),
    },
    'تعذر إنشاء عرض Google Slides جديد.'
  );

  const presentationId: string = presentation.presentationId;
  const firstSlideId: string | undefined = presentation.slides?.[0]?.objectId;

  // 2. Upload frame PNGs to Drive & make readable for Slides image embedding
  const uploadedUrls: string[] = [];
  let publicSharingBlocked = false;
  for (let i = 0; i < framesToExport.length; i++) {
    const item = framesToExport[i];
    onProgress?.(
      i + 1,
      framesToExport.length + 2,
      `جارٍ رفع الفريم ${item.frameNumber} من ${framesToExport.length} إلى Google Drive...`
    );
    const blob = dataUrlToBlob(item.pngDataUrl);
    const uploaded = await uploadBlobToDrive(
      token,
      `${project.name.replace(/[\\/:*?"<>|]/g, '_')}_frame_${String(item.frameNumber).padStart(3, '0')}.png`,
      blob,
      'image/png'
    );
    try {
      await makeDriveFileReadableForSlides(token, uploaded.id);
    } catch {
      publicSharingBlocked = true;
    }
    uploadedUrls.push(`https://drive.google.com/uc?export=view&id=${uploaded.id}`);
  }

  // 3. Build batchUpdate requests (EMU dimensions: default 16:9 slide is 9144000 x 5143500 EMU)
  const slideW = 9144000;
  const slideH = 5143500;
  const requests: Record<string, unknown>[] = [];

  // Create title slide update or clear default placeholder elements and build clean storyboard slides
  if (firstSlideId) {
    requests.push({
      createSlide: {
        objectId: 'rkn_cover_slide',
        insertionIndex: 0,
        slideLayoutReference: { predefinedLayout: 'BLANK' },
      },
    });
    requests.push({ deleteObject: { objectId: firstSlideId } });
  } else {
    requests.push({
      createSlide: {
        objectId: 'rkn_cover_slide',
        insertionIndex: 0,
        slideLayoutReference: { predefinedLayout: 'BLANK' },
      },
    });
  }

  // Cover title box
  const coverTitleId = 'rkn_cover_title';
  requests.push(
    {
      createShape: {
        objectId: coverTitleId,
        shapeType: 'TEXT_BOX',
        elementProperties: {
          pageObjectId: 'rkn_cover_slide',
          size: { width: { magnitude: 7600000, unit: 'EMU' }, height: { magnitude: 1000000, unit: 'EMU' } },
          transform: { scaleX: 1, scaleY: 1, translateX: 772000, translateY: 1650000, unit: 'EMU' },
        },
      },
    },
    {
      insertText: {
        objectId: coverTitleId,
        text: `${project.name}\nStoryboard · ${framesToExport.length} إطار · ${project.fps} FPS · ${project.width}×${project.height}`,
      },
    },
    {
      updateTextStyle: {
        objectId: coverTitleId,
        textRange: { type: 'FIXED_RANGE', startIndex: 0, endIndex: project.name.length },
        style: {
          bold: true,
          fontSize: { magnitude: 32, unit: 'PT' },
          foregroundColor: { opaqueColor: { rgbColor: { red: 0.118, green: 0.118, blue: 0.141 } } },
        },
        fields: 'bold,fontSize,foregroundColor',
      },
    },
    {
      updateParagraphStyle: {
        objectId: coverTitleId,
        style: { alignment: 'CENTER' },
        fields: 'alignment',
      },
    }
  );

  // Frame aspect fit
  const maxImgW = 6800000;
  const maxImgH = 3550000;
  const aspect = project.width / Math.max(1, project.height);
  let imgW = maxImgW;
  let imgH = Math.round(maxImgW / aspect);
  if (imgH > maxImgH) {
    imgH = maxImgH;
    imgW = Math.round(maxImgH * aspect);
  }
  const imgX = Math.round((slideW - imgW) / 2);
  const imgY = 820000;

  framesToExport.forEach((item, i) => {
    const slideId = `rkn_frame_slide_${i}`;
    const headerId = `rkn_frame_hdr_${i}`;
    const imgId = `rkn_frame_img_${i}`;
    const noteId = `rkn_frame_note_${i}`;
    const tc = formatTimecode(item.frameIndex, project.fps);

    requests.push({
      createSlide: {
        objectId: slideId,
        insertionIndex: i + 1,
        slideLayoutReference: { predefinedLayout: 'BLANK' },
      },
    });

    // Header label
    const headerText = `Frame ${item.frameNumber}  ·  ${tc}  ·  ${project.fps} FPS`;
    requests.push(
      {
        createShape: {
          objectId: headerId,
          shapeType: 'TEXT_BOX',
          elementProperties: {
            pageObjectId: slideId,
            size: { width: { magnitude: 7800000, unit: 'EMU' }, height: { magnitude: 420000, unit: 'EMU' } },
            transform: { scaleX: 1, scaleY: 1, translateX: 672000, translateY: 280000, unit: 'EMU' },
          },
        },
      },
      { insertText: { objectId: headerId, text: headerText } },
      {
        updateTextStyle: {
          objectId: headerId,
          style: {
            bold: true,
            fontSize: { magnitude: 14, unit: 'PT' },
            foregroundColor: { opaqueColor: { rgbColor: { red: 1.0, green: 0.294, blue: 0.447 } } },
          },
          fields: 'bold,fontSize,foregroundColor',
        },
      }
    );

    if (!publicSharingBlocked) {
      requests.push({
        createImage: {
          objectId: imgId,
          url: uploadedUrls[i],
          elementProperties: {
            pageObjectId: slideId,
            size: {
              width: { magnitude: imgW, unit: 'EMU' },
              height: { magnitude: imgH, unit: 'EMU' },
            },
            transform: {
              scaleX: 1,
              scaleY: 1,
              translateX: imgX,
              translateY: imgY,
              unit: 'EMU',
            },
          },
        },
      });
    }

    const noteContent = item.note?.trim()
      ? item.note.trim()
      : publicSharingBlocked
        ? `تم رفع صورة الفريم إلى Google Drive (مع تقييد المشاركة العامة في الحساب): ${uploadedUrls[i]}`
        : `مشهد ${item.frameNumber} — ${project.name}`;

    requests.push(
      {
        createShape: {
          objectId: noteId,
          shapeType: 'TEXT_BOX',
          elementProperties: {
            pageObjectId: slideId,
            size: { width: { magnitude: 7800000, unit: 'EMU' }, height: { magnitude: 480000, unit: 'EMU' } },
            transform: { scaleX: 1, scaleY: 1, translateX: 672000, translateY: slideH - 640000, unit: 'EMU' },
          },
        },
      },
      { insertText: { objectId: noteId, text: noteContent } },
      {
        updateTextStyle: {
          objectId: noteId,
          style: {
            fontSize: { magnitude: 12, unit: 'PT' },
            foregroundColor: { opaqueColor: { rgbColor: { red: 0.35, green: 0.36, blue: 0.42 } } },
          },
          fields: 'fontSize,foregroundColor',
        },
      },
      {
        updateParagraphStyle: {
          objectId: noteId,
          style: { alignment: 'CENTER' },
          fields: 'alignment',
        },
      }
    );
  });

  onProgress?.(framesToExport.length + 1, framesToExport.length + 2, 'جارٍ تنظيم شرائح Storyboard...');

  await fetchJsonOrThrow(
    `https://slides.googleapis.com/v1/presentations/${encodeURIComponent(presentationId)}:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ requests }),
    },
    'تعذر إضافة الفريمات إلى عرض Google Slides.'
  );

  onProgress?.(framesToExport.length + 2, framesToExport.length + 2, 'تم إنشاء العرض بنجاح!');

  return {
    presentationId,
    title: deckTitle,
    url: `https://docs.google.com/presentation/d/${presentationId}/edit`,
    slideCount: framesToExport.length + 1,
  };
}
