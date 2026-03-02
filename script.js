// =============================================================
//  Ye Color Matcher — script.js
//
//  HOW IT WORKS (mirrors CNN output layer logic):
//  1. User picks a color  →  target RGB
//  2. For each album cover, draw it onto a hidden <canvas>
//     and sample every Nth pixel to get an average RGB
//     (this is the "feature extraction" step)
//  3. Compute Euclidean distance in RGB space between the
//     target color and each album's average color
//  4. The album with the LOWEST distance is the best match
// =============================================================

// ── Album data ────────────────────────────────────────────────
// Add your downloaded images to the /images folder and make
// sure the filename here matches exactly.
const ALBUMS = [
    { title: "The College Dropout", year: 2004, file: "CD.png" },
    { title: "Late Registration", year: 2005, file: "LR.png" },
    { title: "Graduation", year: 2007, file: "G.png" },
    { title: "808s & Heartbreak", year: 2008, file: "808s.png" },
    { title: "My Beautiful Dark Twisted Fantasy", year: 2010, file: "MBDTF.png" },
    { title: "Yeezus", year: 2013, file: "Y.png" },
    { title: "The Life of Pablo", year: 2016, file: "LOP.png" },
    { title: "ye", year: 2018, file: "ye.png" },
    { title: "Donda", year: 2021, file: "D.png" }
];

// ── DOM refs ──────────────────────────────────────────────────
const colorPicker = document.getElementById('colorPicker');
const swatch = document.getElementById('swatch');
const pickedValues = document.getElementById('pickedValues');
const matchBtn = document.getElementById('matchBtn');
const canvas = document.getElementById('hiddenCanvas');
const ctx = canvas.getContext('2d', { willReadFrequently: true });
const resultSec = document.getElementById('result');
const resultImg = document.getElementById('resultImg');
const resultAlbum = document.getElementById('resultAlbum');
const resultYear = document.getElementById('resultYear');
const resultSwatch = document.getElementById('resultSwatch');
const resultRGB = document.getElementById('resultRGB');
const matchFill = document.getElementById('matchFill');
const matchPct = document.getElementById('matchPct');
const allScores = document.getElementById('allScores');

const pipeSteps = [
    document.getElementById('pipe1'),
    document.getElementById('pipe2'),
    document.getElementById('pipe3'),
    document.getElementById('pipe4'),
    document.getElementById('pipe5'),
];

// ── Live color preview ────────────────────────────────────────
colorPicker.addEventListener('input', () => {
    const rgb = hexToRgb(colorPicker.value);
    swatch.style.background = colorPicker.value;
    pickedValues.textContent = `RGB(${rgb.r}, ${rgb.g}, ${rgb.b})`;
});

// Init on load
swatch.style.background = colorPicker.value;
const initRgb = hexToRgb(colorPicker.value);
pickedValues.textContent = `RGB(${initRgb.r}, ${initRgb.g}, ${initRgb.b})`;

