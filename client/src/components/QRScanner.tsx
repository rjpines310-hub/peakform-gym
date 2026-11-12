import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, CameraOff } from 'lucide-react';
import { Button } from './ui';

/**
 * Camera QR scanner. Calls onScan with the decoded text; ignores repeats of the same
 * code for a few seconds so one wave of a phone doesn't check someone in twice.
 */
export default function QRScanner({ onScan, paused }: { onScan: (text: string) => void; paused?: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const last = useRef<{ text: string; at: number }>({ text: '', at: 0 });
  const onScanRef = useRef(onScan);
  const pausedRef = useRef(paused);
  const [active, setActive] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    onScanRef.current = onScan;
    pausedRef.current = paused;
  }, [onScan, paused]);

  const stop = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setActive(false);
  };

  const start = async () => {
    setError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera is not available in this browser. Use a USB scanner or search manually.');
      return;
    }
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      if (video.current) {
        video.current.srcObject = stream.current;
        await video.current.play();
      }
      setActive(true);
    } catch (e) {
      const name = (e as DOMException)?.name;
      setError(name === 'NotAllowedError' ? 'Camera permission was denied. Allow camera access in your browser settings.' : 'Could not start the camera.');
      stop();
    }
  };

  useEffect(() => {
    if (!active) return;
    let raf = 0;
    let lastFrame = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - lastFrame < 200 || pausedRef.current) return;
      lastFrame = now;
      const v = video.current;
      const c = canvas.current;
      if (!v || !c || v.readyState < 2) return;
      const w = 480;
      const h = Math.round((v.videoHeight / v.videoWidth) * w) || 360;
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(v, 0, 0, w, h);
      const code = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' });
      if (code?.data) {
        const t = Date.now();
        if (code.data === last.current.text && t - last.current.at < 4000) return;
        last.current = { text: code.data, at: t };
        onScanRef.current(code.data);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active]);

  useEffect(() => stop, []);

  return (
    <div>
      <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-line bg-black">
        <video ref={video} className={`h-full w-full object-cover ${active ? '' : 'hidden'}`} playsInline muted />
        <canvas ref={canvas} className="hidden" />
        {active ? (
          <>
            <div className="pointer-events-none absolute inset-[12%] rounded-xl border-2 border-brand/80" />
            <div className="pointer-events-none absolute inset-x-[12%] h-0.5 bg-brand shadow-[0_0_12px_#eba51e]" style={{ animation: 'scan-line 2.4s ease-in-out infinite' }} />
          </>
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
            <Camera className="h-10 w-10 text-brand-deep" />
            <p className="text-sm text-muted">Start the camera to scan member QR codes</p>
          </div>
        )}
      </div>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      <div className="mt-3 flex justify-center">
        {active ? (
          <Button variant="dark" size="sm" onClick={stop}>
            <CameraOff className="h-4 w-4" /> Stop camera
          </Button>
        ) : (
          <Button size="sm" onClick={start}>
            <Camera className="h-4 w-4" /> Start camera
          </Button>
        )}
      </div>
    </div>
  );
}
