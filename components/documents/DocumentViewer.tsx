import { useEffect, useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { stitchColors, stitchFontFamily } from '@/constants/stitch';

export type OpenedDocument = {
  uri: string;
  name: string;
  mimeType: string;
  base64?: string;
};

type Listener = (file: OpenedDocument) => void;

let listener: Listener | null = null;

export function showDocument(file: OpenedDocument) {
  if (!listener) throw new Error('The document viewer is not ready');
  listener(file);
}

export function DocumentViewer() {
  const insets = useSafeAreaInsets();
  const [file, setFile] = useState<OpenedDocument | null>(null);

  useEffect(() => {
    listener = setFile;
    return () => {
      listener = null;
    };
  }, []);

  const image = file ? isImage(file) : false;
  const pdf = file ? isPdf(file) : false;

  return (
    <Modal visible={file !== null} animationType="slide" onRequestClose={() => setFile(null)}>
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <View style={styles.bar}>
          <Text style={styles.title} numberOfLines={1}>{file?.name ?? 'Document'}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close document" onPress={() => setFile(null)} style={styles.close}>
            <Text style={styles.closeLabel}>Close</Text>
          </Pressable>
        </View>
        {file && image ? <Image accessibilityLabel={file.name} source={{ uri: file.uri }} resizeMode="contain" style={styles.image} /> : null}
        {file && pdf && file.base64 ? (
          <WebView originWhitelist={['*']} source={{ html: pdfHtml(file.base64) }} style={styles.web} />
        ) : null}
        {file && !image && !pdf ? (
          <View style={styles.unsupported}>
            <Text style={styles.unsupportedTitle}>{file.name}</Text>
            <Text style={styles.unsupportedBody}>Family OS can show photos and PDFs here. This file is a different type.</Text>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

function isImage(file: OpenedDocument): boolean {
  return file.mimeType.startsWith('image/') || /\.(png|jpe?g|webp|gif|heic)$/i.test(file.name);
}

function isPdf(file: OpenedDocument): boolean {
  return file.mimeType === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
}

function pdfHtml(base64: string): string {
  return `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <style>
    body { margin: 0; background: #111; }
    canvas { display: block; width: 100%; height: auto; margin: 0 0 12px; background: white; }
  </style>
</head>
<body>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>
  <script>
    const raw = atob(${JSON.stringify(base64)});
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    pdfjsLib.getDocument({ data: bytes }).promise.then(async (pdf) => {
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
        const page = await pdf.getPage(pageNumber);
        const viewport = page.getViewport({ scale: 1.4 });
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        document.body.appendChild(canvas);
        await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
      }
    }).catch((error) => {
      document.body.textContent = error && error.message ? error.message : 'Could not show this PDF';
    });
  </script>
</body>
</html>`;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#111111' },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  title: { flex: 1, fontFamily: stitchFontFamily, fontSize: 16, fontWeight: '700', color: '#FFFFFF' },
  close: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: '#FFFFFF' },
  closeLabel: { fontFamily: stitchFontFamily, fontSize: 14, fontWeight: '700', color: stitchColors.onSurface },
  image: { flex: 1, width: '100%' },
  web: { flex: 1, backgroundColor: '#111111' },
  unsupported: { flex: 1, justifyContent: 'center', padding: 24, gap: 8 },
  unsupportedTitle: { fontFamily: stitchFontFamily, fontSize: 18, fontWeight: '700', color: '#FFFFFF' },
  unsupportedBody: { fontFamily: stitchFontFamily, fontSize: 15, lineHeight: 22, color: '#DDDDDD' },
});