// ── Main match logic ──────────────────────────────────────────
matchBtn.addEventListener('click', async () => {
    matchBtn.disabled = true;
    matchBtn.textContent = 'ANALYZING...';
    resultSec.style.display = 'none';
    resetPipeline();

    const target = hexToRgb(colorPicker.value);

    // Step 1 — color selected
    await activatePipe(0, 300);

    // Step 2 — sample pixels from each album
    await activatePipe(1, 300);
    const albumData = await Promise.all(
        ALBUMS.map(album => getAlbumAvgColor(album))
    );

    // Step 3 — avg RGB computed
    await activatePipe(2, 300);

    // Step 4 — compute distances
    await activatePipe(3, 300);
    const scored = albumData.map(a => ({
        ...a,
        distance: euclideanDistance(target, a.avg),
    }));
    scored.sort((a, b) => a.distance - b.distance);

    // Step 5 — best match
    await activatePipe(4, 400);

    const best = scored[0];
    const worst = scored[scored.length - 1];

    // Map distance to a 0–100% match score
    // distance 0 = 100% match, distance 441 (max possible) = 0%
    const maxDist = Math.sqrt(255 ** 2 * 3); // ≈ 441.67
    const matchScore = Math.round((1 - best.distance / maxDist) * 100);

    // ── Render result ──────────────────────────────────────────
    resultImg.src = `images/${best.file}`;
    resultAlbum.textContent = best.title;
    resultYear.textContent = best.year;
    resultSwatch.style.background = `rgb(${best.avg.r},${best.avg.g},${best.avg.b})`;
    resultRGB.textContent = `RGB(${best.avg.r}, ${best.avg.g}, ${best.avg.b})`;

    resultSec.style.display = 'block';

    // Animate match bar after a tick
    requestAnimationFrame(() => {
        setTimeout(() => {
            matchFill.style.width = matchScore + '%';
            matchPct.textContent = matchScore + '% match';
        }, 100);
    });

    // ── Scores list ────────────────────────────────────────────
    allScores.innerHTML = '';
    const maxScoreDist = worst.distance || 1;

    scored.forEach((album, i) => {
        const row = document.createElement('div');
        row.className = 'score-row' + (i === 0 ? ' winner' : '');

        const barWidth = Math.round((1 - album.distance / maxScoreDist) * 100);

        row.innerHTML = `
      <div class="score-album-name">${album.title}</div>
      <div class="score-track">
        <div class="score-fill" style="width:${barWidth}%"></div>
      </div>
      <div class="score-dist">${Math.round(album.distance)}</div>
    `;
        allScores.appendChild(row);
    });

    matchBtn.disabled = false;
    matchBtn.textContent = 'FIND MATCH';
});

// ── Sample average color from an album cover ─────────────────
function getAlbumAvgColor(album) {
    return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';

        img.onload = () => {
            // Draw image to hidden canvas at a small size for speed
            const size = 128;
            canvas.width = size;
            canvas.height = size;
            ctx.drawImage(img, 0, 0, size, size);

            const data = ctx.getImageData(0, 0, size, size).data;

            let rSum = 0, gSum = 0, bSum = 0, count = 0;

            // Sample every 4th pixel (RGBA stride = 4 bytes)
            // Each pixel = [R, G, B, A] — we skip every other set for speed
            for (let i = 0; i < data.length; i += 16) {
                rSum += data[i];
                gSum += data[i + 1];
                bSum += data[i + 2];
                count++;
            }

            resolve({
                ...album,
                avg: {
                    r: Math.round(rSum / count),
                    g: Math.round(gSum / count),
                    b: Math.round(bSum / count),
                }
            });
        };

        img.onerror = () => {
            // If image fails to load, give it a neutral grey average
            console.warn(`Could not load image: images/${album.file}`);
            resolve({ ...album, avg: { r: 128, g: 128, b: 128 } });
        };

        img.src = `images/${album.file}`;
    });
}

// ── Euclidean distance in RGB space ──────────────────────────
//  This is your "distance score" — same concept as the output
//  layer of a CNN comparing feature vectors.
function euclideanDistance(a, b) {
    return Math.sqrt(
        (a.r - b.r) ** 2 +
        (a.g - b.g) ** 2 +
        (a.b - b.b) ** 2
    );
}

// ── Utility: hex → {r,g,b} ────────────────────────────────────
function hexToRgb(hex) {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16),
    } : { r: 0, g: 0, b: 0 };
}

// ── Pipeline animation helpers ────────────────────────────────
function resetPipeline() {
    pipeSteps.forEach(s => {
        s.classList.remove('active', 'done');
    });
}

function activatePipe(index, delay) {
    return new Promise(resolve => {
        setTimeout(() => {
            // Mark previous as done
            if (index > 0) {
                pipeSteps[index - 1].classList.remove('active');
                pipeSteps[index - 1].classList.add('done');
            }
            pipeSteps[index].classList.add('active');
            resolve();
        }, delay);
    });
}