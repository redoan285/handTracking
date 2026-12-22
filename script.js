const CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

const $ = id => document.getElementById(id);
const video = $('video'), canvas = $('canvas'), ctx = canvas.getContext('2d');
const TIPS = [4, 8, 12, 16, 20];
const COLORS = ['#ffe14d', '#5dff7a', '#3fe0ff', '#7b7bff', '#ff4fd8'];
// Outline that joins fingertips, knuckles and wrist of one hand
const SHAPE = [[0,4],[4,8],[8,12],[12,16],[16,20],[20,0],[0,5],[5,9],[9,13],[13,17],[17,0],[5,4],[5,8],[9,12],[13,16],[17,20]];

let detector, lastVideoTime = -1, lastFrame = performance.now(), fps = 0;

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function line(a, b, color, width) {
  ctx.strokeStyle = ctx.shadowColor = color;
  ctx.lineWidth = width;
  ctx.shadowBlur = 18;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
}

function gestureOf(p) {
  // A finger is open when its tip is farther from the wrist than its middle joint
  const [index, middle, ring, pinky] = [8, 12, 16, 20].map(t => dist(p[t], p[0]) > dist(p[t - 2], p[0]) * 1.1);
  const count = [index, middle, ring, pinky].filter(Boolean).length;
  if (dist(p[4], p[8]) < dist(p[0], p[9]) * 0.25 && count >= 2) return 'Pinch';
  if (count === 0) return 'Fist';
  if (count === 4) return 'Open';
  if (index && middle && count === 2) return 'Peace';
  if (index && count === 1) return 'Point';
  return 'Other';
}

// Average fingertip gap relative to palm size, as 0-100
function spreadOf(p) {
  let total = 0;
  for (let i = 0; i < 4; i++) total += dist(p[TIPS[i]], p[TIPS[i + 1]]);
  return Math.min(100, Math.round(total / 4 / dist(p[0], p[9]) * 100));
}

function draw(hands) {
  ctx.shadowBlur = 0;
  ctx.save();
  ctx.translate(canvas.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, 0, 0);
  ctx.restore();
  ctx.fillStyle = '#0006';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.globalCompositeOperation = 'lighter';
  hands.forEach((p, i) => SHAPE.forEach(([a, b]) => line(p[a], p[b], i ? '#ff4fd8' : '#ffe14d', 2)));
  if (hands.length === 2) {
    TIPS.forEach((t, i) => line(hands[0][t], hands[1][t], COLORS[i], 4));
  } else if (hands.length === 1) {
    TIPS.forEach((t, i) => TIPS.slice(i + 1).forEach(u => line(hands[0][t], hands[0][u], COLORS[i], 3)));
  }
  ctx.globalCompositeOperation = 'source-over';
}

function loop(now) {
  if (video.currentTime !== lastVideoTime) {
    lastVideoTime = video.currentTime;
    const result = detector.detectForVideo(video, now);
    // Convert to mirrored pixel positions
    const hands = result.landmarks.map(hand => hand.map(p => ({ x: (1 - p.x) * canvas.width, y: p.y * canvas.height })));
    draw(hands);

    fps = fps * 0.9 + (1000 / Math.max(now - lastFrame, 1)) * 0.1;
    lastFrame = now;
    $('hands').textContent = hands.length;
    $('fps').textContent = Math.round(fps);
    $('gesture').textContent = hands.length ? gestureOf(hands[0]) : 'None';
    $('spread').textContent = (hands.length ? spreadOf(hands[0]) : 0) + '%';
  }
  requestAnimationFrame(loop);
}

$('button').onclick = async () => {
  const button = $('button'), message = $('message');
  button.disabled = true;
  message.textContent = 'Loading hand tracking…';
  try {
    if (!detector) {
      const { HandLandmarker, FilesetResolver } = await import(CDN + '/vision_bundle.mjs');
      const files = await FilesetResolver.forVisionTasks(CDN + '/wasm');
      detector = await HandLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: MODEL, delegate: 'GPU' },
        runningMode: 'VIDEO',
        numHands: 2
      });
    }
    video.srcObject = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 } });
    await video.play();
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    $('start').hidden = true;
    requestAnimationFrame(loop);
  } catch (error) {
    console.error(error);
    message.textContent = 'Could not start. Check your internet, allow camera access, and open the page through localhost. (' + error.message + ')';
    button.disabled = false;
  }
};
