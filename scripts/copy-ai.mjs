// Copies the on-device AI files into public/ so photos never leave the browser.
import { cpSync, existsSync, mkdirSync } from 'node:fs';

const src = 'node_modules/@mediapipe/selfie_segmentation';
const dest = 'public/mediapipe';

if (existsSync(src)) {
  mkdirSync(dest, { recursive: true });
  cpSync(src, dest, { recursive: true });
  console.log('Copied MediaPipe Selfie Segmentation assets to public/mediapipe');
} else {
  console.warn('MediaPipe package not found; smart on-device fallback remover will be used.');
}
